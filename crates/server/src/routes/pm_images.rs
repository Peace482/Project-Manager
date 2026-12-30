//! Making pictures with Lovable, from the Generate image form or from a
//! message the owner ticked. Nothing else lets a send use Lovable, because it
//! costs credits.

use std::{
    fs,
    path::{Path, PathBuf},
};

use axum::{
    Json,
    extract::{Path as AxumPath, State},
    response::Json as ResponseJson,
};
use chrono::Local;
use deployment::Deployment;
use serde::{Deserialize, Serialize};
use ts_rs::TS;
use utils::response::ApiResponse;
use uuid::Uuid;

use super::{
    pm::{project_with_folder, save_entry, scaffold_project},
    pm_add,
    pm_options::{file_inside, media_type},
    pm_reply::{self, Art},
};
use crate::{DeploymentImpl, error::ApiError};

/// How long a Generate send may take.
const MINUTES: u32 = 60;
const MAX_DESCRIPTION: usize = 2000;
/// Most of each part of the spec that goes into the brief.
const MAX_SPEC_CHARS: usize = 3000;
/// When this file is in the app's home folder, Generate talks to the stand-in
/// it describes, never to Lovable. It is for testing without spending.
const STAND_IN: &str = "lovable-fake.json";

fn bad(text: impl Into<String>) -> ApiError {
    ApiError::BadRequest(text.into())
}

fn app_home() -> Result<PathBuf, ApiError> {
    pm_reply::home_dir()
        .map(|home| home.join(".project-manager"))
        .ok_or_else(|| bad("Could not find your home folder."))
}

/// Where a picture attached to a request must be.
const ATTACHED: &str = "pm/inbox/files/";
/// Most pictures in one of the two boxes.
const MAX_PICTURES: usize = 10;

async fn folder_of(deployment: &DeploymentImpl, project: Uuid) -> Result<PathBuf, ApiError> {
    let project = project_with_folder(deployment, project).await?;
    Ok(PathBuf::from(project.folder_path))
}

/// True for a picture that was really added to this project's messages.
fn is_attached_picture(folder: &Path, path: &str) -> bool {
    path.strip_prefix(ATTACHED).is_some_and(|name| {
        media_type(name).is_some_and(|kind| kind.starts_with("image/"))
            && file_inside(&folder.join("pm").join("inbox").join("files"), name).is_some()
    })
}

/// The text under each heading of the spec whose title holds one of the words.
fn spec_part(spec: &str, words: &[&str]) -> String {
    let mut wanted = None;
    let mut found = String::new();
    for line in spec.lines() {
        let level = line.chars().take_while(|c| *c == '#').count();
        if level > 0 {
            let title = line[level..].to_ascii_lowercase();
            if wanted.is_some_and(|outer| level > outer) {
                // A smaller heading inside a wanted part stays with it.
            } else if words.iter().any(|word| title.contains(word)) {
                wanted = Some(level);
            } else {
                wanted = None;
            }
        }
        if wanted.is_some() && !line.trim().is_empty() {
            found.push_str(line.trim_end());
            found.push('\n');
        }
    }
    found.chars().take(MAX_SPEC_CHARS).collect()
}

/// True when this folder's sends have a Roblox Studio connection, going by
/// Claude Code's own settings.
fn has_studio(home: Option<&Path>, folder: &Path) -> bool {
    let same = |path: &str| {
        let tidy = |text: &str| text.replace('\\', "/").trim_end_matches('/').to_lowercase();
        tidy(path) == tidy(&folder.to_string_lossy())
    };
    let roblox = |servers: Option<&serde_json::Value>| {
        servers
            .and_then(|value| value.as_object())
            .is_some_and(|map| {
                map.keys()
                    .any(|name| name.to_lowercase().contains("roblox"))
            })
    };
    let read = |path: PathBuf| {
        fs::read_to_string(path)
            .ok()
            .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
    };
    if read(folder.join(".mcp.json")).is_some_and(|file| roblox(file.get("mcpServers"))) {
        return true;
    }
    let Some(settings) = home.and_then(|home| read(home.join(".claude.json"))) else {
        return false;
    };
    roblox(settings.get("mcpServers"))
        || settings
            .get("projects")
            .and_then(|value| value.as_object())
            .is_some_and(|projects| {
                projects
                    .iter()
                    .any(|(path, value)| same(path) && roblox(value.get("mcpServers")))
            })
}

