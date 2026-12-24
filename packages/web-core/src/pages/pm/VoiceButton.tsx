import { useEffect, useRef, useState } from 'react';
import { MicrophoneIcon, StopIcon, XIcon } from '@phosphor-icons/react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import { pmApi } from '@/shared/lib/api';
import { LevelDots } from './LevelDots';
import { encodeWav, formatLength, isSilent, WHISPER_RATE } from './voice-audio';
import { ERROR_TEXT } from './colors';

/** Longest single recording. The server accepts a little more than this. */
const MAX_SECONDS = 10 * 60;

type Phase = 'idle' | 'starting' | 'recording' | 'working';

/** Turns what the browser recorded into the WAV file whisper reads. */
async function toWav(recording: Blob): Promise<Blob | null> {
  // Decoding in a 16 kHz context also converts the sound to that rate.
  const context = new OfflineAudioContext(1, 1, WHISPER_RATE);
  const audio = await context.decodeAudioData(await recording.arrayBuffer());
  const samples = audio.getChannelData(0);
  if (isSilent(samples)) return null;
  return new Blob([encodeWav(samples, WHISPER_RATE)], { type: 'audio/wav' });
}

/**
 * Click to talk, click to stop. The words are handed to `onText`; nothing is
 * sent to Claude. The sound stays in memory and is dropped as soon as it has
 * become words (kept only after a failure, so it can be tried again).
 */
export function VoiceButton({ onText }: { onText: (text: string) => void }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<Blob | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const mounted = useRef(true);

  const transcribe = async (recording: Blob) => {
    setPhase('working');
    setError(null);
    setFailed(null);
    try {
      const wav = await toWav(recording);
      const text = wav ? (await pmApi.transcribe(wav)).text : '';
      if (!mounted.current) return;
      if (text) onText(text);
      else setError('No words were heard. Check the microphone.');
    } catch (err) {
      if (!mounted.current) return;
      setFailed(recording);
      setError(
        `Could not turn that into words: ${(err as Error).message} Your recording is kept until you leave this page.`
      );
    }
    setPhase('idle');
  };

  const start = async () => {
    setPhase('starting');
    setError(null);
    setFailed(null);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const next = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      next.ondataavailable = (event) => chunks.push(event.data);
      next.onstop = () => {
        // Turns the browser's recording mark off.
        next.stream.getTracks().forEach((track) => track.stop());
        recorder.current = null;
        if (mounted.current) {
          void transcribe(new Blob(chunks, { type: next.mimeType }));
        }
      };
      next.start();
      recorder.current = next;
      setStream(next.stream);
      setSeconds(0);
      setPhase('recording');
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop());
      if (!mounted.current) return;
      setError(`Could not use the microphone: ${(err as Error).message}`);
      setPhase('idle');
    }
  };

  const stop = () => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
  };

  const cancel = () => {
    if (recorder.current) {
      recorder.current.onstop = null;
      recorder.current.stream.getTracks().forEach((track) => track.stop());
      recorder.current.stop();
      recorder.current = null;
    }
    setPhase('idle');
  };

  // Leaving the page turns the microphone off and throws the sound away.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (phase !== 'recording') return;
    const started = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS) stop();
    }, 500);
    return () => clearInterval(timer);
  }, [phase]);

  const recording = phase === 'recording';

  return (
    <div className="space-y-half">
      <div className="flex flex-wrap items-center gap-half">
        <button
          type="button"
          onClick={recording ? stop : () => void start()}
          disabled={phase === 'starting' || phase === 'working'}
          aria-label={recording ? 'Stop recording' : 'Start talking'}
          title={recording ? 'Stop recording' : 'Start talking'}
          className={`flex size-14 shrink-0 items-center justify-center border disabled:opacity-50 ${
            recording
              ? 'rounded-md bg-brand text-on-brand'
              : 'rounded-full bg-secondary text-high'
          }`}
        >
          {recording ? (
            <StopIcon size={28} weight="fill" />
          ) : (
            <MicrophoneIcon size={28} weight="bold" />
          )}
        </button>
        {recording && stream && (
          <>
            <LevelDots stream={stream} />
            <span className="text-sm text-low">{formatLength(seconds)}</span>
            <button
              type="button"
              onClick={cancel}
              aria-label="Throw away this recording"
              title="Throw away this recording"
              className="flex size-10 shrink-0 items-center justify-center rounded-full border bg-secondary text-high"
            >
              <XIcon size={20} weight="bold" />
            </button>
          </>
        )}
        {phase === 'working' && (
          <span className="text-sm text-low">Turning speech into words…</span>
        )}
      </div>
      {error && (
        <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
          {error}
        </p>
      )}
      {failed && phase === 'idle' && (
        <div className="flex gap-half">
          <PrimaryButton
            variant="secondary"
            onClick={() => void transcribe(failed)}
          >
            Try again
          </PrimaryButton>
          <PrimaryButton
            variant="tertiary"
            onClick={() => {
              setFailed(null);
              setError(null);
            }}
          >
            Delete recording
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}
