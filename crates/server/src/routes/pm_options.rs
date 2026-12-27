//! Choices with pictures and sounds. Each set is a folder under the project's
//! pm/options/, with an OPTIONS.md that lists the choices in order. Picking one
//! keeps its files and moves the others' to pm/options/_discarded/.

use std::{
    fs,
    path::{Path, PathBuf},
};

use axum::{
    Json,
    extract::{Path as AxumPath, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Json as ResponseJson, Response},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use ts_rs::TS;
use utils::response::ApiResponse;
use uuid::Uuid;

use super::pm::project_with_folder;
use crate::{DeploymentImpl, error::ApiError};

/// The file kinds a choice can show or play, with their content types.
const MEDIA: [(&str, &str); 9] = [
    ("png", "image/png"),
    ("jpg", "image/jpeg"),
    ("webp", "image/webp"),
    ("gif", "image/gif"),
    ("svg", "image/svg+xml"),
    ("wav", "audio/wav"),
    ("mp3", "audio/mpeg"),
    ("ogg", "audio/ogg"),
    ("m4a", "audio/mp4"),
];
const LIST: &str = "OPTIONS.md";
/// Written into a set once it has been answered, so it is not asked again.
const PICKED: &str = "PICKED.txt";
const DISCARDED: &str = "_discarded";

#[derive(Debug, PartialEq, Eq, Serialize, TS)]
pub struct MediaOption {
    pub number: u32,
    pub description: String,
    /// A file in the set's folder. `None` for a choice with nothing to show.
    pub file: Option<String>,
}

#[derive(Debug, Serialize, TS)]
pub struct OptionSet {
    pub folder: String,
    pub title: String,
    pub options: Vec<MediaOption>,
    /// When the set was made, to show it under the answer that made it.
    pub made: String,
    /// The option picked, once it has been answered.
    pub picked: Option<u32>,
}

/// The content type of a file a choice may hold, or `None`.
pub fn media_type(name: &str) -> Option<&'static str> {
    let ending = name.rsplit_once('.')?.1.to_ascii_lowercase();
    MEDIA
        .iter()
        .find(|(known, _)| *known == ending)
        .map(|(_, kind)| *kind)
}

/// True for a plain file or folder name that cannot lead anywhere else.
pub fn plain_name(name: &str) -> bool {
    !name.is_empty() && !name.starts_with('.') && !name.contains(['/', '\\', ':', '\0'])
}

/// `dir/name` as a real path, only when it is a file that truly lies in `dir`.
pub fn file_inside(dir: &Path, name: &str) -> Option<PathBuf> {
    if !plain_name(name) {
        return None;
    }
    let dir = dir.canonicalize().ok()?;
    let file = dir.join(name).canonicalize().ok()?;
    (file.parent() == Some(dir.as_path()) && file.is_file()).then_some(file)
}

/// The part of a file a `Range` header asks for, as first and last byte.
fn wanted(asked: &str, len: usize) -> Option<(usize, usize)> {
    let (from, to) = asked.strip_prefix("bytes=")?.split_once('-')?;
    let last = len.checked_sub(1)?;
    let (from, to) = match (from.parse::<usize>(), to.parse::<usize>()) {
        (Ok(from), Ok(to)) => (from, to.min(last)),
        (Ok(from), Err(_)) if to.is_empty() => (from, last),
        // `-500` means the last 500 bytes.
        (Err(_), Ok(count)) if from.is_empty() && count > 0 => (len.saturating_sub(count), last),
        _ => return None,
    };
    (from <= to).then_some((from, to))
}

/// Sends a file, or the part of it asked for. A player needs parts to find how
/// long a sound is without playing it through.
pub fn ranged(request: &HeaderMap, mut bytes: Vec<u8>) -> Response {
    let len = bytes.len();
    let asked = request
        .get(header::RANGE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| wanted(value, len));
    let parts = [(header::ACCEPT_RANGES, "bytes")];
    let Some((from, to)) = asked else {
        return (parts, bytes).into_response();
    };
    bytes.truncate(to + 1);
    let part = bytes.split_off(from);
    let range = [(header::CONTENT_RANGE, format!("bytes {from}-{to}/{len}"))];
    (StatusCode::PARTIAL_CONTENT, parts, range, part).into_response()
}

