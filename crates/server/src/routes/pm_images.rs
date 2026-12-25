//! Reference pictures, and the Generate image button. Generating is the only
//! thing that lets a send use Lovable, because Lovable costs credits.

use std::{
    fs,
    path::{Path, PathBuf},
};

use axum::{
    Json,
    body::Bytes,
    extract::{Path as AxumPath, Query, State},
    http::StatusCode,
    response::{IntoResponse, Json as ResponseJson, Response},
};
use chrono::Local;
use deployment::Deployment;
use serde::{Deserialize, Serialize};
use ts_rs::TS;
use utils::response::ApiResponse;
use uuid::Uuid;

use super::{
    pm::{ensure_gitignore, project_with_folder, save_entry, scaffold_project},
    pm_options::{file_inside, media_response, media_type, plain_name},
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

#[derive(Debug, Default, Serialize, Deserialize)]
struct Settings {
    #[serde(default)]
    use_refs: bool,
}

fn settings_path(home: &Path, project: Uuid) -> PathBuf {
    home.join("images").join(format!("{project}.json"))
}

/// Off unless the owner switched it on.
fn use_refs(home: &Path, project: Uuid) -> bool {
    fs::read_to_string(settings_path(home, project))
        .ok()
        .and_then(|text| serde_json::from_str::<Settings>(&text).ok())
        .unwrap_or_default()
        .use_refs
}

fn set_use_refs(home: &Path, project: Uuid, on: bool) -> std::io::Result<()> {
    let path = settings_path(home, project);
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let text = serde_json::to_string(&Settings { use_refs: on })?;
    fs::write(path, text)
}

fn refs_dir(folder: &Path) -> PathBuf {
    folder.join("pm").join("refs")
}

fn is_picture(name: &str) -> bool {
    media_type(name).is_some_and(|kind| kind.starts_with("image/"))
}

/// The pictures in one folder, by name.
fn pictures(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.path().is_file())
        .map(|entry| entry.file_name().to_string_lossy().to_string())
        .filter(|name| plain_name(name) && is_picture(name))
        .collect();
    names.sort();
    names
}

/// A safe, unused name for a new reference picture.
fn new_ref_name(dir: &Path, name: &str) -> Option<String> {
    let (stem, ending) = name.rsplit_once('.')?;
    let ending = match ending.to_ascii_lowercase().as_str() {
        "jpeg" => "jpg".to_string(),
        other => other.to_string(),
    };
    let stem: String = stem
        .chars()
        .map(|c| match c {
            c if c.is_ascii_alphanumeric() || c == '-' || c == '_' => c,
            _ => '-',
        })
        .take(40)
        .collect();
    let stem = if stem.is_empty() { "picture" } else { &stem };
    let mut file = format!("{stem}.{ending}");
    let mut n = 2;
    while dir.join(&file).exists() {
        file = format!("{stem}-{n}.{ending}");
        n += 1;
    }
    is_picture(&file).then_some(file)
}

#[derive(Debug, Serialize, TS)]
pub struct RefsView {
    pub enabled: bool,
    pub files: Vec<String>,
}

async fn folder_of(deployment: &DeploymentImpl, project: Uuid) -> Result<PathBuf, ApiError> {
    let project = project_with_folder(deployment, project).await?;
    Ok(PathBuf::from(project.folder_path))
}

fn view(home: &Path, project: Uuid, folder: &Path) -> RefsView {
    RefsView {
        enabled: use_refs(home, project),
        files: pictures(&refs_dir(folder)),
    }
}

pub async fn refs_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<RefsView>>, ApiError> {
    let folder = folder_of(&deployment, project_id).await?;
    let found = view(&app_home()?, project_id, &folder);
    Ok(ResponseJson(ApiResponse::success(found)))
}

#[derive(Debug, Deserialize, TS)]
pub struct UseRefs {
    pub enabled: bool,
}

pub async fn set_refs_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
    Json(payload): Json<UseRefs>,
) -> Result<ResponseJson<ApiResponse<RefsView>>, ApiError> {
    let folder = folder_of(&deployment, project_id).await?;
    let home = app_home()?;
    let failed = |e: std::io::Error| bad(format!("Could not save the setting: {e}"));
    set_use_refs(&home, project_id, payload.enabled).map_err(failed)?;
    if payload.enabled {
        fs::create_dir_all(refs_dir(&folder)).map_err(failed)?;
        ensure_gitignore(&folder.join("pm")).map_err(failed)?;
    }
    Ok(ResponseJson(ApiResponse::success(view(
        &home, project_id, &folder,
    ))))
}

