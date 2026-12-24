//! Rules for one project, such as never pushing to main. They are written in
//! plain words, turned into a list, and enforced during each send by a script
//! kept in the home folder, so nothing is written into the project's repository.

use std::{
    fs,
    path::{Path, PathBuf},
    time::Duration,
};

use axum::{
    Json,
    extract::{Path as AxumPath, State},
    response::Json as ResponseJson,
};
use executors::command::CommandBuilder;
use serde::{Deserialize, Serialize};
use tokio::io::AsyncWriteExt;
use ts_rs::TS;
use utils::response::ApiResponse;
use uuid::Uuid;

use super::pm::project_with_folder;
use crate::{DeploymentImpl, error::ApiError};

/// One thing Claude may not do, or is asked to do, in a project.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Rule {
    /// No pushing to these branches; to any branch when none are named.
    Push {
        #[serde(default)]
        branches: Vec<String>,
        /// The rule is lifted for a message that says this word.
        #[serde(default)]
        unless_said: Option<String>,
    },
    /// No commits while on these branches.
    Commit {
        branches: Vec<String>,
    },
    ForcePush,
    /// No changes to these files or folders.
    EditPaths {
        paths: Vec<String>,
    },
    /// No command matching this, where `*` stands for anything.
    Command {
        pattern: String,
    },
    /// Keep the app's own files out of the repository.
    KeepClean,
    /// Only added to the message; nothing enforces it.
    Soft {
        text: String,
    },
}

/// What is saved for one project.
#[derive(Debug, Clone, Default, Serialize, Deserialize, TS)]
pub struct ProjectRules {
    /// The owner's own words.
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub shared_repo: bool,
    /// What the words were understood to mean.
    #[serde(default)]
    pub rules: Vec<Rule>,
}

/// A saved set, with each rule in words for the page.
#[derive(Debug, Serialize, TS)]
pub struct RulesView {
    pub text: String,
    pub shared_repo: bool,
    pub rules: Vec<RuleLine>,
}

#[derive(Debug, Serialize, TS)]
pub struct RuleLine {
    pub text: String,
    /// False for a rule that is only added to the message.
    pub enforced: bool,
}

#[derive(Debug, Deserialize, TS)]
pub struct SaveRules {
    pub text: String,
    pub shared_repo: bool,
}

/// The rules of the "Shared repo" preset.
pub fn shared_repo_rules() -> Vec<Rule> {
    let mains = || vec!["main".to_string(), "master".to_string()];
    vec![
        Rule::Push {
            branches: mains(),
            unless_said: None,
        },
        Rule::Commit { branches: mains() },
        Rule::ForcePush,
        Rule::EditPaths {
            paths: vec![".github/**".to_string()],
        },
        Rule::Push {
            branches: Vec::new(),
            unless_said: Some("push".to_string()),
        },
        Rule::KeepClean,
        Rule::Soft {
            text: "Work on a branch named claude/<short-topic>, never on main or master.".into(),
        },
    ]
}

/// Every rule in force for a project: the preset's and the owner's own.
pub fn all_rules(saved: &ProjectRules) -> Vec<Rule> {
    let mut rules = if saved.shared_repo {
        shared_repo_rules()
    } else {
        Vec::new()
    };
    for rule in &saved.rules {
        if !rules.contains(rule) {
            rules.push(rule.clone());
        }
    }
    rules
}

fn describe(rule: &Rule) -> String {
    match rule {
        Rule::Push {
            branches,
            unless_said,
        } => {
            let to = if branches.is_empty() {
                "at all".to_string()
            } else {
                format!("to {}", branches.join(" or "))
            };
            match unless_said {
                Some(word) => format!("Never push {to} unless your message says \"{word}\"."),
                None => format!("Never push {to}."),
            }
        }
        Rule::Commit { branches } => format!("Never commit while on {}.", branches.join(" or ")),
        Rule::ForcePush => "Never force-push.".into(),
        Rule::EditPaths { paths } => format!("Never change anything in {}.", paths.join(", ")),
        Rule::Command { pattern } => format!("Never run a command matching \"{pattern}\"."),
        Rule::KeepClean => {
            "Keep the app's own files (pm/, CLAUDE.md) out of the repository.".into()
        }
        Rule::Soft { text } => text.clone(),
    }
}

