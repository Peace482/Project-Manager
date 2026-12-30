use std::{
    collections::HashMap,
    fs::{self, OpenOptions},
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
};

use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path as AxumPath, Query, State},
    response::Json as ResponseJson,
    routing::{delete, get, post},
};
use chrono::{DateTime, Local, Utc};
use db::models::pm_project::{CreatePmProject, PmProject};
use deployment::Deployment;
use serde::{Deserialize, Serialize};
use ts_rs::TS;
use utils::response::ApiResponse;
use uuid::Uuid;

use super::{
    pm_add, pm_attach, pm_images, pm_options,
    pm_reply::{
        self, JobView, REPLY_MARK, ReplyStatus, RunUsage, changed_from_header, usage_from_header,
    },
    pm_rules, pm_tidy, pm_transcribe,
};
use crate::{DeploymentImpl, error::ApiError};

/// Largest single inbox entry we accept, in bytes.
const MAX_ENTRY_BYTES: usize = 1_000_000;
/// How many of the newest messages the list returns.
const MAX_LISTED_ENTRIES: usize = 200;
/// Extension of the empty file that marks where a new conversation was started.
const NEW_CONVERSATION_EXT: &str = ".new-conversation";

/// A saved message or an answer, without the raw header lines.
#[derive(Debug, Serialize, Deserialize, TS)]
pub struct InboxEntry {
    pub filename: String,
    /// When it was saved, as an RFC 3339 time.
    pub saved: Option<String>,
    pub body: String,
    /// Answers only: files Claude added, changed or removed. `None` when unknown.
    pub changed: Option<Vec<String>>,
    /// Answers only: what the run used. `None` for messages and older answers.
    pub usage: Option<RunUsage>,
    /// Answers only: what the project's rules stopped.
    pub blocked: Vec<String>,
}

/// A saved message, with its answers.
#[derive(Debug, Serialize, TS)]
pub struct InboxItem {
    pub filename: String,
    pub saved: Option<String>,
    pub body: String,
    /// Newest first.
    pub replies: Vec<InboxEntry>,
    pub reply: ReplyStatus,
    /// A new conversation was started after this message and before the next
    /// newer one.
    pub new_conversation_above: bool,
}

#[derive(Debug, Deserialize, TS)]
pub struct CreateInboxEntry {
    pub text: String,
}

/// A project as the list shows it, with a flag when its folder has gone.
#[derive(Debug, Serialize, TS)]
pub struct ProjectView {
    pub id: Uuid,
    pub name: String,
    pub folder_path: String,
    #[ts(type = "Date")]
    pub created_at: DateTime<Utc>,
    #[ts(type = "Date")]
    pub updated_at: DateTime<Utc>,
    pub folder_missing: bool,
}

pub async fn list_pm_projects(
    State(deployment): State<DeploymentImpl>,
) -> Result<ResponseJson<ApiResponse<Vec<ProjectView>>>, ApiError> {
    let projects = PmProject::find_all(&deployment.db().pool).await?;
    let views = projects
        .into_iter()
        .map(|project| ProjectView {
            folder_missing: !Path::new(&project.folder_path).is_dir(),
            id: project.id,
            name: project.name,
            folder_path: project.folder_path,
            created_at: project.created_at,
            updated_at: project.updated_at,
        })
        .collect();
    Ok(ResponseJson(ApiResponse::success(views)))
}

