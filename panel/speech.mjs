// The strip that chooses a language, with the one spoken now marked.
import { choice } from './parts.mjs';
import { LANGUAGES, language } from './words.mjs';

// speak(language) is called with the chosen one, also when it is the one spoken already.
export function speechStrip(speak) {
  const strip = choice(Object.entries(LANGUAGES), language, speak);
  strip.setAttribute('aria-label', Object.values(LANGUAGES).join(' / '));
  for (const one of strip.children) one.lang = one.dataset.choice;
  return strip;
}
