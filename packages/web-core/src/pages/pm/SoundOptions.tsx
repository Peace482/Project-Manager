import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import { withAttached } from './attached';
import { NO_FILES, useDraft } from './drafts';
import { MessageBox } from './MessageBox';
import { useRoute } from './route';
import { searchWords, soundMessage } from './sound-options';

/** Asks Claude for five sounds from Roblox Studio to choose between. */
export function SoundOptions({
  projectId,
  disabled,
  onSend,
}: {
  projectId: string;
  disabled: boolean;
  onSend: (
    message: string,
    art?: boolean,
    newAgent?: boolean,
    now?: boolean
  ) => Promise<unknown>;
}) {
  const [open, setOpen] = useDraft(`${projectId}:sound-open`, false);
  const [purpose, setPurpose] = useDraft(`${projectId}:sound`, '');
  const [files, setFiles] = useDraft(`${projectId}:sound-files`, NO_FILES);
  const route = useRoute();

  const ask = async () => {
    if (!purpose.trim() || disabled || route.blocked) return;
    try {
      await onSend(
        withAttached(soundMessage(purpose, new Date()), files),
        false,
        route.newAgent,
        route.now
      );
      setFiles([]);
      setPurpose('');
      setOpen(false);
    } catch {
      // The page says why it was not sent; the words stay here.
    }
  };

  return (
    <div className="space-y-half">
      <PrimaryButton
        variant="secondary"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        Sound options
      </PrimaryButton>
      {open && (
        <div className="space-y-half rounded-sm border p-base">
          <MessageBox
            projectId={projectId}
            label="What is the sound for? e.g. building being created"
            text={purpose}
            onText={setPurpose}
            files={files}
            onFiles={setFiles}
          />
          {purpose.trim() && (
            <p className="text-sm text-high">
              Will search for: <strong>{searchWords(purpose)}</strong>
            </p>
          )}
          <ol className="list-decimal pl-[1.5em] text-xs text-low">
            <li>
              Claude searches Roblox Studio (keep it open) for your words.
            </li>
            <li>It puts 5 free sounds in a SoundOptions folder.</li>
            <li>
              Claude’s answer shows them in Saved entries, to play and pick.
            </li>
            <li>Your pick goes into the game; the other four are deleted.</li>
          </ol>
          {route.choice}
          <PrimaryButton
            variant="default"
            disabled={disabled || route.blocked || !purpose.trim()}
            onClick={() => void ask()}
          >
            Find sounds
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}
