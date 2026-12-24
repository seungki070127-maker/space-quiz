// AutoCAD 샘플 "AEC Plan Elev Sample" 평면도를 따라 그린 스크립트(.scr) 생성기 — AutoCAD · 미니 CAD 공용
// 실행: node examples/aecplan/make-script.js → examples/aecplan/aecplan.scr
// 좌표: 사용자 스크린샷의 화면 픽셀(px)을 그대로 옮김. 월드 X = px × 10, Y = (560 − py) × 10 (단위 cm 가정)
const fs = require("fs"), path = require("path");
const L = [];
const out = (...a) => L.push(a.join(" "));
const enter = () => L.push("");
const note = t => L.push("; " + t);
const r1 = v => Math.round(v * 10) / 10;
const P = (px, py) => `${r1(px * 10)},${r1((560 - py) * 10)}`; // 스크린샷 px → 월드
const W = (x, y) => `${r1(x)},${r1(y)}`; // 월드 좌표 그대로

const LAYERS = [
  ["A-GRID", 3], ["A-GRID-IDEN", 3], ["A-ANNO-DIMS", 1], ["A-WALL", 2], ["A-WALL-PRTN", 202], ["A-DOOR", 2], ["A-GLAZ", 4],
  ["A-FLOR-STRS", 7], ["A-FLOR-EVTR", 7], ["A-FURN", 3], ["A-AREA-IDEN", 3], ["A-AREA-IDEN-NUMB", 2], ["A-ELEV-IDEN", 3], ["TEXT", 3], ["Defpoints", 7],
];
const layer = n => { out("-LAYER", "S", n); enter(); };
const line = (...pts) => { out("LINE"); pts.forEach(p => out(p)); enter(); };
const rect = (a, b) => out("RECTANG", a, b);
const frect = (r, a, b) => { out("RECTANG", "F", r, a, b); out("RECTANG", "F", 0); enter(); }; // 모깎기 반지름 쓰고 기본값 0으로 되돌림
const pline = (pts, close = true) => { out("PLINE"); pts.forEach(p => out(p)); if (close) out("C"); else enter(); };
const circle = (c, r) => out("CIRCLE", c, r);
const textMC = (at, h, s) => out("TEXT", "J", "MC", at, h, 0, s);
const insert = (name, at, rot = 0, s = 1) => out("-INSERT", name, at, s, s, rot);
const arrayLast = (rows, cols, dy, dx) => { out("-ARRAY", "L"); enter(); out("R", rows, cols); if (rows > 1) out(dy); if (cols > 1) out(dx); };
const blockW = (name, base, a, b) => { out("-BLOCK", name, base, "W", a, b); enter(); };
const dimChain = (pts, loc) => { out("DIMLINEAR", pts[0], pts[1], loc); if (pts.length > 2) { out("DIMCONTINUE"); pts.slice(2).forEach(p => out(p)); enter(); enter(); } };

// ---- 평면 데이터 (스크린샷 px) ----
const GX = [130, 165, 205, 245, 285, 318, 355, 390, 425, 460, 500, 540, 575, 605]; // 세로 기준선
const GY = [245, 290, 325, 360, 400, 440, 475, 515];                                // 가로 기준선
const BAR = { x0: 112, y0: 315, x1: 608, y1: 452 };      // 본동
const CORR = { y0: 378, y1: 392 };                        // 복도
const TOPW = [112, 150, 188, 226, 262, 292, 380, 430, 500, 535, 570, 608]; // 윗줄 방 칸막이
const BOTW = [112, 148, 184, 220, 256, 292, 388, 424, 460, 496, 532, 568, 608]; // 아랫줄 방 칸막이

note("AEC Plan Elev Sample 평면도 따라 그리기 - AutoCAD / Mini CAD 공용 스크립트");
out("(setvar \"OSMODE\" 0)");
out("OSMODE", 0); out("DYNMODE", 0); out("ORTHOMODE", 0); out("MEASUREMENT", 1);
out("DIMSCALE", 20);
out("DIMLUNIT", 4); out("DIMBLK", "_ARCHTICK"); out("DIMDLE", 1.25); // 원본처럼 피트-인치 + 건축 눈금(사선), 사선 밖으로 치수선 연장
out("ZOOM", W(-1000, -1000), W(16000, 5000)); // 블록 원본·사선 동(X 9000~)까지 화면 안 (오토캐드 W 선택은 보이는 객체만)

note("1. 도면층");
out("-LAYER", "N", LAYERS.map(l => l[0]).join(","));
for (const [n, c] of LAYERS) out("C", c, n);
enter();

