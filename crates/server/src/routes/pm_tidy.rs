//! Two helpers for a project's pm/ folder: Tidy puts away the files single jobs
//! leave behind, and Handoff writes one file to paste into another chat.
//! Neither deletes anything, and neither reads pm/inbox.

use std::{
    fs,
    path::{Path, PathBuf},
};

use axum::{
    extract::{Path as AxumPath, Query, State},
    response::Json as ResponseJson,
};
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use ts_rs::TS;
use utils::response::ApiResponse;
use uuid::Uuid;

use super::{
    pm::project_with_folder,
    pm_reply::{self, JobState, JobView},
};
use crate::{DeploymentImpl, error::ApiError};

/// Files that stay at the top of pm/.
const PERMANENT: [&str; 6] = [
    "SPEC.MD",
    "STATUS.MD",
    "AGENTS.MD",
    "DECISIONS.MD",
    "HANDOFF.MD",
    ".GITIGNORE",
];
/// The starts of names that mark a file as one job's.
const JOB_STARTS: [&str; 4] = ["LONG-RUN", "REPORT", "BUILD", "PLAN"];
const HANDOFF: &str = "HANDOFF.md";
/// How many decisions and job summaries a handoff holds.
const DECISIONS: usize = 10;
const JOBS: usize = 3;
const JOB_LINES: usize = 15;

/// Words that mark a file as part of the checklist, which Tidy never moves.
const CHECKLIST: [&str; 3] = ["STATUS", "CHECKLIST", "TODO"];

/// True for a file a single job left at the top of pm/.
fn is_job_file(name: &str) -> bool {
    let upper = name.to_uppercase();
    if PERMANENT.contains(&upper.as_str()) || CHECKLIST.iter().any(|word| upper.contains(word)) {
        return false;
    }
    let stem = upper.rsplit_once('.').map_or(upper.as_str(), |(s, _)| s);
    JOB_STARTS.iter().any(|start| stem.starts_with(start)) || stem.ends_with("-PROGRESS")
}

/// A name in `dir` that is free: `name`, else `name-2`, `name-3`, ...
fn free_path(dir: &Path, name: &str) -> PathBuf {
    let (stem, ending) = match name.rsplit_once('.') {
        Some((stem, ending)) => (stem, format!(".{ending}")),
        None => (name, String::new()),
    };
    let mut path = dir.join(name);
    let mut n = 2;
    while path.exists() {
        path = dir.join(format!("{stem}-{n}{ending}"));
        n += 1;
    }
    path
}

/// Moves the job files at the top of pm/ into pm/archive/ and says where each
/// one went.
pub fn tidy(folder: &Path) -> std::io::Result<Vec<String>> {
    let pm = folder.join("pm");
    let mut names: Vec<String> = match fs::read_dir(&pm) {
        Ok(entries) => entries
            .flatten()
            .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
            .map(|entry| entry.file_name().to_string_lossy().to_string())
            .filter(|name| is_job_file(name))
            .collect(),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Vec::new(),
        Err(e) => return Err(e),
    };
    // A file the checklist or the spec points to is part of them.
    let plan = (read(pm.join("STATUS.md")) + &read(pm.join("SPEC.md"))).to_lowercase();
    names.retain(|name| !plan.contains(&name.to_lowercase()));
    names.sort();
    let archive = pm.join("archive");
    let mut moved = Vec::new();
    for name in names {
        fs::create_dir_all(&archive)?;
        let to = free_path(&archive, &name);
        fs::rename(pm.join(&name), &to)?;
        let new_name = to.file_name().unwrap_or_default().to_string_lossy();
        moved.push(format!("pm/{name} → pm/archive/{new_name}"));
    }
    Ok(moved)
}

fn read(path: PathBuf) -> String {
    fs::read_to_string(path)
        .unwrap_or_default()
        .replace("\r\n", "\n")
}

/// The text under a `## <title>` heading, up to the next one.
fn section(markdown: &str, title: &str) -> String {
    let mut inside = false;
    let mut found = Vec::new();
    for line in markdown.lines() {
        if let Some(heading) = line.strip_prefix("## ") {
            inside = heading.trim().eq_ignore_ascii_case(title);
        } else if inside {
            found.push(line);
        }
    }
    found.join("\n").trim().to_string()
}

/// The newest decision lines, oldest first, by the date each one carries.
fn latest_decisions(markdown: &str) -> Vec<String> {
    let mut lines: Vec<&str> = markdown
        .lines()
        .map(str::trim)
        .filter(|line| line.starts_with("- "))
        .collect();
    let date = |line: &str| {
        line.split(|c: char| !(c.is_ascii_digit() || c == '-'))
            .find(|part| part.len() == 10 && part.matches('-').count() == 2)
            .unwrap_or_default()
            .to_string()
    };
    // Stable, so lines without a date, or with the same one, keep their order.
    lines.sort_by_key(|line| date(line));
    let skip = lines.len().saturating_sub(DECISIONS);
    lines.into_iter().skip(skip).map(String::from).collect()
}

