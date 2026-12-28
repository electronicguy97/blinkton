// The panel inside Orca.
import { startApp } from './app.mjs';
import { linkedSource } from './sources/linked.mjs';

startApp(document.querySelector('main'), linkedSource(window.orca), window.orca.storage).catch(console.error);