#[derive(Debug, Deserialize)]
pub struct RefName {
    name: String,
}

pub async fn add_ref_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
    Query(query): Query<RefName>,
    body: Bytes,
) -> Result<ResponseJson<ApiResponse<()>>, ApiError> {
    let folder = folder_of(&deployment, project_id).await?;
    let dir = refs_dir(&folder);
    let failed = |e: std::io::Error| bad(format!("Could not save the picture: {e}"));
    fs::create_dir_all(&dir).map_err(failed)?;
    ensure_gitignore(&folder.join("pm")).map_err(failed)?;
    let name = new_ref_name(&dir, &query.name)
        .ok_or_else(|| bad("Only pictures can be added: png, jpg, webp, gif or svg."))?;
    fs::write(dir.join(name), &body).map_err(failed)?;
    Ok(ResponseJson(ApiResponse::success(())))
}

pub async fn ref_file_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath((project_id, name)): AxumPath<(Uuid, String)>,
) -> Result<Response, ApiError> {
    let folder = folder_of(&deployment, project_id).await?;
    Ok(match file_inside(&refs_dir(&folder), &name) {
        Some(file) if is_picture(&name) => media_response(&file),
        _ => StatusCode::NOT_FOUND.into_response(),
    })
}

/// Takes a reference picture away: only the app's copy in pm/refs.
pub async fn remove_ref_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath((project_id, name)): AxumPath<(Uuid, String)>,
) -> Result<ResponseJson<ApiResponse<()>>, ApiError> {
    let folder = folder_of(&deployment, project_id).await?;
    let file = file_inside(&refs_dir(&folder), &name)
        .filter(|_| is_picture(&name))
        .ok_or_else(|| bad("That picture has gone."))?;
    fs::remove_file(file).map_err(|e| bad(format!("Could not remove the picture: {e}")))?;
    Ok(ResponseJson(ApiResponse::success(())))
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

struct Brief<'a> {
    description: &'a str,
    folder: &'a str,
    spec: &'a str,
    refs: &'a [String],
    studio: bool,
    /// Where the id of the Lovable art project is kept.
    project_file: &'a str,
}

fn brief(parts: &Brief) -> String {
    let Brief {
        description,
        folder,
        spec,
        refs,
        studio,
        project_file,
    } = parts;
    let one_line = description.split_whitespace().collect::<Vec<_>>().join(" ");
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
        "Generate image: {one_line}\n\nThe owner pressed Generate image, so for this send only you may use the Lovable tools. They spend the owner's credits, so ask Lovable to make the pictures once, and never repeat a request that may already have gone through (check with get_message instead). If there are no Lovable tools, or they need signing in, say so and stop.\n\nWhat to draw:\n{}\n\nThe project's goal:\n{}\nStyle notes:\n{}\n",
        description.trim(),
        or_none(goal),
        or_none(style),
    );
    if !refs.is_empty() {
        text.push_str(
            "Reference pictures, as style to follow. For each one, call get_file_upload_url, upload the file to that link with an HTTP PUT, and pass its file_id in the files of the request:\n",
        );
        for name in *refs {
            text.push_str(&format!("- pm/refs/{name}\n"));
        }
        text.push('\n');
    }
    if *studio {
        text.push_str(
            "Before asking Lovable, save fresh pictures of the existing units, buildings and map from Roblox Studio into pm/refs/auto/ and attach them too. Only look; change nothing in Studio. If screen_capture gives no file, a Windows screenshot of the Studio window alone will do. If neither works, or Studio is closed, say so and go on without them.\n\n",
        );
    }
    text.push_str(&format!(
        "Which Lovable project: one dedicated project for art assets, shared by all of the owner's projects. Its id is in {project_file}. If that file is there, send the request to that project with send_message. If it is not, this is the first time: call create_project once, with project_name Art assets, the whole drawing request as initial_message, the reference files and wait true, in the owner's own workspace. That call is the request, so do not send it again with send_message. Write only the new project's id into that file. Do not publish or deploy anything.\n\nIn the request, ask Lovable for 3 to 5 clearly different pictures, generated as PNG image files (not SVG and not code, which have no download link) and kept in the project's files. Download them into {folder}/ using list_project_documents, then get_project_document, which gives a short-lived link. Take only the pictures made for this request. Write {folder}/OPTIONS.md: a heading line starting with # and the question, then one numbered line for each picture with its file name and one plain sentence. If a picture cannot be brought onto this PC, say so and give the link to the Lovable project; do not spend more to get round it.\n\nThen say what was created and roughly what it cost, and stop and wait for my pick."
    ));
    text
}

