// Every place that sends a message offers the same choice while work is
// running: add to it (the default), tell it now, or start another agent. A new
// input gets all three by using `useRoute` and showing `choice` beside its send button.

import { createContext, useContext, useId, useState } from 'react';

/** Most sends one project can run at once. Matches the server. */
export const MAX_SENDS = 4;

/** How many sends of this project are running. */
export const RunningSends = createContext(0);

type Where = 'add' | 'now' | 'new';

/** `canTell` is false for sends that could never interrupt, like pictures. */
export function useRoute({ canTell = true } = {}) {
  const running = useContext(RunningSends);
  const [wanted, setWanted] = useState<Where>('add');
  const name = useId();
  const newAgent = wanted === 'new' && running > 0;
  const full = running >= MAX_SENDS;

  const option = (value: Where, label: string) => (
    <label className="flex items-center gap-half">
      <input
        type="radio"
        name={name}
        checked={wanted === value}
        onChange={() => setWanted(value)}
      />
      {label}
    </label>
  );
  const choice = running > 0 && (
    <div
      role="radiogroup"
      aria-label="Where this goes"
      className="flex flex-wrap items-center gap-base text-sm text-high"
    >
      {option('add', 'Add to the running work')}
      {canTell && option('now', 'Tell it now')}
      {option('new', 'New agent')}
      {newAgent && full && (
        <span className="text-xs text-low">
          {MAX_SENDS} are running already.
        </span>
      )}
      {wanted === 'add' && (
        <span className="w-full text-xs text-low">
          Read after the current step.
        </span>
      )}
      {wanted === 'now' && (
        <span className="w-full text-xs text-low">
          Stops the current step, then carries on with this in mind.
        </span>
      )}
    </div>
  );

  return {
    newAgent,
    /** True when the running work should be interrupted to read this. */
    now: wanted === 'now' && running > 0,
    /** True when a new agent is asked for and there is no room for one. */
    blocked: newAgent && full,
    choice,
  };
}
