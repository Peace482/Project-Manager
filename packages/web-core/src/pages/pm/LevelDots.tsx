import { useEffect, useState } from 'react';
import { barHeight, DOT_HEIGHT } from './voice-audio';

/** How many moments are on screen, and how often a new one is added. */
const BARS = 48;
const STEP_MS = 80;

/**
 * A row of small dots that grow into upright lines as the voice gets louder.
 * The newest is on the right. It only listens to the sound; nothing is kept.
 */
export function LevelDots({ stream }: { stream: MediaStream }) {
  const [heights, setHeights] = useState<number[]>(() =>
    Array<number>(BARS).fill(DOT_HEIGHT)
  );

  useEffect(() => {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    const source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    // The browser may start it paused after asking for the microphone.
    void context.resume();
    const samples = new Float32Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const next = barHeight(samples);
      setHeights((current) => [...current.slice(1), next]);
    }, STEP_MS);
    return () => {
      clearInterval(timer);
      source.disconnect();
      void context.close();
    };
  }, [stream]);

  return (
    <div
      aria-hidden="true"
      className="flex h-8 min-w-0 flex-1 items-center justify-end gap-[3px] overflow-hidden"
    >
      {heights.map((height, index) => (
        <span
          key={index}
          className="w-1 shrink-0 rounded-full bg-current text-high"
          style={{ height }}
        />
      ))}
    </div>
  );
}
