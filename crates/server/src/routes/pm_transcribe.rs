//! Turns a recording from the mic button into text, using whisper.cpp on this
//! PC. The sound is only on disk while whisper reads it: the file is deleted
//! when the request ends, whether it worked or not.

use std::{
    io::Write,
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};

use axum::{body::Bytes, response::Json as ResponseJson};
use serde::Serialize;
use tokio::{process::Command, sync::Mutex};
use ts_rs::TS;
use utils::{command_ext::NoWindowExt, response::ApiResponse};

use crate::error::ApiError;

/// Largest recording accepted: a bit over 10 minutes of 16 kHz mono WAV.
pub const MAX_AUDIO_BYTES: usize = 25 * 1024 * 1024;
/// Longest whisper may take before it is stopped.
const TIME_LIMIT: Duration = Duration::from_secs(10 * 60);
/// Start of the temporary file's name, so left-overs can be found.
const FILE_PREFIX: &str = "pm-voice-";
/// One transcription at a time: the model fills much of the graphics memory.
static BUSY: Mutex<()> = Mutex::const_new(());

#[derive(Debug, Serialize, TS)]
pub struct Transcript {
    pub text: String,
}

pub async fn transcribe(audio: Bytes) -> Result<ResponseJson<ApiResponse<Transcript>>, ApiError> {
    if !is_wav(&audio) {
        return Err(ApiError::BadRequest("That is not a WAV recording.".into()));
    }
    let (program, model) = installed(&utils::assets::asset_dir().join("whisper"))?;

    let _turn = BUSY.lock().await;
    remove_leftovers(&std::env::temp_dir());
    let file = save_temporary(&audio)
        .map_err(|e| ApiError::BadRequest(format!("Could not read the recording: {e}")))?;
    // `file` deletes itself when it goes out of scope, on success or failure.
    let text = run_whisper(&program, &model, file.as_ref()).await?;
    Ok(ResponseJson(ApiResponse::success(Transcript { text })))
}

fn is_wav(audio: &[u8]) -> bool {
    audio.len() > 44 && &audio[0..4] == b"RIFF" && &audio[8..12] == b"WAVE"
}

/// The whisper program and model, or a message saying how to get them.
fn installed(folder: &Path) -> Result<(PathBuf, PathBuf), ApiError> {
    let name = if cfg!(windows) {
        "whisper-cli.exe"
    } else {
        "whisper-cli"
    };
    let program = folder.join("bin").join(name);
    let model = std::fs::read_dir(folder.join("models"))
        .ok()
        .and_then(|entries| {
            entries
                .flatten()
                .map(|entry| entry.path())
                .find(|path| path.extension().is_some_and(|ext| ext == "bin"))
        });
    match model {
        Some(model) if program.is_file() => Ok((program, model)),
        _ => Err(ApiError::BadRequest(
            "The speech tool is not installed. Run scripts/setup-whisper.ps1 once.".into(),
        )),
    }
}

fn save_temporary(audio: &[u8]) -> std::io::Result<tempfile::TempPath> {
    let mut file = tempfile::Builder::new()
        .prefix(FILE_PREFIX)
        .suffix(".wav")
        .tempfile()?;
    file.write_all(audio)?;
    file.flush()?;
    // Close it, so whisper can open it on Windows.
    Ok(file.into_temp_path())
}

/// Deletes recordings left behind if the server was closed mid-way. Only call
/// while holding `BUSY`, so no file in use is removed.
fn remove_leftovers(folder: &Path) {
    let Ok(entries) = std::fs::read_dir(folder) else {
        return;
    };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if name.starts_with(FILE_PREFIX)
            && name.ends_with(".wav")
            && let Err(error) = std::fs::remove_file(entry.path())
        {
            tracing::warn!("Could not delete an old recording: {error}");
        }
    }
}

async fn run_whisper(program: &Path, model: &Path, audio: &Path) -> Result<String, ApiError> {
    let mut command = Command::new(program);
    command
        .arg("--model")
        .arg(model)
        .arg("--file")
        .arg(audio)
        // Text only, on standard output; no files are written.
        .args(["--no-timestamps", "--no-prints", "--language", "auto"])
        // Do not feed earlier words back in: in long recordings that can make
        // whisper repeat one sentence over and over.
        .args(["--max-context", "0"])
        .stdin(Stdio::null())
        .kill_on_drop(true)
        .no_window();

    let output = tokio::time::timeout(TIME_LIMIT, command.output())
        .await
        .map_err(|_| ApiError::BadRequest("Turning speech into text took too long.".into()))?
        .map_err(|e| ApiError::BadRequest(format!("Could not start the speech tool: {e}")))?;

    if !output.status.success() {
        tracing::error!(
            "whisper failed ({}): {}",
            output.status,
            String::from_utf8_lossy(&output.stderr)
        );
        return Err(ApiError::BadRequest(
            "The speech tool failed. Try again.".into(),
        ));
    }
    Ok(clean(&String::from_utf8_lossy(&output.stdout)))
}

/// Joins whisper's lines into one piece of text and drops its notes about
/// silence, such as `[BLANK_AUDIO]`.
fn clean(raw: &str) -> String {
    raw.lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !(line.starts_with('[') && line.ends_with(']')))
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn joins_lines_and_drops_silence_notes() {
        assert_eq!(
            clean("\n Hello there.\n [BLANK_AUDIO]\n Second line.\n"),
            "Hello there. Second line."
        );
        assert_eq!(clean("[BLANK_AUDIO]"), "");
    }

    #[test]
    fn the_temporary_recording_is_deleted() {
        let file = save_temporary(b"sound").unwrap();
        let path = file.to_path_buf();
        assert!(path.is_file());
        drop(file);
        assert!(!path.exists());
    }

    #[test]
    fn leftovers_are_removed_and_other_files_kept() {
        let dir = tempfile::tempdir().unwrap();
        let old = dir.path().join("pm-voice-abc.wav");
        let other = dir.path().join("music.wav");
        std::fs::write(&old, b"x").unwrap();
        std::fs::write(&other, b"x").unwrap();
        remove_leftovers(dir.path());
        assert!(!old.exists());
        assert!(other.exists());
    }
}
