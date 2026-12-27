// Every place that sends a message offers the same choice while work is
// running: add to it (the default), or start another agent. A new input gets
// both by using `useRoute` and showing `choice` beside its send button.

import { createContext, useContext, useId, useState } from 'react';

/** Most sends one project can run at once. Matches the server. */
export const MAX_SENDS = 4;

/** How many sends of this project are running. */
export const RunningSends = createContext(0);

export function useRoute() {
  const running = useContext(RunningSends);
  const [wanted, setWanted] = useState(false);
  const name = useId();
  const newAgent = wanted && running > 0;
  const full = running >= MAX_SENDS;

  const option = (value: boolean, label: string) => (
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
      {option(false, 'Add to the running work')}
      {option(true, 'New agent')}
      {newAgent && full && (
        <span className="text-xs text-low">
          {MAX_SENDS} are running already.
        </span>
      )}
    </div>
  );

  return {
    newAgent,
    /** True when a new agent is asked for and there is no room for one. */
    blocked: newAgent && full,
    choice,
  };
}