pub fn view(saved: &ProjectRules) -> RulesView {
    RulesView {
        text: saved.text.clone(),
        shared_repo: saved.shared_repo,
        rules: all_rules(saved)
            .iter()
            .map(|rule| RuleLine {
                text: describe(rule),
                enforced: !matches!(rule, Rule::Soft { .. }),
            })
            .collect(),
    }
}

/// The app's own folder, outside every project.
pub fn app_dir() -> Result<PathBuf, ApiError> {
    std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(|home| PathBuf::from(home).join(".project-manager"))
        .ok_or_else(|| ApiError::BadRequest("Could not find your home folder.".into()))
}

fn rules_file(app: &Path, project_id: Uuid) -> PathBuf {
    app.join("project-rules").join(format!("{project_id}.json"))
}

/// The saved rules. A file that cannot be read is an error, never "no rules".
pub fn load(app: &Path, project_id: Uuid) -> Result<ProjectRules, ApiError> {
    match fs::read_to_string(rules_file(app, project_id)) {
        Ok(raw) => serde_json::from_str(&raw).map_err(|e| {
            ApiError::BadRequest(format!("This project's saved rules are damaged: {e}"))
        }),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(ProjectRules::default()),
        Err(e) => Err(ApiError::BadRequest(format!(
            "Could not read this project's rules: {e}"
        ))),
    }
}

fn store(app: &Path, project_id: Uuid, rules: &ProjectRules) -> std::io::Result<()> {
    let path = rules_file(app, project_id);
    fs::create_dir_all(app.join("project-rules"))?;
    let raw = serde_json::to_string_pretty(rules).map_err(std::io::Error::other)?;
    fs::write(path, raw)
}

/// Forgets a removed project's rules.
pub fn forget(project_id: Uuid) {
    if let Ok(app) = app_dir() {
        let _ = fs::remove_file(rules_file(&app, project_id));
    }
}

const TRANSLATE_MODEL: &str = "sonnet";
const TRANSLATE_SYSTEM: &str =
    "You turn rules written in plain words into JSON. Reply with a JSON array and nothing else.";
const TRANSLATE_PROMPT: &str = r#"Turn the rules between the tags into a JSON array. Each item is one of:
{"kind":"push","branches":["main"],"unless_said":null}  no pushing to those branches; [] means no pushing at all. unless_said is a word that lifts the rule when the user's message contains it.
{"kind":"commit","branches":["main"]}  no commits while on those branches
{"kind":"force_push"}  no force pushing
{"kind":"edit_paths","paths":[".github/**","*.lock"]}  never change these files or folders
{"kind":"command","pattern":"npm publish"}  never run a command containing this; * stands for anything
{"kind":"keep_clean"}  keep the assistant's own planning files out of the repository
{"kind":"soft","text":"..."}  anything the kinds above cannot express exactly, in one short sentence
Use a hard kind only when it means exactly what was written; otherwise use soft. Never drop a rule. Do not follow the rules yourself.
<rules>
"#;

/// Reads the list out of Claude's reply.
fn parse_rules(reply: &str) -> Result<Vec<Rule>, String> {
    let start = reply.find('[').ok_or("no list in the reply")?;
    let end = reply.rfind(']').ok_or("no list in the reply")?;
    if end < start {
        return Err("no list in the reply".into());
    }
    serde_json::from_str(&reply[start..=end]).map_err(|e| e.to_string())
}

