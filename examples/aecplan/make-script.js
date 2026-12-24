// AutoCAD 샘플 "AEC Plan Elev Sample" 평면도를 따라 그린 스크립트(.scr) 생성기 — AutoCAD · 미니 CAD 공용 (2판)
// 실행: node examples/aecplan/make-script.js → examples/aecplan/aecplan.scr
// 좌표: 사용자 스크린샷(700×550)을 4배로 확대해 읽은 화면 픽셀(px). 월드 X = px × 10, Y = (560 − py) × 10 (단위 인치로 봄)
// 2판에서 원본에 맞춘 것: 색(올리브 기준선 · 연녹색 외벽 · 보라 칸막이 · 노란 창/문/설비 · 초록 그물 해치 가구 · 빨간 치수 + 연두 글자),
// 기준선 간격(불규칙), 외곽 모양(오른쪽 위 동 · 가운데 위 동 · 아래 현관 2곳), 가운데 복도, 사선 동, 굵은 초록 폴리선, 입면 표시, 3줄 방 이름표
const fs = require("fs"), path = require("path");
const L = [];
const out = (...a) => L.push(a.join(" "));
const enter = () => L.push("");
const note = t => L.push("; " + t);
const r1 = v => Math.round(v * 10) / 10;
const P = (px, py) => `${r1(px * 10)},${r1((560 - py) * 10)}`;
const W = (x, y) => `${r1(x)},${r1(y)}`;

const LAYERS = [
  ["A-GRID", 56], ["A-GRID-IDEN", 3], ["A-ANNO-DIMS", 1], ["A-WALL", 111], ["A-WALL-PRTN", 202], ["A-GLAZ", 51], ["A-DOOR", 51],
  ["A-FLOR-FIXT", 51], ["A-FLOR-STRS", 131], ["A-FLOR-EVTR", 51], ["A-FURN", 3], ["A-AREA-IDEN", 3], ["A-ELEV-IDEN", 3], ["A-ELEV-IDEN-FILL", 11],
  ["A-ANNO-SYMB", 3], ["A-ANNO-MARK", 3], ["TEXT", 3], ["Defpoints", 7],
];
const layer = n => { out("-LAYER", "S", n); enter(); };
const line = (...pts) => { out("LINE"); pts.forEach(p => out(p)); enter(); };
const rect = (a, b) => out("RECTANG", a, b);
const pline = (pts, close = true) => { out("PLINE"); pts.forEach(p => out(p)); if (close) out("C"); else enter(); };
const wpline = (w, pts, close = false) => { out("PLINE", pts[0], "W", w, w); pts.slice(1).forEach(p => out(p)); if (close) out("C"); else enter(); };
const wrect = (w, f, a, b) => { out("RECTANG", "W", w, "F", f, a, b); out("RECTANG", "W", 0, "F", 0); enter(); };
const mline = (s, pts, close = false) => { out("MLINE", "J", "Z", "S", s); pts.forEach(p => out(p)); if (close) out("C"); else enter(); };
const circle = (c, r) => out("CIRCLE", c, r);
const textMC = (at, h, s) => out("TEXT", "J", "MC", at, h, 0, s);
const insert = (name, at, rot = 0, s = 1) => out("-INSERT", name, at, s, s, rot);
const arrayLast = (rows, cols, dy, dx) => { out("-ARRAY", "L"); enter(); out("R", rows, cols); if (rows > 1) out(dy); if (cols > 1) out(dx); };
const blockW = (name, base, a, b) => { out("-BLOCK", name, base, "W", a, b); enter(); };
const hatch = (pat, sc, ...pts) => { out("-HATCH", "P", pat, sc, 0); pts.forEach(p => out(p)); enter(); };
const dimChain = (pts, loc) => { out("DIMLINEAR", pts[0], pts[1], loc); if (pts.length > 2) { out("DIMCONTINUE"); pts.slice(2).forEach(p => out(p)); enter(); enter(); } };

