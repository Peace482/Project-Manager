use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};
use ts_rs::TS;
use uuid::Uuid;

#[derive(Debug, Clone, FromRow, Serialize, Deserialize, TS)]
pub struct PmProject {
    pub id: Uuid,
    pub name: String,
    pub folder_path: String,
    #[ts(type = "Date")]
    pub created_at: DateTime<Utc>,
    #[ts(type = "Date")]
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, TS)]
pub struct CreatePmProject {
    pub name: String,
    pub folder_path: String,
}

impl PmProject {
    pub async fn find_all(pool: &SqlitePool) -> Result<Vec<Self>, sqlx::Error> {
        sqlx::query_as::<_, Self>(
            "SELECT id, name, folder_path, created_at, updated_at
             FROM pm_projects
             ORDER BY created_at DESC",
        )
        .fetch_all(pool)
        .await
    }

    pub async fn find_by_folder(
        pool: &SqlitePool,
        folder_path: &str,
    ) -> Result<Option<Self>, sqlx::Error> {
        sqlx::query_as::<_, Self>(
            "SELECT id, name, folder_path, created_at, updated_at
             FROM pm_projects
             WHERE folder_path = $1",
        )
        .bind(folder_path)
        .fetch_optional(pool)
        .await
    }

    pub async fn find_by_id(pool: &SqlitePool, id: Uuid) -> Result<Option<Self>, sqlx::Error> {
        sqlx::query_as::<_, Self>(
            "SELECT id, name, folder_path, created_at, updated_at
             FROM pm_projects
             WHERE id = $1",
        )
        .bind(id)
        .fetch_optional(pool)
        .await
    }

    /// The Claude Code session this project's messages continue, if any.
    pub async fn session_id(pool: &SqlitePool, id: Uuid) -> Result<Option<String>, sqlx::Error> {
        let row: Option<(Option<String>,)> =
            sqlx::query_as("SELECT claude_session_id FROM pm_projects WHERE id = $1")
                .bind(id)
                .fetch_optional(pool)
                .await?;
        Ok(row.and_then(|(session,)| session))
    }

    pub async fn set_session_id(
        pool: &SqlitePool,
        id: Uuid,
        session: &str,
    ) -> Result<(), sqlx::Error> {
        sqlx::query("UPDATE pm_projects SET claude_session_id = $1 WHERE id = $2")
            .bind(session)
            .bind(id)
            .execute(pool)
            .await?;
        Ok(())
    }

    /// Forgets the session, so the next send starts a new one.
    pub async fn clear_session_id(pool: &SqlitePool, id: Uuid) -> Result<(), sqlx::Error> {
        sqlx::query("UPDATE pm_projects SET claude_session_id = NULL WHERE id = $1")
            .bind(id)
            .execute(pool)
            .await?;
        Ok(())
    }

    /// Removes the project from the list. Its folder is not touched.
    pub async fn delete(pool: &SqlitePool, id: Uuid) -> Result<(), sqlx::Error> {
        sqlx::query("DELETE FROM pm_projects WHERE id = $1")
            .bind(id)
            .execute(pool)
            .await?;
        Ok(())
    }

    pub async fn create(
        pool: &SqlitePool,
        id: Uuid,
        name: &str,
        folder_path: &str,
    ) -> Result<Self, sqlx::Error> {
        sqlx::query_as::<_, Self>(
            "INSERT INTO pm_projects (id, name, folder_path)
             VALUES ($1, $2, $3)
             RETURNING id, name, folder_path, created_at, updated_at",
        )
        .bind(id)
        .bind(name)
        .bind(folder_path)
        .fetch_one(pool)
        .await
    }
}