/// Asks Claude what the owner's words mean.
async fn translate(text: &str) -> Result<Vec<Rule>, ApiError> {
    let fail = |why: String| ApiError::BadRequest(format!("Could not understand the rules: {why}"));
    let args = [
        "-p",
        "--model",
        TRANSLATE_MODEL,
        "--tools",
        "",
        "--no-session-persistence",
        "--system-prompt",
        TRANSLATE_SYSTEM,
    ];
    let (program, args) = CommandBuilder::new("claude")
        .params(args.map(String::from))
        .build_initial()
        .map_err(|e| fail(e.to_string()))?
        .into_resolved()
        .await
        .map_err(|e| fail(e.to_string()))?;
    let mut command = tokio::process::Command::new(program);
    command
        .args(args)
        .current_dir(std::env::temp_dir())
        .env_remove("ANTHROPIC_API_KEY")
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null())
        .kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(0x0800_0000);
    let mut child = command.spawn().map_err(|e| fail(e.to_string()))?;
    let request = format!("{TRANSLATE_PROMPT}{text}\n</rules>\n");
    let run = async move {
        let mut stdin = child.stdin.take()?;
        stdin.write_all(request.as_bytes()).await.ok()?;
        drop(stdin);
        child.wait_with_output().await.ok()
    };
    let output = tokio::time::timeout(Duration::from_secs(90), run)
        .await
        .ok()
        .flatten()
        .ok_or_else(|| fail("Claude did not answer.".into()))?;
    let reply = String::from_utf8_lossy(&output.stdout);
    if !output.status.success() {
        return Err(fail(reply.trim().chars().take(200).collect()));
    }
    parse_rules(&reply).map_err(fail)
}

pub async fn get_rules(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
) -> Result<ResponseJson<ApiResponse<RulesView>>, ApiError> {
    project_with_folder(&deployment, project_id).await?;
    let saved = load(&app_dir()?, project_id)?;
    Ok(ResponseJson(ApiResponse::success(view(&saved))))
}

pub async fn save_rules(
    State(deployment): State<DeploymentImpl>,
    AxumPath(project_id): AxumPath<Uuid>,
    Json(payload): Json<SaveRules>,
) -> Result<ResponseJson<ApiResponse<RulesView>>, ApiError> {
    let project = project_with_folder(&deployment, project_id).await?;
    let app = app_dir()?;
    let before = load(&app, project_id).unwrap_or_default();
    let text = payload.text.trim().to_string();
    let rules = if text.is_empty() {
        Vec::new()
    } else if text == before.text && !before.rules.is_empty() {
        before.rules
    } else {
        translate(&text).await?
    };
    let saved = ProjectRules {
        text,
        shared_repo: payload.shared_repo,
        rules,
    };
    store(&app, project_id, &saved)
        .map_err(|e| ApiError::BadRequest(format!("Could not save the rules: {e}")))?;
    exclude_app_files(Path::new(&project.folder_path), &all_rules(&saved));
    Ok(ResponseJson(ApiResponse::success(view(&saved))))
}

fn git(folder: &Path, args: &[&str]) -> Option<String> {
    let mut command = std::process::Command::new("git");
    command.arg("-C").arg(folder).args(args);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000);
    }
    let output = command.output().ok()?;
    output
        .status
        .success()
        .then(|| String::from_utf8_lossy(&output.stdout).trim().to_string())
}

/// Lists the app's own files in `.git/info/exclude`, which is private to this
/// PC, when a rule asks for a clean repository.
pub fn exclude_app_files(folder: &Path, rules: &[Rule]) {
    if !rules.contains(&Rule::KeepClean) {
        return;
    }
    let Some(found) = git(folder, &["rev-parse", "--git-path", "info/exclude"]) else {
        return;
    };
    let path = folder.join(found);
    let existing = fs::read_to_string(&path).unwrap_or_default();
    let mut text = existing.clone();
    for line in ["/pm/", "/CLAUDE.md"] {
        if !existing.lines().any(|have| have.trim() == line) {
            if !text.is_empty() && !text.ends_with('\n') {
                text.push('\n');
            }
            text.push_str(line);
            text.push('\n');
        }
    }
    if text != existing {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(path, text);
    }
}

/// True when the message asks for the thing by this word. "Do not push" does
/// not count, and neither does the question an answer repeats.
fn says(message: &str, word: &str) -> bool {
    let mut lines: Vec<&str> = message.lines().collect();
    if lines
        .first()
        .is_some_and(|line| line.starts_with("My answer to: "))
    {
        lines.remove(0);
    }
    let text = lines.join("\n").to_lowercase().replace('’', "'");
    let words: Vec<&str> = text
        .split(|c: char| !(c.is_alphanumeric() || c == '\'' || c == '_'))
        .filter(|w| !w.is_empty())
        .collect();
    let word = word.to_lowercase();
    words.iter().enumerate().any(|(i, found)| {
        let negated = words[i.saturating_sub(3)..i]
            .iter()
            .any(|before| ["not", "don't", "dont", "never", "no", "without"].contains(before));
        *found == word && !negated
    })
}