/// Removes a project from the list. Its folder and its files are left alone.
pub async fn delete_pm_project(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<()>>, ApiError> {
    let pool = &deployment.db().pool;
    if let Some(project) = PmProject::find_by_id(pool, project_id).await?
        && pm_reply::has_running_jobs(Path::new(&project.folder_path))
    {
        return Err(ApiError::Conflict(
            "A send is running in this project. Stop it before removing the project.".into(),
        ));
    }
    PmProject::delete(pool, project_id).await?;
    pm_rules::forget(project_id);
    Ok(ResponseJson(ApiResponse::success(())))
}

pub async fn create_pm_project(
    State(deployment): State<DeploymentImpl>,
    Json(payload): Json<CreatePmProject>,
) -> Result<ResponseJson<ApiResponse<PmProject>>, ApiError> {
    let name = payload.name.trim();
    if name.is_empty() {
        return Err(ApiError::BadRequest("Please enter a project name.".into()));
    }

    let folder = payload.folder_path.trim();
    let folder_path = Path::new(folder);
    if folder.is_empty() || !folder_path.is_absolute() {
        return Err(ApiError::BadRequest(
            "Please enter a full folder path, such as C:\\Projects\\MyApp.".into(),
        ));
    }
    if folder_path.exists() && !folder_path.is_dir() {
        return Err(ApiError::BadRequest(
            "That path is a file, not a folder.".into(),
        ));
    }

    let pool = &deployment.db().pool;
    if PmProject::find_by_folder(pool, folder).await?.is_some() {
        return Err(ApiError::Conflict(
            "A project already uses that folder.".into(),
        ));
    }

    tokio::fs::create_dir_all(folder_path)
        .await
        .map_err(|e| ApiError::BadRequest(format!("Could not create that folder: {e}")))?;

    let today = Local::now().format("%Y-%m-%d").to_string();
    scaffold_project(folder_path, name, &today)
        .map_err(|e| ApiError::BadRequest(format!("Could not set up the project files: {e}")))?;

    let project = PmProject::create(pool, Uuid::new_v4(), name, folder).await?;
    Ok(ResponseJson(ApiResponse::success(project)))
}

/// Loads the project and checks its folder still exists.
pub(crate) async fn project_with_folder(
    deployment: &DeploymentImpl,
    id: Uuid,
) -> Result<PmProject, ApiError> {
    let project = PmProject::find_by_id(&deployment.db().pool, id)
        .await?
        .ok_or_else(|| ApiError::BadRequest("That project no longer exists.".into()))?;
    if !Path::new(&project.folder_path).is_dir() {
        return Err(ApiError::BadRequest(format!(
            "The project folder is missing: {}. Restore it or create the project again.",
            project.folder_path
        )));
    }
    Ok(project)
}

pub async fn list_inbox(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<Vec<InboxItem>>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let mut items = read_inbox(Path::new(&project.folder_path))
        .map_err(|e| ApiError::BadRequest(format!("Could not read the inbox: {e}")))?;
    let statuses = pm_reply::statuses(Path::new(&project.folder_path));
    for item in &mut items {
        item.reply = statuses.get(&item.filename).cloned().unwrap_or_default();
    }
    Ok(ResponseJson(ApiResponse::success(items)))
}

pub async fn add_inbox_entry(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
    Json(payload): Json<CreateInboxEntry>,
) -> Result<ResponseJson<ApiResponse<InboxEntry>>, ApiError> {
    if payload.text.trim().is_empty() {
        return Err(ApiError::BadRequest(
            "Nothing to save: the box is empty.".into(),
        ));
    }
    if payload.text.len() > MAX_ENTRY_BYTES {
        return Err(ApiError::BadRequest(
            "That entry is too long to save (over 1 MB).".into(),
        ));
    }

    let project = project_with_folder(&deployment, project_id).await?;
    let entry = save_entry(Path::new(&project.folder_path), &payload.text, Local::now())
        .map_err(|e| ApiError::BadRequest(format!("Could not save the entry: {e}")))?;
    Ok(ResponseJson(ApiResponse::success(entry)))
}

/// Options for a send. Build mode is the default.
#[derive(Debug, Deserialize)]
pub struct SendOptions {
    /// Plan mode: Claude may only change files under pm/.
    #[serde(default)]
    pub plan: bool,
    /// How long the send may run.
    pub minutes: Option<u32>,
    /// The owner ticked "Let this message use Lovable" before pressing Send.
    #[serde(default)]
    pub art: bool,
    /// Run beside what is running, rather than adding to it (the default).
    #[serde(default)]
    pub new_agent: bool,
    /// Stop the current step of the running work so it reads this at once.
    #[serde(default)]
    pub now: bool,
}

/// Sends one saved message to Claude Code in the project's folder. Returns at
/// once; the page polls the inbox to see when it finishes.
pub async fn send_to_claude(
    State(deployment): State<DeploymentImpl>,
    AxumPath((project_id, filename)): AxumPath<(Uuid, String)>,
    Query(options): Query<SendOptions>,
) -> Result<ResponseJson<ApiResponse<ReplyStatus>>, ApiError> {
    if !is_message_name(&filename) {
        return Err(ApiError::BadRequest(
            "That is not a saved inbox message.".into(),
        ));
    }
    let project = project_with_folder(&deployment, project_id).await?;
    let path = Path::new(&project.folder_path)
        .join("pm")
        .join("inbox")
        .join(&filename);
    let raw = fs::read_to_string(&path)
        .map_err(|_| ApiError::BadRequest("That message no longer exists.".into()))?;
    let (_, body) = split_entry(&raw);

    let folder = PathBuf::from(&project.folder_path);
    // A project added before these files existed gets them now.
    let today = Local::now().format("%Y-%m-%d").to_string();
    scaffold_project(&folder, &project.name, &today)
        .map_err(|e| ApiError::BadRequest(format!("Could not create the project files: {e}")))?;
    let minutes = options.minutes.unwrap_or(pm_reply::DEFAULT_MINUTES);
    let how = pm_add::Later {
        plan: options.plan,
        minutes,
        art: options.art && !options.plan,
        note: true,
    };
    let tell = options.now.then_some(project_id);
    if !options.new_agent && pm_reply::add_to_running(&folder, &filename, &body, &how, tell).await?
    {
        let status = pm_reply::statuses(&folder)
            .remove(&filename)
            .unwrap_or_default();
        return Ok(ResponseJson(ApiResponse::success(status)));
    }
    // Plan mode never spends, whatever the page asked.
    let (art, note) = if options.art && !options.plan {
        pm_images::for_inbox(&today, &body)?
    } else {
        (pm_reply::Art::Off, String::new())
    };
    pm_reply::start(
        &deployment.db().pool,
        project_id,
        &folder,
        &filename,
        &(body + &note),
        options.plan,
        minutes,
        art,
    )
    .await?;
    let status = pm_reply::statuses(&folder)
        .remove(&filename)
        .unwrap_or_default();
    Ok(ResponseJson(ApiResponse::success(status)))
}

/// Asks the running send for this message to stop.
pub async fn stop_send(
    State(deployment): State<DeploymentImpl>,
    AxumPath((project_id, filename)): AxumPath<(Uuid, String)>,
) -> Result<ResponseJson<ApiResponse<ReplyStatus>>, ApiError> {
    if !is_message_name(&filename) {
        return Err(ApiError::BadRequest(
            "That is not a saved inbox message.".into(),
        ));
    }
    let project = project_with_folder(&deployment, project_id).await?;
    let folder = PathBuf::from(&project.folder_path);
    pm_reply::stop(&folder, &filename)?;
    let status = pm_reply::statuses(&folder)
        .remove(&filename)
        .unwrap_or_default();
    Ok(ResponseJson(ApiResponse::success(status)))
}

/// How full the project's current conversation is, for the page's meter.
pub async fn context_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<Option<f64>>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let session = PmProject::session_id(&deployment.db().pool, project_id).await?;
    let percent =
        session.and_then(|id| pm_reply::context_percent(Path::new(&project.folder_path), &id));
    Ok(ResponseJson(ApiResponse::success(percent)))
}

