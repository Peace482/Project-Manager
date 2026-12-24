import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderSimpleIcon } from '@phosphor-icons/react';
import { pmApi } from '@/shared/lib/api';
import { FolderPickerDialog } from '@/shared/dialogs/shared/FolderPickerDialog';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import type { ProjectView } from 'shared/types';
import { ProjectCard } from './ProjectCard';
import { ERROR_TEXT } from './colors';
import { ServerDownNotice } from './ServerDownNotice';
import { isServerDown } from './server-down';

const PM_PROJECTS_KEY = ['pm-projects'];

export function PmProjectsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [folderPath, setFolderPath] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const {
    data: projects,
    isLoading,
    error: listError,
  } = useQuery({
    queryKey: PM_PROJECTS_KEY,
    queryFn: pmApi.listProjects,
  });

  const createMutation = useMutation({
    mutationFn: pmApi.createProject,
    onSuccess: () => {
      setName('');
      setFolderPath('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: PM_PROJECTS_KEY });
    },
    onError: (err: Error) => {
      setFormError(err.message || 'Could not create the project.');
    },
  });

  const handleBrowse = async () => {
    const selected = await FolderPickerDialog.show({
      title: 'Choose a project folder',
      description: 'Pick the folder this project lives in.',
      value: folderPath,
    });
    if (selected) setFolderPath(selected);
  };

  const handleCreate = () => {
    setFormError(null);
    createMutation.mutate({ name, folder_path: folderPath });
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 p-base">
      <header className="flex items-center gap-2">
        <FolderSimpleIcon className="size-icon-base" weight="bold" />
        <h1 className="text-xl font-semibold text-high">My Projects</h1>
      </header>

      <section className="space-y-3 rounded-sm border p-base">
        <h2 className="text-base font-medium text-high">New project</h2>

        <label className="block space-y-1">
          <span className="text-sm text-low">Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="For example: Kitchen renovation"
            className="w-full rounded-sm border bg-secondary px-base py-half text-high"
          />
        </label>

        <div className="space-y-1">
          <span className="text-sm text-low">Folder</span>
          <div className="flex gap-2">
            <input
              type="text"
              value={folderPath}
              onChange={(e) => setFolderPath(e.target.value)}
              placeholder="C:\Projects\Kitchen"
              className="min-w-0 flex-1 rounded-sm border bg-secondary px-base py-half text-high"
            />
            <PrimaryButton variant="secondary" onClick={handleBrowse}>
              Browse
            </PrimaryButton>
          </div>
          <p className="text-xs text-low">
            The folder is created if it does not exist. Existing files are left
            alone.
          </p>
        </div>

        {formError && (
          <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
            {formError}
          </p>
        )}

        <PrimaryButton
          variant="default"
          onClick={handleCreate}
          disabled={createMutation.isPending}
        >
          {createMutation.isPending ? 'Creating…' : 'Create project'}
        </PrimaryButton>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-medium text-high">Your projects</h2>
        {isLoading && <p className="text-low">Loading…</p>}
        {isServerDown(listError) && <ServerDownNotice />}
        {listError && !isServerDown(listError) && (
          <p className={`${ERROR_TEXT}`}>
            Could not load projects: {(listError as Error).message}
          </p>
        )}
        {!isLoading && !listError && projects?.length === 0 && (
          <p className="text-low">No projects yet. Create one above.</p>
        )}
        <ul className="space-y-2">
          {projects?.map((project: ProjectView) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </ul>
      </section>

      <footer className="border-t pt-base text-xs text-low">
        Project Manager is a modified version of{' '}
        <a
          href="https://github.com/BloopAI/vibe-kanban"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          Vibe Kanban
        </a>{' '}
        by BloopAI, under the Apache License 2.0.
      </footer>
    </div>
  );
}
