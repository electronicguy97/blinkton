// The panel: four tabs, one page under them, and a card over it. It draws from one plain state (app.mjs puts it together)
// and, on the next state, redraws only what changed. It knows nothing about where the state comes from.
//   a page = (ui, ...what it is about) => { className, blocks(state), after?(state), leave?(), about?(state), show?(what) }
//     blocks: see filler in parts.mjs. after: called when they stand, and on every scroll. about: false when what it is about is gone
import { drawTab, TAB_H, TAB_W } from './art/icons.mjs';
import { botPage, setup } from './pages/setup.mjs';
import { mail } from './pages/mail.mjs';
import { notes } from './pages/notes.mjs';
import { village } from './pages/village.mjs';
import { button, el, filler, K, paint } from './parts.mjs';
import { speechStrip } from './speech.mjs';
import { t } from './words.mjs';

const TABS = { village, notes, mail, setup };

export function createView(root, on) {
  root.className = 'panel';
  const bar = el('nav', 'tabs');
  const main = el('div', 'page');
  main.tabIndex = -1;
  const troubles = el('div', 'troubles');
  troubles.setAttribute('role', 'status');
  let told = []; // the notices that are there
  const over = el('div', 'over');
  const toast = el('p', 'toast');
  toast.setAttribute('role', 'status');
  toast.hidden = true;
  root.append(bar, troubles, main, over, toast);

  let state = null;
  let next = null; // what makes the state, until somebody sees it
  let tab = 'village';
  let card = null;
  let shown = null;
  const roots = new Map(); // tab to its page, kept as it was
  let open = []; // the page of the tab and those opened over it, the last one is seen

  function make(create, about, place = el('div')) {
    const page = create(ui, ...about);
    place.className = page.className;
    return { ...page, node: place, fill: filler(place), scrolled: 0, from: document.activeElement };
  }
  function see(page) {
    if (shown !== page) shown?.leave?.();
    shown = page;
    main.replaceChildren(page.node);
    draw();
    main.scrollTop = page.scrolled;
  }
  const top = () => open.at(-1);

  const ui = {
    root, main, on,
    width: () => Math.floor(main.clientWidth / K),
    state: () => state,
    redraw: () => draw(),
    // Another tab from its top, or where selector is. what: what that page shows for a moment, see its show.
    go(to, selector, what) {
      ui.closeCard();
      tab = to;
      if (!roots.has(tab)) roots.set(tab, make(TABS[tab], []));
      open = [roots.get(tab)];
      top().scrolled = 0;
      if (what) top().show(what);
      see(top());
      const target = selector && main.querySelector(selector);
      target?.scrollIntoView({ block: 'center' });
      target?.focus({ preventScroll: true });
    },
    open(create, ...about) {
      ui.closeCard();
      top().scrolled = main.scrollTop;
      open.push(make(create, about));
      see(top());
      main.querySelector('.back').focus({ preventScroll: true });
    },
    back() {
      const { from } = open.pop();
      see(top());
      again(from).focus({ preventScroll: true });
    },
    openCard(create, ...about) {
      const page = make(create, about, el('section'));
      page.node.setAttribute('role', 'dialog');
      over.replaceChildren(page.node);
      card = page;
      draw();
      page.node.tabIndex = -1;
      page.node.focus({ preventScroll: true });
    },
    closeCard() {
      if (!card) return;
      const { from, node } = card;
      const { activeElement: at } = document;
      const elsewhere = at !== document.body && !node.contains(at); // something beside the card was pressed
      over.replaceChildren();
      card = null;
      if (!elsewhere) again(from).focus({ preventScroll: true });
    },
    // What was said a moment ago is not true any more.
    hush() { toast.hidden = true; },
    // ms: longer for what went wrong, so it is not gone before somebody looks.
    say(text, ms = 3000) {
      toast.textContent = text;
      toast.hidden = false;
      clearTimeout(ui.quiet);
      ui.quiet = setTimeout(() => { toast.hidden = true; }, ms);
    },
    bot(id) { ui.go('setup'); ui.open(botPage, id); },
  };

  // Where somebody came from. It may have been drawn anew meanwhile.
  function again(from) {
    if (from.isConnected) return from === document.body ? main : from;
    const mark = (node) => JSON.stringify([node.className, { ...node.dataset }, node.dataset.tab ? '' : node.textContent]);
    const all = [...main.querySelectorAll('button')];
    const name = JSON.stringify({ ...from.dataset }); // it may look different now
    return all.find((node) => mark(node) === mark(from)) ?? all.find((node) => name !== '{}' && JSON.stringify({ ...node.dataset }) === name) ?? main;
  }

  // The number on Notes is the only one: who waits for the owner, and whose notes were not put away.
  const tabs = new Map(Object.keys(TABS).map((id) => {
    const node = button('tab', undefined, () => ui.go(id));
    node.dataset.tab = id;
    const count = el('b', 'count');
    count.hidden = true;
    node.append(paint(drawTab(id), TAB_W, TAB_H), el('span'), count);
    bar.append(node);
    return [id, node];
  }));
  function drawBar() {
    const here = state.people.filter(({ away }) => !away);
    const waits = here.filter(({ status }) => status === 'wait').length;
    const read = here.filter(({ note }) => note).length;
    for (const [id, node] of tabs) {
      const [, name, count] = node.children;
      name.textContent = t.tabs[id];
      node.setAttribute('aria-current', id === tab ? 'page' : 'false');
      const says = id === 'notes' ? [waits && t.badge.wait(waits), read && t.badge.note(read)].filter(Boolean) : [];
      node.setAttribute('aria-label', [t.tabs[id], ...says].join(', '));
      count.hidden = !says.length;
      count.className = waits ? 'count is-wait' : 'count';
      count.textContent = says.length ? waits + read : '';
    }
  }

  function draw() {
    if (!main.clientWidth) return; // not on the screen: drawn when it gets its width back
    if (next) { state = next(); next = null; }
    if (!state) return;
    root.dataset.hour = state.hour;
    drawBar();
    const fresh = state.troubles.findIndex((word) => !told.includes(word));
    told = state.troubles;
    troubles.replaceChildren(...told.map((word) => el('p', 'trouble', t[word])));
    if (fresh >= 0) troubles.scrollTop = troubles.children[fresh].offsetTop - troubles.offsetTop; // a new one is not left out of sight
    const seen = top();
    while (top().about?.(state) === false) open.pop();
    if (top() !== seen) {
      seen.leave?.();
      shown = top();
      main.replaceChildren(shown.node);
    }
    // Until a language is chosen, over the first page of every tab.
    const strip = state.first && open.length === 1 && tab !== 'setup' ? [['speech', null, () => { const node = speechStrip(on.speak); node.classList.add('is-first'); return node; }]] : [];
    const page = top();
    page.fill([...strip, ...page.blocks(state)]);
    page.after?.(state);
    if (page !== seen && document.activeElement === document.body) main.focus({ preventScroll: true });
    if (card?.about?.(state) === false) ui.closeCard();
    if (card) {
      card.fill(card.blocks(state));
      card.after?.(state);
    }
  }

  // Esc closes what lies on top: the card, or else the page that was opened last. Tab goes round in a card.
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && card) {
      const stops = [...card.node.querySelectorAll('button, input, textarea')].filter((node) => !node.disabled && node.offsetParent);
      const end = event.shiftKey ? stops[0] : stops.at(-1);
      if (card.node.contains(document.activeElement) && document.activeElement !== end && !(event.shiftKey && document.activeElement === card.node)) return;
      event.preventDefault();
      (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
    }
    if (event.key !== 'Escape') return;
    if (card) ui.closeCard(); else if (open.length > 1) ui.back();
  });
  main.addEventListener('scroll', () => { if (state) top().after?.(state); }, { passive: true });
  let size = '';
  // In the next frame: drawing inside the observer changes the size it watches, which Orca logs as an error.
  new ResizeObserver(() => requestAnimationFrame(() => {
    const now = `${main.clientWidth} ${main.clientHeight}`;
    if (size.startsWith('0 ') && main.clientWidth) on.seen();
    if (now === size && !next) return; // seen again as it was, but something happened meanwhile
    size = now;
    draw();
  })).observe(main);

  return {
    // look() gives the state. It is called when the panel is on the screen, and not for every update while it is hidden.
    update(look) {
      next = look;
      if (open.length) draw(); else ui.go(tab);
    },
    say: ui.say,
    bot: ui.bot,
  };
}