#[derive(Debug, Serialize, TS)]
pub struct GeneratePlan {
    pub ref_pictures: usize,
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

fn plan(home: &Path, project: Uuid, folder: &Path) -> GeneratePlan {
    GeneratePlan {
        ref_pictures: if use_refs(home, project) {
            pictures(&refs_dir(folder)).len()
        } else {
            0
        },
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
    let found = plan(&app_home()?, project_id, &folder);
    Ok(ResponseJson(ApiResponse::success(found)))
}

#[derive(Debug, Deserialize, TS)]
pub struct GenerateImage {
    pub description: String,
}

/// The Generate button.
pub async fn generate_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
    Json(payload): Json<GenerateImage>,
) -> Result<ResponseJson<ApiResponse<()>>, ApiError> {
    let description = payload.description.trim();
    if description.is_empty() {
        return Err(bad("Describe what you want first."));
    }
    if description.chars().count() > MAX_DESCRIPTION {
        return Err(bad("That description is too long."));
    }
    let project = project_with_folder(&deployment, project_id).await?;
    let folder = PathBuf::from(&project.folder_path);
    // Checked before anything is saved; `start` checks again under its lock.
    if pm_reply::is_busy(&folder) {
        return Err(bad(pm_reply::BUSY_FOR_ART));
    }
    let now = Local::now();
    let today = now.format("%Y-%m-%d").to_string();
    let failed = |e: std::io::Error| bad(format!("Could not prepare the request: {e}"));
    scaffold_project(&folder, &project.name, &today).map_err(failed)?;

    let home = app_home()?;
    let found = plan(&home, project_id, &folder);
    let refs = if use_refs(&home, project_id) {
        pictures(&refs_dir(&folder))
    } else {
        Vec::new()
    };
    let spec = fs::read_to_string(folder.join("pm").join("SPEC.md")).unwrap_or_default();
    let body = brief(&Brief {
        description,
        folder: &format!("pm/options/{}", set_folder(&today, description)),
        spec: &spec,
        refs: &refs,
        // Screenshots are references too, so they follow the same setting.
        studio: found.studio && use_refs(&home, project_id),
        project_file: &project_file(&home).to_string_lossy(),
    });
    let art = match stand_in(&home) {
        Some(file) => Art::StandIn(file),
        None => Art::Lovable,
    };
    let entry = save_entry(&folder, &body, now).map_err(failed)?;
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
    fn reference_pictures_are_off_until_switched_on() {
        let home = tempfile::tempdir().unwrap();
        let project = Uuid::new_v4();
        assert!(!use_refs(home.path(), project));
        set_use_refs(home.path(), project, true).unwrap();
        assert!(use_refs(home.path(), project));
    }

    #[test]
    fn only_pictures_get_in_and_names_never_clash() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(
            new_ref_name(dir.path(), "My Hero.JPEG").unwrap(),
            "My-Hero.jpg"
        );
        fs::write(dir.path().join("a.png"), "x").unwrap();
        assert_eq!(new_ref_name(dir.path(), "a.png").unwrap(), "a-2.png");
        assert_eq!(new_ref_name(dir.path(), "../b.png").unwrap(), "---b.png");
        assert!(new_ref_name(dir.path(), "song.mp3").is_none());
        assert!(new_ref_name(dir.path(), "run.exe").is_none());
        fs::write(dir.path().join("note.txt"), "x").unwrap();
        assert_eq!(pictures(dir.path()), ["a.png"]);
    }

    #[test]
    fn the_brief_holds_the_goal_style_and_pictures() {
        let spec = "# X\n## Goal\nA castle game.\n## Art style\nChunky and bright.\n### Colours\nTeal.\n## Other\nNo.\n";
        let refs = vec!["knight.png".to_string()];
        let text = brief(&Brief {
            description: "a stone\ntower",
            folder: "pm/options/2026-01-31-a-stone-tower",
            spec,
            refs: &refs,
            studio: true,
            project_file: "art.txt",
        });
        assert!(text.starts_with("Generate image: a stone tower\n"));
        for part in [
            "A castle game.",
            "Chunky and bright.",
            "Teal.",
            "pm/refs/knight.png",
            "pm/refs/auto/",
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