/// `2026-01-31-a-few-words`, for the folder of one set of pictures.
fn set_folder(today: &str, description: &str) -> String {
    let words: Vec<String> = description
        .to_ascii_lowercase()
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|word| !word.is_empty())
        .take(4)
        .map(String::from)
        .collect();
    let slug: String = words.join("-").chars().take(40).collect();
    let slug = slug.trim_end_matches('-');
    format!("{today}-{}", if slug.is_empty() { "picture" } else { slug })
}

/// Which Lovable project to use and how to ask it, for any send that may.
fn lovable_rules(folder: &str, project_file: &str) -> String {
    format!(
        "Lovable spends the owner's credits, so ask it to make the pictures once, and never repeat a request that may already have gone through (check with get_message instead). If there are no Lovable tools, or they need signing in, say so and stop.\n\nWhich Lovable project: one dedicated project for art assets, shared by all of the owner's projects. Its id is in {project_file}. If that file is there, send the request to that project with send_message. If it is not, this is the first time: call create_project once, with project_name Art assets, the whole drawing request as initial_message, the reference files and wait true, in the owner's own workspace. That call is the request, so do not send it again with send_message. Write only the new project's id into that file. Do not publish or deploy anything.\n\nTo give Lovable a reference picture, call get_file_upload_url, upload the file to that link with an HTTP PUT, and pass its file_id in the files of the request.\n\nIn the request, ask for 3 to 5 clearly different pictures unless the owner asked for another number, generated as PNG image files (not SVG and not code, which have no download link) and kept in the project's files. Download them into {folder}/ using list_project_documents, then get_project_document, which gives a short-lived link. Take only the pictures made for this request. Write {folder}/OPTIONS.md: a heading line starting with # and the question, then one numbered line for each picture with its file name and one plain sentence. If a picture cannot be brought onto this PC, say so and give the link to the Lovable project; do not spend more to get round it.\n\nThen say what was created and roughly what it cost, and stop and wait for the pick."
    )
}

/// What is added to a message from the inbox that may use Lovable.
fn inbox_note(folder: &str, project_file: &str) -> String {
    format!(
        "\n\nNote from the app: the owner left Lovable switched on for this message, so this send may use the Lovable tools. Use them only for pictures the message asks to have made now; if it is only talking about pictures or about this feature, do not use them. The message says what each attached picture is for. Follow its words over the pictures: copy a picture closely only if asked, and make every change it asks for, such as another colour. Include the goal and any style notes from pm/SPEC.md.\n\n{}",
        lovable_rules(folder, project_file)
    )
}

/// The two boxes of pictures and the words from the Generate image form.
struct Brief<'a> {
    description: &'a str,
    folder: &'a str,
    spec: &'a str,
    /// Pictures of what the owner already has, so the new one fits.
    have: &'a [String],
    /// Pictures of what the owner wants, to be inspired by.
    want: &'a [String],
    studio: bool,
    /// Where the id of the Lovable art project is kept.
    project_file: &'a str,
}

