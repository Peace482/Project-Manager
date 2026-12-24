-- Claude Code session id for each Project Manager project, so follow-up
-- messages continue the same conversation.
ALTER TABLE pm_projects ADD COLUMN claude_session_id TEXT;