note("2. 블록: 문(DOOR) · 방 이름표(TAG) · 침대 가구(UNIT) · 기준선 기호(BUBBLE)");
layer("A-DOOR");
line(W(9000, 0), W(9000, 80)); out("ARC", "C", W(9000, 0), W(9080, 0), W(9000, 80));
blockW("DOOR", W(9000, 0), W(8990, -10), W(9090, 90));
layer("A-AREA-IDEN");
rect(W(9200, 0), W(9420, 90));
blockW("TAG", W(9310, 45), W(9190, -10), W(9430, 100));
layer("A-FURN");
rect(W(9500, 0), W(9590, 180)); rect(W(9505, 150), W(9585, 175)); rect(W(9595, 140), W(9630, 180)); circle(W(9612, 160), 10);
rect(W(9640, 0), W(9700, 60)); circle(W(9670, 30), 18);
blockW("UNIT", W(9500, 0), W(9490, -10), W(9710, 190));

note("3. 기준선(A-GRID)과 기준선 기호(A-GRID-IDEN)");
layer("A-GRID");
for (const x of GX) line(P(x, 212), P(x, 548));
for (const y of GY) line(P(82, y), P(624, y));
layer("A-GRID-IDEN");
GX.forEach((x, i) => { circle(P(x, 205), 60); textMC(P(x, 205), 50, String(i + 1)); circle(P(x, 555), 60); textMC(P(x, 555), 50, String(i + 1)); });
GY.forEach((y, i) => { const c = String.fromCharCode(65 + i); circle(P(75, y), 60); textMC(P(75, y), 50, c); circle(P(631, y), 60); textMC(P(631, y), 50, c); });

note("4. 벽(A-WALL): 본동 · 오른쪽 위 동 · 아래 돌출부 (이중선) + 복도");
layer("A-WALL");
const dbl = (x0, y0, x1, y1) => { rect(P(x0, y0), P(x1, y1)); rect(P(x0 + 2, y0 + 2), P(x1 - 2, y1 - 2)); };
dbl(BAR.x0, BAR.y0, BAR.x1, BAR.y1);
dbl(500, 222, 600, BAR.y0);
dbl(295, BAR.y1, 385, 500);
line(P(BAR.x0 + 2, CORR.y0), P(BAR.x1 - 2, CORR.y0));
line(P(BAR.x0 + 2, CORR.y1), P(BAR.x1 - 2, CORR.y1));

note("5. 칸막이 벽(A-WALL-PRTN) · 문 · 방 이름표 · 가구");
layer("A-WALL-PRTN");
TOPW.slice(1, -1).forEach(x => line(P(x, BAR.y0 + 2), P(x, CORR.y0)));
BOTW.slice(1, -1).forEach(x => line(P(x, CORR.y1), P(x, BAR.y1 - 2)));
[250, 285].forEach(y => line(P(502, y), P(598, y)));
let num = 101;
const rooms = [];
for (let i = 0; i + 1 < TOPW.length; i++) { const a = TOPW[i], b = TOPW[i + 1]; if (a === 188 || a === 292) continue; rooms.push({ a, b, top: true }); }
for (let i = 0; i + 1 < BOTW.length; i++) { const a = BOTW[i], b = BOTW[i + 1]; if (a === 292) continue; rooms.push({ a, b, top: false }); }
layer("A-DOOR");
for (const r of rooms) r.top ? insert("DOOR", P(r.a + 4, CORR.y0), 0) : insert("DOOR", P(r.b - 4, CORR.y1), 180);
layer("A-FURN");
for (const r of rooms) if (r.b - r.a >= 30) r.top ? insert("UNIT", P(r.a + 8, BAR.y0 + 25), 0) : insert("UNIT", P(r.b - 8, BAR.y1 - 25), 180);
layer("A-AREA-IDEN");
for (const r of rooms) insert("TAG", P((r.a + r.b) / 2, r.top ? 360 : 405));
layer("A-AREA-IDEN-NUMB");
for (const r of rooms) textMC(P((r.a + r.b) / 2, r.top ? 360 : 405), 45, "A" + (num++));
for (const [cy, nm] of [[236, "A201"], [268, "A202"], [300, "A203"]]) { layer("A-AREA-IDEN"); insert("TAG", P(530, cy)); layer("A-AREA-IDEN-NUMB"); textMC(P(530, cy), 45, nm); }