fn brief(parts: &Brief) -> String {
    let Brief {
        description,
        folder,
        spec,
        have,
        want,
        studio,
        project_file,
    } = parts;
    let one_line = description.split_whitespace().collect::<Vec<_>>().join(" ");
    let title = if one_line.is_empty() {
        "from the attached pictures"
    } else {
        &one_line
    };
    let goal = spec_part(spec, &["goal"]);
    let style = spec_part(spec, &["style", "look", "art", "visual"]);
    let or_none = |text: String| {
        if text.is_empty() {
            "(none written in pm/SPEC.md)\n".to_string()
        } else {
            text
        }
    };
    let mut text = format!(
        "Generate image: {title}\n\nThe owner pressed Generate image, so for this send only you may use the Lovable tools.\n\nThe owner's words (these come first):\n{}\n\nThe project's goal:\n{}\nStyle notes:\n{}\n",
        if one_line.is_empty() {
            "(nothing written: go by the pictures)"
        } else {
            description.trim()
        },
        or_none(goal),
        or_none(style),
    );
    let mut list = |title: &str, pictures: &[String]| {
        if !pictures.is_empty() {
            text.push_str(title);
            text.push('\n');
            for path in pictures {
                text.push_str(&format!("- {path}\n"));
            }
            text.push('\n');
        }
    };
    list(
        "Already made by the owner. The new picture must fit in with these (same style, scale and colours), not copy them:",
        have,
    );
    list(
        "What the owner wants it to look like, for inspiration:",
        want,
    );
    text.push_str(
        "How to weigh them: the words win over the pictures. If they say to make it exactly like a picture, do that. If they say like it but with a change, such as red turned blue, keep everything else and make that change. If nothing is said, make something close in looks to the inspiration pictures that fits what is already made.\n\n",
    );
    if have.is_empty() && *studio {
        text.push_str(
            "No pictures of existing work were given. Look in Roblox Studio for things already built; if there are some, save pictures of them into pm/refs/auto/ and attach them so the new one fits. Only look; change nothing. A Windows screenshot of the Studio window alone will do if screen_capture gives no file. If there is nothing made yet, or Studio is closed, go on without.\n\n",
        );
    }
    text.push_str(&lovable_rules(folder, project_file));
    for path in have.iter().chain(want.iter()) {
        text.push_str(&format!("\nAttached file: {path}"));
    }
    text
}

#[derive(Debug, Serialize, TS)]
pub struct GeneratePlan {
    pub studio: bool,
    /// True when the Lovable art project does not exist yet.
    pub new_project: bool,
    /// True when a test stand-in is used and nothing can be spent.
    pub stand_in: bool,
}

/// The stand-in's settings file, when testing.
fn stand_in(home: &Path) -> Option<PathBuf> {
    Some(home.join(STAND_IN)).filter(|path| path.is_file())
}

/// Where the id of the art project is kept. A stand-in gets its own, so a test
/// never leaves a made-up id behind.
fn project_file(home: &Path) -> PathBuf {
    home.join(if stand_in(home).is_some() {
        "lovable-art-project.stand-in"
    } else {
        "lovable-art-project.txt"
    })
}

fn plan(home: &Path, folder: &Path) -> GeneratePlan {
    GeneratePlan {
        studio: has_studio(pm_reply::home_dir().as_deref(), folder),
        new_project: !project_file(home).is_file(),
        stand_in: stand_in(home).is_some(),
    }
}

/// What pressing Generate would use. Looking costs nothing.
pub async fn plan_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<GeneratePlan>>, ApiError> {
    let folder = folder_of(&deployment, project_id).await?;
    Ok(ResponseJson(ApiResponse::success(plan(
        &app_home()?,
        &folder,
    ))))
}

/// What a message from the inbox may use when its Lovable box is ticked: the
/// tools, and the note that goes with them.
pub fn for_inbox(today: &str, message: &str) -> Result<(Art, String), ApiError> {
    let home = app_home()?;
    let set = format!("pm/options/{}", set_folder(today, message));
    let note = inbox_note(&set, &project_file(&home).to_string_lossy());
    Ok((art_for(&home), note))
}

fn art_for(home: &Path) -> Art {
    stand_in(home).map_or(Art::Lovable, Art::StandIn)
}

#[derive(Debug, Deserialize, TS)]
pub struct GenerateImage {
    pub description: String,
    /// Attached pictures of what the owner already has.
    pub have: Vec<String>,
    /// Attached pictures of what the owner wants.
    pub want: Vec<String>,
    /// Run beside what is running, rather than waiting for it (the default).
    pub new_agent: bool,
}