/// Sends a picture or sound, locked down so that it can only be shown.
pub fn media_response(file: &Path, request: &HeaderMap) -> Response {
    let name = file.file_name().unwrap_or_default().to_string_lossy();
    let (Some(kind), Ok(bytes)) = (media_type(&name), fs::read(file)) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let headers = [
        (header::CONTENT_TYPE, kind),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        // An SVG opened by itself must not run anything.
        (
            header::CONTENT_SECURITY_POLICY,
            "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        ),
    ];
    (headers, ranged(request, bytes)).into_response()
}

fn options_dir(folder: &Path) -> PathBuf {
    folder.join("pm").join("options")
}

/// The media file named in one line of OPTIONS.md, and the words around it.
fn read_line(rest: &str) -> (Option<String>, String) {
    let edge = |c: char| c.is_whitespace() || "`*()[]<>\"',:;|—–".contains(c);
    let mut file = None;
    let mut words = Vec::new();
    for word in rest.split_whitespace() {
        let name = word.trim_matches(edge).trim_end_matches('.');
        if file.is_none() && media_type(name).is_some() && plain_name(name) {
            file = Some(name.to_string());
        } else {
            words.push(word);
        }
    }
    let text = words.join(" ");
    let text = text.trim_matches(|c: char| c.is_whitespace() || "-—–|:".contains(c));
    (file, text.to_string())
}

/// The title and the numbered choices of an OPTIONS.md.
fn parse_list(markdown: &str) -> (Option<String>, Vec<MediaOption>) {
    let mut title = None;
    let mut options: Vec<MediaOption> = Vec::new();
    for line in markdown.lines() {
        let line = line.trim();
        if let Some(heading) = line.strip_prefix("# ") {
            title.get_or_insert_with(|| heading.trim().to_string());
            continue;
        }
        let digits: String = line.chars().take_while(char::is_ascii_digit).collect();
        let Some(rest) = line[digits.len()..].strip_prefix(['.', ')']) else {
            continue;
        };
        let Ok(number) = digits.parse::<u32>() else {
            continue;
        };
        let (file, description) = read_line(rest);
        options.push(MediaOption {
            number,
            description,
            file,
        });
    }
    (title, options)
}

/// One set, or `None` when the folder holds no choices.
fn read_set(dir: &Path, folder: String) -> Option<OptionSet> {
    let (title, mut options) = parse_list(&fs::read_to_string(dir.join(LIST)).unwrap_or_default());
    if options.is_empty() {
        // Without a list, the media files are the choices, by name.
        let mut files: Vec<String> = fs::read_dir(dir)
            .ok()?
            .flatten()
            .map(|entry| entry.file_name().to_string_lossy().to_string())
            .filter(|name| media_type(name).is_some())
            .collect();
        files.sort();
        options = files
            .into_iter()
            .zip(1..)
            .map(|(file, number)| MediaOption {
                number,
                description: file.clone(),
                file: Some(file),
            })
            .collect();
    }
    for option in &mut options {
        if option.file.as_ref().is_some_and(|f| !dir.join(f).is_file()) {
            option.file = None;
        }
    }
    let list = dir.join(LIST);
    let made = fs::metadata(if list.is_file() { &list } else { dir })
        .and_then(|info| info.created().or_else(|_| info.modified()))
        .map(|time| DateTime::<Utc>::from(time).to_rfc3339())
        .unwrap_or_default();
    let picked = fs::read_to_string(dir.join(PICKED))
        .ok()
        .and_then(|text| text.trim().parse().ok());
    (!options.is_empty()).then(|| OptionSet {
        made,
        picked,
        title: title.unwrap_or_else(|| folder.clone()),
        folder,
        options,
    })
}

/// Every set of choices, answered or not, newest name first.
pub fn all_sets(folder: &Path) -> Vec<OptionSet> {
    let Ok(entries) = fs::read_dir(options_dir(folder)) else {
        return Vec::new();
    };
    let mut names: Vec<String> = entries
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .map(|entry| entry.file_name().to_string_lossy().to_string())
        .filter(|name| plain_name(name) && !name.starts_with('_'))
        .collect();
    names.sort();
    names.reverse();
    names
        .into_iter()
        .filter_map(|name| read_set(&options_dir(folder).join(&name), name))
        .collect()
}

/// Records the pick and moves the other choices' files out of the way. Nothing
/// is deleted. Returns the names moved.
pub fn pick(folder: &Path, set: &str, number: u32) -> Result<Vec<String>, ApiError> {
    let bad = |text: &str| ApiError::BadRequest(text.to_string());
    if !plain_name(set) || set.starts_with('_') {
        return Err(bad("That is not a set of choices."));
    }
    let dir = options_dir(folder).join(set);
    let found = read_set(&dir, set.to_string()).ok_or_else(|| bad("That set has gone."))?;
    let chosen = found
        .options
        .iter()
        .find(|option| option.number == number)
        .ok_or_else(|| bad("There is no choice with that number."))?;
    let io = |e: std::io::Error| ApiError::BadRequest(format!("Could not tidy the choices: {e}"));
    fs::write(dir.join(PICKED), format!("{number}\n")).map_err(io)?;

    let away = options_dir(folder).join(DISCARDED).join(set);
    let mut moved = Vec::new();
    for option in &found.options {
        let Some(file) = &option.file else { continue };
        if Some(file) == chosen.file.as_ref() || !dir.join(file).is_file() {
            continue;
        }
        fs::create_dir_all(&away).map_err(io)?;
        let mut to = away.join(file);
        let mut n = 2;
        while to.exists() {
            to = away.join(format!("{n}-{file}"));
            n += 1;
        }
        fs::rename(dir.join(file), to).map_err(io)?;
        moved.push(file.clone());
    }
    Ok(moved)
}

pub async fn list_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<Vec<OptionSet>>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let sets = all_sets(Path::new(&project.folder_path));
    Ok(ResponseJson(ApiResponse::success(sets)))
}