/// Every send in the project, newest first, for the page's job list.
pub async fn list_jobs_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<Vec<JobView>>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    Ok(ResponseJson(ApiResponse::success(pm_reply::list_jobs(
        Path::new(&project.folder_path),
    ))))
}

/// Stops one running send from the job list.
pub async fn stop_job_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath((project_id, job_id)): AxumPath<(Uuid, String)>,
) -> Result<ResponseJson<ApiResponse<()>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    pm_reply::stop_job(Path::new(&project.folder_path), &job_id)?;
    Ok(ResponseJson(ApiResponse::success(())))
}

/// Forgets the project's Claude session, so the next send starts a fresh one.
pub async fn new_conversation(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<()>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let folder = Path::new(&project.folder_path);
    let _idle = pm_reply::idle_guard(folder).await?;
    PmProject::clear_session_id(&deployment.db().pool, project_id).await?;
    // The new conversation knows nothing of the old one's news either.
    pm_reply::clear_news(folder);
    mark_new_conversation(folder, Local::now())
        .map_err(|e| ApiError::BadRequest(format!("Could not add the divider: {e}")))?;
    Ok(ResponseJson(ApiResponse::success(())))
}

/// Saves the marker for the divider. With no inbox there is nothing to divide.
pub fn mark_new_conversation(folder: &Path, now: DateTime<Local>) -> std::io::Result<()> {
    let inbox_dir = folder.join("pm").join("inbox");
    if !inbox_dir.is_dir() {
        return Ok(());
    }
    let name_for = |n| inbox_file_name(now, n).replace(".md", NEW_CONVERSATION_EXT);
    create_new_file(&inbox_dir, name_for, "")?;
    Ok(())
}