/// The Generate button.
pub async fn generate_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
    Json(payload): Json<GenerateImage>,
) -> Result<ResponseJson<ApiResponse<()>>, ApiError> {
    let description = payload.description.trim();
    if description.is_empty() && payload.have.is_empty() && payload.want.is_empty() {
        return Err(bad("Write what you want, or add a picture."));
    }
    if description.chars().count() > MAX_DESCRIPTION {
        return Err(bad("That description is too long."));
    }
    let project = project_with_folder(&deployment, project_id).await?;
    let folder = PathBuf::from(&project.folder_path);
    let now = Local::now();
    let today = now.format("%Y-%m-%d").to_string();
    let failed = |e: std::io::Error| bad(format!("Could not prepare the request: {e}"));
    scaffold_project(&folder, &project.name, &today).map_err(failed)?;

    for list in [&payload.have, &payload.want] {
        if list.len() > MAX_PICTURES || !list.iter().all(|p| is_attached_picture(&folder, p)) {
            return Err(bad(
                "Only pictures can go in those boxes, up to 10 in each.",
            ));
        }
    }
    let home = app_home()?;
    let spec = fs::read_to_string(folder.join("pm").join("SPEC.md")).unwrap_or_default();
    let body = brief(&Brief {
        description,
        folder: &format!("pm/options/{}", set_folder(&today, description)),
        spec: &spec,
        have: &payload.have,
        want: &payload.want,
        studio: plan(&home, &folder).studio,
        project_file: &project_file(&home).to_string_lossy(),
    });
    let art = art_for(&home);
    let entry = save_entry(&folder, &body, now).map_err(failed)?;
    let how = pm_add::Later {
        plan: false,
        minutes: MINUTES,
        art: true,
        note: false,
    };
    if !payload.new_agent
        && pm_reply::add_to_running(&folder, &entry.filename, &body, &how, None).await?
    {
        return Ok(ResponseJson(ApiResponse::success(())));
    }
    pm_reply::start(
        &deployment.db().pool,
        project_id,
        &folder,
        &entry.filename,
        &body,
        false,
        MINUTES,
        art,
    )
    .await?;
    Ok(ResponseJson(ApiResponse::success(())))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_attached_pictures_count() {
        let dir = tempfile::tempdir().unwrap();
        let files = dir.path().join("pm/inbox/files");
        fs::create_dir_all(&files).unwrap();
        fs::write(files.join("a.png"), "x").unwrap();
        fs::write(files.join("b.mp3"), "x").unwrap();
        fs::write(dir.path().join("pm/c.png"), "x").unwrap();
        assert!(is_attached_picture(dir.path(), "pm/inbox/files/a.png"));
        for bad in [
            "pm/inbox/files/b.mp3",
            "pm/inbox/files/../../c.png",
            "pm/c.png",
            "pm/inbox/files/gone.png",
        ] {
            assert!(!is_attached_picture(dir.path(), bad), "{bad}");
        }
    }

    #[test]
    fn the_brief_holds_the_goal_style_and_pictures() {
        let spec = "# X\n## Goal\nA castle game.\n## Art style\nChunky and bright.\n### Colours\nTeal.\n## Other\nNo.\n";
        let have = vec!["pm/inbox/files/wall.png".to_string()];
        let want = vec!["pm/inbox/files/knight.png".to_string()];
        let text = brief(&Brief {
            description: "a stone\ntower",
            folder: "pm/options/2026-01-31-a-stone-tower",
            spec,
            have: &have,
            want: &want,
            studio: true,
            project_file: "art.txt",
        });
        assert!(text.starts_with("Generate image: a stone tower\n"));
        for part in [
            "A castle game.",
            "Chunky and bright.",
            "Teal.",
            "Attached file: pm/inbox/files/knight.png",
            "must fit in",
            "words win",
            "Art assets",
            "3 to 5",
            "initial_message",
            "do not send it again",
            "PNG",
        ] {
            assert!(text.contains(part), "{part}");
        }
        assert!(!text.contains("\nNo.\n"));
        assert_eq!(
            set_folder("2026-01-31", "A stone tower, at dusk!"),
            "2026-01-31-a-stone-tower-at"
        );
    }

    #[test]
    fn a_studio_connection_is_found_for_its_own_folder_only() {
        let home = tempfile::tempdir().unwrap();
        fs::write(
            home.path().join(".claude.json"),
            r#"{"projects":{"C:/Games/Castle":{"mcpServers":{"Roblox_Studio":{}}}}}"#,
        )
        .unwrap();
        assert!(has_studio(Some(home.path()), Path::new(r"c:\Games\Castle")));
        assert!(!has_studio(Some(home.path()), Path::new(r"C:\Games\Other")));
    }
}