/// The first lines of the newest job folders' reports.
fn run_summaries(pm: &Path) -> Vec<String> {
    let mut folders: Vec<PathBuf> = fs::read_dir(pm.join("runs"))
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.is_dir())
        .collect();
    // The names start with the date, so this is newest first.
    folders.sort();
    folders.reverse();
    folders
        .into_iter()
        .filter_map(|folder| {
            let mut files: Vec<PathBuf> = fs::read_dir(&folder)
                .ok()?
                .flatten()
                .map(|entry| entry.path())
                .filter(|path| path.extension().is_some_and(|e| e == "md" || e == "txt"))
                .collect();
            files.sort_by_key(|path| {
                let name = path.to_string_lossy().to_uppercase();
                (!name.contains("REPORT"), name)
            });
            let text = read(files.first()?.clone());
            let start: Vec<&str> = text
                .lines()
                .filter(|line| !line.trim().is_empty())
                .take(JOB_LINES)
                .map(|line| line.trim_start_matches('#').trim_end())
                .collect();
            let name = folder.file_name()?.to_string_lossy().to_string();
            Some(format!("### {name}\n{}", start.join("\n")))
        })
        .take(JOBS)
        .collect()
}

/// The newest sends' short titles, for a project with no job reports.
fn send_summaries(jobs: &[JobView]) -> Vec<String> {
    jobs.iter()
        .filter(|job| job.state != JobState::Running)
        .filter_map(|job| {
            let title = job.label.as_ref()?;
            let day = job.started.get(..10).unwrap_or_default();
            let how = match job.state {
                JobState::Done => "finished",
                JobState::Failed => "failed",
                _ => "stopped",
            };
            Some(format!("- {day}: {title} ({how})"))
        })
        .take(JOBS)
        .collect()
}

/// Anything that points into the inbox stays out.
fn without_inbox(text: &str) -> String {
    text.lines()
        .filter(|line| !line.contains("pm/inbox/"))
        .collect::<Vec<_>>()
        .join("\n")
}

/// The handoff file's words.
fn handoff_text(folder: &Path, name: &str, now: DateTime<Local>) -> String {
    let pm = folder.join("pm");
    let spec = read(pm.join("SPEC.md"));
    let goal = section(&spec, "Goal");
    // The checklist's own headings sit one level under this file's.
    let status: Vec<String> = read(pm.join("STATUS.md"))
        .lines()
        .filter(|line| !line.starts_with("# "))
        .map(|line| {
            if line.starts_with('#') {
                format!("#{line}")
            } else {
                line.to_string()
            }
        })
        .collect();
    let mut from = read(pm.join("DECISIONS.md"));
    if !from.lines().any(|line| line.starts_with("- ")) {
        from = section(&spec, "Decisions");
    }
    let decisions = latest_decisions(&from);
    let mut jobs = run_summaries(&pm);
    if jobs.is_empty() {
        jobs = send_summaries(&pm_reply::list_jobs(folder));
    }
    let or = |text: String, none: &str| {
        if text.trim().is_empty() {
            none.to_string()
        } else {
            text.trim().to_string()
        }
    };
    without_inbox(&format!(
        "# {name}: handoff\n\nWritten {}. This sums up a project so another chat can help with it.\n\n\
         ## The goal\n{}\n\n## Checklist ([x] is done)\n{}\n\n## Latest decisions\n{}\n\n## Recent work\n{}\n",
        now.format("%Y-%m-%d"),
        or(goal, "Not written down yet."),
        or(status.join("\n"), "No checklist yet."),
        or(decisions.join("\n"), "None written down yet."),
        or(jobs.join("\n\n"), "Nothing recorded yet."),
    )) + "\n"
}

/// Writes pm/HANDOFF.md and returns its path. Git is told to leave it out.
pub fn write_handoff(folder: &Path, name: &str, now: DateTime<Local>) -> std::io::Result<PathBuf> {
    let pm = folder.join("pm");
    fs::create_dir_all(&pm)?;
    let ignore = pm.join(".gitignore");
    let mut ignored = fs::read_to_string(&ignore).unwrap_or_default();
    if !ignored.lines().any(|line| line.trim() == HANDOFF) {
        if !ignored.is_empty() && !ignored.ends_with('\n') {
            ignored.push('\n');
        }
        ignored.push_str(HANDOFF);
        ignored.push('\n');
        fs::write(&ignore, ignored)?;
    }
    let path = pm.join(HANDOFF);
    fs::write(&path, handoff_text(folder, name, now))?;
    Ok(path)
}

/// Opens the folder in Windows Explorer with the file picked out.
fn show_in_explorer(path: &Path) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let path = path.to_string_lossy().replace('/', "\\");
        // Explorer needs the quotes after the comma, so the argument goes raw.
        std::process::Command::new("explorer.exe")
            .raw_arg(format!("/select,\"{path}\""))
            .spawn()
            .is_ok()
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        false
    }
}

#[derive(Debug, Serialize, TS)]
pub struct TidyResult {
    /// One line for each file moved.
    pub moved: Vec<String>,
}