/// True for a saved message's file name: a plain `.md` name that is not an answer.
pub fn is_message_name(name: &str) -> bool {
    name.ends_with(".md")
        && name.len() > ".md".len()
        && !name.starts_with('.')
        && !name.contains(['/', '\\'])
        && !name.contains(REPLY_MARK)
}

/// True for a name that starts with a date, as every saved message does.
fn is_dated(name: &str) -> bool {
    let mut letters = name.chars();
    "dddd-dd-dd_".chars().all(|want| {
        letters.next().is_some_and(|c| match want {
            'd' => c.is_ascii_digit(),
            other => c == other,
        })
    })
}

/// The message an answer file belongs to, if `name` is an answer file.
fn reply_parent(name: &str) -> Option<String> {
    if !name.ends_with(".md") {
        return None;
    }
    let (stem, _) = name.split_once(REPLY_MARK)?;
    Some(format!("{stem}.md"))
}

/// File name for an entry saved at `now`. `n` is 1 for the first file with
/// that timestamp, then 2, 3, ... so two saves never share a name.
pub fn inbox_file_name(now: DateTime<Local>, n: u32) -> String {
    let stamp = now.format("%Y-%m-%d_%H-%M-%S-%3f");
    if n <= 1 {
        format!("{stamp}.md")
    } else {
        format!("{stamp}_{n}.md")
    }
}

/// Creates a new file in `dir`, named by `name_for(n)` for n = 1, 2, 3, ...,
/// and writes `body` into it. Never overwrites: it moves on to the next name
/// when one is taken. Returns the name it used.
pub fn create_new_file(
    dir: &Path,
    name_for: impl Fn(u32) -> String,
    body: &str,
) -> std::io::Result<String> {
    let mut n = 1u32;
    loop {
        let filename = name_for(n);
        match OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(dir.join(&filename))
        {
            Ok(mut file) => {
                file.write_all(body.as_bytes())?;
                return Ok(filename);
            }
            Err(e) if e.kind() == ErrorKind::AlreadyExists => n += 1,
            Err(e) => return Err(e),
        }
    }
}

/// Splits a saved file into its header lines (`key: value`) and its body.
/// Files with no header give an empty map and the whole text.
pub fn split_entry(raw: &str) -> (HashMap<String, String>, String) {
    let mut headers = HashMap::new();
    let Some(rest) = raw.strip_prefix("---\n") else {
        return (headers, raw.trim_end_matches('\n').to_string());
    };
    let Some(end) = rest.find("\n---\n") else {
        return (headers, raw.trim_end_matches('\n').to_string());
    };
    for line in rest[..end].lines() {
        if let Some((key, value)) = line.split_once(": ") {
            headers.insert(key.to_string(), value.to_string());
        }
    }
    let after = &rest[end + "\n---\n".len()..];
    let after = after.strip_prefix('\n').unwrap_or(after);
    let body = after.strip_suffix('\n').unwrap_or(after);
    (headers, body.to_string())
}

/// Creates the project's spec, checklist and working rules when they are
/// missing. Files that already exist are left alone.
pub fn scaffold_project(folder: &Path, name: &str, today: &str) -> std::io::Result<()> {
    let pm_dir = folder.join("pm");
    fs::create_dir_all(&pm_dir)?;
    // A project with its own spec may keep its decisions there, so an empty
    // decisions file is only made along with a new spec.
    if !pm_dir.join("SPEC.md").exists() {
        write_if_missing(&pm_dir.join("DECISIONS.md"), &decisions_template(name))?;
    }
    write_if_missing(&pm_dir.join("SPEC.md"), &spec_template(name, today))?;
    write_if_missing(&pm_dir.join("STATUS.md"), &status_template(name))?;
    write_if_missing(&pm_dir.join("AGENTS.md"), &agents_template(name))?;
    write_if_missing(&folder.join("CLAUDE.md"), "@pm/AGENTS.md\n")
}

fn write_if_missing(path: &Path, body: &str) -> std::io::Result<()> {
    match OpenOptions::new().write(true).create_new(true).open(path) {
        Ok(mut file) => file.write_all(body.as_bytes()),
        Err(e) if e.kind() == ErrorKind::AlreadyExists => Ok(()),
        Err(e) => Err(e),
    }
}

fn spec_template(name: &str, today: &str) -> String {
    format!(
        "# {name}: Spec\n\n## Goal\nWhat this project is for, in plain words. Written from the inbox.\n\nCreated {today}. Decisions are in [DECISIONS.md](DECISIONS.md).\n"
    )
}

