-- Project Manager: projects that point at a folder on this computer.
-- Kept separate from the original `projects` table.
CREATE TABLE pm_projects (
    id          BLOB PRIMARY KEY,
    name        TEXT NOT NULL,
    folder_path TEXT NOT NULL UNIQUE,
    created_at  TEXT NOT NULL DEFAULT (datetime('now', 'subsec')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now', 'subsec'))
);
