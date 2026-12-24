//! Temporary Git worktrees for sends that overlap, and combining their changes
//! back into the project's folder.
//!
//! Nothing here adds a commit to any branch or touches the project's index. The
//! folder's state, uncommitted work included, is recorded as loose commits, and
//! a three-way merge of those is written back as ordinary file changes.

use std::{
    fs,
    path::{Path, PathBuf},
    process::{Command, Output},
};

/// Left out of every recorded state: the app's own inbox and send jobs.
const LEFT_OUT: [&str; 2] = ["pm/inbox", "pm/jobs"];

/// The result of combining a worktree's changes with the folder's.
#[derive(Debug)]
pub struct Merge {
    /// The folder as it was when merged.
    pub ours: String,
    /// The combined tree. Conflicted files in it hold conflict markers.
    pub tree: String,
    pub conflicts: Vec<String>,
}

fn run(dir: &Path, args: &[&str], index: Option<&Path>) -> Result<Output, String> {
    let mut command = Command::new("git");
    command
        .arg("-C")
        .arg(dir)
        .args(args)
        .env("GIT_AUTHOR_NAME", "Project Manager")
        .env("GIT_AUTHOR_EMAIL", "pm@localhost")
        .env("GIT_COMMITTER_NAME", "Project Manager")
        .env("GIT_COMMITTER_EMAIL", "pm@localhost");
    if let Some(index) = index {
        command.env("GIT_INDEX_FILE", index);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
        .output()
        .map_err(|e| format!("Could not run git: {e}"))
}

fn git(dir: &Path, args: &[&str], index: Option<&Path>) -> Result<String, String> {
    let output = run(dir, args, index)?;
    if !output.status.success() {
        return Err(format!(
            "git {} failed: {}",
            args.first().unwrap_or(&""),
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }
    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

/// True when `folder` is the top of a Git repository with at least one commit.
/// Other folders cannot have worktrees, so their sends share the folder.
pub fn usable(folder: &Path) -> bool {
    git(folder, &["rev-parse", "--show-prefix"], None).is_ok_and(|prefix| prefix.trim().is_empty())
        && git(folder, &["rev-parse", "--verify", "HEAD"], None).is_ok()
}

/// Records the folder's files as they are now and returns that commit. Uses a
/// copy of the index in `scratch`, so the real one is not changed.
pub fn snapshot(folder: &Path, scratch: &Path) -> Result<String, String> {
    let index = scratch.join("snapshot.index");
    let real = git(folder, &["rev-parse", "--git-path", "index"], None)?;
    // A copy of the real index saves hashing every unchanged file again.
    let _ = fs::remove_file(&index);
    let _ = fs::copy(folder.join(real.trim()), &index);

    git(folder, &["add", "-A"], Some(&index))?;
    // The plan files travel with a send even where the project keeps them out
    // of its repository.
    for own in ["pm", "CLAUDE.md"] {
        if folder.join(own).exists() {
            git(folder, &["add", "-A", "-f", "--", own], Some(&index))?;
        }
    }
    // Taken out afterwards: naming an ignored folder in `add` is an error.
    let mut drop = vec!["rm", "-r", "-q", "--cached", "--ignore-unmatch", "--"];
    drop.extend(LEFT_OUT);
    git(folder, &drop, Some(&index))?;
    let tree = git(folder, &["write-tree"], Some(&index))?;
    let _ = fs::remove_file(&index);
    commit(folder, tree.trim(), "HEAD")
}

fn commit(folder: &Path, tree: &str, parent: &str) -> Result<String, String> {
    let args = ["commit-tree", tree, "-p", parent, "-m", "send snapshot"];
    Ok(git(folder, &args, None)?.trim().to_string())
}

/// Makes a worktree at `path` holding the files of `commit`.
pub fn create(folder: &Path, path: &Path, commit: &str) -> Result<(), String> {
    let path = path.to_string_lossy();
    git(
        folder,
        &["worktree", "add", "--quiet", "--detach", &path, commit],
        None,
    )?;
    Ok(())
}

/// Deletes a worktree. Failing only leaves a temporary folder behind.
pub fn remove(folder: &Path, path: &Path) {
    let path = path.to_string_lossy();
    let _ = git(folder, &["worktree", "remove", "--force", &path], None);
}

/// Merges what changed in `worktree` since `base` with what changed in `folder`
/// since `base`. Writes nothing to either.
pub fn merge(folder: &Path, worktree: &Path, base: &str, scratch: &Path) -> Result<Merge, String> {
    let theirs = snapshot(worktree, scratch)?;
    let ours = snapshot(folder, scratch)?;
    let base = format!("--merge-base={base}");
    let output = run(
        folder,
        &[
            "merge-tree",
            "--write-tree",
            "--name-only",
            "--no-messages",
            "-z",
            &base,
            &ours,
            &theirs,
        ],
        None,
    )?;
    // Exit code 1 means there are conflicts; anything above is a failure.
    if !matches!(output.status.code(), Some(0 | 1)) {
        return Err(format!(
            "git merge-tree failed: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let mut parts = text.split('\0').filter(|part| !part.is_empty());
    let tree = parts
        .next()
        .ok_or("git merge-tree gave no result.")?
        .to_string();
    let conflicts = parts.map(String::from).collect();
    Ok(Merge {
        ours,
        tree,
        conflicts,
    })
}

/// Writes the merged files into the folder and returns their names.
pub fn apply(folder: &Path, merge: &Merge) -> Result<Vec<String>, String> {
    let diff = git(
        folder,
        &[
            "diff-tree",
            "-r",
            "-z",
            "--no-renames",
            "--name-status",
            &merge.ours,
            &merge.tree,
        ],
        None,
    )?;
    let mut parts = diff.split('\0');
    let mut written = Vec::new();
    let mut deleted = Vec::new();
    while let (Some(status), Some(name)) = (parts.next(), parts.next()) {
        match status {
            "D" => deleted.push(name.to_string()),
            _ => written.push(name.to_string()),
        }
    }
    let source = format!("--source={}", merge.tree);
    // In groups, to stay under the length limit of a command line.
    for group in written.chunks(50) {
        let mut args = vec![
            "--literal-pathspecs",
            "restore",
            &source,
            "--worktree",
            "--",
        ];
        args.extend(group.iter().map(String::as_str));
        git(folder, &args, None)?;
    }
    for name in &deleted {
        match fs::remove_file(folder.join(name)) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                return Err(format!("Could not delete {name}: {e}"));
            }
            _ => {}
        }
    }
    written.extend(deleted);
    written.sort();
    Ok(written)
}

/// Puts the merged files, conflict markers and all, into the worktree so they
/// can be sorted out there. The next merge uses `merge.ours` as its base.
pub fn load_merge(worktree: &Path, merge: &Merge) -> Result<(), String> {
    let commit = commit(worktree, &merge.tree, &merge.ours)?;
    git(worktree, &["reset", "--quiet", "--hard", &commit], None)?;
    git(worktree, &["clean", "--quiet", "-fd"], None)?;
    Ok(())
}

/// The conflicted files that cannot be combined by editing: binary ones.
pub fn binary_files(worktree: &Path, names: &[String]) -> Vec<String> {
    names
        .iter()
        .filter(|name| fs::read(worktree.join(name)).is_ok_and(|bytes| bytes.contains(&0)))
        .cloned()
        .collect()
}

/// The files that still hold conflict markers.
pub fn unresolved(worktree: &Path, names: &[String]) -> Vec<String> {
    names
        .iter()
        .filter(|name| {
            fs::read_to_string(worktree.join(name)).is_ok_and(|text| {
                text.lines().any(|line| line.starts_with("<<<<<<< "))
                    && text.lines().any(|line| line.starts_with(">>>>>>> "))
            })
        })
        .cloned()
        .collect()
}

/// Where a send's worktree goes: outside the project, so nothing in the project
/// picks up the copy.
pub fn path_for(job_id: &str) -> PathBuf {
    std::env::temp_dir().join("pm-trees").join(job_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Repo {
        dir: tempfile::TempDir,
    }

    impl Repo {
        fn new() -> Self {
            let repo = Repo {
                dir: tempfile::tempdir().unwrap(),
            };
            fs::create_dir_all(repo.folder()).unwrap();
            git(&repo.folder(), &["init", "--quiet"], None).unwrap();
            git(&repo.folder(), &["config", "core.autocrlf", "false"], None).unwrap();
            repo.write("pm/.gitignore", "inbox/\njobs/\n");
            repo.write("a.txt", "one\ntwo\nthree\nfour\nfive\n");
            repo.write("old.txt", "old\n");
            git(&repo.folder(), &["add", "-A"], None).unwrap();
            git(&repo.folder(), &["commit", "--quiet", "-m", "start"], None).unwrap();
            repo
        }

        fn folder(&self) -> PathBuf {
            self.dir.path().join("project")
        }

        fn tree(&self) -> PathBuf {
            self.dir.path().join("tree")
        }

        fn write(&self, name: &str, text: &str) {
            let path = self.folder().join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, text).unwrap();
        }

        fn read(&self, name: &str) -> String {
            fs::read_to_string(self.folder().join(name)).unwrap()
        }

        /// Starts a worktree from the folder as it is now.
        fn branch_off(&self) -> String {
            let base = snapshot(&self.folder(), self.dir.path()).unwrap();
            create(&self.folder(), &self.tree(), &base).unwrap();
            base
        }

        fn merge(&self, base: &str) -> Merge {
            merge(&self.folder(), &self.tree(), base, self.dir.path()).unwrap()
        }

        fn history(&self) -> String {
            git(&self.folder(), &["log", "--all", "--oneline"], None).unwrap()
        }
    }

    #[test]
    fn combines_changes_to_the_same_file_without_committing() {
        let repo = Repo::new();
        repo.write("new.txt", "not committed yet\n");
        repo.write("pm/inbox/m.md", "private\n");
        let history = repo.history();

        let base = repo.branch_off();
        let tree = repo.tree();
        // The worktree has uncommitted files, but not the inbox.
        assert!(tree.join("new.txt").is_file());
        assert!(!tree.join("pm/inbox").exists());

        fs::write(tree.join("a.txt"), "one\ntwo\nthree\nfour\nFIVE\n").unwrap();
        fs::write(tree.join("added here.txt"), "x\n").unwrap();
        fs::remove_file(tree.join("old.txt")).unwrap();
        repo.write("a.txt", "ONE\ntwo\nthree\nfour\nfive\n");

        let merged = repo.merge(&base);
        assert!(merged.conflicts.is_empty());
        let changed = apply(&repo.folder(), &merged).unwrap();

        assert_eq!(changed, vec!["a.txt", "added here.txt", "old.txt"]);
        assert_eq!(repo.read("a.txt"), "ONE\ntwo\nthree\nfour\nFIVE\n");
        assert_eq!(repo.read("added here.txt"), "x\n");
        assert!(!repo.folder().join("old.txt").exists());
        assert_eq!(repo.read("pm/inbox/m.md"), "private\n");
        // No branch gained a commit.
        remove(&repo.folder(), &tree);
        assert_eq!(repo.history(), history);
    }

    #[test]
    fn a_conflict_is_sorted_out_in_the_worktree_then_merged() {
        let repo = Repo::new();
        let base = repo.branch_off();
        let tree = repo.tree();
        fs::write(tree.join("a.txt"), "theirs\n").unwrap();
        repo.write("a.txt", "ours\n");

        let merged = repo.merge(&base);
        assert_eq!(merged.conflicts, vec!["a.txt"]);
        load_merge(&tree, &merged).unwrap();
        // The folder is left alone until the conflict is sorted out.
        assert_eq!(repo.read("a.txt"), "ours\n");
        assert_eq!(unresolved(&tree, &merged.conflicts), vec!["a.txt"]);
        assert!(binary_files(&tree, &merged.conflicts).is_empty());

        fs::write(tree.join("a.txt"), "ours and theirs\n").unwrap();
        assert!(unresolved(&tree, &merged.conflicts).is_empty());
        let again = repo.merge(&merged.ours);
        assert!(again.conflicts.is_empty());
        apply(&repo.folder(), &again).unwrap();
        assert_eq!(repo.read("a.txt"), "ours and theirs\n");
    }

    #[test]
    fn a_plain_folder_cannot_use_worktrees() {
        let dir = tempfile::tempdir().unwrap();
        assert!(!usable(dir.path()));
        let repo = Repo::new();
        assert!(usable(&repo.folder()));
        assert!(!usable(&repo.folder().join("pm")));
    }
}
