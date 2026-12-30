//! Messages added to a send that is already running, as Claude.ai does it. They
//! wait in the send's `add` folder: `.now` is handed to Claude between two of
//! its steps, `.later` starts as its own send once this one has finished.

use std::{
    fs,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use ts_rs::TS;

const HOOK: &str = include_str!("pm_add_hook.js");

/// What has happened to a message added to a send.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum AddState {
    /// Claude will see it after its current step.
    Waiting,
    /// It starts when the running work finishes.
    Later,
    /// Claude has it.
    Read,
    /// The work ended before it was read.
    Dropped,
}

#[derive(Debug, Clone, Serialize, TS)]
pub struct Added {
    /// The message whose send it was added to.
    pub to: String,
    pub state: AddState,
}

/// How a `.later` message is to be sent.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Later {
    pub plan: bool,
    pub minutes: u32,
    pub art: bool,
    /// False when the message already says how to use Lovable.
    pub note: bool,
}

fn queue(job_dir: &Path) -> PathBuf {
    job_dir.join("add")
}

/// Leaves a message for Claude to read while it works.
pub fn now(job_dir: &Path, message: &str, text: &str) -> std::io::Result<()> {
    let dir = queue(job_dir);
    fs::create_dir_all(&dir)?;
    // Written aside, so the hook never reads half a message.
    let part = dir.join(format!("{message}.part"));
    fs::write(&part, text)?;
    fs::rename(part, dir.join(format!("{message}.now")))
}

/// Records a message Claude was started with, so it shows as read.
pub fn told(job_dir: &Path, message: &str, text: &str) -> std::io::Result<()> {
    let dir = queue(job_dir);
    fs::create_dir_all(&dir)?;
    fs::write(dir.join(format!("{message}.read")), text)
}

/// Leaves a message to be sent once the running work has finished.
pub fn later(job_dir: &Path, message: &str, how: &Later) -> std::io::Result<()> {
    let dir = queue(job_dir);
    fs::create_dir_all(&dir)?;
    fs::write(
        dir.join(format!("{message}.later")),
        serde_json::to_string(how)?,
    )
}

/// The messages left with a send, oldest first, as (message, file ending).
pub fn entries(job_dir: &Path) -> Vec<(String, String)> {
    let mut found: Vec<(String, String)> = fs::read_dir(queue(job_dir))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().to_string();
            let (message, ending) = name.rsplit_once('.')?;
            Some((message.to_string(), ending.to_string()))
        })
        .collect();
    found.sort();
    found
}

/// Where a message stands, given whether its send is still running.
pub fn state(ending: &str, running: bool) -> Option<AddState> {
    match ending {
        "read" => Some(AddState::Read),
        "now" if running => Some(AddState::Waiting),
        "later" if running => Some(AddState::Later),
        "now" | "later" | "failed" => Some(AddState::Dropped),
        _ => None,
    }
}

/// Takes a message that was never read out of a finished send's queue, and says
/// how it was to be sent. A `.now` one is sent the way the finished send was.
pub fn take(job_dir: &Path, message: &str, ending: &str, like: &Later) -> Later {
    let file = queue(job_dir).join(format!("{message}.{ending}"));
    let how = fs::read_to_string(&file)
        .ok()
        .filter(|_| ending == "later")
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_else(|| like.clone());
    let _ = fs::rename(&file, file.with_extension("sent"));
    how
}

/// Marks a message that could not be sent after all.
pub fn failed(job_dir: &Path, message: &str) {
    let file = queue(job_dir).join(format!("{message}.sent"));
    let _ = fs::rename(&file, file.with_extension("failed"));
}

/// Carries a waiting message over to another send.
pub fn carry(from: &Path, to: &Path, message: &str, ending: &str) {
    let name = format!("{message}.{ending}");
    let target = queue(to);
    if fs::create_dir_all(&target).is_ok() {
        let _ = fs::rename(queue(from).join(&name), target.join(&name));
    }
}

