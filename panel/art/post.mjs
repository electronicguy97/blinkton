// The post of a regular beside a place, 32x54 cells, and what a bot holds while it rests there.
// It stands at the right edge of a place, and at the left edge of the bench (side: 'left').
import { Canvas } from './engine.mjs';
import { done, outdoors, stamp } from './sprite.mjs';
const G = (z, e) => ({ z, e });
// What a bot of each job brings, 9x9 cells at most.
export const TOOLS = {
  none: ['.....LLLL', '.......L.', '......L..', '.....LLLL', 'LLLLL....', '...LL....', '..LL.....', '.LL......', 'LLLLL....'],
  schedule: ['..k...k..', 'rrkrrrkrr', 'rrrrrrrrr', 'wwwwwwwww', 'wkwkwkwkw', 'wwwwwwwww', 'wkwrwkwkw', 'wwwwwwwww', 'WWWWWWWWW'],
  research: ['..kkkk...', '.ksssSk..', 'kswsssSk.', 'kssssssk.', 'ksssssSk.', '.kSssSk..', '..kkkkdd.', '......ddd', '.......dd'],
  writing: ['.......rr', '......mrr', '.....aym.', '....aya..', '...aya...', '..aya....', '.bya.....', '.bb......', 'k........'],
  design: ['..bbbbb..', '.brrbssb.', 'bbrrbssbb', 'bbbbbbbbb', 'byybbb..b', 'byybb...b', 'bbbbbb.bb', '.bggbbbb.', '..bbbbb..'],
  security: ['UUUUUUUUU', 'UuuuUuuuU', 'UuyyyyyuU', 'UuuyyyuuU', 'UuuyyyuuU', 'UuyyyyyuU', '.UuuUuuU.', '..UuuuU..', '...UUU...'],
  cook: ['...k.....', '.rrrrrrr.', 'rrrrrrrrr', '.........', 'kwwwwwwwk', 'kMMMMMMMk', '.MMMMMMM.', '.MMMMMMM.', '..kkkkk..'],
  money: ['...yyy...', '..yYYYy..', '....d....', '..dcccd..', '.dcccccd.', 'dccyyyccd', 'dcccyyccd', 'dccyyyccd', '.ddddddd.'],
  code: ['.kkkkkk..', 'kkmmmmkk.', 'kkmmmmkkk', '.kkkkkk..', '...bb....', '...bb....', '...bb....', '...bb....', '...bb....'],
  support: ['.kkkkkkk.', 'kkrrrrrkk', 'kk.rrr.kk', '...rrr...', '..rrrrr..', '.rrwkwrr.', '.rrkwkrr.', '.rrwkwrr.', '.RRRRRRR.'],
  garden: ['...kkkk..', '..k....k.', 'L.LLLLLLk', '.LLLLLLLk', '..LLLLLLk', 's.LuuuLk.', '.sLLLLL..', 's.LLLLL..', '..UUUUU..'],
  data: ['k......gg', 'k......gg', 'k...yy.gg', 'k...yy.gg', 'k...yy.gg', 'k.rryy.gg', 'k.rryy.gg', 'k.rryy.gg', 'kkkkkkkkk'],
  review: ['...bbb...', '...bbb...', '....b....', '....b....', '..bbbbb..', '.bbbbbbb.', '.RRRRRRR.', '.........', '.rrrrrrr.'],
  travel: ['...kkk...', '..k...k..', 'aaaaaaaaa', 'aAaaaaaAa', 'aAaassaAa', 'aAaassaAa', 'aAaaaaaAa', 'AAAAAAAAA'],
  teach: ['.........', 'uuu...uuu', 'uwwu.uwwu', 'uwkwuwkwu', 'uwwwuwwwu', 'uwkwuwkwu', 'uwwwuwwwu', '.uuuuuuu.', '....u....'],
  mail: ['.........', 'kkkkkkkkk', 'kkwwwwwkk', 'kwkwwwkwk', 'kwwkrkwwk', 'kwwrrrwwk', 'kwwwwwwwk', 'kkkkkkkkk'],
  test: ['..kkkkk..', '...kwk...', '...kwk...', '...kwk...', '..kwwwk..', '.kggggwk.', 'kgggwgggk', 'kggwggggk', '.kkkkkkk.'],
  lead: ['.......rr', '.....rrrw', '...rrrrrw', 'rrrrrrrrw', 'rrrrrrrrw', '...rrrrrw', '..dd.rrrw', '..dd...rr', '..dd.....'],
  music: ['...vvvvvv', '...vvvvvv', '...v....v', '...v....v', '...v....v', '.vvv..vvv', 'vvvv.vvvv', 'vvv..vvv.'],
  fitness: ['.........', '.k.....k.', 'kk.....kk', 'kkMMMMMkk', 'kkMMMMMkk', 'kk.....kk', '.k.....k.'],
  idea: ['...yyy...', '..yywyy..', '.yywyyyy.', '.yyyyyyy.', '.yykykyy.', '..yykyy..', '...yyy...', '...MMM...', '...kkk...'],
};
// The thing from its room, that stands on the board: 10x10 cells at most.
export const PASTIMES = {
  mug: ['..w...w...', '...w...w..', '..w...w...', 'rrrrrrrr..', 'rwwrrrrrrr', 'rwrrrrrr.r', 'rwrrrrrr.r', 'rrrrrrrrrr', '.RRRRRRR..'],
  cat: ['k.....k...', 'kk...kk..k', 'kkkkkkk..k', 'kykkkyk..k', 'kkkpkkk.kk', '.kkkkk..k.', '.kkkkkkkk.', '.kkkkkkk..', '.kkkkkkk..', '.kk.k.kk..'],
  fishbowl: ['..wwwwww..', '.w......w.', 'wssssssssw', 'wssaassasw', 'wsakaaaasw', 'wssaassasw', 'wssssssssw', '.wssggssw.', '..wwwwww..'],
  yarn: ['m........m', '.m......m.', '..mppppm..', '.pppPPppp.', 'ppPPppPppp', 'pPpppPpppP', 'ppppPpppPp', '.ppPpppPp.', '..ppppPp..'],
  cactus: ['....gg....', '.g..gg....', '.g..gg..g.', '.gggGg..g.', '....gGggg.', '....gg....', '..cccccc..', '...cccc...', '...CCCC...'],
  snowglobe: ['...wwww...', '..wssssw..', '.wswsgssw.', '.wssgggsw.', '.wsgggggw.', '.wwwwwwww.', '..wwwwww..', '.rrrrrrrr.', '.RRRRRRRR.'],
};
export const POST_W = 32; export const POST_H = 54;
// Where it stands at a place, x in cells. At the flower bed it is further left, away from the post of the bench beside it.
const RIGHT = { x: 20, side: 'right' };
export const STANDS = { garden: { x: 8, side: 'right' }, tree: { x: 0, side: 'left' }, empty: { x: 72, side: 'right' } };
export const standOf = (place) => STANDS[place] ?? RIGHT;
export const TOOL_AT = [15, 19]; // where a bot of BOT_W x BOT_H holds its tool
// The free part of the banner for the name, in cells: x, y, w, h.
export const BANNER = [1, 2, 30, 9];

