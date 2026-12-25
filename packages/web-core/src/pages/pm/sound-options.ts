/** The words that are searched for: what was typed, without "sound for". */
export function searchWords(purpose: string): string {
  const typed = purpose.trim().replace(/\s+/g, ' ');
  return typed.replace(
    /^(?:a\s+)?sounds?\s+(?:effects?\s+)?(?:for|of)\s+/i,
    ''
  );
}

/** A short folder name for a set of choices: the day, then a few words. */
export function optionsFolder(purpose: string, now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const words = purpose
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, 4)
    .join('-')
    .slice(0, 40)
    .replace(/-+$/, '');
  return `${day}-${words || 'sound'}`;
}

/** The message the Sound options button sends. */
export function soundMessage(purpose: string, now: Date): string {
  const words = searchWords(purpose);
  const folder = `pm/options/${optionsFolder(words, now)}`;
  return `Sound options: ${words}

Find me 5 sound effects for this and let me choose. If this project has no Roblox Studio connection, or Studio is not open, say so and stop.

1. Use the Studio connection to search the Creator Store for audio sound effects only (no music, no voice lines). Use free ones only. Search first with exactly these words, word for word: "${words}". Only if that finds fewer than 5 that fit, try close wording too, and tell me which words you used.
2. Pick the 5 best candidates.
3. Insert each one into a folder called SoundOptions under SoundService in Studio, named Option1 to Option5.
4. Try to get each sound's audio file onto this PC, into ${folder}/ as option1, option2 and so on (ogg, mp3 or wav), so the page can play it. Use only a free way that Roblox officially allows. One that has worked: through the Studio connection, open_cloud_invoke with GET /asset-delivery-api/v1/assetId/THE_ID gives a short-lived link, and the file behind it is usually a zstd-compressed ogg, which zlib.zstdDecompressSync in Node unpacks. The copy is only for listening here before the pick. If it is refused or there is no such way, do not work around it, do not scrape, and never download from YouTube or from anywhere I don't have the rights to.
5. Write ${folder}/OPTIONS.md. Start with a line "# Sound options: what it is for". Then one numbered line for each sound, 1 to 5: its file name if you got the file, then the asset ID, the length, the creator and a one-line description. Under the list, write how to hear each one in Studio (open SoundService, then SoundOptions, click the sound and tick Playing in Properties), and this note: "When one is picked: put that sound where it belongs in the game, then delete the rest of SoundOptions in Studio." Do not start any line of that note with a number.
6. Say clearly whether the audio files could be fetched to this PC or can only be listened to inside Studio. Then stop and wait for my pick.

When I pick ("Build option N from ${folder}"), read its OPTIONS.md, put the chosen sound where it belongs in the game, and delete the rest of SoundOptions in Studio.`;
}
