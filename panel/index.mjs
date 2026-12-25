// The panel inside Orca.
import { startApp } from './app.mjs';
import { linkedSource } from './sources/linked.mjs';
import { el } from './parts.mjs';
import { t } from './words.mjs';

const root = document.querySelector('main');
startApp(root, linkedSource(window.orca), window.orca.storage).catch((error) => {
  console.error(error);
  root.className = '';
  root.replaceChildren(el('p', 'hello', t.broken));
});
