import {
  type ComponentProps,
  Fragment,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import { pmApi } from '@/shared/lib/api';
import { parseChoices } from './next-choices';
import { NextChoices } from './NextChoices';
import { asksForPicture, mentionsPicture } from './asks-for-picture';
import { formatUsage } from './format-usage';
import { ProjectStatusPanel } from './ProjectStatusPanel';
import { RulesBox } from './RulesBox';
import { ProjectTools } from './ProjectTools';
import type { OptionSet } from 'shared/types';
import { MediaChoice } from './MediaChoice';
import { optionsKey, setsByReply } from './option-pick';
import { LovableTick } from './LovableTick';
import { NO_FILES, useDraft } from './drafts';
import { MAX_SENDS, RunningSends, useRoute } from './route';
import { addedNote } from './added-note';
import { SoundOptions } from './SoundOptions';
import { GenerateImage } from './GenerateImage';
import { splitReply } from './split-reply';
import { appendSpoken } from './voice-audio';
import { VoiceButton } from './VoiceButton';
import { TimeLimit, useTimeLimit } from './TimeLimit';
import { entryElementId, SendList } from './SendList';
import { recentSends } from './recent-sends';
import { useFinishSound } from './finish-sound';
import { FinishSoundPicker } from './FinishSoundPicker';
import { AttachButton } from './AttachButton';
import { AttachedFiles } from './AttachedFiles';
import { splitAttached, withAttached } from './attached';
import { AnswerText } from './AnswerText';
import { ServerDownNotice } from './ServerDownNotice';
import { isServerDown, rememberWork } from './server-down';
import { ERROR_TEXT } from './colors';

const PM_PROJECTS_KEY = ['pm-projects'];

/** What one send needs: the message text, the mode and the time limit. */
type SendRequest = {
  text: string;
  plan: boolean;
  minutes: number;
  /** The owner let this message use Lovable. */
  art?: boolean;
  /** Start another agent instead of adding to the running work. */
  newAgent?: boolean;
  /** Stop the current step of the running work so it reads this at once. */
  now?: boolean;
};
/** How often the page checks while a send is running. */
const RUNNING_POLL_MS = 2000;
/** Small grey date, or nothing when the time is unknown. */
function SavedAt({ value }: { value: string | null }) {
  if (!value) return null;
  return <p className="text-xs text-low">{new Date(value).toLocaleString()}</p>;
}

/** An answer, with a button to switch between simple and technical. */
function ReplyBody({
  body,
  sets,
  ...answering
}: { body: string; sets: OptionSet[] } & Omit<
  ComponentProps<typeof NextChoices>,
  'choices'
>) {
  const [technical, setTechnical] = useState(false);
  const versions = splitReply(body);
  const shown = versions
    ? technical
      ? versions.technical
      : versions.simple
    : body;
  const { text, choices } = technical
    ? { text: shown, choices: [] }
    : parseChoices(shown);

  return (
    <div className="mt-1 space-y-1">
      {versions && (
        <PrimaryButton
          variant="tertiary"
          onClick={() => setTechnical((current) => !current)}
        >
          {technical ? 'Show simple' : 'Show technical'}
        </PrimaryButton>
      )}
      <AnswerText text={text} />
      {choices.length > 0 && <NextChoices choices={choices} {...answering} />}
      {!technical &&
        sets.map((set) => (
          <MediaChoice key={set.folder} set={set} {...answering} />
        ))}
    </div>
  );
}

export function PmProjectInboxPage() {
  const { projectId } = useParams({ strict: false });
  const { data: jobs } = useQuery({
    queryKey: ['pm-jobs', projectId],
    // So the finish sound plays while another tab is in front.
    refetchIntervalInBackground: true,
    queryFn: () => pmApi.listJobs(projectId!),
    enabled: !!projectId,
    refetchInterval: (query) =>
      query.state.data?.some((job) => job.state === 'running')
        ? RUNNING_POLL_MS
        : false,
  });
  const running = jobs?.filter((job) => job.state === 'running').length ?? 0;

  // Every input below reads this, to offer where its message goes.
  return (
    <RunningSends.Provider value={running}>
      <ProjectPage jobs={jobs} />
    </RunningSends.Provider>
  );
}

function ProjectPage({
  jobs,
}: {
  jobs: Awaited<ReturnType<typeof pmApi.listJobs>> | undefined;
}) {
  const { projectId } = useParams({ strict: false });
  const queryClient = useQueryClient();
  // Half-written words are kept per project, even after leaving the page.
  const [text, setText] = useDraft(`${projectId}:inbox`, '');
  // Files added to the message being written, shown under the box.
  const [attached, setAttached] = useDraft(`${projectId}:files`, NO_FILES);
  // Build (the default) can change anything. Plan can change only pm/ files.
  const [planMode, setPlanMode] = useState(false);
  const [minutes, setMinutes] = useTimeLimit();
  // The Lovable box: `null` until the owner changes it by hand.
  const [artChoice, setArtChoice] = useState<boolean | null>(null);
  useEffect(() => setArtChoice(null), [projectId]);
  const [sendError, setSendError] = useState<string | null>(null);

  const { data: projects } = useQuery({
    queryKey: PM_PROJECTS_KEY,
    queryFn: pmApi.listProjects,
  });
  const project = projects?.find((p) => p.id === projectId);

  const inboxKey = ['pm-inbox', projectId];
  const {
    data: entries,
    isLoading,
    error: listError,
  } = useQuery({
    queryKey: inboxKey,
    queryFn: () => pmApi.listInbox(projectId!),
    enabled: !!projectId,
    // Keep checking while a send runs, so its answer appears by itself.
    refetchInterval: (query) =>
      query.state.data?.some(
        (entry) =>
          entry.reply.running ||
          entry.reply.added?.state === 'waiting' ||
          entry.reply.added?.state === 'later'
      )
        ? RUNNING_POLL_MS
        : false,
  });

  const jobsKey = ['pm-jobs', projectId];
  useFinishSound(jobs);
  const runningCount =
    jobs?.filter((job) => job.state === 'running').length ?? 0;

  // Noted so the server-down message can say what was being worked on.
  const projectName = project?.name;
  useEffect(() => {
    if (projectId && projectName && jobs) {
      rememberWork(projectId, projectName, jobs);
    }
  }, [projectId, projectName, jobs]);

  // Choices with pictures or sounds, shown under the answers that made them.
  const { data: optionSets } = useQuery({
    queryKey: optionsKey(projectId!),
    queryFn: () => pmApi.listOptions(projectId!),
    enabled: !!projectId,
    refetchInterval: 10_000,
  });
  const choiceSets = setsByReply(entries ?? [], optionSets ?? []);

  // How full the conversation is, for the meter.
  const contextKey = ['pm-context', projectId];
  const { data: contextPercent } = useQuery({
    queryKey: contextKey,
    queryFn: () => pmApi.contextPercent(projectId!),
    enabled: !!projectId,
  });

  // When the last running send finishes, its answer and the meter are new.
  const previousRunning = useRef(0);
  useEffect(() => {
    if (previousRunning.current > 0 && runningCount === 0) {
      void queryClient.invalidateQueries({ queryKey: ['pm-inbox', projectId] });
      void queryClient.invalidateQueries({
        queryKey: ['pm-options', projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['pm-context', projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['pm-status', projectId],
      });
    }
    previousRunning.current = runningCount;
  }, [runningCount, projectId, queryClient]);

  // Send saves the message to the inbox, then gives it to Claude.
  const sendMutation = useMutation({
    mutationFn: async ({
      text: entryText,
      plan,
      minutes,
      art,
      newAgent,
      now,
    }: SendRequest) => {
      const saved = await pmApi.addInboxEntry(projectId!, { text: entryText });
      await pmApi.sendToClaude(
        projectId!,
        saved.filename,
        plan,
        minutes,
        art,
        newAgent,
        now
      );
    },
    onSuccess: (_result, { text: entryText }) => {
      setSendError(null);
      setArtChoice(null);
      // Clear the box only if it still holds what was just sent, so text
      // typed while it was being sent is not lost.
      const sent = splitAttached(entryText);
      setText((current) => (current.trim() === sent.text ? '' : current));
      setAttached((current) =>
        current.filter((path) => !sent.files.includes(path))
      );
    },
    onError: (err: Error) => {
      setSendError(
        isServerDown(err)
          ? 'Not sent: the app’s server is restarting. Your words are still in the box, so press Send again in a few minutes.'
          : err.message || 'Could not send the message.'
      );
    },
    // Also after a failure: the message may have been saved already.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: inboxKey });
      void queryClient.invalidateQueries({ queryKey: jobsKey });
      void queryClient.invalidateQueries({
        queryKey: ['pm-status', projectId],
      });
    },
  });

  const stopMutation = useMutation({
    mutationFn: (filename: string) => pmApi.stopSend(projectId!, filename),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: inboxKey });
      void queryClient.invalidateQueries({ queryKey: jobsKey });
    },
    onError: (err: Error) => {
      setSendError(err.message || 'Could not stop the send.');
    },
  });

  const stopJobMutation = useMutation({
    mutationFn: (jobId: string) => pmApi.stopJob(projectId!, jobId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: inboxKey });
      void queryClient.invalidateQueries({ queryKey: jobsKey });
    },
    onError: (err: Error) => {
      setSendError(err.message || 'Could not stop the send.');
    },
  });

  const newConversationMutation = useMutation({
    mutationFn: () => pmApi.newConversation(projectId!),
    onSuccess: () => {
      setSendError(null);
      void queryClient.invalidateQueries({ queryKey: inboxKey });
    },
    onError: (err: Error) => {
      setSendError(err.message || 'Could not start a new conversation.');
    },
  });

  // Saves each file in the project, then names it in the message box.
  const attachMutation = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        const { path } = await pmApi.attachFile(projectId!, file);
        setAttached((current) => [...current, path]);
      }
    },
    onMutate: () => setSendError(null),
    onError: (err: Error) => {
      setSendError(err.message || 'Could not add the file.');
    },
  });

  const route = useRoute();
  // One press at a time. A full set of agents only stops asking for another.
  const sendBlocked = sendMutation.isPending;

  const offerArt = !planMode && (mentionsPicture(text) || artChoice !== null);
  const art = offerArt && (artChoice ?? asksForPicture(text));

  const canSend =
    (text.trim() !== '' || attached.length > 0) &&
    !sendBlocked &&
    !route.blocked &&
    !attachMutation.isPending;

  const handleSend = () => {
    if (!canSend) return;
    setSendError(null);
    const message = withAttached(text, attached);
    sendMutation.mutate({
      text: message,
      plan: planMode,
      minutes,
      art,
      newAgent: route.newAgent,
      now: route.now,
    });
  };

  const shownJobs = jobs && recentSends(jobs, Date.now());

  /** The first line of a message, for the job list. */
  const messageLabel = (filename: string) => {
    const body = entries?.find((entry) => entry.filename === filename)?.body;
    // An answer to a choice starts with a heading; the question says more.
    const lines = splitAttached(body ?? '').text.split('\n');
    const firstLine =
      (lines[0]?.startsWith('My answer to: ')
        ? lines[0].slice('My answer to: '.length)
        : lines[0]) ?? '';
    if (!firstLine) return 'Files';
    return firstLine.length > 80 ? `${firstLine.slice(0, 80)}…` : firstLine;
  };

  return (
    <div className="flex h-full w-full items-start justify-center gap-base overflow-y-auto p-base">
      <div className="w-full max-w-2xl space-y-6">
        <div className="space-y-1">
          <Link to="/pm" className="text-sm text-low underline">
            ← All projects
          </Link>
          <h1 className="text-xl font-semibold text-high">
            {project?.name ?? 'Project'}
          </h1>
          {project && (
            <p className="break-all text-xs text-low">{project.folder_path}</p>
          )}
        </div>

        {/* Keyed, so a half-typed rule never moves to another project. */}
        {projectId && <RulesBox key={projectId} projectId={projectId} />}
        {projectId && (
          <ProjectTools key={projectId} projectId={projectId}>
            <SoundOptions
              projectId={projectId}
              key={`sounds-${projectId}`}
              disabled={sendBlocked}
              onSend={(message, art, newAgent, now) =>
                sendMutation.mutateAsync({
                  text: message,
                  plan: false,
                  minutes,
                  art,
                  newAgent,
                  now,
                })
              }
            />

            <GenerateImage
              key={`generate-${projectId}`}
              projectId={projectId}
              onStarted={() => {
                void queryClient.invalidateQueries({ queryKey: jobsKey });
                void queryClient.invalidateQueries({ queryKey: inboxKey });
              }}
            />
          </ProjectTools>
        )}

        <section className="space-y-3 rounded-sm border p-base">
          <h2 className="text-base font-medium text-high">Inbox</h2>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            // A copied picture or screenshot is added as a file.
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files);
              // Text copied along with a picture, as from Word, pastes as text.
              if (files.length === 0 || e.clipboardData.getData('text/plain')) {
                return;
              }
              e.preventDefault();
              attachMutation.mutate(files);
            }}
            rows={8}
            placeholder="Type or paste here, for example a WhatsApp message."
            className="w-full rounded-sm border bg-secondary px-base py-half text-high"
          />
          {/* Keyed, so a recording never lands in another project's box. */}
          <VoiceButton
            key={projectId}
            onText={(spoken) =>
              setText((current) => appendSpoken(current, spoken))
            }
          />
          <AttachedFiles
            projectId={projectId!}
            files={attached}
            onRemove={(path) =>
              setAttached((current) => current.filter((one) => one !== path))
            }
          />
          <AttachButton
            busy={attachMutation.isPending}
            onFiles={(files) => attachMutation.mutate(files)}
          />
          {sendError && (
            <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
              {sendError}
            </p>
          )}
          <div
            className="flex items-center gap-base py-half pl-half"
            role="group"
            aria-label="Mode"
          >
            <PrimaryButton
              variant={planMode ? 'secondary' : 'default'}
              onClick={() => setPlanMode(false)}
              aria-pressed={!planMode}
              className={
                !planMode
                  ? 'outline outline-2 outline-offset-2 outline-brand'
                  : undefined
              }
            >
              Build
            </PrimaryButton>
            <PrimaryButton
              variant={planMode ? 'default' : 'secondary'}
              onClick={() => setPlanMode(true)}
              aria-pressed={planMode}
              className={
                planMode
                  ? 'outline outline-2 outline-offset-2 outline-brand'
                  : undefined
              }
            >
              Plan
            </PrimaryButton>
          </div>
          <TimeLimit minutes={minutes} onChange={setMinutes} />
          {offerArt && (
            <div className="space-y-half">
              <LovableTick checked={art} onChange={setArtChoice} />
              {art && (
                <p className="text-xs text-low">
                  Say what each pasted picture is for. You get pictures to pick
                  from under the answer.
                </p>
              )}
            </div>
          )}
          {route.choice}
          <PrimaryButton
            variant="default"
            onClick={handleSend}
            disabled={!canSend}
          >
            {sendMutation.isPending ? 'Sending…' : 'Send'}
          </PrimaryButton>
          {planMode ? (
            <p className="text-xs text-low">
              Plan: Claude Code in this project's folder may only create or
              change files inside pm/. It cannot change code or run commands.
              Build (the default) has full access.
            </p>
          ) : (
            <p className="text-xs text-low">
              Build: Send saves the message and gives it to Claude Code in this
              project's folder, with full access: it can read, edit and create
              files and run commands. Each send continues the same conversation
              until you start a new one.
            </p>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-medium text-high">Sends</h2>
          <p className="text-xs text-low">
            A message sent while work is running is added to it. Pick New agent
            to work beside it instead: up to {MAX_SENDS} at once, each in its
            own copy, and the changes are combined afterwards.
          </p>
          {shownJobs?.length === 0 && (
            <p className="text-low">Nothing running or recent.</p>
          )}
          <FinishSoundPicker />
          <SendList
            jobs={shownJobs ?? []}
            fallbackLabel={messageLabel}
            onStop={(jobId) => stopJobMutation.mutate(jobId)}
            stopping={stopJobMutation.isPending}
          />
        </section>

        <section className="space-y-3">
          <div className="space-y-1">
            <h2 className="text-base font-medium text-high">Saved entries</h2>
            <PrimaryButton
              variant="tertiary"
              onClick={() => newConversationMutation.mutate()}
              disabled={runningCount > 0 || newConversationMutation.isPending}
            >
              New conversation
            </PrimaryButton>
            {contextPercent !== null && contextPercent !== undefined && (
              <div className="space-y-1 pt-half">
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full bg-brand"
                    style={{ width: `${Math.min(100, contextPercent)}%` }}
                  />
                </div>
                <p className="text-xs text-low">
                  Conversation {Math.round(contextPercent)}% full · shortens
                  itself when it needs room
                </p>
              </div>
            )}
          </div>
          {isLoading && <p className="text-low">Loading…</p>}
          {isServerDown(listError) && <ServerDownNotice />}
          {listError && !isServerDown(listError) && (
            <p className={`${ERROR_TEXT}`}>
              Could not load the inbox: {(listError as Error).message}
            </p>
          )}
          {!isLoading && !listError && entries?.length === 0 && (
            <p className="text-low">Nothing saved yet.</p>
          )}
          <ul className="space-y-double">
            {entries?.map((entry, index) => (
              <Fragment key={entry.filename}>
                {entry.new_conversation_above && (
                  <li className="flex items-center gap-base text-xs font-semibold text-brand">
                    <span className="flex-1 border-t-2 border-dashed border-brand" />
                    New conversation started
                    <span className="flex-1 border-t-2 border-dashed border-brand" />
                  </li>
                )}
                {/* A line between pairs, unless the divider above already is one. */}
                <li
                  id={entryElementId(entry.filename)}
                  className={
                    index > 0 && !entry.new_conversation_above
                      ? 'border-t-2 border-[hsl(var(--text-low))] pt-double'
                      : undefined
                  }
                >
                  <div className="rounded-sm border border-l-4 border-l-brand bg-primary p-base">
                    <p className="text-xs font-semibold text-high">You</p>
                    <SavedAt value={entry.saved} />
                    <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-sm text-high">
                      {splitAttached(entry.body).text}
                    </pre>
                    <AttachedFiles
                      projectId={projectId!}
                      files={splitAttached(entry.body).files}
                    />
                  </div>

                  {entry.reply.running && (
                    <div className="mt-2 flex gap-half">
                      <PrimaryButton variant="default" disabled>
                        Sending…
                      </PrimaryButton>
                      <PrimaryButton
                        variant="secondary"
                        onClick={() => stopMutation.mutate(entry.filename)}
                        disabled={stopMutation.isPending}
                      >
                        Stop
                      </PrimaryButton>
                    </div>
                  )}
                  {entry.reply.added && (
                    <p className="mt-2 text-sm text-brand">
                      {addedNote(entry.reply.added)}{' '}
                      <a
                        className="underline"
                        href={`#${entryElementId(entry.reply.added.to)}`}
                      >
                        See it
                      </a>
                    </p>
                  )}
                  {entry.reply.error && (
                    <p role="alert" className={`mt-2 text-sm ${ERROR_TEXT}`}>
                      {entry.reply.error}
                    </p>
                  )}

                  {entry.replies.length > 0 && (
                    <ul className="ml-double mt-2 space-y-2">
                      {entry.replies.map((reply) => (
                        <li
                          key={reply.filename}
                          className="rounded-sm border bg-secondary p-base"
                        >
                          <p className="text-xs font-semibold text-low">
                            Claude
                          </p>
                          <SavedAt value={reply.saved} />
                          <ReplyBody
                            body={reply.body}
                            sets={choiceSets.get(reply.filename) ?? []}
                            projectId={projectId!}
                            replyFilename={reply.filename}
                            entryBodies={entries.map((saved) => saved.body)}
                            disabled={sendBlocked}
                            onSend={(message, art, newAgent, now) =>
                              sendMutation.mutateAsync({
                                text: message,
                                plan: planMode,
                                minutes,
                                art: art && !planMode,
                                newAgent,
                                now,
                              })
                            }
                          />
                          {reply.changed === null && (
                            <p className="mt-1 text-xs text-low">
                              Could not check which files changed (folder too
                              large).
                            </p>
                          )}
                          {reply.changed && reply.changed.length === 0 && (
                            <p className="mt-1 text-xs text-low">
                              No files changed.
                            </p>
                          )}
                          {reply.changed && reply.changed.length > 0 && (
                            <div className="mt-1 text-xs text-low">
                              <p>Files changed:</p>
                              <ul className="list-disc pl-[1.5em]">
                                {reply.changed.map((file) => (
                                  <li key={file} className="break-all">
                                    {file}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {reply.blocked.map((line) => (
                            <p
                              key={line}
                              className={`mt-1 text-xs ${ERROR_TEXT}`}
                            >
                              {line}
                            </p>
                          ))}
                          {formatUsage(reply.usage) && (
                            <p className="mt-1 text-xs text-low">
                              {formatUsage(reply.usage)}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              </Fragment>
            ))}
          </ul>
        </section>
      </div>
      {projectId && <ProjectStatusPanel projectId={projectId} />}
    </div>
  );
}
