// Sound handling for the mic button, kept apart from the button so it can be
// tested without a microphone.

/** The sample rate whisper.cpp reads. */
export const WHISPER_RATE = 16000;

/** Loudest sample below this counts as no sound at all. */
const SILENCE_PEAK = 0.01;

/**
 * True when nothing was said. Whisper makes up words (such as "you") for
 * silence, so a silent recording is never sent to it.
 */
export function isSilent(samples: Float32Array): boolean {
  return samples.every((sample) => Math.abs(sample) < SILENCE_PEAK);
}

/** A 16-bit mono WAV file holding the samples. */
export function encodeWav(samples: Float32Array, rate: number): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true); // size of this block
  view.setUint16(20, 1, true); // plain PCM
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per sample
  view.setUint16(34, 16, true); // bits per sample
  writeText(36, 'data');
  view.setUint32(40, dataBytes, true);

  samples.forEach((sample, i) => {
    const clipped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(clipped * 0x7fff), true);
  });
  return buffer;
}

/** Adds spoken words after what is already in the message box. */
export function appendSpoken(current: string, spoken: string): string {
  if (!spoken) return current;
  if (!current) return spoken;
  return /\s$/.test(current) ? current + spoken : `${current} ${spoken}`;
}

/** Recording length as minutes and seconds, for example `1:05`. */
export function formatLength(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Height of a resting dot, and of the tallest line, in pixels. */
export const DOT_HEIGHT = 4;
export const LINE_HEIGHT = 32;

/** How tall to draw one moment of sound: a dot when quiet, a line when loud. */
export function barHeight(samples: Float32Array): number {
  const power = samples.reduce((sum, sample) => sum + sample * sample, 0);
  const loudness = Math.sqrt(power / (samples.length || 1));
  if (loudness < 0.01) return DOT_HEIGHT;
  // Speech is mostly quieter than 0.2, so that already fills the height.
  const share = Math.min(1, loudness / 0.2);
  return Math.round(DOT_HEIGHT + share * (LINE_HEIGHT - DOT_HEIGHT));
}
