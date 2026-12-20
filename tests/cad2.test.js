// 실행: node tests/cad2.test.js  (AutoCAD 기능 분류표 기준 추가 기능)
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'cad.html');

let fails = 0;
const ok = (cond, name) => { if (cond) console.log('  ok  ' + name); else { fails++; console.log('  FAIL ' + name); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.dismiss());
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const set = list => ev(l => { CAD.esc(); CAD._setEntities(l); }, list);
  const go = cmds => ev(c => { c.forEach(x => typeof x === 'string' ? CAD.run(x) : x.pick ? CAD.click(x.pick) : CAD.click(x)); return CAD.entities(); }, cmds);
  const lastLog = () => ev(() => CAD.log().slice(-1)[0] || '');
  let ents;
  // 스냅 허용 거리가 작게 확대 (10px / 20 = 0.5 단위)
  await ev(() => { CAD.view.scale = 20; CAD.view.ox = 100; CAD.view.oy = 700; CAD.render(); });

  console.log('1. Draw: HELIX');
  await set([]);
  ents = await go(['HELIX', '0,0', '5', '', '10']);
  ok(ents.length === 1 && ents[0].type === 'helix' && ents[0].r0 === 5 && ents[0].r1 === 5 && ents[0].h === 10 && ents[0].turns === 3, 'HELIX defaults (top radius = base)');
  ents = await go(['HELIX', '20,0', '2', '6', 'T', '5', 'W', 'CW', '8']);
  const hx = ents[1];
  ok(hx.r0 === 2 && hx.r1 === 6 && hx.turns === 5 && hx.cw === true && hx.h === 8, 'HELIX turns/twist/top radius options');
  ents = await go(['HELIX', '40,0', 'D', '4', '', 'H', '2']);
  ok(ents[2].r0 === 2 && near(ents[2].h, 2 * 5), 'HELIX diameter + turn height');
  const hp = await ev(() => CAD.helixPts(CAD.entities()[1]));
  ok(near(hp[0].x, 22) && near(hp[0].y, 0) && near(hp[hp.length - 1].x, 26) && near(hp[hp.length - 1].z, 8), 'helix points start/end');
  ents = await go(['M', { pick: { x: 42, y: 0 } }, '', '40,0', '40,10']);
  ok(near(ents[2].cy, 10), 'MOVE helix');
  ents = await go(['X', { pick: { x: 42, y: 10 } }, '']);
  ok(ents.length === 3 && ents[2].type === 'pline' && ents[2].pts.length > 50, 'EXPLODE helix → polyline');
  const svg = await ev(() => CAD.toSVG(CAD.entities()));
  ok(svg.includes('<polyline'), 'helix SVG export');
  ok(await page.$('#slide-그리기 [data-cmd="HELIX"]'), 'HELIX in draw slideout');

  console.log('1. Draw: PLINE arc / width / length');
  await set([]);
  ents = await go(['PL', '0,0', '10,0', 'A', '10,10', 'L', '0,10', '']);
  let pl = ents[0];
  ok(pl.type === 'pline' && pl.pts.length > 10, 'PLINE arc segment sampled');
  const mid = pl.pts.reduce((m, p) => p.x > m.x ? p : m, pl.pts[0]);
  ok(near(mid.x, 15, 1e-3) && near(mid.y, 5, 0.2), 'tangent arc bulges to x=15');
  ok(near(pl.pts[pl.pts.length - 1].x, 0) && near(pl.pts[pl.pts.length - 1].y, 10), 'back to line mode');
  ents = await go(['PL', '0,20', 'W', '2', '10,20', 'L', '5', '']);
  ok(ents[1].width === 2 && near(ents[1].pts[2].x, 15), 'PLINE width + length option');
  ents = await go(['PL', '0,40', '10,40', 'A', 'CE', '10,45', 'A', '180', 'U', 'S', '15,45', '10,50', '']);
  ok(near(ents[2].pts[ents[2].pts.length - 1].y, 50) && ents[2].pts.length > 5, 'PLINE arc second point + undo');
  ents = await go(['PL', '0,60', '10,60', 'A', '10,70', 'CL']);
  ok(ents[3].closed === true, 'PLINE arc close');
  ok((await ev(() => CAD.toDXF(CAD.entities()))).includes('\n40\n2'), 'PLINE width in DXF');
  await ev(() => CAD.run('PLINE')); await ev(() => CAD.run('W')); await ev(() => CAD.run('0')); await ev(() => CAD.esc());

  console.log('1. Draw: CIRCLE TTR / TTT, ARC continue');
  await set([{ id: 1, type: 'line', x1: 0, y1: 0, x2: 20, y2: 0 }, { id: 2, type: 'line', x1: 0, y1: 0, x2: 0, y2: 20 }]);
  ents = await go(['C', 'T', { x: 5, y: 0 }, { x: 0, y: 5 }, '3']);
  ok(ents[2].type === 'circle' && near(ents[2].cx, 3) && near(ents[2].cy, 3) && near(ents[2].r, 3), 'CIRCLE TTR between two lines');
  await set([{ id: 1, type: 'line', x1: 0, y1: 0, x2: 20, y2: 0 }, { id: 2, type: 'line', x1: 0, y1: 0, x2: 0, y2: 20 }, { id: 3, type: 'line', x1: 20, y1: 0, x2: 20, y2: 20 }]);
  ents = await ev(() => { CAD.start('CIRCLE', 'ttt'); [{ x: 4, y: 0 }, { x: 0, y: 7 }, { x: 20, y: 9 }].forEach(p => CAD.click(p)); return CAD.entities(); });
  ok(ents[3] && near(ents[3].r, 10, 1e-6) && near(ents[3].cx, 10, 1e-6) && near(ents[3].cy, 10, 1e-6), 'CIRCLE TTT tangent to three lines');
  await set([{ id: 1, type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }]);
  ents = await go(['A', '', '10,10']);
  ok(ents[1].type === 'arc' && near(ents[1].cx, 10) && near(ents[1].cy, 5) && near(ents[1].r, 5), 'ARC continue tangent to last line');

  console.log('1. Draw: RECTANG options, ELLIPSE arc');
  await set([]);
  ents = await go(['REC', '0,0', 'D', '20', '10', '30,30']);
  ok(near(ents[0].pts[2].x, 20) && near(ents[0].pts[2].y, 10), 'RECTANG dimensions');
  ents = await go(['REC', 'C', '2', '', '0,20', '10,30']);
  ok(ents[1].pts.length === 8 && near(ents[1].pts[0].y, 22), 'RECTANG chamfer');
  ents = await go(['REC', 'F', '2', '0,40', '10,50']);
  ok(ents[2].pts.length === 36, 'RECTANG fillet');
  ents = await go(['REC', 'N', '0,60', 'R', '90', '10,70']);
  ok(near(ents[3].pts[1].x, 0) && near(ents[3].pts[1].y, 70), 'RECTANG rotation');
  ents = await go(['REC', '0,80', 'R', '0', 'A', '50', 'L', '10']);
  ok(near(ents[4].pts[2].x, 10) && near(ents[4].pts[2].y, 85), 'RECTANG area');
  ents = await go(['EL', 'A', '0,0', '20,0', '5', '0', '90']);
  const ea = ents[5];
  ok(ea.type === 'pline' && near(ea.pts[0].x, 20) && near(ea.pts[ea.pts.length - 1].y, 5, 1e-9), 'ELLIPSE arc');

  finish();
  function finish() {
    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    browser.close();
    console.log(fails ? fails + ' FAILED' : 'ALL PASS');
    process.exit(fails ? 1 : 0);
  }
})().catch(e => { console.error(e); process.exit(1); });
