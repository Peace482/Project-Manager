import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { rememberedWork } from './server-down';

const CHECK_MS = 3000;
/** Past this, a restart is taking longer than it should. */
const SLOW_MINUTES = 10;

/**
 * Shown in place of a bare "Internal Server Error": why the page cannot load,
 * and what to do. It watches for the server and reloads the page's information
 * once it is back.
 */
export function ServerDownNotice() {
  const queryClient = useQueryClient();
  const [minutes, setMinutes] = useState(0);
  const work = rememberedWork();

  useEffect(() => {
    const since = Date.now();
    const timer = setInterval(async () => {
      setMinutes(Math.floor((Date.now() - since) / 60_000));
      const back = await fetch('/api/health')
        .then((response) => response.ok)
        .catch(() => false);
      if (back) void queryClient.invalidateQueries();
    }, CHECK_MS);
    return () => clearInterval(timer);
  }, [queryClient]);

  return (
    <div
      role="status"
      className="space-y-1 rounded-sm border border-l-4 border-l-brand bg-secondary p-base text-sm text-high"
    >
      <p className="font-semibold">
        {work.length > 0
          ? 'Work is being done, and the app’s server is restarting'
          : 'The app’s server is not answering yet'}
      </p>
      {work.map((one) => (
        <p key={one.project}>
          Last seen working in {one.project}: {one.task}
        </p>
      ))}
      <p>
        Nothing is lost: your projects, messages and sends are saved on this PC,
        and a send keeps working while the server is away.
      </p>
      <p className="text-low">
        {work.length > 0
          ? 'When a send changes the app itself, the server rebuilds, which takes a few minutes. '
          : 'It may still be starting, or rebuilding after a change to the app. '}
        This page comes back by itself.
      </p>
      {minutes >= SLOW_MINUTES && (
        <p className="text-low">
          It has been {minutes} minutes, which is longer than usual. Run the
          stop script and then the start shortcut. If it still does not come
          back, the new code may be broken: open Claude Code in VS Code and say
          “the Project Manager server will not start”.
        </p>
      )}
    </div>
  );
}
