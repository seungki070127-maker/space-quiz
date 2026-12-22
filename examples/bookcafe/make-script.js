// 소방서 북카페(Fire Station Book Cafe) 정면도 + 3D 매스 — AutoCAD와 미니 CAD 공용 스크립트(.scr) 생성기
// 실행: node examples/bookcafe/make-script.js  →  examples/bookcafe/bookcafe.scr
// 단위: cm (정면도는 XY 평면: X = 가로, Y = 높이 / 3D 매스는 Z = 높이, 정면도 뒤쪽 Y 1500~ 에 놓음)
const fs = require("fs"), path = require("path");
const L = [];
const out = (...a) => L.push(a.join(" "));
const enter = () => L.push("");
const note = t => L.push("; " + t);
const P = (x, y) => `${x},${y}`;
const P3 = (x, y, z) => `${x},${y},${z}`;

const LAYERS = [ // 사진의 도면층 목록 + 벽·해치·지붕·문자 (0 포함 17개)
  ["BRDTITLE", 7], ["Counters-shelves", 33], ["Defpoints", 7], ["Floor", 8], ["Furniture-indoor", 51], ["Furniture-outdoor", 132],
  ["Interiors", 31], ["Mouldings", 40], ["Openings", 150], ["Outdoor-elements", 92], ["Pergola", 32], ["Platform", 252],
  ["Roof", 12], ["Walls", 21], ["Hatch-brick", 14], ["Text", 7],
];
const layer = n => { out("-LAYER", "S", n); enter(); };
const line = (...pts) => { out("LINE"); pts.forEach(p => out(p)); enter(); };
const rect = (a, b) => out("RECTANG", a, b);
const pline = (pts, close = true) => { out("PLINE"); pts.forEach(p => out(p)); if (close) out("C"); else enter(); };
const circle = (c, r) => out("CIRCLE", c, r);
const arc3 = (a, b, c) => out("ARC", a, b, c);
const text = (at, h, s) => { out("TEXT", at, h, 0, s); };
const hatch = (pat, sc, ang, ...pts) => { out("-HATCH", "P", pat, sc, ang); pts.forEach(p => out(p)); enter(); };
const arrayLast = (cols, dx) => { out("-ARRAY", "L"); enter(); out("R", 1, cols, dx); };
const insert = (name, at, s = 1, rot = 0) => out("-INSERT", name, at, s, s, rot);
const blockWin = (name, base, a, b) => { out("-BLOCK", name, base, "W", a, b); enter(); };
const color = c => out("-COLOR", c);

note("Fire Station Book Cafe - AutoCAD / Mini CAD shared script");
note("AutoCAD: 새 도면(acadiso.dwt) → SCRIPT 명령으로 이 파일 실행.  미니 CAD: SCRIPT(SCR) → 이 파일 선택");
out("(setvar \"OSMODE\" 0)");
out("OSMODE", 0);
out("DYNMODE", 0);
out("ORTHOMODE", 0);
out("MEASUREMENT", 1);
out("ZOOM", P(-300, -200), P(3200, 1100)); // 블록 원본(X 3000)도 화면 안: 오토캐드 W 선택은 화면에 보이는 객체만

note("1. 도면층 (-LAYER 새로 만들기 + 색)");
out("-LAYER", "N", LAYERS.map(l => l[0]).join(","));
for (const [n, c] of LAYERS) out("C", c, n);
enter();

note("2. 바닥선 · 단(Platform)");
layer("Floor"); line(P(-200, 0), P(1600, 0));
layer("Platform"); rect(P(-100, 0), P(1500, 20));

note("3. 벽: 본관(옛 소방서) + 옆 동(카페) + 경사 파라펫");
layer("Walls");
pline([P(0, 20), P(900, 20), P(900, 760), P(0, 760)]);
rect(P(900, 20), P(1400, 480));
pline([P(-15, 760), P(915, 760), P(915, 800), P(450, 900), P(-15, 800)]);

note("4. 몰딩: 층 띠 · 처마 띠 · 파라펫 갓돌");
layer("Mouldings");
rect(P(0, 395), P(900, 415));
line(P(0, 735), P(900, 735));
rect(P(890, 470), P(1410, 495));
line(P(-5, 790), P(450, 888), P(905, 790));
line(P(-15, 810), P(450, 912), P(915, 810));

note("5. 덴틸(이빨 장식) 블록 → 삽입 → 배열");
rect(P(3000, 0), P(3012, 15));
out("-BLOCK", "DENTIL", P(3000, 0), "L"); enter();
insert("DENTIL", P(14, 718)); arrayLast(35, 25);
insert("DENTIL", P(14, 378)); arrayLast(35, 25);
insert("DENTIL", P(906, 453)); arrayLast(20, 25);

note("6. 개구부: 1층 큰 문(옛 차고 문) + 아치 + 녹색 롤 차양");
layer("Openings");
rect(P(120, 20), P(520, 330));
arc3(P(120, 330), P(320, 395), P(520, 330));
line(P(120, 185), P(520, 185));
line(P(220, 20), P(220, 185)); line(P(320, 20), P(320, 185)); line(P(420, 20), P(420, 185));
layer("Outdoor-elements");
rect(P(130, 190), P(510, 322));
hatch("LINE", 4, 0, P(320, 250));