#[derive(Debug, Serialize, TS)]
pub struct HandoffResult {
    pub path: String,
    /// False when the folder could not be opened.
    pub opened: bool,
}

pub async fn tidy_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<TidyResult>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let folder = Path::new(&project.folder_path);
    // A send may be reading or writing one of these files.
    let _idle = pm_reply::idle_guard(folder)
        .await
        .map_err(|_| ApiError::Conflict("A send is running. Tidy when it has finished.".into()))?;
    let moved =
        tidy(folder).map_err(|e| ApiError::BadRequest(format!("Could not tidy pm/: {e}")))?;
    Ok(ResponseJson(ApiResponse::success(TidyResult { moved })))
}

#[derive(Deserialize)]
pub struct HandoffOptions {
    /// Set to false to write the file without opening the folder.
    pub open: Option<bool>,
}

pub async fn handoff_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
    Query(options): Query<HandoffOptions>,
) -> Result<ResponseJson<ApiResponse<HandoffResult>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let path = write_handoff(Path::new(&project.folder_path), &project.name, Local::now())
        .map_err(|e| ApiError::BadRequest(format!("Could not write the handoff: {e}")))?;
    let opened = options.open.unwrap_or(true) && show_in_explorer(&path);
    Ok(ResponseJson(ApiResponse::success(HandoffResult {
        path: path.to_string_lossy().to_string(),
        opened,
    })))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn put(dir: &Path, name: &str, text: &str) {
        let path = dir.join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    #[test]
    fn tidy_moves_only_job_files_and_never_overwrites() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for name in [
            "SPEC.md",
            "STATUS.md",
            "DECISIONS.md",
            "AGENTS.md",
            "notes.md",
            "LONG-RUN.md",
            "LONG-RUN-PROGRESS.md",
            "Report-2.md",
            "BUILD_PLAN.md",
            "PLAN-sounds.md",
            "sounds-PROGRESS.md",
            "runs/x/REPORT.md",
            "inbox/PLAN.md",
            "archive/LONG-RUN.md",
        ] {
            put(&root.join("pm"), name, name);
        }
        let moved = tidy(root).unwrap();
        assert_eq!(moved.len(), 6, "{moved:?}");
        for stays in [
            "SPEC.md",
            "STATUS.md",
            "notes.md",
            "runs/x/REPORT.md",
            "inbox/PLAN.md",
        ] {
            assert!(root.join("pm").join(stays).is_file(), "{stays}");
        }
        let kept = |name: &str| read(root.join("pm/archive").join(name));
        assert_eq!(kept("LONG-RUN.md"), "archive/LONG-RUN.md");
        assert_eq!(kept("LONG-RUN-2.md"), "LONG-RUN.md");
        assert!(tidy(root).unwrap().is_empty());
    }

    #[test]
    fn tidy_leaves_the_checklist_and_what_it_points_to() {
        let dir = tempfile::tempdir().unwrap();
        let pm = dir.path().join("pm");
        put(&pm, "STATUS.md", "- [ ] See [the plan](PLAN-credits.md)\n");
        put(&pm, "PLAN-credits.md", "x");
        put(&pm, "BUILD-CHECKLIST.md", "x");
        put(&pm, "PLAN-old.md", "x");
        assert_eq!(tidy(dir.path()).unwrap().len(), 1);
        assert!(pm.join("PLAN-credits.md").is_file());
        assert!(pm.join("BUILD-CHECKLIST.md").is_file());
    }

    #[test]
    fn handoff_sums_up_without_the_inbox() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let pm = root.join("pm");
        put(
            &pm,
            "SPEC.md",
            "# X\n\n## Goal\nA game.\n\n## Decisions\n- 2026-01-01: old\n",
        );
        put(&pm, "STATUS.md", "# X: Status\n\n## Next\n- [ ] Jump\n");
        put(
            &pm,
            "DECISIONS.md",
            "- 2026-03-02: newer\n- 2026-03-01: older\nAttached file: pm/inbox/files/a.png\n",
        );
        put(
            &pm,
            "runs/2026-03-01-first/REPORT.md",
            "# First\nDid one.\n",
        );
        put(&pm, "runs/2026-03-05-second/PROGRESS.md", "Half way.\n");
        put(
            &pm,
            "runs/2026-03-05-second/REPORT.md",
            "Did two.\nSee pm/inbox/x.md\n",
        );
        put(&pm, "inbox/secret.md", "SECRET WORDS\n");

        let path = write_handoff(root, "X", Local::now()).unwrap();
        let text = read(path);
        assert!(text.contains("A game."));
        assert!(text.contains("### Next\n- [ ] Jump"));
        assert!(text.find("older").unwrap() < text.find("newer").unwrap());
        assert!(text.find("Did two.").unwrap() < text.find("Did one.").unwrap());
        assert!(!text.contains("SECRET") && !text.contains("pm/inbox"));
        assert!(!text.contains("Half way."));
        assert!(read(pm.join(".gitignore")).contains("HANDOFF.md"));
    }
}