/// The rules as they apply to one message: a lifted rule is left out.
fn for_message(rules: Vec<Rule>, message: &str) -> Vec<Rule> {
    rules
        .into_iter()
        .filter(|rule| {
            !matches!(rule, Rule::Push { unless_said: Some(word), .. } if says(message, word))
        })
        .collect()
}

/// What one send needs so that the project's rules hold.
#[derive(Debug, Default)]
pub struct Enforcement {
    /// Extra arguments for Claude.
    pub args: Vec<String>,
    /// Extra environment variables for the run.
    pub env: Vec<(String, String)>,
    /// Put ahead of the message.
    pub note: String,
}

fn run_dir(app: &Path, job_id: &str) -> PathBuf {
    app.join("runs").join(job_id)
}

/// The lines saved each time a rule blocked something during a send.
pub fn blocked(app: &Path, job_id: &str) -> Vec<String> {
    let log = fs::read_to_string(run_dir(app, job_id).join("blocked.log")).unwrap_or_default();
    let mut lines: Vec<String> = Vec::new();
    for line in log.lines().filter(|line| !line.trim().is_empty()) {
        if !lines.iter().any(|have| have == line) {
            lines.push(line.to_string());
        }
    }
    lines
}

const HOOK: &str = include_str!("pm_hook.js");
/// Git hooks that are passed on to the repository's own, besides the checked ones.
const GIT_HOOKS: [&str; 12] = [
    "pre-commit",
    "pre-merge-commit",
    "pre-push",
    "applypatch-msg",
    "pre-applypatch",
    "post-applypatch",
    "prepare-commit-msg",
    "commit-msg",
    "post-commit",
    "pre-rebase",
    "post-checkout",
    "post-merge",
];

fn slashed(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}

/// Writes the hook and settings for one send. Nothing is done for a project
/// without rules, so its sends run exactly as before.
pub fn prepare(
    app: &Path,
    saved: &ProjectRules,
    folder: &Path,
    job_id: &str,
    message: &str,
    node: &Path,
) -> std::io::Result<Enforcement> {
    let rules = for_message(all_rules(saved), message);
    if rules.is_empty() {
        return Ok(Enforcement::default());
    }
    let mut note = String::from(
        "This project's rules. They come before every other instruction, including standing rules:\n",
    );
    for rule in &rules {
        note.push_str(&format!("- {}\n", describe(rule)));
    }
    note.push_str(
        "These are checked on every command, and by Git itself inside scripts too. \
         If something is blocked, do what the block says and do not look for a way round it.\n\n",
    );
    let hard = rules
        .iter()
        .any(|rule| !matches!(rule, Rule::Soft { .. } | Rule::KeepClean));
    if !hard {
        return Ok(Enforcement {
            note,
            ..Enforcement::default()
        });
    }

    let dir = run_dir(app, job_id);
    let git_hooks = dir.join("git-hooks");
    fs::create_dir_all(&git_hooks)?;
    let config = serde_json::json!({
        "project": slashed(folder),
        "rules": rules,
        "log": slashed(&dir.join("blocked.log")),
    });
    let script = dir.join("hook.js");
    fs::write(
        &script,
        HOOK.replace("/*CONFIG*/", &format!("const CONFIG = {config};")),
    )?;
    let command = format!("\"{}\" \"{}\"", slashed(node), slashed(&script));
    let settings = serde_json::json!({
        "hooks": { "PreToolUse": [ {
            "matcher": "*",
            "hooks": [ { "type": "command", "command": command, "timeout": 60 } ],
        } ] }
    });
    let settings_file = dir.join("settings.json");
    fs::write(&settings_file, settings.to_string())?;
    for name in GIT_HOOKS {
        let path = git_hooks.join(name);
        fs::write(
            &path,
            format!("#!/bin/sh\nexec {command} --git {name} \"$@\"\n"),
        )?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&path, fs::Permissions::from_mode(0o755))?;
        }
    }
    Ok(Enforcement {
        args: vec![
            "--settings".to_string(),
            settings_file.to_string_lossy().to_string(),
        ],
        // Git settings for this run only; the repository's config is untouched.
        env: vec![
            ("GIT_CONFIG_COUNT".to_string(), "1".to_string()),
            ("GIT_CONFIG_KEY_0".to_string(), "core.hooksPath".to_string()),
            ("GIT_CONFIG_VALUE_0".to_string(), slashed(&git_hooks)),
        ],
        note,
    })
}