// stage 1: a pole and a pennant in the colour of the bot, 2: the board of its job, 3: the thing from its room, 4: its name on a banner, 5: a lantern.
export function drawPost(look, hour, { stage, side = 'right' }) {
  const c = outdoors(POST_W, POST_H, hour); const flip = side === 'left'; const X = (x, w = 1) => (flip ? POST_W - x - w : x);
  const rect = (x, y, w, h, m, b, o) => c.rect(X(x, w), y, w, h, m, b, o);
  const put = (rows, x, y, z) => stamp(c, rows, X(x, Math.max(...rows.map((r) => r.length))), y, z);
  const pole = 25; const top = stage >= 4 ? 1 : 3;
  rect(pole, top, 2, POST_H - top, 'wood', 0.9, { z: 4, edge: 0.6 }); rect(pole - 1, POST_H - 2, 4, 2, 'metal', 0, G(5));
  if (stage < 4) { const cloth = [9, 8, 7, 5, 3]; cloth.forEach((w, i) => rect(pole - w, 4 + i, w, 1, look.colour, 0.9 - i * 0.25, G(6))); } else {
    const [x, y, w, h] = BANNER; rect(x - 1, y - 1, w + 2, h + 2, 'dkwood', -0.6, G(6)); rect(x, y, w, h, 'ink', 0.6, G(7)); rect(x, y + h - 2, w, 2, look.colour, 0.8, G(8, hour === 'day' ? undefined : 3)); // dark under the letters: some bots are white or yellow
  }
  if (stage >= 2) {
    rect(pole - 6, 24, 13, 13, 'dkwood', -0.8, G(8)); rect(pole - 5, 25, 11, 11, 'paper', 1.1, G(9)); const rows = look.board ?? TOOLS[look.role ?? 'none']; // board: what a guest leaves, beside the empty house
    const w = Math.max(...rows.map((r) => r.length)); stamp(c, rows, X(pole - 5, 11) + ((11 - w) >> 1), 25 + ((11 - rows.length) >> 1) + (rows.length % 2 ? 0 : 1), 12);
  }
  if (stage >= 3) { const rows = PASTIMES[look.pastime] ?? PASTIMES.mug; put(rows, pole - 4, 24 - rows.length, 14); }
  if (stage >= 5) { // under the free end of the banner
    rect(4, 12, 1, 2, 'ink', 0, G(9)); rect(2, 14, 5, 1, 'ink', 0.6, G(10)); rect(2, 15, 5, 5, 'yellow', hour === 'day' ? 0.4 : 1, G(10, hour === 'day' ? undefined : 5.4)); rect(4, 15, 1, 5, 'orange', 0.8, G(11, hour === 'day' ? undefined : 5)); rect(2, 20, 5, 1, 'ink', 0.6, G(10));
  }
  if (stage >= 5 && hour !== 'day') c.light(X(4), 17, 16, 14, 0.5);
  return done(c, hour);
}
// The sign of a job on its own, 9x9 cells: on the board of news, and in the hand of the bot.
export function drawTool(role, hour) { const rows = TOOLS[role ?? 'none']; const c = outdoors(9, 9, hour); stamp(c, rows, 0, 9 - rows.length); return done(c, hour); }