fn decisions_template(name: &str) -> String {
    format!(
        "# {name}: Decisions\n\nOne line for each, newest last, starting with the date as YYYY-MM-DD.\n"
    )
}

fn status_template(name: &str) -> String {
    format!(
        "# {name}: Status\n\n## What you can do now\nNothing recorded yet.\n\n### Features\n\n## Next, in this order\n\n## Later\n\n## Done\n"
    )
}

fn agents_template(name: &str) -> String {
    format!(
        "# Working rules for {name}\n\nThe spec is [SPEC.md](SPEC.md), the decisions are in [DECISIONS.md](DECISIONS.md) and the checklist is [STATUS.md](STATUS.md).\n\n## Direction\n- What the owner says in the inbox is the source of truth.\n- Update SPEC.md, STATUS.md and DECISIONS.md from what the owner says. Dates are day only: YYYY-MM-DD, never times.\n- If the owner completely reverses an earlier decision, ask once and change nothing until they answer.\n\n## Doing the work\n- Work only on the checklist item the owner asks for, never the whole list.\n- Explain in plain, simple words.\n- Commit after every change the owner approves.\n- Free tools only.\n- Never download audio or video from YouTube or from anywhere I don't have the rights to.\n\n## Choices to look at or listen to\n- For anything visual, audio or about game feel, make 3 to 5 options in pm/options/, stop, and wait for my pick.\n- Each set is a folder pm/options/YYYY-MM-DD-short-name/ holding the files (png, jpg, webp, gif, svg, wav, mp3, ogg or m4a; a 3D model as a screenshot) and OPTIONS.md: a heading with the question, then one numbered line for each choice, in order, with its file name and one plain sentence.\n\n## Keeping pm/ tidy\n- The only permanent files in pm/ are SPEC.md, STATUS.md, AGENTS.md and DECISIONS.md.\n- Put each job's plan, progress and report in its own folder in pm/runs/, named with the date as YYYY-MM-DD and a short name, for example pm/runs/2026-01-31-add-sounds/.\n- Update STATUS.md instead of making new files at the top of pm/.\n"
    )
}

/// The checklist in a project's STATUS.md, for the side panel.
#[derive(Debug, Serialize, TS)]
pub struct StatusView {
    pub markdown: String,
    pub done: usize,
    pub total: usize,
}

/// Counts the checklist boxes in a status file: (done, total). What is under a
/// "Later" heading is planned for after the next steps, so it is not counted.
pub fn status_counts(markdown: &str) -> (usize, usize) {
    // The depth of the "Later" heading while under it, else 0.
    let mut later = 0;
    markdown
        .lines()
        .map(str::trim_start)
        .filter(|line| {
            let depth = line.chars().take_while(|c| *c == '#').count();
            if depth > 0 {
                let title = line[depth..].trim().to_ascii_lowercase();
                if title.starts_with("later") {
                    later = depth;
                } else if depth <= later {
                    later = 0;
                }
            }
            later == 0
        })
        .fold((0, 0), |(done, total), line| {
            if line.starts_with("- [x]") || line.starts_with("- [X]") {
                (done + 1, total + 1)
            } else if line.starts_with("- [ ]") {
                (done, total + 1)
            } else {
                (done, total)
            }
        })
}

/// The project's checklist, for the side panel.
pub async fn status_handler(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<StatusView>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let path = Path::new(&project.folder_path).join("pm").join("STATUS.md");
    let markdown = fs::read_to_string(path).unwrap_or_default();
    let (done, total) = status_counts(&markdown);
    Ok(ResponseJson(ApiResponse::success(StatusView {
        markdown,
        done,
        total,
    })))
}

/// Makes sure `pm/.gitignore` leaves out the inbox, the send jobs, the choice
/// files and the reference pictures. Lines already there are kept.
pub(crate) fn ensure_gitignore(pm_dir: &Path) -> std::io::Result<()> {
    let path = pm_dir.join(".gitignore");
    let existing = fs::read_to_string(&path).unwrap_or_default();
    let mut text = existing.clone();
    for line in ["inbox/", "jobs/", "options/", "refs/"] {
        if !existing.lines().any(|l| l.trim() == line) {
            if !text.is_empty() && !text.ends_with('\n') {
                text.push('\n');
            }
            text.push_str(line);
            text.push('\n');
        }
    }
    if text != existing {
        fs::write(path, text)?;
    }
    Ok(())
}