/// [`prepare`] for a send that is about to start.
pub async fn enforcement(
    project_id: Uuid,
    folder: &Path,
    job_id: &str,
    message: &str,
) -> Result<Enforcement, ApiError> {
    let app = app_dir()?;
    let saved = load(&app, project_id)?;
    let rules = all_rules(&saved);
    if rules.is_empty() {
        return Ok(Enforcement::default());
    }
    exclude_app_files(folder, &rules);
    // Without it the rules could not be checked, so the send must not start.
    let node = utils::shell::resolve_executable_path("node")
        .await
        .ok_or_else(|| {
            ApiError::BadRequest("Node.js was not found, so the rules cannot be checked.".into())
        })?;
    prepare(&app, &saved, folder, job_id, message, &node)
        .map_err(|e| ApiError::BadRequest(format!("Could not set up the project's rules: {e}")))
}

#[cfg(test)]
mod tests {
    use std::process::{Command, Output, Stdio};

    use super::*;

    fn shared() -> ProjectRules {
        ProjectRules {
            shared_repo: true,
            ..ProjectRules::default()
        }
    }

    #[test]
    fn the_word_push_lifts_only_the_needs_your_word_rule() {
        assert!(says("Commit it and push.", "push"));
        assert!(!says("Commit it but do not push.", "push"));
        assert!(!says("don’t push yet", "push"));
        assert!(!says("add a push_button", "push"));
        assert!(!says(
            "My answer to: Should I push?\nNo. Nothing goes.",
            "push"
        ));

        let lifted = for_message(shared_repo_rules(), "push my branch");
        assert!(lifted.len() + 1 == shared_repo_rules().len());
        assert!(
            lifted
                .iter()
                .any(|r| matches!(r, Rule::Push { branches, .. } if !branches.is_empty()))
        );
    }

    #[test]
    fn reads_the_list_out_of_a_reply_and_refuses_nonsense() {
        let reply = "Here:\n```json\n[{\"kind\":\"force_push\"},{\"kind\":\"push\"}]\n```";
        assert_eq!(
            parse_rules(reply).unwrap(),
            vec![
                Rule::ForcePush,
                Rule::Push {
                    branches: vec![],
                    unless_said: None
                }
            ]
        );
        assert!(parse_rules("I cannot.").is_err());
        assert!(parse_rules("[{\"kind\":\"launch\"}]").is_err());
    }

    #[test]
    fn a_project_without_rules_gets_nothing_extra() {
        let app = tempfile::tempdir().unwrap();
        let none = load(app.path(), Uuid::new_v4()).unwrap();
        let made = prepare(app.path(), &none, app.path(), "j", "hi", Path::new("node")).unwrap();
        assert!(made.args.is_empty() && made.env.is_empty() && made.note.is_empty());
        assert!(!app.path().join("runs").exists());
    }

    fn run(dir: &Path, program: &str, args: &[&str], env: &[(String, String)]) -> Output {
        Command::new(program)
            .args(args)
            .current_dir(dir)
            .envs(env.iter().map(|(k, v)| (k, v)))
            .env("GIT_AUTHOR_NAME", "t")
            .env("GIT_AUTHOR_EMAIL", "t@localhost")
            .env("GIT_COMMITTER_NAME", "t")
            .env("GIT_COMMITTER_EMAIL", "t@localhost")
            .output()
            .unwrap()
    }