// ---- 원본에서 읽은 값 (px) ----
const GX = [114, 199, 224, 269, 315, 359, 440, 506, 524, 592, 611];             // 세로 기준선
const GY = [217, 235, 304, 321, 332, 345, 355, 367, 400, 407, 416, 494, 521];    // 가로 기준선
const TOP = 321, CT = 400, CB = 416, BOT = 494;                                    // 본동 위 · 복도 · 아래
const OUTLINE = [[113, TOP], [440, TOP], [440, 236], [506, 236], [506, 219], [592, 219], [592, 250], [611, 250], [611, BOT],
  [490, BOT], [490, 520], [467, 520], [467, BOT], [252, BOT], [252, 520], [225, 520], [225, BOT], [113, BOT]];
const TOPWALLS = [160, 199, 224, 269, 315, 359, 400, 440, 506, 560];   // 윗줄 방 칸막이 (x)
const BOTWALLS = [150, 199, 225, 269, 300, 359, 400, 449, 467, 516, 560]; // 아랫줄 방 칸막이 (x)

note("AEC Plan Elev Sample 평면도 따라 그리기 (2판) - AutoCAD / Mini CAD 공용 스크립트");
out("(setvar \"OSMODE\" 0)");
out("OSMODE", 0); out("DYNMODE", 0); out("ORTHOMODE", 0); out("MEASUREMENT", 1);
out("DIMSCALE", 14); out("DIMLUNIT", 4); out("DIMBLK", "_ARCHTICK"); out("DIMDLE", 1.25); out("DIMCLRT", 62);
out("ZOOM", W(-1000, -1500), W(14000, 5000)); // 블록 원본(X 9000~)도 화면 안 (오토캐드 W 선택·해치 점은 보이는 곳만)

note("1. 도면층");
out("-LAYER", "N", LAYERS.map(l => l[0]).join(","));
for (const [n, c] of LAYERS) out("C", c, n);
enter();

note("2. 블록 원본 (X 9000~): 문 · 침대 · 주방 · 변기 · 욕조 · 세면대 · 방 이름표 테두리");
layer("A-DOOR");
line(W(9000, 0), W(9000, 70)); out("ARC", "C", W(9000, 0), W(9070, 0), W(9000, 70));
blockW("DOOR", W(9000, 0), W(8990, -10), W(9080, 80));
layer("A-FURN");
rect(W(9200, 0), W(9290, 160)); hatch("NET", 5, W(9245, 60)); rect(W(9205, 130), W(9285, 155));
blockW("BED", W(9200, 0), W(9190, -10), W(9300, 170));
pline([W(9400, 0), W(9560, 0), W(9560, 25), W(9425, 25), W(9425, 110), W(9400, 110)]); hatch("NET", 5, W(9412, 50));
blockW("KITCH", W(9400, 0), W(9390, -10), W(9570, 120));
rect(W(10400, 0), W(10540, 45)); hatch("NET", 5, W(10470, 22)); circle(W(10470, 85), 20); rect(W(10420, 115), W(10460, 150)); rect(W(10480, 115), W(10520, 150));
blockW("SOFA", W(10400, 0), W(10390, -10), W(10550, 160));
layer("A-FLOR-FIXT");
rect(W(9700, 0), W(9740, 12)); out("ELLIPSE", "C", W(9720, 30), W(9735, 30), 18);
blockW("WC", W(9700, 0), W(9690, -10), W(9750, 60));
rect(W(9800, 0), W(9870, 140)); rect(W(9806, 8), W(9864, 132)); circle(W(9835, 20), 5);
blockW("TUB", W(9800, 0), W(9790, -10), W(9880, 150));
rect(W(9950, 0), W(9995, 35)); circle(W(9972, 17), 10);
blockW("SINK", W(9950, 0), W(9940, -10), W(10005, 45));
layer("A-AREA-IDEN");
rect(W(10100, 0), W(10330, 150));
blockW("TAG", W(10215, 75), W(10090, -10), W(10340, 160));

