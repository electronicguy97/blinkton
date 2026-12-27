// The village with made-up bots, for a browser. Not used by the plugin.
import { startApp } from '../panel/app.mjs';
import { fakeSource } from './fake.mjs';

const BOTS = [['대장', 'work'], ['별이', 'work'], ['망치', 'wait'], ['도장이'], ['까치', 'work'], ['훈장님']];
const count = new URLSearchParams(location.search).get('bots') ?? BOTS.length;
const bots = Array.from({ length: count }, (_, i) => ({ name: BOTS[i]?.[0] ?? `봇 ${i + 1}`, state: BOTS[i]?.[1] }));
const storage = {
  get: async (key) => JSON.parse(localStorage.getItem(key)),
  set: async (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  delete: async (key) => localStorage.removeItem(key),
  keys: async () => Object.keys(localStorage),
};
// Orca would open the chat. Here a line says so, over the page.
function sayOpened({ home }) {
  const line = document.createElement('p');
  line.className = 'toast';
  line.textContent = `(demo) ${bots[home.split('-')[1]]?.name ?? home}: Orca opens this chat`;
  document.querySelector('main').append(line);
  setTimeout(() => line.remove(), 2500);
}
startApp(document.querySelector('main'), fakeSource(bots, sayOpened), storage);