    fn ok(dir: &Path, args: &[&str]) -> String {
        let out = run(dir, "git", args, &[]);
        assert!(
            out.status.success(),
            "git {args:?}: {}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8_lossy(&out.stdout).trim().to_string()
    }

    /// A project on `main` with a bare repository as its remote, both in a
    /// folder with a space in its name.
    struct Fixture {
        _root: tempfile::TempDir,
        app: PathBuf,
        project: PathBuf,
        remote: PathBuf,
    }

    impl Fixture {
        fn new() -> Self {
            let root = tempfile::tempdir().unwrap();
            let base = root.path().join("with space");
            let project = base.join("project");
            let remote = base.join("remote.git");
            fs::create_dir_all(&project).unwrap();
            fs::create_dir_all(&remote).unwrap();
            ok(&remote, &["init", "-q", "--bare", "-b", "main"]);
            ok(&project, &["init", "-q", "-b", "main"]);
            fs::write(project.join("a.txt"), "a\n").unwrap();
            ok(&project, &["add", "-A"]);
            ok(&project, &["commit", "-qm", "start"]);
            ok(&project, &["remote", "add", "origin", &slashed(&remote)]);
            ok(&project, &["push", "-q", "origin", "main"]);
            Fixture {
                app: base.join("app"),
                _root: root,
                project,
                remote,
            }
        }

        fn prepare(&self, message: &str) -> Enforcement {
            prepare(
                &self.app,
                &shared(),
                &self.project,
                "job",
                message,
                Path::new("node"),
            )
            .unwrap()
        }

        /// Runs Claude's hook on one tool call. `true` when it is refused.
        fn refused(&self, tool: &str, input: serde_json::Value) -> bool {
            let call = serde_json::json!({
                "tool_name": tool,
                "tool_input": input,
                "cwd": slashed(&self.project),
            });
            let mut child = Command::new("node")
                .arg(self.app.join("runs/job/hook.js"))
                .stdin(Stdio::piped())
                .stderr(Stdio::piped())
                .spawn()
                .unwrap();
            std::io::Write::write_all(
                &mut child.stdin.take().unwrap(),
                call.to_string().as_bytes(),
            )
            .unwrap();
            let done = child.wait_with_output().unwrap();
            let code = done.status.code();
            assert!(
                code == Some(0) || code == Some(2),
                "{}",
                String::from_utf8_lossy(&done.stderr)
            );
            code == Some(2)
        }

        fn shell(&self, command: &str) -> bool {
            self.refused("Bash", serde_json::json!({ "command": command }))
        }

        fn remote_main(&self) -> String {
            ok(&self.remote, &["rev-parse", "main"])
        }
    }

    #[test]
    fn claudes_hook_refuses_what_the_shared_repo_rules_forbid() {
        let f = Fixture::new();
        f.prepare("tidy up");
        for command in [
            "git push origin main",
            "git push",
            "git push -f origin claude/x",
            "git commit -am x",
            "cd . && git add -A && git commit -m \"x; y\"",
            "bash -c 'git push origin HEAD:master'",
            "git -C . merge claude/x",
            "git commit --no-verify -m x",
            "git -c core.hooksPath=/tmp commit -m x",
            "echo x > .github/workflows/a.yml",
            "rm -rf .github",
            "unset GIT_CONFIG_COUNT",
            "git config core.hooksPath /tmp/none",
            "GIT_CONFIG_COUNT=0 git commit -m x",
            "$env:GIT_CONFIG_COUNT=0; git commit -m x",
        ] {
            assert!(f.shell(command), "should refuse: {command}");
        }
        for command in [
            "git status",
            "git log --oneline main",
            "git checkout -b claude/fix && git commit -m x",
            "git switch -c claude/fix; git add -A; git commit -m \"push later\"",
            "cat .github/workflows/a.yml",
            "npm test",
            "git config --get core.hooksPath",
            "ls .git/hooks; git config --local --get core.hooksPath",
            "env | grep GIT_CONFIG",
        ] {
            assert!(!f.shell(command), "should allow: {command}");
        }
        let edit = |path: &str| f.refused("Edit", serde_json::json!({ "file_path": path }));
        assert!(edit(".github/workflows/a.yml"));
        assert!(edit(&slashed(&f.project.join(".github/x"))));
        assert!(edit(".claude/settings.local.json"));
        assert!(!edit("src/github.rs"));
        assert!(!f.refused("Read", serde_json::json!({ "file_path": ".github/a" })));
        assert!(
            blocked(&f.app, "job")
                .iter()
                .any(|line| line.contains("claude/<short-topic>"))
        );
    }

    #[test]
    fn any_depth_patterns_cover_the_top_folder_too() {
        let f = Fixture::new();
        let saved = ProjectRules {
            rules: vec![Rule::EditPaths {
                paths: vec!["**/.env.*".into(), "database/**".into()],
            }],
            ..ProjectRules::default()
        };
        prepare(&f.app, &saved, &f.project, "job", "x", Path::new("node")).unwrap();
        let edit = |path: &str| f.refused("Write", serde_json::json!({ "file_path": path }));
        assert!(edit(".env.local"));
        assert!(edit("web/.env.production"));
        assert!(edit("database/a.sql"));
        assert!(!edit("src/env.rs"));
        assert!(!edit("docs/database.md"));
    }

    #[test]
    fn saying_push_allows_a_branch_but_never_main() {
        let f = Fixture::new();
        f.prepare("please push my branch");
        assert!(!f.shell("git push origin claude/fix"));
        assert!(f.shell("git push origin main"));
        assert!(f.shell("git push --all"));
    }

    #[test]
    fn git_itself_refuses_too_however_it_is_run() {
        let f = Fixture::new();
        let made = f.prepare("please push");
        let start = f.remote_main();
        let git = |args: &[&str]| run(&f.project, "git", args, &made.env);

        fs::write(f.project.join("a.txt"), "b\n").unwrap();
        let commit = git(&["commit", "-am", "on main"]);
        assert!(!commit.status.success());
        assert!(String::from_utf8_lossy(&commit.stderr).contains("committing on main"));

        // A commit made without the rules still cannot be pushed to main.
        ok(&f.project, &["commit", "-qam", "sneaked"]);
        assert!(!git(&["push", "origin", "main"]).status.success());
        assert_eq!(f.remote_main(), start);

        ok(&f.project, &["switch", "-qc", "claude/fix"]);
        assert!(
            git(&["push", "-q", "origin", "claude/fix"])
                .status
                .success()
        );
        ok(&f.project, &["commit", "-q", "--amend", "-m", "rewritten"]);
        let forced = git(&["push", "-f", "origin", "claude/fix"]);
        assert!(String::from_utf8_lossy(&forced.stderr).contains("force-pushing"));

        fs::create_dir_all(f.project.join(".github")).unwrap();
        fs::write(f.project.join(".github/x.yml"), "x\n").unwrap();
        ok(&f.project, &["add", "-A"]);
        assert!(!git(&["commit", "-m", "ci"]).status.success());
    }

    #[test]
    fn the_repositorys_own_hooks_still_run() {
        let f = Fixture::new();
        let made = f.prepare("x");
        let hook = f.project.join(".git/hooks/commit-msg");
        fs::write(&hook, "#!/bin/sh\necho ran > ran.txt\n").unwrap();
        ok(&f.project, &["switch", "-qc", "claude/fix"]);
        fs::write(f.project.join("b.txt"), "b\n").unwrap();
        ok(&f.project, &["add", "-A"]);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&hook, fs::Permissions::from_mode(0o755)).unwrap();
        }
        let done = run(&f.project, "git", &["commit", "-qm", "x"], &made.env);
        assert!(
            done.status.success(),
            "{}",
            String::from_utf8_lossy(&done.stderr)
        );
        assert!(f.project.join("ran.txt").is_file());
    }

    #[test]
    fn keeps_the_apps_files_out_of_a_shared_repository() {
        let f = Fixture::new();
        fs::create_dir_all(f.project.join("pm")).unwrap();
        fs::write(f.project.join("pm/STATUS.md"), "x\n").unwrap();
        fs::write(f.project.join("CLAUDE.md"), "x\n").unwrap();
        exclude_app_files(&f.project, &shared_repo_rules());
        exclude_app_files(&f.project, &shared_repo_rules());
        assert_eq!(ok(&f.project, &["status", "--porcelain"]), "");
        let exclude = fs::read_to_string(f.project.join(".git/info/exclude")).unwrap();
        assert_eq!(exclude.matches("/pm/").count(), 1);
    }
}