/// Writes `text` into `<folder>/pm/inbox/` as a new markdown file. Never
/// overwrites an existing file. Keeps `pm/.gitignore` leaving out the inbox
/// and the send jobs.
pub fn save_entry(folder: &Path, text: &str, now: DateTime<Local>) -> std::io::Result<InboxEntry> {
    let pm_dir = folder.join("pm");
    let inbox_dir = pm_dir.join("inbox");
    fs::create_dir_all(&inbox_dir)?;

    ensure_gitignore(&pm_dir)?;

    let body = format!("---\nsaved: {}\n---\n\n{}\n", now.to_rfc3339(), text);
    let filename = create_new_file(&inbox_dir, |n| inbox_file_name(now, n), &body)?;
    Ok(InboxEntry {
        filename,
        saved: Some(now.to_rfc3339()),
        body: text.to_string(),
        changed: None,
        usage: None,
        blocked: Vec::new(),
    })
}

fn read_entry(inbox_dir: &Path, filename: String) -> std::io::Result<InboxEntry> {
    let raw = fs::read_to_string(inbox_dir.join(&filename))?;
    let (headers, body) = split_entry(&raw);
    Ok(InboxEntry {
        filename,
        saved: headers.get("saved").cloned(),
        body,
        changed: changed_from_header(&headers),
        usage: usage_from_header(&headers),
        blocked: headers
            .get("blocked")
            .and_then(|raw| serde_json::from_str(raw).ok())
            .unwrap_or_default(),
    })
}

/// Newest-first list of saved messages in `<folder>/pm/inbox/`, each with its
/// answers attached. Answer files are never listed as messages.
pub fn read_inbox(folder: &Path) -> std::io::Result<Vec<InboxItem>> {
    let inbox_dir: PathBuf = folder.join("pm").join("inbox");
    if !inbox_dir.is_dir() {
        return Ok(Vec::new());
    }

    let mut messages: Vec<String> = Vec::new();
    let mut answers: HashMap<String, Vec<String>> = HashMap::new();
    let mut markers: Vec<String> = Vec::new();
    for item in fs::read_dir(&inbox_dir)?.filter_map(|item| item.ok()) {
        let name = item.file_name().to_string_lossy().to_string();
        if let Some(stamp) = name.strip_suffix(NEW_CONVERSATION_EXT) {
            markers.push(stamp.to_string());
        } else if is_message_name(&name) {
            // Only dated messages are listed. A note some other tool left here
            // would have no date and sit above everything for good.
            if is_dated(&name) {
                messages.push(name);
            }
        } else if let Some(parent) = reply_parent(&name) {
            answers.entry(parent).or_default().push(name);
        }
    }
    messages.sort();
    messages.reverse();
    messages.truncate(MAX_LISTED_ENTRIES);

    let mut items: Vec<InboxItem> = Vec::with_capacity(messages.len());
    for filename in messages {
        let message = read_entry(&inbox_dir, filename)?;
        let mut answer_names = answers.remove(&message.filename).unwrap_or_default();
        answer_names.sort();
        answer_names.reverse();

        let mut replies = Vec::with_capacity(answer_names.len());
        for answer_name in answer_names {
            replies.push(read_entry(&inbox_dir, answer_name)?);
        }

        // Names start with the time, so they compare in the order saved.
        let stem = filename_stem(&message.filename);
        let newer = items.last().map(|item| filename_stem(&item.filename));
        let new_conversation_above = markers.iter().any(|marker| {
            marker.as_str() > stem && newer.is_none_or(|newer| marker.as_str() < newer)
        });

        items.push(InboxItem {
            new_conversation_above,
            filename: message.filename,
            saved: message.saved,
            body: message.body,
            replies,
            reply: ReplyStatus::default(),
        });
    }
    Ok(items)
}

fn filename_stem(name: &str) -> &str {
    name.strip_suffix(".md").unwrap_or(name)
}

