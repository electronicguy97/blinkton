// The animals that drop by, and what each leaves behind. Every row is one line of cells, see INKS in sprite.mjs.
import { drawRows, drawShadow } from './sprite.mjs';
export const GUESTS = {
  hedgehog: [
    '......d..d..d.....', '....d.dd.dd.d.d...', '..d.dbdbdbdbdd....', '..ddbdbdbdbdbdd...', '.ddbdbdbdbdbdbde..', '.dbdbdbdbdbdbdeee.', 'ddbdbdbdbdbdbeekee', 'dbdbdbdbdbdbdeeeeo', '.dbdbdbdbdbdeeeee.', '..eeeeeeeeeeeeE...', '...bb.....bb......'],
  bee: [
    '.....sss..sss.....', '....swwws.swwws...', '....swwwsswwws.n.n', '....swwwswwws..n.n', '.....sswsws...n.n.', '....ynnyynnyyyyn..', '..yyynnyynnyyyyyy.', '.yyyynnyynnyywkyy.', 'kyyyynnyynnyykkyy.', '.yyyynnyynnyyyyyp.', '..yyynnyynnyyyyy..', '....ynnyynnyyy....', '.....n..n..n......'],
  snail: [
    '..............k..k', '.....cccc.....e..e', '...cccccccc...e.e.', '..ccCCCCCccc..e.e.', '.ccCccccCCcc..eee.', '.ccCcCCcCCccc.eee.', '.ccCcCcccCccceeee.', '.ccCccCCCCcc.eeee.', '..ccCcccccccceee..', '...cccccccceeeee..', '.eeeeeeeeeeeeee...', 'eEEEEEEEEEEEEE....'],
  rabbit: [
    '......ww..........', '......wpw..wwww...', '......wpw.wppw....', '......wpwwppw.....', '......wpwwpw......', '......wwwww.......', '.....wwwwwww......', '.....wwkwwkw......', '.....pwwwwwp......', '......wwpww.......', '....wwwwwwww......', '...wwwwwwwwww.....', '..wwwwwwwwwww.....', '.WwwwWWwwwWWw.....', '.WWwwwwwwwwww.....', '...www..www.......'],
  sheep: [
    '...ww.ww.ww.......', '..wwwwwwwwww......', '.wwWwwWwwWwwwww...', 'wwwwwwwwwwwwkwwk..', 'wWwwWwwWwwwkkkkkk.', 'wwwwwwwwwwwkwkwkk.', 'wwWwwWwwWwwwkkkkk.', '.wwwwwwwwwwwkkkk..', '..wwwWwwWwww.kk...', '....kk...kk.......', '....kk...kk.......', '....kk...kk.......'],
  lizard: [
    'LL................', '.LL..........LLL..', '..LL........LLkLL.', '...LL.L.L.L.LLLLLL', '....LLLLLLLLLLyyy.', '.....LyLyLyLyL....', '....LyyyyyyyyL....', '...LL.LL...LL.LL..', '..LL.......L...L..'],
  deer: [
    '.........b..b..b.b', '.........bb.b..bb.', '..........bbb.bb..', '............b.b...', '...........aaaa...', '..........aaaakaa.', '...........aaaaao.', '...........aaaa...', '..aaaaaaaaaaaa....', '.aawaawaaaaaaa....', 'waaawaawaaaaa.....', '.aaaaaaaaaaaa.....', '..aawwwwwwaaa.....', '..a.a.....a.a.....', '..a.a.....a.a.....', '..k.k.....k.k.....'],
  bat: [
    '......v....v......', '......vv..vv......', 'v.....vvvvvv.....v', 'vv....vvvvvv....vv', 'vvv..vvyvvyvv..vvv', 'vvvvvvvkvvkvvvvvvv', 'VvvvvvvvvvvvvvvvvV', 'VVvvvVvwvvwvVvvvVV', 'VV.VvVVvvvvVVvV.VV', 'V...V..vvvv..V...V', '........vv........'],
  mouse: [
    '.........mmm..mmm.', '........mmpmm.mpmm', '........mpppm.mppm', '........mmpmmmmpmm', '.........mmmmmmmm.', '..........mkmmkm..', '..........mmmmmmm.', '...........mmmmmoo', 'mm........mmmmmm..', '.mm.....mmmmmmm...', '..m....mmmmmmmmm..', '..mm..mmmmmmwwpp..', '...m..mmmmmwwwm...', '...mm.mmmmmwwwm...', '....mmmmmmmmmmm...', '........pp...pp...'],
  squirrel: [
    '..ccccc...........', '.ccccccc..........', 'cccCCCccc...c.c...', 'ccCcccCcc...ccc...', 'cc.cccCccc.ccccc..', '....ccCccc.cckccc.', '....ccCccc.ccccco.', '...cccCccc..eeee..', '...ccCccccccccc...', '..cccCcccccceeb...', '..ccCcccccceebbb..', '..ccCccccccceeb...', '...ccccccccceee...', '....cccccccccc....', '......ccc..ccc....'],
  crab: [
    '.rr..r......r..rr.', 'rrr.rr......rr.rrr', 'rr..rr......rr..rr', 'rrrrrr......rrrrrr', '.rrrr..o..o..rrrr.', '...rr..r..r..rr...', '....rrrrrrrrrr....', '...rrrrrrrrrrrr...', '..rrrRrrrrrrRrrr..', '..rrrrrkkkkrrrrr..', '...RrrrrrrrrrrR...', '..r.RRRRRRRRRR.r..', '.r.r..r....r..r.r.', '.....r......r.....'],
  beetle: [
    '....d........d....', '...dd........dd...', '...d..........d...', '...dd.d....d.dd...', '....ddd....ddd....', '......dddddd......', '..d..ddwddwdd..d..', '...d.dddddddd.d...', '....bbbbDDbbbb....', '...dbbbbDDbbbbd...', '..d.bwbbDDbbbb.d..', '....bwbbDDbbbb....', '..ddbbbbDDbbbbdd..', '.d...bbbDDbbb...d.', '......bbDDbb......'],
};
// On the swing of the village tree, 13 cells wide so they fit between its ropes: those that come to the square for the sky or because everybody rests.
export const RIDERS = {
  deer: ['..b.b...b.b..', '..bbb...bbb..', '....b...b....', '.a..aaaaa..a.', '..aaaaaaaaa..', '....akaka....', '....aaaaa....', '.....eoe.....', '....aaaaa....', '...aawwwaa...', '...aawwwaa...', '...aaaaaaa...', '...aa...aa...', '...aa...aa...', '...kk...kk...'],
  sheep: ['...ww.w.ww...', '..wwwwwwwww..', '.kwwwwwwwwwk.', '.kkwkkkkkwkk.', '...kkwkwkk...', '...kkkkkkk...', '..wwkkkkkww..', '.wwwwWwWwwww.', '.wwWwwwwwWww.', '.wwwwWwWwwww.', '..wwwwwwwww..', '...kk...kk...', '...kk...kk...', '...kk...kk...'],
  lizard: ['..LLL...LLL..', '..LkwLLLkwL..', '..LkkLLLkkL..', '..LLLLLLLLL..', '...LkkkkkL...', '....LyyyL....', '..LLyyyyyLL..', '.LL.LyyyL.LL.', '....LyyyL....', '....LLLLL..LL', '...LLL.LLLLL.', '...LL...LL...', '..LLL...LLL..'],
  bat: ['.....k.k.....', '.....v.v.....', '...VvvvvvV...', '..VVvvvvvVV..', '..VVvvwvvVV..', '..VVvwwwvVV..', '..VVvvwvvVV..', '...VvvvvvV...', '....vvvvv....', '....vwvwv....', '....yvvvy....', '....vvvvv....', '....vv.vv....', '....v...v....'],
};
export const KEEPSAKES = {
  // what is left behind, at most 12 by 12
  hedgehog: ['....gg.g....', '..g.ggg.g...', '...grrrg....', '..rrrrrrrr..', '..ryrrryrr..', '..rrrrrrrr..', '...rryrrr...', '...rrrrry...', '....rrrr....', '.....rr.....'],
  bee: ['..rrwrrwrr..', '.rrwrrwrrwr.', '...AAAAAA...', '..ayaaaaaA..', '.ayaaaaaaaA.', '.aeeeeeeeeA.', '.aeeeaaeeeA.', '.aeeaaaaeeA.', '.aeeeeeeeeA.', '.ayaaaaaaaA.', '..AAAAAAAA..'],
  snail: ['.....g......', '...gggggg...', '..ggGggGgg..', '.gggGggGggg.', 'ggggGggGgggg', 'g..g.bg..g.g', '.....b......', '.....b......', '.....b......', '.....b..b...', '......bb....'],
  rabbit: ['.....r......', '....ab......', '....abr.....', '...aabrr....', '...aabrrr...', '..aaabrrrr..', '.aaaabrrrrr.', '.....b......', 'bbbbbbbbbbbb', '.bbbbbbbbbb.', '..BBBBBBBB..'],
  sheep: ['...pppppp...', '..pPppwppp..', '.pPppwppPpp.', '.PppwppPppp.', 'ppwwppPppwpp', 'pwppPPppwppp', 'ppPPppwwppPp', '.pppwwppPPp.', '.pwwppPPppp.', '..ppPPppppww', '...pppppp..w', '.........www'],
  lizard: ['............', '............', 'yyyyy..yyyyy', 'ykkwkyykkwky', 'ykwkkyykwkky', 'ykkkkyykkkky', '.yyyy..yyyy.', '............'],
  deer: ['.....rr.....', '....r..r....', '.....rr.....', '....yyyy....', '...ywyyyy...', '...ywyyyy...', '..ywyyyyyy..', '..ywyyyyyy..', '.yyyyyyyyyy.', '.YYYYYYYYYY.', '.....kk.....'],
  bat: ['bbbbbbbb....', 'b......b....', 'b.....yyy...', 'b....yyy....', 'b...yyy.....', 'b...yyy.....', 'b...yyyy..y.', 'b....yyyyyy.', 'b.....yyyy..', 'b...........', 'b...........', 'bbb.........'],
  mouse: ['.....uu.....', '....uuuu....', '...wwwwww..w', 'w.wwwwwwww.w', 'wwwwuwwuww.w', '.wwuuuuuuw.w', '..wwuwwuwww.', '..wwwwwwww..', '...WWWWWW...'],
  squirrel: ['.....bb.....', '.....b......', '..ddddddd...', '.dbdbdbdbd..', 'ddbdbdbdbdd.', 'ddddddddddd.', '.aaaaaaaaa..', '.awaaaaaaA..', '.awaaaaaaA..', '..aaaaaaA...', '...aaaaA....', '.....A......'],
  crab: ['.....p......', '...p.p.p....', '..pwpwpwp...', '.ppwpwpwpp..', 'pwpwpwpwpwp.', 'pwpwpwpwpwp.', '.pwpwpwpwp..', '..ppwpwpp...', '...PPPPP....', '....PPP.....'],
  beetle: ['..yyy..yyy..', '.yy.yyyy.yy.', '.y...yy...y.', '.yy.yyyy.yy.', '..yyy..yyy..', '.....yy.....', '.....yy.....', '.....yy.....', '.....yyyy...', '.....yy.....', '.....yyyy...'],
};
export const drawGuest = (id, hour) => drawRows(GUESTS[id], hour);
export const drawKeepsake = (id, hour) => drawRows(KEEPSAKES[id], hour);
export const sizeOf = (rows) => [Math.max(...rows.map((r) => r.length)), rows.length];
// An empty place in the album.
export const drawOutline = (id) => drawShadow(GUESTS[id]);