note("6. 계단(A-FLOR-STRS): 디딤판 배열 · 가운데 손잡이 · 방향 화살표");
layer("A-FLOR-STRS");
rect(P(190, 320), P(224, 372)); line(P(190, 324), P(224, 324)); arrayLast(12, 1, -40);
line(P(207, 320), P(207, 372)); pline([P(203, 330), P(207, 322), P(211, 330)], false);
rect(P(572, 228), P(598, 300)); line(P(572, 232), P(598, 232)); arrayLast(16, 1, -40);
line(P(585, 228), P(585, 300));

note("7. 승강기(A-FLOR-EVTR) · 로비 둥근 경계(A-AREA-IDEN)");
layer("A-FLOR-EVTR");
for (const x0 of [300, 323]) { rect(P(x0, 330), P(x0 + 21, 370)); line(P(x0, 330), P(x0 + 21, 370)); line(P(x0 + 21, 330), P(x0, 370)); }
layer("A-AREA-IDEN");
frect(150, P(292, 292), P(380, 425));
frect(120, P(452, 352), P(522, 412));

note("8. 사선 동: 옆(X 12000)에 그리고 ROTATE 45° → MOVE");
layer("A-WALL");
const C0 = { x: 12000, y: 2000 }, h = 390; // 정사각형 반 변
rect(W(C0.x - h, C0.y - h), W(C0.x + h, C0.y + h)); rect(W(C0.x - h + 20, C0.y - h + 20), W(C0.x + h - 20, C0.y + h - 20));
layer("A-WALL-PRTN");
line(W(C0.x, C0.y - h + 20), W(C0.x, C0.y + h - 20)); line(W(C0.x - h + 20, C0.y), W(C0.x + h - 20, C0.y));
layer("A-GLAZ"); line(W(C0.x - h, C0.y + h + 10), W(C0.x + h, C0.y + h + 10));
layer("A-FURN");
for (const [dx, dy, rt] of [[-330, 40, 0], [60, 40, 0], [330, -40, 180], [-60, -40, 180]]) insert("UNIT", W(C0.x + dx, C0.y + dy), rt);
layer("A-AREA-IDEN"); for (const [dx, dy] of [[-200, 260], [200, 260], [-200, -260], [200, -260]]) insert("TAG", W(C0.x + dx, C0.y + dy));
layer("A-AREA-IDEN-NUMB"); [[-200, 260, "A301"], [200, 260, "A302"], [-200, -260, "A303"], [200, -260, "A304"]].forEach(([dx, dy, t]) => textMC(W(C0.x + dx, C0.y + dy), 45, t));
layer("A-DOOR"); insert("DOOR", W(C0.x - 120, C0.y - h + 20), 0);
const sel = `W ${W(C0.x - h - 60, C0.y - h - 60)} ${W(C0.x + h + 60, C0.y + h + 60)}`;
out("ROTATE", sel); enter(); out(W(C0.x, C0.y), 45);
out("MOVE", "P"); enter(); out(W(C0.x, C0.y), P(462, 318)); // 회전해서 커진 범위 대신 이전 선택(P)

note("9. 입면 표시(A-ELEV-IDEN): 마름모 + 삼각 화살 + 선");
layer("A-ELEV-IDEN");
for (const x of [272, 352]) { pline([P(x, 262), P(x + 6, 268), P(x, 274), P(x - 6, 268)]); pline([P(x - 4, 274), P(x + 4, 274), P(x, 282)]); line(P(x, 282), P(x, 312)); }

note("10. 치수(A-ANNO-DIMS): 위 · 아래 연속 치수 + 전체 치수, 왼쪽 · 오른쪽");
layer("A-ANNO-DIMS");
dimChain(GX.map(x => P(x, 240)), P(GX[0], 232));
out("DIMLINEAR", P(GX[0], 240), P(GX[GX.length - 1], 240), P(GX[0], 222));
dimChain(GX.map(x => P(x, 505)), P(GX[0], 528));
out("DIMLINEAR", P(GX[0], 505), P(GX[GX.length - 1], 505), P(GX[0], 538));
dimChain(GY.map(y => P(102, y)), P(94, GY[0]));
out("DIMLINEAR", P(102, GY[0]), P(102, GY[GY.length - 1]), P(86, GY[0]));
dimChain(GY.map(y => P(612, y)), P(618, GY[0]));

note("11. 보기 정리: 평면도 · 2D 와이어프레임, 현재 도면층 TEXT");
out("-VIEW", "TOP"); out("VSCURRENT", "2");
out("ZOOM", P(60, 196), P(650, 566));
layer("TEXT");

fs.writeFileSync(path.join(__dirname, "aecplan.scr"), L.join("\r\n") + "\r\n");
console.log(`aecplan.scr: ${L.length}줄`);