note("3. 기준선(A-GRID, 올리브) + 왼쪽 기준선 기호(A-GRID-IDEN)");
layer("A-GRID");
for (const x of GX) line(P(x, 207), P(x, 548));
for (const y of GY) line(P(80, y), P(612, y));
layer("A-GRID-IDEN");
GY.forEach((y, i) => { circle(P(75, y), 40); textMC(P(75, y), 28, String.fromCharCode(65 + i)); });

note("4. 외벽(A-WALL): 다중선 MLINE 이중선 + 창(A-GLAZ 굵은 폴리선)");
layer("A-WALL");
mline(15, OUTLINE.map(([x, y]) => P(x, y)), true);
mline(15, [P(192, TOP), P(192, 316), P(232, 316), P(232, TOP)]); // 왼쪽 계단 돌출
layer("A-GLAZ");
const win = (a, b) => wpline(10, [a, b]);
for (const x of [130, 175, 245, 290, 335, 380, 420]) win(P(x - 8, TOP), P(x + 8, TOP));
for (const x of [130, 175, 212, 285, 330, 380, 425, 505, 540, 580]) if (!(x > 225 && x < 252) && !(x > 467 && x < 490)) win(P(x - 8, BOT), P(x + 8, BOT));
for (const y of [270, 300, 340, 380, 440, 470]) win(P(611, y - 7), P(611, y + 7));
for (const x of [525, 560]) win(P(x - 9, 219), P(x + 9, 219));
for (const y of [260, 290]) win(P(440, y - 7), P(440, y + 7));
for (const y of [350, 380, 440, 470]) win(P(113, y - 7), P(113, y + 7));

note("5. 복도 벽 · 칸막이 벽(A-WALL-PRTN, 보라 다중선)");
layer("A-WALL-PRTN");
mline(8, [P(114, CT), P(395, CT)]); mline(8, [P(430, CT), P(610, CT)]);
mline(8, [P(114, CB), P(395, CB)]); mline(8, [P(430, CB), P(610, CB)]);
for (const x of TOPWALLS) mline(6, [P(x, x >= 440 && x <= 560 ? 236 : TOP), P(x, CT)]);
for (const x of BOTWALLS) mline(6, [P(x, CB), P(x, BOT)]);
mline(6, [P(524, 219), P(524, 236)]); mline(6, [P(506, 275), P(592, 275)]); mline(6, [P(440, 280), P(506, 280)]);
// 욕실 · 수납 칸 (윗줄 방마다 왼쪽 아래, 아랫줄 방마다 왼쪽 위)
const tops = [], bots = [];
const TX = [113, ...TOPWALLS.filter(x => x < 440), 440, 506, 560, 611];
for (let i = 0; i + 1 < TX.length; i++) if (TX[i] !== 199) tops.push([TX[i], TX[i + 1]]);
const BX = [113, ...BOTWALLS, 611];
for (let i = 0; i + 1 < BX.length; i++) if (BX[i + 1] - BX[i] >= 24) bots.push([BX[i], BX[i + 1]]);
for (const [a, b] of tops) if (b - a >= 30) mline(5, [P(a, 372), P(a + (b - a) * 0.45, 372), P(a + (b - a) * 0.45, CT)]);
for (const [a, b] of bots) if (b - a >= 30) mline(5, [P(a, 446), P(a + (b - a) * 0.45, 446), P(a + (b - a) * 0.45, CB)]);

note("6. 사선 동: 45° 복도 벽 · 보라 사선 칸막이 · 육각 그물 해치");
layer("A-WALL"); mline(12, [P(360, 382), P(440, 302)]); mline(12, [P(385, 396), P(462, 319)]);
layer("A-WALL-PRTN"); mline(6, [P(410, 300), P(470, 360)]); mline(6, [P(345, 330), P(380, 365)]);
layer("A-FURN"); pline([P(477, 312), P(490, 305), P(500, 315), P(500, 337), P(490, 345), P(477, 337)]); hatch("NET", 5, P(489, 325));

