// Teams that come from who talks to whom. Plain data in, plain data out.
//   pairs = { 'r1 r2': { asks, talk, at } }: how often one asked the other, and how much they talked, where older talk counts less
const HALF = 14 * 24 * 60 * 60000; // after this long, talk counts half
const ENOUGH = 2; // one request and its answer do not make a team

export const pairOf = (a, b) => [a, b].sort().join(' ');
const faded = ({ talk, at }, time) => talk * 0.5 ** (Math.max(0, time - at) / HALF);

// Adds one message to what is known about a pair.
export function heard(pair, isAsk, time) {
  if (!pair) return { asks: Number(isAsk), talk: 1, at: time };
  return { asks: pair.asks + Number(isAsk), talk: faded(pair, time) + 1, at: Math.max(pair.at, time) };
}

// Groups in which bots talk more among themselves than their share of all talk would make them (modularity),
// so a bot that talks to everybody does not pull everybody into one team. Bots without a team are in no group.
export function groupsOf(pairs, ids, time) {
  const links = Object.entries(pairs).map(([key, pair]) => [...key.split(' '), pair])
    .filter(([a, b, { asks }]) => asks >= ENOUGH && ids.includes(a) && ids.includes(b))
    .map(([a, b, pair]) => [a, b, faded(pair, time)]);
  const all = links.reduce((sum, [, , talk]) => sum + talk, 0);
  const between = (one, two) => links.reduce((sum, [a, b, talk]) => sum + ((one.includes(a) && two.includes(b)) || (one.includes(b) && two.includes(a)) ? talk : 0), 0);
  // Each knows how much it talks to every other one, so nothing is added up again while they merge.
  const start = new Map(ids.filter((id) => links.some(([a, b]) => a === id || b === id)).map((id) => [id, { ids: [id], degree: 0, to: new Map() }]));
  const link = (one, two, talk) => { one.to.set(two, (one.to.get(two) ?? 0) + talk); two.to.set(one, (two.to.get(one) ?? 0) + talk); };
  for (const [a, b, talk] of links) {
    start.get(a).degree += talk;
    start.get(b).degree += talk;
    link(start.get(a), start.get(b), talk);
  }
  let merging = [...start.values()];
  for (;;) {
    let best = [0];
    merging.forEach((one, i) => {
      for (let j = i + 1; j < merging.length; j += 1) {
        const two = merging[j];
        const talk = one.to.get(two);
        const gain = talk ? talk / all - (one.degree * two.degree) / (2 * all * all) : 0;
        if (gain > best[0] + 1e-9) best = [gain, one, two];
      }
    });
    if (!best[0]) break;
    const [, one, two] = best;
    const both = { ids: [...one.ids, ...two.ids], degree: one.degree + two.degree, to: new Map() };
    for (const part of [one, two]) for (const [other, talk] of part.to) if (other !== one && other !== two) {
      link(both, other, talk);
      other.to.delete(part);
    }
    merging = [...merging.filter((group) => group !== one && group !== two), both];
  }
  const groups = merging.map((group) => group.ids);
  // Whoever talks more to another group than to its own belongs there.
  for (const id of ids) {
    const own = groups.find((group) => group.includes(id));
    if (!own) continue;
    const rest = own.filter((other) => other !== id);
    const most = groups.filter((group) => group !== own).reduce((a, b) => (between([id], b) > between([id], a) ? b : a), rest);
    if (most === rest) continue;
    own.splice(own.indexOf(id), 1);
    most.push(id);
  }
  return groups.filter((group) => group.length > 1);
}
