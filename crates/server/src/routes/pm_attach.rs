//! Files added to a message. They are saved inside the project's inbox, so
//! Git ignores them, and the message names them for Claude to read.

use std::{fs, path::Path};

use axum::{
    body::Bytes,
    extract::{Path as AxumPath, Query, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Json as ResponseJson, Response},
};
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use utils::response::ApiResponse;
use uuid::Uuid;

use super::{
    pm::{ensure_gitignore, project_with_folder},
    pm_options::ranged,
};
use crate::{DeploymentImpl, error::ApiError};

/// Largest file taken, in bytes.
pub const MAX_FILE_BYTES: usize = 25 * 1024 * 1024;
/// Programs and scripts that run when opened. Every other kind is taken.
const REFUSED: [&str; 12] = [
    "exe", "msi", "bat", "cmd", "com", "scr", "ps1", "vbs", "jar", "dll", "lnk", "reg",
];
/// Kinds the page may show or play, with their content types. Anything else is
/// only ever downloaded, so a saved web page or SVG cannot run in the app.
const SHOWN: [(&str, &str); 11] = [
    ("png", "image/png"),
    ("jpg", "image/jpeg"),
    ("jpeg", "image/jpeg"),
    ("gif", "image/gif"),
    ("webp", "image/webp"),
    ("pdf", "application/pdf"),
    ("mp3", "audio/mpeg"),
    ("wav", "audio/wav"),
    ("m4a", "audio/mp4"),
    ("ogg", "audio/ogg"),
    ("mp4", "video/mp4"),
];
/// Longest part of the original name that is kept.
const MAX_NAME_CHARS: usize = 60;

#[derive(Debug, Deserialize)]
pub struct AttachOptions {
    /// The file's own name, for its ending and to recognise it later.
    pub name: String,
}

#[derive(Debug, Serialize)]
pub struct Attached {
    /// Where it was saved, from the project's folder.
    pub path: String,
}

pub async fn attach(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
    Query(options): Query<AttachOptions>,
    body: Bytes,
) -> Result<ResponseJson<ApiResponse<Attached>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let path = save(
        Path::new(&project.folder_path),
        &options.name,
        &body,
        Local::now(),
    )?;
    Ok(ResponseJson(ApiResponse::success(Attached { path })))
}

/// Sends one added file back, for the page to show.
pub async fn file(
    State(deployment): State<DeploymentImpl>,
    AxumPath((project_id, name)): AxumPath<(Uuid, String)>,
    request: HeaderMap,
) -> Result<Response, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let files = Path::new(&project.folder_path).join("pm/inbox/files");
    // Saved names never start with a dot or hold a slash.
    if name.starts_with('.') || name.contains(['/', '\\', ':']) {
        return Ok(StatusCode::NOT_FOUND.into_response());
    }
    let Ok(bytes) = fs::read(files.join(&name)) else {
        return Ok(StatusCode::NOT_FOUND.into_response());
    };
    let kind = content_type(&name);
    let headers = [
        (
            header::CONTENT_TYPE,
            kind.unwrap_or("application/octet-stream"),
        ),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        (
            header::CONTENT_DISPOSITION,
            if kind.is_some() {
                "inline"
            } else {
                "attachment"
            },
        ),
    ];
    Ok((headers, ranged(&request, bytes)).into_response())
}

fn content_type(name: &str) -> Option<&'static str> {
    let ending = name.rsplit_once('.')?.1.to_ascii_lowercase();
    SHOWN
        .iter()
        .find(|(known, _)| *known == ending)
        .map(|(_, kind)| *kind)
}

/// A name that is safe as a file name, or `None` for a kind that is refused.
/// Only letters, digits, `-` and `_` are kept, so it cannot leave the folder.
fn safe_name(name: &str) -> Option<String> {
    let (stem, ending) = name.rsplit_once('.').unwrap_or((name, "bin"));
    let ending = ending.to_ascii_lowercase();
    if REFUSED.contains(&ending.as_str())
        || ending.is_empty()
        || !ending.chars().all(|c| c.is_ascii_alphanumeric())
    {
        return None;
    }
    let stem: String = stem
        .chars()
        .map(|c| match c {
            c if c.is_ascii_alphanumeric() || c == '-' || c == '_' => c,
            _ => '-',
        })
        .take(MAX_NAME_CHARS)
        .collect();
    Some(format!("{stem}.{ending}"))
}

fn save(folder: &Path, name: &str, bytes: &[u8], now: DateTime<Local>) -> Result<String, ApiError> {
    let name = safe_name(name)
        .ok_or_else(|| ApiError::BadRequest("Programs and scripts cannot be added.".into()))?;
    if bytes.is_empty() {
        return Err(ApiError::BadRequest("That file is empty.".into()));
    }
    let io_error =
        |e: std::io::Error| ApiError::BadRequest(format!("Could not save the file: {e}"));
    let pm_dir = folder.join("pm");
    let files = pm_dir.join("inbox").join("files");
    fs::create_dir_all(&files).map_err(io_error)?;
    ensure_gitignore(&pm_dir).map_err(io_error)?;

    let stamp = now.format("%Y-%m-%d_%H-%M-%S");
    let mut n = 1;
    let file_name = loop {
        let candidate = format!("{stamp}_{n}_{name}");
        if !files.join(&candidate).exists() {
            break candidate;
        }
        n += 1;
    };
    fs::write(files.join(&file_name), bytes).map_err(io_error)?;
    Ok(format!("pm/inbox/files/{file_name}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_stay_inside_the_folder_and_only_known_kinds_are_taken() {
        assert_eq!(safe_name("My photo.JPG").as_deref(), Some("My-photo.jpg"));
        assert_eq!(
            safe_name("../../evil.pdf").as_deref(),
            Some("------evil.pdf")
        );
        assert_eq!(safe_name("run.EXE"), None);
        assert_eq!(safe_name("noending").as_deref(), Some("noending.bin"));
        assert_eq!(safe_name("song.mp3").as_deref(), Some("song.mp3"));
        // Only pictures, sound and PDFs are shown; a web page is downloaded.
        assert_eq!(content_type("a.PNG"), Some("image/png"));
        assert_eq!(content_type("a.svg"), None);
        assert_eq!(content_type("a.html"), None);
    }

    #[test]
    fn saves_in_the_ignored_inbox_without_overwriting() {
        let dir = tempfile::tempdir().unwrap();
        let now = Local::now();
        let first = save(dir.path(), "a.png", b"one", now).unwrap();
        let second = save(dir.path(), "a.png", b"two", now).unwrap();
        assert_ne!(first, second);
        assert_eq!(fs::read(dir.path().join(&first)).unwrap(), b"one");
        assert!(first.starts_with("pm/inbox/files/"));
        let ignored = fs::read_to_string(dir.path().join("pm/.gitignore")).unwrap();
        assert!(ignored.contains("inbox/"));
        assert!(save(dir.path(), "a.png", b"", now).is_err());
    }
}