pub async fn file_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath((project_id, set, name)): AxumPath<(Uuid, String, String)>,
    request: HeaderMap,
) -> Result<Response, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let options = options_dir(Path::new(&project.folder_path));
    // Both levels are checked, so a link cannot lead out of pm/options.
    let found = plain_name(&set)
        .then(|| {
            let root = options.canonicalize().ok()?;
            let dir = options.join(&set).canonicalize().ok()?;
            (dir.parent() == Some(root.as_path())).then(|| file_inside(&dir, &name))?
        })
        .flatten();
    Ok(match found {
        Some(file) => media_response(&file, &request),
        None => StatusCode::NOT_FOUND.into_response(),
    })
}

#[derive(Debug, Deserialize, TS)]
pub struct PickOption {
    pub number: u32,
}

pub async fn pick_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath((project_id, set)): AxumPath<(Uuid, String)>,
    Json(payload): Json<PickOption>,
) -> Result<ResponseJson<ApiResponse<Vec<String>>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let moved = pick(Path::new(&project.folder_path), &set, payload.number)?;
    Ok(ResponseJson(ApiResponse::success(moved)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn put(folder: &Path, name: &str, text: &str) {
        let path = options_dir(folder).join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    #[test]
    fn reads_the_choices_in_the_listed_order() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        put(
            root,
            "2026-12-25-hit/OPTIONS.md",
            "# Sword hit\n\n1. b.ogg - A dull thud.\n2) `a.wav` — Bright clang\n3. (no file) asset 123, 0.4 s, by Roblox\nSome note.\n",
        );
        put(root, "2026-12-25-hit/a.wav", "a");
        put(root, "2026-12-25-hit/b.ogg", "b");
        put(root, "2026-12-24-pics/two.png", "2");
        put(root, "2026-12-24-pics/one.svg", "1");
        put(root, "2026-12-24-pics/notes.exe", "x");
        put(root, "_discarded/old/x.png", "x");

        let sets = all_sets(root);
        assert_eq!(sets.len(), 2);
        assert_eq!(sets[0].title, "Sword hit");
        let got: Vec<(u32, Option<&str>, &str)> = sets[0]
            .options
            .iter()
            .map(|o| (o.number, o.file.as_deref(), o.description.as_str()))
            .collect();
        assert_eq!(
            got,
            vec![
                (1, Some("b.ogg"), "A dull thud."),
                (2, Some("a.wav"), "Bright clang"),
                (3, None, "(no file) asset 123, 0.4 s, by Roblox"),
            ]
        );
        let pictures: Vec<_> = sets[1]
            .options
            .iter()
            .filter_map(|o| o.file.clone())
            .collect();
        assert_eq!(pictures, ["one.svg", "two.png"]);
    }

    #[test]
    fn picking_moves_the_others_and_deletes_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for name in ["a.png", "b.png", "c.png"] {
            put(root, &format!("set/{name}"), name);
        }
        assert!(pick(root, "set", 9).is_err());
        assert!(pick(root, "..", 1).is_err());
        assert_eq!(pick(root, "set", 2).unwrap(), ["a.png", "c.png"]);
        assert!(options_dir(root).join("set/b.png").is_file());
        assert_eq!(
            fs::read_to_string(options_dir(root).join("_discarded/set/a.png")).unwrap(),
            "a.png"
        );
        assert_eq!(all_sets(root)[0].picked, Some(2));
    }

    #[test]
    fn parts_of_a_file_can_be_asked_for() {
        assert_eq!(wanted("bytes=0-99", 10), Some((0, 9)));
        assert_eq!(wanted("bytes=4-", 10), Some((4, 9)));
        assert_eq!(wanted("bytes=-3", 10), Some((7, 9)));
        for bad in [
            "bytes=10-",
            "bytes=5-2",
            "bytes=a-b",
            "items=0-1",
            "bytes=-",
        ] {
            assert_eq!(wanted(bad, 10), None, "{bad}");
        }
    }

    #[test]
    fn only_media_inside_the_set_is_served() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        put(root, "set/a.png", "a");
        put(root, "secret.png", "s");
        let set = options_dir(root).join("set");
        assert!(file_inside(&set, "a.png").is_some());
        for bad in [
            "../secret.png",
            "..\\secret.png",
            "C:x.png",
            ".hidden.png",
            "",
        ] {
            assert!(file_inside(&set, bad).is_none(), "{bad}");
        }
        assert_eq!(media_type("x.PNG"), Some("image/png"));
        assert_eq!(media_type("x.html"), None);
        assert_eq!(media_type("x.mp4"), None);
    }
}