pub fn router() -> Router<DeploymentImpl> {
    let inbox = Router::new()
        .route("/", get(list_inbox).post(add_inbox_entry))
        .route("/{filename}/send", post(send_to_claude))
        .route("/{filename}/stop", post(stop_send));
    let inner = Router::new()
        // A recording is much bigger than a normal request, so only this route
        // gets the larger limit.
        .route(
            "/transcribe",
            post(pm_transcribe::transcribe)
                .layer(DefaultBodyLimit::max(pm_transcribe::MAX_AUDIO_BYTES)),
        )
        .route(
            "/projects/{project_id}/files",
            post(pm_attach::attach).layer(DefaultBodyLimit::max(pm_attach::MAX_FILE_BYTES)),
        )
        .route("/projects/{project_id}/files/{name}", get(pm_attach::file))
        .route(
            "/projects/{project_id}/generate",
            get(pm_images::plan_handler).post(pm_images::generate_handler),
        )
        .route(
            "/projects/{project_id}/options",
            get(pm_options::list_handler),
        )
        .route(
            "/projects/{project_id}/options/{set}/pick",
            post(pm_options::pick_handler),
        )
        .route(
            "/projects/{project_id}/options/{set}/{name}",
            get(pm_options::file_handler),
        )
        .route("/projects", get(list_pm_projects).post(create_pm_project))
        .route("/projects/{project_id}", delete(delete_pm_project))
        .route("/projects/{project_id}/tidy", post(pm_tidy::tidy_handler))
        .route(
            "/projects/{project_id}/handoff",
            post(pm_tidy::handoff_handler),
        )
        .route(
            "/projects/{project_id}/rules",
            get(pm_rules::get_rules).put(pm_rules::save_rules),
        )
        .route(
            "/projects/{project_id}/new-conversation",
            post(new_conversation),
        )
        .route("/projects/{project_id}/jobs", get(list_jobs_handler))
        .route("/projects/{project_id}/context", get(context_handler))
        .route("/projects/{project_id}/status", get(status_handler))
        .route(
            "/projects/{project_id}/jobs/{job_id}/stop",
            post(stop_job_handler),
        )
        .nest("/projects/{project_id}/inbox", inbox);
    Router::new().nest("/pm", inner)
}

#[cfg(test)]
mod tests {
    use chrono::Local;

    use super::*;

    #[test]
    fn file_names_are_timestamped_and_never_repeat() {
        let now = Local::now();
        let first = inbox_file_name(now, 1);
        let second = inbox_file_name(now, 2);
        assert!(first.ends_with(".md"));
        assert_eq!(first.len(), "2026-12-21_14-30-05-123.md".len());
        assert_ne!(first, second);
        assert!(second.ends_with("_2.md"));
    }

    #[test]
    fn saves_twice_without_overwriting_and_lists_newest_first() {
        let dir = tempfile::tempdir().unwrap();
        let now = Local::now();

        let a = save_entry(dir.path(), "first 👋 café", now).unwrap();
        let b = save_entry(dir.path(), "second\nline two", now).unwrap();
        assert_ne!(a.filename, b.filename);

        let gitignore = fs::read_to_string(dir.path().join("pm/.gitignore")).unwrap();
        assert_eq!(gitignore, "inbox/\njobs/\noptions/\nrefs/\n");

        let listed = read_inbox(dir.path()).unwrap();
        assert_eq!(listed.len(), 2);
        assert_eq!(listed[0].body, "second\nline two");
        assert_eq!(listed[1].body, "first 👋 café");
        assert!(listed[0].saved.is_some());
    }

