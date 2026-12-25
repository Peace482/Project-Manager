import { encodeWav, isSilent, WHISPER_RATE } from './voice-audio';

/** The sound files the button takes. */
export const SOUND_FILES = '.m4a,.mp3,.wav,.ogg';

/** Longest piece sent to whisper at once; the server takes a bit more. */
export const PIECE_SECONDS = 10 * 60;
/** How far back from a piece's end to look for a pause to cut at. */
const LOOK_BACK_SECONDS = 20;

/**
 * Cuts long sound into pieces, each no longer than `longest` samples. A cut is
 * made at the quietest moment near the end, so words are not chopped in half.
 */
export function splitSamples(
  samples: Float32Array,
  longest: number,
  lookBack: number,
  window: number
): Float32Array[] {
  const pieces: Float32Array[] = [];
  let start = 0;
  while (samples.length - start > longest) {
    const end = start + longest;
    let cut = end;
    let quietest = Infinity;
    for (let at = end - lookBack; at + window <= end; at += window) {
      let power = 0;
      for (let i = at; i < at + window; i++) power += samples[i] * samples[i];
      if (power < quietest) {
        quietest = power;
        cut = at + Math.floor(window / 2);
      }
    }
    pieces.push(samples.subarray(start, cut));
    start = cut;
  }
  pieces.push(samples.subarray(start));
  return pieces;
}

/** The sound in a file as mono samples at whisper's rate. Stays in the page. */
async function decode(file: Blob): Promise<Float32Array> {
  // Decoding in a 16 kHz context also converts the sound to that rate.
  const context = new OfflineAudioContext(1, 1, WHISPER_RATE);
  const audio = await context.decodeAudioData(await file.arrayBuffer());
  const mono = new Float32Array(audio.length);
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const data = audio.getChannelData(channel);
    for (let i = 0; i < data.length; i++) {
      mono[i] += data[i] / audio.numberOfChannels;
    }
  }
  return mono;
}

/**
 * The words in a sound file, using the given transcriber for each piece. Empty
 * when nothing was said.
 */
export async function fileToText(
  file: Blob,
  transcribe: (wav: Blob) => Promise<{ text: string }>,
  onProgress: (done: number, total: number) => void
): Promise<string> {
  let samples: Float32Array;
  try {
    samples = await decode(file);
  } catch {
    throw new Error('this file could not be read as sound.');
  }
  const pieces = splitSamples(
    samples,
    PIECE_SECONDS * WHISPER_RATE,
    LOOK_BACK_SECONDS * WHISPER_RATE,
    WHISPER_RATE / 5
  );
  const words: string[] = [];
  for (const [index, piece] of pieces.entries()) {
    onProgress(index, pieces.length);
    if (isSilent(piece)) continue;
    const wav = new Blob([encodeWav(piece, WHISPER_RATE)], {
      type: 'audio/wav',
    });
    const { text } = await transcribe(wav);
    if (text) words.push(text);
  }
  return words.join(' ');
}