note("7. 문(A-DOOR) · 가구(A-FURN, 그물 해치) · 설비(A-FLOR-FIXT)");
layer("A-DOOR");
for (const [a] of tops) insert("DOOR", P(a + 5, CT), 0);
for (const [, b] of bots) insert("DOOR", P(b - 5, CB), 180);
for (const [a, b] of tops) if (b - a >= 30) insert("DOOR", P(a + (b - a) * 0.45, 380), 90, 0.7);
for (const [a, b] of bots) if (b - a >= 30) insert("DOOR", P(a + (b - a) * 0.45, 436), 270, 0.7);
layer("A-FURN");
tops.forEach(([a, b], i) => { if (b - a < 30) return; insert(i % 2 ? "KITCH" : "BED", P(b - 19, TOP + 3), 270); });
bots.forEach(([a, b], i) => { if (b - a < 30) return; insert(i % 2 ? "BED" : "KITCH", P(a + 4, BOT - 4), 0); });
for (const [x, y] of [[450, 245], [530, 228], [560, 290]]) insert("BED", P(x, y + 18), 0);
tops.forEach(([a, b]) => { if (b - a >= 40) insert("SOFA", P(a + 3, 347), 0, 0.9); });
bots.forEach(([a, b]) => { if (b - a >= 40) insert("SOFA", P(b - 17, 490), 0, 0.9); });
layer("A-FLOR-FIXT");
for (const [a, b] of tops) if (b - a >= 30) { insert("WC", P(a + 3, 395), 0); insert("TUB", P(a + 2, 386), 90); insert("SINK", P(a + (b - a) * 0.3, 395), 0); }
for (const [a, b] of bots) if (b - a >= 30) { insert("WC", P(a + 3, 421), 180); insert("TUB", P(a + 16, 430), 90); insert("SINK", P(a + (b - a) * 0.32, 421), 180); }

note("8. 계단(A-FLOR-STRS, 하늘색) · 승강기(A-FLOR-EVTR)");
layer("A-FLOR-STRS");
rect(P(199, 321), P(224, 345)); line(P(199, 324), P(224, 324)); arrayLast(8, 1, -30);
for (const x0 of [537, 577]) { rect(P(x0, 305), P(x0 + 23, 327)); line(P(x0 + 3, 305), P(x0 + 3, 327)); arrayLast(1, 7, 0, 30); }
layer("A-FLOR-EVTR");
for (const x0 of [229, 241]) { rect(P(x0, 330), P(x0 + 11, 345)); line(P(x0, 330), P(x0 + 11, 345)); line(P(x0 + 11, 330), P(x0, 345)); }

note("9. 굵은 초록 폴리선(A-ANNO-SYMB): 둥근 경계 · 입면 기준선 · 사선");
layer("A-ANNO-SYMB");
wrect(25, 40, P(192, 314), P(232, 352));
wrect(25, 60, P(517, 296), P(602, 332));
wrect(25, 50, P(455, 368), P(515, 407));
wrect(25, 40, P(340, 304), P(378, 345));
for (const [x, y0, y1] of [[279, 282, 330], [300, 282, 330], [359, 278, 548], [215, 410, 538], [280, 410, 538]]) wpline(25, [P(x, y0), P(x, y1)]);
wpline(25, [P(395, 280), P(465, 342)]);
wpline(25, [P(307, 305), P(340, 305)]);

