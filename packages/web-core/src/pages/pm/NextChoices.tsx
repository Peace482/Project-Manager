import { type ReactNode, useState } from 'react';
import {
  CheckIcon,
  HandPointingIcon,
  QuestionIcon,
  XIcon,
} from '@phosphor-icons/react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import { ERROR_TEXT } from './colors';
import {
  answerMessage,
  findAnswer,
  optionLetter,
  type Choice,
} from './next-choices';
import { asksForPicture, mentionsPicture } from './asks-for-picture';
import { withAttached } from './attached';
import { LovableTick } from './LovableTick';
import { MessageBox } from './MessageBox';
import { NO_FILES, useDraft } from './drafts';
import { useRoute } from './route';

type Props = {
  choices: Choice[];
  replyFilename: string;
  /** Text of every saved entry, to show what is already answered. */
  entryBodies: string[];
  disabled: boolean;
  onSend: (
    message: string,
    art?: boolean,
    newAgent?: boolean,
    now?: boolean
  ) => Promise<unknown>;
  projectId: string;
};

/**
 * Puts a small question mark beside something. Pressing it shows a longer
 * explanation underneath; reading it sends and chooses nothing.
 */
function Explained({
  text,
  about,
  children,
}: {
  text: string | undefined;
  about: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-half">
      <div className="flex items-center gap-half">
        <div className="min-w-0 flex-1">{children}</div>
        {text ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`What does this mean: ${about}`}
            title="What does this mean?"
            onClick={() => setOpen((current) => !current)}
            className={`shrink-0 ${open ? 'text-brand' : 'text-low hover:text-brand'}`}
          >
            <QuestionIcon size={18} weight={open ? 'fill' : 'regular'} />
          </button>
        ) : (
          // Keeps the rows the same width.
          <span className="w-[18px] shrink-0" />
        )}
      </div>
      {open && text && (
        <p className="rounded-sm border-l-4 border-l-brand bg-secondary p-half text-sm text-high">
          {text}
        </p>
      )}
    </div>
  );
}

const ROUND =
  'flex size-10 shrink-0 items-center justify-center rounded-full border border-brand disabled:opacity-50';

