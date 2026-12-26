// When a message in the inbox asks for a picture to be made. It only decides
// whether the Lovable box starts ticked; the owner sees it and can change it.

/** Words people put before the request itself. */
const LEAD =
  /^(?:(?:please|also|and|then|so|ok|okay|hey|now|can you|could you|i want you to|i need you to|i'd like you to)[,]?\s+)*/i;
const REQUEST =
  /^(?:generate|make|create|draw|design)\s+(?:me\s+)?(?:(?!button|feature|option)[\w-]+\s+){0,3}?(?:images?|pictures?|art|artwork|icons?)\b(?!\s+(?:button|feature|option|box))/i;
const MENTIONS = /\b(?:image|picture|art|artwork|icon|draw|lovable)s?\b/i;

/** True when a sentence of the message starts by asking for a picture. */
export function asksForPicture(message: string): boolean {
  return message
    .split(/[.!?\n]+/)
    .some((sentence) => REQUEST.test(sentence.trim().replace(LEAD, '')));
}

/** True when an answer about pictures seems to want new or changed ones. */
export function asksForChange(message: string): boolean {
  return /\b(?:make|do|generate|create|draw|try|change|more|another|instead|but|mix|combine)\b/i.test(
    message
  );
}

/** True when the box is worth showing at all. */
export function mentionsPicture(message: string): boolean {
  return MENTIONS.test(message);
}