/// Makes a send able to take added messages, by giving it the hook. A settings
/// file the send already has (the project's rules) is added to, not replaced.
pub fn give_hook(job_dir: &Path, node: &Path, args: &mut Vec<String>) -> std::io::Result<()> {
    let slashed = |path: &Path| path.to_string_lossy().replace('\\', "/");
    fs::create_dir_all(queue(job_dir))?;
    let script = job_dir.join("add-hook.js");
    fs::write(&script, HOOK)?;
    let command = format!(
        "\"{}\" \"{}\" \"{}\"",
        slashed(node),
        slashed(&script),
        slashed(&queue(job_dir))
    );
    let hook = json!([ { "hooks": [ { "type": "command", "command": command, "timeout": 30 } ] } ]);

    let existing = args
        .iter()
        .position(|arg| arg == "--settings")
        .and_then(|at| args.get(at + 1))
        .map(PathBuf::from);
    let file = existing
        .clone()
        .unwrap_or_else(|| job_dir.join("add-settings.json"));
    let mut settings: Value = match &existing {
        Some(file) => serde_json::from_str(&fs::read_to_string(file)?)?,
        None => json!({}),
    };
    settings["hooks"]["PostToolUse"] = hook.clone();
    settings["hooks"]["Stop"] = hook;
    fs::write(&file, settings.to_string())?;
    if existing.is_none() {
        args.push("--settings".to_string());
        args.push(file.to_string_lossy().to_string());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::{
        io::Write,
        process::{Command, Stdio},
    };

    use super::*;

    fn run_hook(dir: &Path, call: Value) -> String {
        let mut child = Command::new("node")
            .arg(dir.join("add-hook.js"))
            .arg(queue(dir))
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        child
            .stdin
            .take()
            .unwrap()
            .write_all(call.to_string().as_bytes())
            .unwrap();
        String::from_utf8(child.wait_with_output().unwrap().stdout).unwrap()
    }

    #[test]
    fn a_message_is_handed_over_once_and_not_to_helpers() {
        let dir = tempfile::tempdir().unwrap();
        let dir = dir.path();
        let mut args = Vec::new();
        give_hook(dir, Path::new("node"), &mut args).unwrap();
        now(dir, "a.md", "use a louder drum").unwrap();
        assert_eq!(entries(dir), [("a.md".into(), "now".into())]);

        let helper = json!({ "hook_event_name": "PostToolUse", "agent_id": "x" });
        assert_eq!(run_hook(dir, helper), "");
        let out = run_hook(dir, json!({ "hook_event_name": "PostToolUse" }));
        assert!(out.contains("additionalContext") && out.contains("louder drum"));
        assert_eq!(run_hook(dir, json!({ "hook_event_name": "Stop" })), "");
        assert_eq!(entries(dir), [("a.md".into(), "read".into())]);

        now(dir, "b.md", "and a horn").unwrap();
        let out = run_hook(dir, json!({ "hook_event_name": "Stop" }));
        assert!(out.contains("\"decision\":\"block\"") && out.contains("horn"));
    }

    #[test]
    fn the_rules_hook_is_kept() {
        let dir = tempfile::tempdir().unwrap();
        let settings = dir.path().join("rules.json");
        fs::write(&settings, r#"{"hooks":{"PreToolUse":[1]}}"#).unwrap();
        let mut args = vec!["--settings".into(), settings.to_string_lossy().to_string()];
        give_hook(dir.path(), Path::new("node"), &mut args).unwrap();
        assert_eq!(args.len(), 2);
        let text = fs::read_to_string(settings).unwrap();
        for name in ["PreToolUse", "PostToolUse", "Stop"] {
            assert!(text.contains(name), "{name}");
        }
    }

    #[test]
    fn unread_messages_are_sent_on_or_shown_as_dropped() {
        let dir = tempfile::tempdir().unwrap();
        let dir = dir.path();
        let like = Later {
            plan: false,
            minutes: 30,
            art: false,
            note: true,
        };
        let how = Later {
            plan: true,
            minutes: 10,
            art: true,
            note: false,
        };
        later(dir, "a.md", &how).unwrap();
        assert_eq!(state("later", true), Some(AddState::Later));
        assert_eq!(state("later", false), Some(AddState::Dropped));
        assert_eq!(take(dir, "a.md", "later", &like), how);
        assert_eq!(state(&entries(dir)[0].1, false), None);
        failed(dir, "a.md");
        assert_eq!(state(&entries(dir)[0].1, false), Some(AddState::Dropped));
        now(dir, "b.md", "x").unwrap();
        assert_eq!(take(dir, "b.md", "now", &like), like);
    }
}
