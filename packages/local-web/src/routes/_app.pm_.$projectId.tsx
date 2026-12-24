import { createFileRoute } from '@tanstack/react-router';
import { PmProjectInboxPage } from '@/pages/pm/PmProjectInboxPage';

export const Route = createFileRoute('/_app/pm_/$projectId')({
  component: PmProjectInboxPage,
});
