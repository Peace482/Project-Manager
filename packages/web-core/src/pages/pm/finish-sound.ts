// The sound played when a send finishes: a built-in one, or the owner's own
// sound or video file (only its sound plays). Kept in this browser.
import { useEffect, useRef } from 'react';
import type { JobView } from 'shared/types';

/** Built-in sounds, as notes: [pitch in Hz, start in seconds, length]. */
const BUILT_IN = {
  chime: [
    [659, 0, 0.35],
    [880, 0.18, 0.5],
  ],
  bell: [
    [1047, 0, 0.9],
    [1568, 0, 0.6],
  ],
  pop: [[420, 0, 0.09]],
  fanfare: [
    [523, 0, 0.18],
    [659, 0.16, 0.18],
    [784, 0.32, 0.18],
    [1047, 0.48, 0.55],
  ],
} satisfies Record<string, [number, number, number][]>;

export const SOUND_CHOICES = [
  { value: 'off', label: 'No sound' },
  { value: 'chime', label: 'Chime' },
  { value: 'bell', label: 'Bell' },
  { value: 'pop', label: 'Pop' },
  { value: 'fanfare', label: 'Fanfare' },
  { value: 'own', label: 'My own file' },
] as const;

export type SoundChoice = (typeof SOUND_CHOICES)[number]['value'];

const CHOICE_KEY = 'pm-finish-sound';
const NAME_KEY = 'pm-finish-sound-name';
/** A long song or video is cut off after this. */
const MAX_PLAY_MS = 8000;

export function savedChoice(): SoundChoice {
  const saved = localStorage.getItem(CHOICE_KEY);
  return SOUND_CHOICES.find((one) => one.value === saved)?.value ?? 'off';
}

export const saveChoice = (choice: SoundChoice) =>
  localStorage.setItem(CHOICE_KEY, choice);

export const ownFileName = () => localStorage.getItem(NAME_KEY);

/** The owner's file is too big for localStorage, so it goes in IndexedDB. */
function store<T>(
  mode: IDBTransactionMode,
  run: (files: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('pm-sounds', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const transaction = open.result.transaction('files', mode);
      const request = run(transaction.objectStore('files'));
      transaction.oncomplete = () => {
        open.result.close();
        resolve(request.result);
      };
      transaction.onerror = () => reject(transaction.error);
    };
  });
}

export async function saveOwnFile(file: File) {
  await store('readwrite', (files) => files.put(file, 'own'));
  localStorage.setItem(NAME_KEY, file.name);
}

/** Plays the chosen sound. Rejects when an own file cannot be played. */
export async function playSound(choice: SoundChoice = savedChoice()) {
  if (choice === 'off') return;
  if (choice === 'own') {
    const file = await store<Blob | undefined>('readonly', (files) =>
      files.get('own')
    );
    if (!file) return;
    const url = URL.createObjectURL(file);
    // An audio element plays the sound of a video file too.
    const audio = new Audio(url);
    const stop = () => {
      audio.pause();
      URL.revokeObjectURL(url);
    };
    audio.onended = stop;
    setTimeout(stop, MAX_PLAY_MS);
    await audio.play();
    return;
  }
  const context = new AudioContext();
  for (const [pitch, start, length] of BUILT_IN[choice]) {
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    const at = context.currentTime + start;
    oscillator.frequency.value = pitch;
    volume.gain.setValueAtTime(0.2, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + length);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + length);
  }
  setTimeout(() => void context.close(), 2000);
}

/**
 * True when a send that was running has since finished or failed. One the
 * owner stopped is not news to them.
 */
export function justFinished(
  wasRunning: ReadonlySet<string>,
  jobs: JobView[]
): boolean {
  return jobs.some(
    (job) =>
      wasRunning.has(job.id) && (job.state === 'done' || job.state === 'failed')
  );
}

/** Plays the chosen sound each time a send in this list finishes. */
export function useFinishSound(jobs: JobView[] | undefined) {
  const running = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!jobs) return;
    if (justFinished(running.current, jobs)) {
      // A browser may refuse sound before the page has been clicked.
      playSound().catch(() => {});
    }
    running.current = new Set(
      jobs.filter((job) => job.state === 'running').map((job) => job.id)
    );
  }, [jobs]);
}
