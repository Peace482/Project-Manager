# Plan: mic button first, then a better project list

Date: 2026-12-22. Nothing here is built yet. This replaces the older `PLAN-mic.md` where they differ.

## Part 1 (top priority): microphone button

### What you get
- A big mic button beside the message box on the project page. Click to talk, click to stop.
- While recording: a red "Recording" mark, a timer and a Cancel button.
- Your words appear in the message box, added to anything already there. You can fix them, then press Send.
- Long talks are fine (up to 10 minutes each). If turning speech into text fails, the recording is kept so you can retry without saying it again.
- Your voice stays on your PC.

### How it is built
1. Page: record, and convert the sound to the format Whisper reads (in the browser, so ffmpeg is not needed).
2. Server: a new route that runs whisper.cpp on this PC and returns the text, then deletes the sound file.
3. Setup: download whisper.cpp and one model once, into a folder Git ignores. The model is chosen after checking the PC (about 150 MB to 1.5 GB; bigger is more accurate and slower).
4. Test: one short and one long recording.

The server step changes `crates/`, so it cannot be built via Send. Build it from the VS Code Claude panel.

## Part 2: project list

Front end only, so Send in Build mode can do it.

Each project card shows:
- A progress bar with percent done and "12 of 30", counted from the checkboxes in `pm/STATUS.md`.
- A running mark, with the number of jobs, when something is working in it.
- A mark when the last job failed or was stopped.
- The day of the last message.
- "Folder missing" when the folder is gone.
- A small trash can icon in place of the big Remove button.

### Removing a project
Clicking the trash can opens a box that says the folder and its files are not deleted. You type the project name exactly. The confirm check mark appears only when it matches.

## Questions
1. When you stop talking, should the text wait in the box for you to press Send (suggested), or send by itself?
2. Is it OK to download whisper.cpp and a model onto this PC?