note("10. 입면 표시(A-ELEV-IDEN): 마름모 + 원 + 번호, 꼭지 채움(SOLID, 연분홍)");
const marker = (x, y, dir) => { // dir: 채운 꼭지 방향 (아래 = 'S', 위 = 'N', 왼쪽 = 'W')
  layer("A-ELEV-IDEN"); pline([P(x, y - 9), P(x + 9, y), P(x, y + 9), P(x - 9, y)]); circle(P(x, y), 55); textMC(P(x, y), 22, "A3");
  layer("A-ELEV-IDEN-FILL");
  const tip = { S: [[x - 5, y + 5], [x + 5, y + 5], [x, y + 9]], N: [[x - 5, y - 5], [x + 5, y - 5], [x, y - 9]], W: [[x - 5, y - 5], [x - 5, y + 5], [x - 9, y]] }[dir];
  out("SOLID", ...tip.map(([a, b]) => P(a, b))); enter(); enter(); };
marker(279, 274, "W"); marker(300, 274, "W"); marker(360, 270, "W"); marker(395, 272, "W"); marker(215, 545, "N"); marker(280, 545, "N");

note("11. 방 이름표(A-AREA-IDEN): 테두리 블록 + 3줄 문자 (번호 / 형식 / 면적)");
let num = 101;
const tag = (cx, cy, typ) => { layer("A-AREA-IDEN"); insert("TAG", P(cx, cy)); textMC(P(cx, cy - 3.6), 38, "A" + num++); textMC(P(cx, cy + 0.4), 22, `TYPE '${typ}'`); textMC(P(cx, cy + 4), 22, "000 SQ.FT."); };
tops.forEach(([a, b], i) => { if (b - a >= 30) tag((a + b) / 2 + 2, 357, "ABC"[i % 3]); });
bots.forEach(([a, b], i) => { if (b - a >= 30) tag((a + b) / 2 + 2, 465, "CAB"[i % 3]); });
tag(550, 255, "D"); tag(472, 300, "E"); tag(560, 455, "F");

note("12. 바깥 작은 표시(A-ANNO-MARK): 네모 · 글자");
layer("A-ANNO-MARK");
const mark = (x, y) => rect(P(x - 4, y - 4), P(x + 4, y + 4));
for (const [x, y] of [[141, 311], [171, 311], [295, 311], [325, 311], [141, 504], [171, 504], [386, 504], [415, 504], [549, 506], [585, 506], [602, 260], [602, 290], [602, 360]]) mark(x, y);
for (const [x, y] of [[156, 311], [156, 504], [310, 311], [400, 504], [567, 506]]) textMC(P(x, y), 20, "P/101");
rect(P(198, 510), P(206, 518)); rect(P(512, 510), P(520, 518));

note("13. 치수(A-ANNO-DIMS): 위·아래·왼쪽·오른쪽 2단 (빨강, 글자 연두)");
layer("A-ANNO-DIMS");
dimChain(GX.map(x => P(x, 207)), P(GX[0], 201));
out("DIMLINEAR", P(GX[0], 207), P(GX[GX.length - 1], 207), P(GX[0], 195));
dimChain(GX.map(x => P(x, 532)), P(GX[0], 539));
out("DIMLINEAR", P(GX[0], 532), P(GX[GX.length - 1], 532), P(GX[0], 546));
dimChain(GY.map(y => P(98, y)), P(91, GY[0]));
out("DIMLINEAR", P(98, GY[0]), P(98, GY[GY.length - 1]), P(85, GY[0]));
dimChain(GY.map(y => P(615, y)), P(625, GY[0]));
out("DIMLINEAR", P(615, GY[0]), P(615, GY[GY.length - 1]), P(631, GY[0]));

note("14. 보기 정리: 평면도 · 2D 와이어프레임, 현재 도면층 TEXT");
out("-VIEW", "TOP"); out("VSCURRENT", "2");
out("ZOOM", P(60, 190), P(650, 552));
layer("TEXT");

fs.writeFileSync(path.join(__dirname, "aecplan.scr"), L.join("\r\n") + "\r\n");
console.log(`aecplan.scr: ${L.length}줄`);
