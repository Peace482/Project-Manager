import { createFileRoute } from '@tanstack/react-router';
import { PmProjectsPage } from '@/pages/pm/PmProjectsPage';

export const Route = createFileRoute('/_app/pm')({
  component: PmProjectsPage,
});