function ChoiceCard({
  choice,
  replyFilename,
  entryBodies,
  disabled,
  onSend,
  projectId,
}: Omit<Props, 'choices'> & { choice: Choice }) {
  const [refusing, setRefusing] = useDraft(
    `${projectId}:choice:${replyFilename}:${choice.question}:no`,
    false
  );
  // An option's position, or 'own' for the blank one.
  const draft = `${projectId}:choice:${replyFilename}:${choice.question}`;
  const [picked, setPicked] = useDraft<number | 'own' | null>(
    `${draft}:picked`,
    null
  );
  const [note, setNote] = useDraft(`${draft}:note`, '');
  const [files, setFiles] = useDraft(`${draft}:files`, NO_FILES);
  const [art, setArt] = useState<boolean | null>(null);
  const route = useRoute();
  const [error, setError] = useState<string | null>(null);

  if (choice.kind === 'task') {
    return (
      <div className="rounded-sm border-2 border-dashed border-brand p-base">
        <Explained text={choice.more} about={choice.question}>
          <div className="flex gap-base">
            <HandPointingIcon size={24} className="shrink-0 text-brand" />
            <div>
              <p className="text-xs font-semibold text-brand">For you to do</p>
              <p className="text-sm text-high">{choice.question}</p>
            </div>
          </div>
        </Explained>
      </div>
    );
  }

  const answered = findAnswer(entryBodies, choice.question, replyFilename);
  // Written in the box: it may carry files, and may ask for a picture.
  const offerArt = mentionsPicture(note) || art !== null;
  const useArt = offerArt && (art ?? asksForPicture(note));
  const writing = (
    <>
      <MessageBox
        projectId={projectId}
        label={
          choice.kind === 'ask'
            ? 'Why not, or what should be different?'
            : 'Your own answer'
        }
        text={note}
        onText={setNote}
        files={files}
        onFiles={setFiles}
      />
      {offerArt && <LovableTick checked={useArt} onChange={setArt} />}
    </>
  );
  const send = async (answer: string, written = false) => {
    setError(null);
    try {
      const message = answerMessage(choice.question, answer, replyFilename);
      await onSend(
        written ? withAttached(message, files) : message,
        written && useArt,
        route.newAgent,
        route.now
      );
    } catch (err) {
      setError(`Could not send: ${(err as Error).message}`);
    }
  };

  const pickedAnswer = () => {
    if (choice.kind !== 'pick' || picked === null) return null;
    if (picked === 'own') {
      return note.trim() || files.length
        ? `My own answer: ${note.trim()}`
        : null;
    }
    return `I choose ${optionLetter(picked)}: ${choice.options[picked]}`;
  };

  return (
    <div className="space-y-half rounded-sm border border-brand bg-primary p-base">
      <Explained
        text={choice.kind === 'ask' ? choice.more : undefined}
        about={choice.question}
      >
        <p className="text-sm font-semibold text-high">{choice.question}</p>
      </Explained>
      {answered !== null ? (
        <p className="whitespace-pre-wrap break-words text-sm text-brand">
          Answered. {answered}
        </p>
      ) : choice.kind === 'ask' ? (
        <>
          {route.choice}
          <div className="flex items-center gap-base">
            <button
              type="button"
              className={`${ROUND} bg-brand text-on-brand`}
              aria-label={`Yes: ${choice.question}`}
              title="Yes, send now"
              disabled={disabled || route.blocked}
              onClick={() => void send(`Yes. ${choice.yes}`.trim())}
            >
              <CheckIcon size={20} weight="bold" />
            </button>
            <span className="min-w-0 flex-1 text-xs text-low">
              {choice.yes}
            </span>
          </div>
          <div className="flex items-center gap-base">
            <button
              type="button"
              className={`${ROUND} bg-secondary text-high`}
              aria-label={`No: ${choice.question}`}
              title="No, or yes with a change"
              aria-expanded={refusing}
              onClick={() => setRefusing((current) => !current)}
            >
              <XIcon size={20} weight="bold" />
            </button>
            <span className="min-w-0 flex-1 text-xs text-low">{choice.no}</span>
          </div>
          {refusing && (
            <>
              {writing}
              <PrimaryButton
                variant="default"
                disabled={disabled || route.blocked}
                onClick={() =>
                  void send(
                    note.trim() || files.length
                      ? `Not as it is: ${note.trim()}`
                      : `No. ${choice.no}`.trim(),
                    true
                  )
                }
              >
                Send
              </PrimaryButton>
            </>
          )}
        </>
      ) : (
        <>
          {[...choice.options, null].map((option, index) => {
            const value = option === null ? 'own' : index;
            return (
              <Explained
                key={index}
                text={option === null ? undefined : choice.more[index]}
                about={option ?? 'Something else'}
              >
                <button
                  type="button"
                  aria-pressed={picked === value}
                  onClick={() => setPicked(value)}
                  className={`flex w-full gap-base rounded-sm border p-half text-left text-sm text-high ${
                    picked === value ? 'border-brand bg-secondary' : ''
                  }`}
                >
                  <span className="font-semibold text-brand">
                    {optionLetter(index)}
                  </span>
                  <span className="min-w-0 flex-1">
                    {option ?? 'Something else'}
                  </span>
                </button>
              </Explained>
            );
          })}
          {picked === 'own' && writing}
          {route.choice}
          <PrimaryButton
            variant="default"
            disabled={disabled || route.blocked || pickedAnswer() === null}
            onClick={() => {
              const answer = pickedAnswer();
              if (answer) void send(answer, picked === 'own');
            }}
          >
            Enter
          </PrimaryButton>
        </>
      )}
      {error && (
        <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
          {error}
        </p>
      )}
    </div>
  );
}

/** The next steps and choices of one answer, as things to click. */
export function NextChoices({ choices, ...rest }: Props) {
  return (
    <div className="space-y-2 pt-half">
      {choices.map((choice, index) => (
        <ChoiceCard key={index} choice={choice} {...rest} />
      ))}
    </div>
  );
}