note("7. 자홍색 출입문 (객체 색 6)");
layer("Openings"); color(6);
rect(P(640, 20), P(760, 260));
rect(P(655, 140), P(745, 245)); rect(P(655, 35), P(745, 125));
circle(P(735, 132), 4);
color("BYLAYER");
line(P(625, 260), P(700, 300), P(775, 260));

note("8. 2층 창 블록(창틀 · 중간 세로살 · 가로살 · 아치 · 창턱) → 5개 배열");
rect(P(3000, 100), P(3090, 250));
line(P(3045, 100), P(3045, 250)); line(P(3000, 200), P(3090, 200));
arc3(P(3000, 250), P(3045, 275), P(3090, 250));
layer("Mouldings"); rect(P(2992, 92), P(3098, 100)); layer("Openings");
blockWin("WIN", P(3000, 100), P(2980, 80), P(3110, 290));
insert("WIN", P(80, 470)); arrayLast(5, 160);

note("9. 옆 동 진열창 (세로살 · 가로살) + 간판 문자");
rect(P(960, 60), P(1340, 330));
line(P(960, 270), P(1340, 270));
line(P(1055, 60), P(1055, 330)); line(P(1150, 60), P(1150, 330)); line(P(1245, 60), P(1245, 330));
layer("Text");
text(P(395, 815), 30, "1982");
text(P(1010, 400), 28, "BOOK CAFE");
text(P(300, 425), 18, "FIRE STATION No.7");

note("10. 퍼걸러 (옆 동 지붕 위 기둥 · 보 · 서까래 끝 배열)");
layer("Pergola");
rect(P(920, 495), P(935, 600)); rect(P(1365, 495), P(1380, 600));
rect(P(905, 600), P(1395, 615));
rect(P(920, 615), P(930, 628)); arrayLast(16, 30);

note("11. 벽돌 해치 (AR-B816) — 본관 아래·위, 옆 동");
layer("Hatch-brick");
out("ZOOM", "E");
hatch("AR-B816", 0.075, 0, P(60, 300), P(60, 450), P(930, 400));

note("12. 바깥 테이블 블록(테이블 · 의자 2 · 파라솔) → 4세트 배열 + 가로등");
layer("Furniture-outdoor");
rect(P(2960, 70), P(3040, 76)); line(P(3000, 0), P(3000, 70)); line(P(2980, 0), P(3020, 0));
line(P(2940, 0), P(2940, 90)); line(P(2940, 45), P(2965, 45)); line(P(2965, 0), P(2965, 45));
line(P(3060, 0), P(3060, 90)); line(P(3060, 45), P(3035, 45)); line(P(3035, 0), P(3035, 45));
line(P(3000, 76), P(3000, 210)); pline([P(2900, 195), P(3000, 235), P(3100, 195)]);
blockWin("CAFETABLE", P(3000, 0), P(2890, -10), P(3110, 245));
insert("CAFETABLE", P(-60, 20));
insert("CAFETABLE", P(1000, 20)); arrayLast(3, 150);
layer("Outdoor-elements");
line(P(580, 20), P(580, 300)); circle(P(580, 312), 12); line(P(565, 20), P(595, 20));

note("13. 제목 (BRDTITLE)");
layer("BRDTITLE");
text(P(0, -80), 25, "FIRE STATION BOOK CAFE - FRONT ELEVATION 1:100");

note("14. 3D 매스 (정면도 뒤 Y 1500~) — BOX · WEDGE · CYLINDER");
layer("Platform"); out("BOX", P3(-100, 1300, -20), P3(1500, 2400, -20), 20);
layer("Walls");
out("BOX", P3(0, 1500, 0), P3(900, 2300, 0), 760);
out("BOX", P3(900, 1500, 0), P3(1400, 2100, 0), 480);
layer("Roof");
out("WEDGE", P3(450, 1500, 760), P3(915, 2300, 760), 140);
out("MIRROR", "L"); enter(); out(P(450, 0), P(450, 100), "N");
layer("Mouldings"); out("BOX", P3(-10, 1490, 395), P3(910, 1500, 395), 20);
layer("Openings");
out("BOX", P3(80, 1495, 470), P3(170, 1500, 470), 150); arrayLast(5, 160);
out("BOX", P3(120, 1495, 0), P3(520, 1500, 0), 330);
out("BOX", P3(960, 1495, 60), P3(1340, 1500, 60), 270);
color(6); out("BOX", P3(640, 1495, 0), P3(760, 1500, 0), 260); color("BYLAYER");
layer("Outdoor-elements"); out("BOX", P3(110, 1440, 300), P3(530, 1500, 300), 15);
layer("Pergola"); out("BOX", P3(905, 2050, 480), P3(1395, 2110, 480), 130);
layer("Furniture-outdoor");
out("CYLINDER", P3(100, 1380, 0), 40, 75); arrayLast(4, 300);

note("15. 뷰포트 3개 (왼쪽 큼): 정면도 / SE 등각 숨김 / 입구 확대");
out("-VPORTS", "3", "L");
out("CVPORT", 2); out("ZOOM", P(-250, -120), P(1650, 960));
out("CVPORT", 3); out("-VIEW", "SEISO"); out("ZOOM", "E"); out("VSCURRENT", "H");
out("CVPORT", 4); out("ZOOM", P(560, -20), P(1420, 520));
out("CVPORT", 2);
layer("Furniture-indoor");
out("LAYER");

fs.writeFileSync(path.join(__dirname, "bookcafe.scr"), L.join("\r\n") + "\r\n");
console.log(`bookcafe.scr: ${L.length}줄`);
