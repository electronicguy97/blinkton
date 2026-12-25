// A look as a line of text to give to somebody else, and back. Only what is on the lists of pick.mjs is taken.
import { CHOICES } from './art/pick.mjs';

const MARK = 'blinkton1:';
const PARTS = Object.keys(CHOICES);

export const cardOf = (look) => MARK + [...PARTS.map((part) => look[part] ?? '-'), look.seed].join('.');

// The look on a card, or null when any part of it is not one we know.
export function lookOn(text) {
  const card = text.replace(/\s/g, ''); // a line may come broken into several
  const values = card.slice(MARK.length).split('.');
  if (!card.startsWith(MARK) || values.length !== PARTS.length + 1 || !/^\d{1,9}$/.test(values.at(-1))) return null;
  const look = { seed: Number(values.at(-1)) };
  for (const [i, part] of PARTS.entries()) {
    look[part] = CHOICES[part].find((choice) => String(choice ?? '-') === values[i]);
    if (look[part] === undefined) return null;
  }
  return look;
}
