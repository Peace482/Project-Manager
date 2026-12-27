import type { Added } from 'shared/types';

/** In plain words, what happened to a message added to running work. */
export function addedNote(added: Added): string {
  switch (added.state) {
    case 'waiting':
      return 'Added to the running work. Claude reads it after its current step.';
    case 'later':
      return 'Added. It starts when the running work finishes.';
    case 'read':
      return 'Added to the running work, and read. The answer is under that message.';
    case 'dropped':
      return 'Not read: that work ended first. Write it again if you still want it.';
  }
}