    #[test]
    fn undated_notes_are_never_listed() {
        let dir = tempfile::tempdir().unwrap();
        save_entry(dir.path(), "real", Local::now()).unwrap();
        fs::write(dir.path().join("pm/inbox/log-draft.md"), "a note").unwrap();
        let listed = read_inbox(dir.path()).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].body, "real");
    }

    #[test]
    fn keeps_an_existing_gitignore() {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir_all(dir.path().join("pm")).unwrap();
        fs::write(dir.path().join("pm/.gitignore"), "custom\n").unwrap();

        save_entry(dir.path(), "hello", Local::now()).unwrap();

        let gitignore = fs::read_to_string(dir.path().join("pm/.gitignore")).unwrap();
        assert_eq!(gitignore, "custom\ninbox/\njobs/\noptions/\nrefs/\n");
    }

    #[test]
    fn answers_are_attached_to_their_message_and_not_listed_as_messages() {
        let dir = tempfile::tempdir().unwrap();
        let now = Local::now();
        let message = save_entry(dir.path(), "what is the code word?", now).unwrap();

        let inbox_dir = dir.path().join("pm/inbox");
        let answer = "---\nreply_to: x\nsaved: 2026-01-01T00:00:00+00:00\nchanged: [\"a.txt\"]\n---\n\nPINEAPPLE\n";
        create_new_file(
            &inbox_dir,
            |n| pm_reply::reply_file_name(&message.filename, now, n),
            answer,
        )
        .unwrap();

        let listed = read_inbox(dir.path()).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].filename, message.filename);
        assert_eq!(listed[0].body, "what is the code word?");
        assert_eq!(listed[0].replies.len(), 1);
        assert_eq!(listed[0].replies[0].body, "PINEAPPLE");
        assert_eq!(
            listed[0].replies[0].changed,
            Some(vec!["a.txt".to_string()])
        );
    }

    #[test]
    fn a_new_conversation_marks_the_message_below_it() {
        let dir = tempfile::tempdir().unwrap();
        let at = |seconds| Local::now() + chrono::Duration::seconds(seconds);
        save_entry(dir.path(), "old", at(0)).unwrap();
        mark_new_conversation(dir.path(), at(1)).unwrap();

        let listed = read_inbox(dir.path()).unwrap();
        assert!(listed[0].new_conversation_above);

        save_entry(dir.path(), "new", at(2)).unwrap();
        let listed = read_inbox(dir.path()).unwrap();
        assert_eq!(listed.len(), 2);
        assert!(!listed[0].new_conversation_above);
        assert!(listed[1].new_conversation_above);
    }

    #[test]
    fn header_lines_are_hidden_and_the_body_is_exact() {
        let (headers, body) =
            split_entry("---\nsaved: 2026-01-01T00:00:00+00:00\n---\n\nhello\n\nbye\n");
        assert_eq!(headers.get("saved").unwrap(), "2026-01-01T00:00:00+00:00");
        assert_eq!(body, "hello\n\nbye");

        let (headers, body) = split_entry("no header here\n");
        assert!(headers.is_empty());
        assert_eq!(body, "no header here");
    }

    #[test]
    fn a_new_project_gets_its_brain_files_and_keeps_existing_ones() {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir_all(dir.path().join("pm")).unwrap();
        fs::write(dir.path().join("pm/SPEC.md"), "my own spec\n").unwrap();

        scaffold_project(dir.path(), "Kitchen", "2026-12-22").unwrap();

        let spec = fs::read_to_string(dir.path().join("pm/SPEC.md")).unwrap();
        assert_eq!(spec, "my own spec\n");
        let status = fs::read_to_string(dir.path().join("pm/STATUS.md")).unwrap();
        assert!(status.contains("# Kitchen: Status"));
        assert!(status.contains("## What you can do now"));
        // No made-up items, so the progress bar never counts placeholders.
        assert_eq!(status_counts(&status), (0, 0));
        let rules = fs::read_to_string(dir.path().join("pm/AGENTS.md")).unwrap();
        assert!(rules.contains("ask once"));
        assert!(rules.contains("pm/runs/"));
        assert!(rules.contains("make 3 to 5 options in pm/options/"));
        assert!(rules.contains("from YouTube"));
        assert!(rules.contains("Free tools only"));
        // Its own spec may hold the decisions, so no empty file appears.
        assert!(!dir.path().join("pm/DECISIONS.md").exists());
        let new = tempfile::tempdir().unwrap();
        scaffold_project(new.path(), "Shed", "2026-12-22").unwrap();
        assert!(new.path().join("pm/DECISIONS.md").is_file());
        let claude = fs::read_to_string(dir.path().join("CLAUDE.md")).unwrap();
        assert_eq!(claude, "@pm/AGENTS.md\n");
    }

    #[test]
    fn later_plans_are_not_counted() {
        let text = "## Next\r\n- [ ] a\r\n## Later\r\n- [ ] b\r\n### More\r\n- [x] c\r\n## Done\r\n- [x] d\r\n";
        assert_eq!(status_counts(text), (1, 2));
    }

    #[test]
    fn counts_checked_and_open_boxes() {
        assert_eq!(
            status_counts("- [x] a\n  - [ ] b\n- [X] c\n# Title\n"),
            (2, 3)
        );
    }

    #[test]
    fn only_plain_message_names_are_accepted() {
        assert!(is_message_name("2026-12-21_14-30-05-123.md"));
        assert!(!is_message_name("2026-12-21_14-30-05-123.reply-x.md"));
        assert!(!is_message_name("../secret.md"));
        assert!(!is_message_name("a\\b.md"));
        assert!(!is_message_name(".md"));
        assert!(!is_message_name("notes.txt"));
    }
}
