// A panel can be open in several places, and all of them save one village. Each keeps what happened since its last save, and
// when another one saved meanwhile it takes over that village and lets the same things happen there. Every change is made
// so that it does nothing when it was made already.
const CHANGES = ['tick', 'agent', 'roster', 'letters', 'place', 'call', 'dress', 'away', 'join', 'rename', 'undo', 'moveSeen', 'remake', 'gone', 'clear', 'collect', 'giveBack', 'dogGivesBack',
  'greeted', 'boardSeen', 'choose', 'plant', 'put', 'take', 'regular', 'drop', 'guestSeen', 'guestMet', 'paperRead'];
const MOST = 5000; // when nothing can be saved for a long time, the oldest changes are not kept for another village

export function logged(village) {
  let first = 0; // the number of the oldest change that is kept
  let changes = [];
  const note = (name, args) => {
    changes.push([name, structuredClone(args)]); // the notes that were read are changed when they are put away
    if (changes.length > MOST) { changes.shift(); first += 1; }
  };
  const all = Object.fromEntries(CHANGES.map((name) => [name, (...args) => { note(name, args); return village[name](...args); }]));
  return {
    ...village,
    ...all,
    // A list of homes is only true at its moment, so what is kept is who left.
    only(homes) {
      const left = village.only(homes);
      for (const home of left) note('gone', [home]);
      return left;
    },
    mark: () => first + changes.length,
    // Everything before a mark is saved.
    saved(mark) {
      if (mark <= first) return;
      changes = changes.slice(mark - first);
      first = mark;
    },
    // theirs: the village another panel saved.
    adopt(theirs) {
      village.adopt(theirs);
      for (const [name, args] of changes) try { village[name](...args); } catch { /* about somebody who is not there any more */ }
    },
  };
}
