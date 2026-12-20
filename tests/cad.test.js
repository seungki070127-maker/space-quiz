// 실행: node tests/cad.test.js
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'cad.html');

let fails = 0;
const ok = (cond, name) => { if (cond) console.log('  ok  ' + name); else { fails++; console.log('  FAIL ' + name); } };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  console.log('Task 1: core');
  ok(JSON.stringify(await ev(() => CAD.parsePoint('10,20', null))) === '{"x":10,"y":20}', 'parsePoint absolute');
  ok(JSON.stringify(await ev(() => CAD.parsePoint('@5,-5', { x: 10, y: 20 }))) === '{"x":15,"y":15}', 'parsePoint relative');
  const pol = await ev(() => CAD.parsePoint('@10<90', { x: 0, y: 0 }));
  ok(pol && near(pol.x, 0) && near(pol.y, 10), 'parsePoint polar');
  ok(await ev(() => CAD.parsePoint('abc', null)) === null, 'parsePoint garbage → null');
  ok(await ev(() => CAD.parsePoint('@10', { x: 0, y: 0 })) === null, 'parsePoint @10 → null');
  ok(await ev(() => CAD.parsePoint('@5<', { x: 0, y: 0 })) === null, 'parsePoint @5< → null');
  ok(await ev(() => CAD.parsePoint('@5,5', null)) === null, 'parsePoint relative without last → null');
  const cands = await ev(() => CAD.snapCandidates([
    { id: 1, type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 },
    { id: 2, type: 'circle', cx: 50, cy: 50, r: 5 }]));
  ok(cands.some(c => c.x === 5 && c.y === 0 && c.kind === 'mid'), 'snap mid');
  ok(cands.some(c => c.x === 10 && c.y === 0 && c.kind === 'end'), 'snap end');
  ok(cands.some(c => c.x === 50 && c.y === 50 && c.kind === 'center'), 'snap center');
  const ns = await ev(() => CAD.nearestSnap({ x: 9.6, y: 0.2 }, [{ id: 1, type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }], 1));
  ok(ns && ns.x === 10 && ns.kind === 'end', 'nearestSnap within tol');
  ok(await ev(() => CAD.nearestSnap({ x: 30, y: 30 }, [{ id: 1, type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }], 1)) === null, 'nearestSnap out of tol');
  ok(JSON.stringify(await ev(() => CAD.ortho({ x: 0, y: 0 }, { x: 10, y: 3 }))) === '{"x":10,"y":0}', 'ortho horizontal');
  ok(JSON.stringify(await ev(() => CAD.ortho({ x: 0, y: 0 }, { x: 2, y: 7 }))) === '{"x":0,"y":7}', 'ortho vertical');
  const dxf = await ev(() => CAD.toDXF([{ id: 1, type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }, { id: 2, type: 'circle', cx: 0, cy: 0, r: 3 }]));
  ok(dxf.includes('\nLINE\n') && dxf.includes('\nCIRCLE\n') && dxf.trim().endsWith('EOF'), 'toDXF');
  const svg = await ev(() => CAD.toSVG([{ id: 1, type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }]));
  ok(svg.startsWith('<svg') && svg.includes('<line'), 'toSVG');
  ok(JSON.stringify(await ev(() => CAD.extents([{ id: 2, type: 'circle', cx: 0, cy: 0, r: 3 }]))) === '{"minX":-3,"minY":-3,"maxX":3,"maxY":3}', 'extents');
  ok(await ev(() => CAD.extents([])) === null, 'extents empty');

  if (process.env.UPTO === '1') return finish();

  console.log('Task 2: view');
  const rt = await ev(() => CAD.s2w(CAD.w2s({ x: 3, y: 4 })));
  ok(near(rt.x, 3, 1e-6) && near(rt.y, 4, 1e-6), 'w2s/s2w round trip');
  const zr = await ev(() => { const s = { x: 300, y: 200 }; const a = CAD.s2w(s); CAD.zoomAt(s, 1.2); const b = CAD.s2w(s); return [a, b]; });
  ok(near(zr[0].x, zr[1].x, 1e-6) && near(zr[0].y, zr[1].y, 1e-6), 'zoomAt keeps point under cursor');
  const ze = await ev(() => {
    CAD._setEntities([{ id: 1, type: 'line', x1: 1000, y1: 1000, x2: 5000, y2: 3000 }]);
    CAD.zoomExtents();
    const c = document.getElementById('cv'); const r = c.getBoundingClientRect();
    return [CAD.w2s({ x: 1000, y: 1000 }), CAD.w2s({ x: 5000, y: 3000 }), r.width, r.height];
  });
  const inside = p => p.x >= 0 && p.y >= 0 && p.x <= ze[2] && p.y <= ze[3];
  ok(inside(ze[0]) && inside(ze[1]), 'zoomExtents fits entities');
  await ev(() => CAD._setEntities([]));

  if (process.env.UPTO === '2') return finish();

  console.log('Task 3: commands');
  await ev(() => { CAD._setEntities([]); CAD.view.scale = 1; CAD.view.ox = 60; CAD.view.oy = 500; });
  const runAll = cmds => ev(c => { c.forEach(x => CAD.run(x)); return CAD.entities(); }, cmds);
  let ents = await runAll(['L', '0,0', '@100,0', '@0,50', '']);
  ok(ents.length === 2 && ents[1].x1 === 100 && ents[1].y2 === 50, 'LINE chain → 2 lines');
  ents = await runAll(['C', '0,0', '25']);
  ok(ents.length === 3 && ents[2].type === 'circle' && ents[2].r === 25, 'CIRCLE r=25');
  ents = await runAll(['C', '0,0', '0']);
  let log = await ev(() => CAD.log());
  ok(ents.length === 3 && /반지름/.test(log[log.length - 1]), 'CIRCLE r=0 rejected');
  await ev(() => CAD.esc());
  ents = await runAll(['L', 'abc']);
  log = await ev(() => CAD.log());
  ok(log.includes('잘못된 점 입력입니다.') && (await ev(() => CAD.prompt())) === '첫 번째 점 지정:', 'bad point keeps step');
  ents = await runAll(['5,5', '5,5']);
  ok(ents.length === 3, 'zero-length line ignored');
  await ev(() => CAD.esc());
  log = await ev(() => CAD.log());
  ok(log[log.length - 1] === '*취소*', 'esc logs cancel');
  ents = await runAll(['L', '1,1', '2,2', '']);
  ok(ents.length === 4, 'line added');
  ents = await runAll(['U']);
  ok(ents.length === 3, 'UNDO');
  ents = await runAll(['REDO']);
  ok(ents.length === 4, 'REDO');
  ents = await runAll(['L', '10,10', '20,10', '', '', '30,30', '40,30', '']);
  ok(ents.length === 6, 'empty enter repeats last command (LINE)');
  // ERASE by click
  ents = await ev(() => { CAD.run('E'); CAD.click({ x: 15, y: 10 }); CAD.run(''); return CAD.entities(); });
  ok(ents.length === 5 && !ents.some(e => e.type === 'line' && e.y1 === 10 && e.y2 === 10), 'ERASE click+enter');
  // esc mid-command leaves entities alone
  ents = await ev(() => { CAD.run('L'); CAD.click({ x: 0, y: 0 }); CAD.esc(); return CAD.entities(); });
  ok(ents.length === 5, 'esc mid-LINE no change');
  // circle by click radius
  ents = await ev(() => { CAD.run('C'); CAD.click({ x: 200, y: 200 }); CAD.click({ x: 203, y: 204 }); return CAD.entities(); });
  ok(ents[ents.length - 1].r === 5, 'CIRCLE radius by click');
  // keyboard via real input
  await page.fill('#cmd', 'L');
  await page.press('#cmd', 'Enter');
  ok((await ev(() => CAD.prompt())) === '첫 번째 점 지정:', 'command line Enter');
  await page.keyboard.press('Escape');
  ok((await ev(() => CAD.prompt())) === '명령:', 'Escape key cancels');
  // real mouse click draws a line
  const n0 = (await ev(() => CAD.entities())).length;
  await page.fill('#cmd', 'L'); await page.press('#cmd', 'Enter');
  await page.mouse.click(300, 300); await page.mouse.click(420, 360);
  await page.keyboard.press('Enter');
  ok((await ev(() => CAD.entities())).length === n0 + 1, 'mouse LINE');

  if (process.env.UPTO === '3') return finish();

  console.log('Task 4: storage/export');
  await ev(() => { CAD._setEntities([]); CAD.run('L'); CAD.run('0,0'); CAD.run('10,0'); CAD.run(''); });
  await page.reload();
  ok((await ev(() => CAD.entities())).length === 1, 'persist across reload');
  await ev(() => localStorage.setItem('minicad.v1', '{bad'));
  await page.reload();
  ok((await ev(() => CAD.entities())).length === 0, 'corrupt storage → empty');
  await ev(() => { CAD.run('C'); CAD.run('0,0'); CAD.run('5'); });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-dxf')]);
  ok(dl.suggestedFilename() === 'drawing.dxf', 'DXF download');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#btn-svg')]);
  ok(dl2.suggestedFilename() === 'drawing.svg', 'SVG download');
  page.once('dialog', d => d.accept());
  await page.click('#btn-new');
  ok((await ev(() => CAD.entities())).length === 0, 'new drawing');
  ok((await ev(() => { CAD.run('U'); return CAD.entities(); })).length === 1, 'new drawing undoable');

  console.log('Final fixes');
  ok(await ev(() => CAD.parsePoint('1'.repeat(400) + ',0', null)) === null, 'parsePoint huge number → null');
  ok(await ev(() => CAD.parsePoint('@' + '9'.repeat(400) + '<0', { x: 0, y: 0 })) === null, 'parsePoint huge polar → null');
  // Shift+왼쪽 드래그 = 화면 이동
  await ev(() => { CAD.esc(); CAD._setEntities([]); });
  const ox0 = await ev(() => CAD.view.ox);
  await page.keyboard.down('Shift');
  await page.mouse.move(300, 300); await page.mouse.down(); await page.mouse.move(400, 300, { steps: 3 }); await page.mouse.up();
  await page.keyboard.up('Shift');
  ok(Math.abs((await ev(() => CAD.view.ox)) - ox0 - 100) < 1, 'shift+drag pans');
  // 한글 입력 상태의 명령
  await ev(() => CAD.run('ㅣ'));
  ok((await ev(() => CAD.prompt())) === '첫 번째 점 지정:', 'ㅣ → LINE');
  await ev(() => CAD.esc());
  await ev(() => CAD.run('챡칟'));
  ok((await ev(() => CAD.prompt())) === '원의 중심점 지정 또는 [3점(3P)/2점(2P)]:', '챡칟 → CIRCLE');
  await ev(() => CAD.esc());
  await ev(() => { CAD.run('ㅋ'); CAD.run('ㄷ'); });
  ok((await ev(() => CAD.prompt())) === '명령:', 'ㅋ ㄷ → ZOOM E');
  // 버튼 누른 뒤 포커스는 명령줄로
  await page.click('#btn-help');
  ok(await ev(() => document.activeElement.id) === 'cmd', 'focus returns to command line after help');
  await page.click('#btn-help');

  console.log('Home ribbon + PLINE');
  await ev(() => { CAD.esc(); CAD._setEntities([]); CAD.view.scale = 1; CAD.view.ox = 60; CAD.view.oy = 500; });
  // 폴리선 코어
  const pl = { id: 1, type: 'pline', pts: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], closed: true };
  const pc = await ev(e => CAD.snapCandidates([e]), pl);
  ok(pc.some(c => c.x === 10 && c.y === 10 && c.kind === 'end') && pc.some(c => c.x === 5 && c.y === 0 && c.kind === 'mid') && pc.some(c => c.x === 5 && c.y === 5 && c.kind === 'mid'), 'pline snaps (incl. closing segment mid)');
  const pdxf = await ev(e => CAD.toDXF([e]), pl);
  ok(pdxf.includes('\nPOLYLINE\n') && (pdxf.match(/\nVERTEX\n/g) || []).length === 3 && pdxf.includes('\nSEQEND\n') && /\n70\n1\n/.test(pdxf), 'pline DXF');
  ok((await ev(e => CAD.toSVG([e]), pl)).includes('<polygon'), 'closed pline SVG polygon');
  ok(JSON.stringify(await ev(e => CAD.extents([e]), pl)) === '{"minX":0,"minY":0,"maxX":10,"maxY":10}', 'pline extents');
  // PL 명령
  ents = await runAll(['PL', '0,0', '@100,0', '@0,50', '']);
  ok(ents.length === 1 && ents[0].type === 'pline' && ents[0].pts.length === 3 && !ents[0].closed, 'PL open');
  ents = await runAll(['PL', '200,0', '@50,0', '@0,50', 'C']);
  ok(ents.length === 2 && ents[1].closed === true && (await ev(() => CAD.prompt())) === '명령:', 'PL close with C');
  ents = await runAll(['PL', '0,100', '@10,0', '@99,99', 'U', '@0,10', '']);
  ok(ents.length === 3 && ents[2].pts.length === 3 && ents[2].pts[2].x === 10 && ents[2].pts[2].y === 110, 'PL U removes last point');
  ents = await runAll(['PL', '0,300', '']);
  ok(ents.length === 3, 'PL with one point makes nothing');
  ents = await runAll(['U']);
  ok(ents.length === 2, 'UNDO removes whole pline');
  ents = await ev(() => { CAD.run('E'); CAD.click({ x: 225, y: 0 }); CAD.run(''); return CAD.entities(); });
  ok(ents.length === 1, 'ERASE pline by clicking segment');
  // 홈 리본
  ok(await page.isVisible('#ribbon'), 'ribbon visible at start');
  await page.click('#tab-home');
  ok(!(await page.isVisible('#ribbon')) && (await page.getAttribute('#tab-home', 'aria-expanded')) === 'false', 'home tab collapses ribbon');
  await page.click('#tab-home');
  ok(await page.isVisible('#ribbon'), 'home tab expands ribbon');
  await page.click('[data-cmd="PLINE"]');
  ok((await ev(() => CAD.prompt())) === '시작점 지정:' && (await ev(() => document.activeElement.id)) === 'cmd', 'PLINE button starts command, focus to cmd');
  ok((await page.getAttribute('[data-cmd="PLINE"]', 'aria-pressed')) === 'true', 'active command button pressed');
  await page.click('[data-cmd="CIRCLE"]');
  ok((await ev(() => CAD.prompt())) === '원의 중심점 지정 또는 [3점(3P)/2점(2P)]:' && (await page.getAttribute('[data-cmd="PLINE"]', 'aria-pressed')) === 'false', 'switching command via button');
  await page.click('[data-cmd="LINE"]');
  ok((await ev(() => CAD.prompt())) === '첫 번째 점 지정:', 'LINE button');
  await page.keyboard.press('Escape');
  ok((await page.getAttribute('[data-cmd="LINE"]', 'aria-pressed')) === 'false', 'esc clears pressed');
  const before = (await ev(() => CAD.entities())).length;
  await page.click('[data-cmd="UNDO"]');
  ok((await ev(() => CAD.entities())).length === before + 1, 'UNDO button');
  await page.click('[data-cmd="REDO"]');
  ok((await ev(() => CAD.entities())).length === before, 'REDO button');
  await page.click('[data-cmd="ZOOM_E"]');
  ok((await ev(() => CAD.prompt())) === '명령:', 'zoom extents button');
  // 폴리선 저장 유지
  await ev(() => { CAD._setEntities([]); ['PL', '0,0', '5,0', '5,5', ''].forEach(x => CAD.run(x)); });
  await page.reload();
  const kept = await ev(() => CAD.entities());
  ok(kept.length === 1 && kept[0].type === 'pline', 'pline persists');

  console.log('Stage 1: draw + selection + ribbon');
  await ev(() => { CAD.esc(); CAD._setEntities([]); CAD.view.scale = 1; CAD.view.ox = 300; CAD.view.oy = 200; });
  // 코어 기하
  const a3 = await ev(() => CAD.arc3p({ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }));
  ok(a3 && near(a3.cx, 0) && near(a3.cy, 0) && near(a3.r, 1) && near(a3.a0, 0) && near(a3.a1, Math.PI), 'arc3p CCW');
  const a3b = await ev(() => CAD.arc3p({ x: -1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 0 }));
  ok(a3b && near(a3b.a0, 0) && near(a3b.a1, Math.PI), 'arc3p given clockwise is normalized');
  ok(await ev(() => CAD.arc3p({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 })) === null, 'arc3p collinear → null');
  const c3 = await ev(() => CAD.circle3p({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 2 }));
  ok(c3 && near(c3.cx, 1) && near(c3.cy, 1) && near(c3.r, Math.SQRT2), 'circle3p');
  const arcE = { id: 1, type: 'arc', cx: 0, cy: 0, r: 1, a0: 0, a1: Math.PI };
  const ac = await ev(e => CAD.snapCandidates([e]), arcE);
  ok(ac.some(c => near(c.x, 1) && near(c.y, 0) && c.kind === 'end') && ac.some(c => near(c.x, 0) && near(c.y, 1) && c.kind === 'mid') && ac.some(c => c.kind === 'center'), 'arc snaps');
  const ellE = { id: 2, type: 'ellipse', cx: 0, cy: 0, mx: 10, my: 0, ratio: 0.5 };
  const ec = await ev(e => CAD.snapCandidates([e]), ellE);
  ok([[10, 0], [0, 5], [-10, 0], [0, -5]].every(([x, y]) => ec.some(c => near(c.x, x) && near(c.y, y) && c.kind === 'quad')), 'ellipse quadrant snaps');
  const ax = await ev(e => CAD.extents([e]), arcE);
  ok(near(ax.minX, -1) && near(ax.minY, 0) && near(ax.maxX, 1) && near(ax.maxY, 1), 'arc extents');
  const ex2 = await ev(e => CAD.extents([e]), ellE);
  ok(near(ex2.minX, -10) && near(ex2.maxY, 5), 'ellipse extents');
  const ad = await ev(e => CAD.toDXF([e]), arcE);
  ok(ad.includes('\nARC\n') && ad.includes('\n50\n0\n') && ad.includes('\n51\n180\n'), 'arc DXF in degrees');
  ok((await ev(e => CAD.toDXF([e]), ellE)).includes('\nPOLYLINE\n'), 'ellipse DXF as polyline');
  ok((await ev(e => CAD.toSVG([e]), arcE)).includes('<path') && (await ev(e => CAD.toSVG([e]), ellE)).includes('<ellipse'), 'arc/ellipse SVG');
  // 그리기 명령
  const last = () => ev(() => { const l = CAD.entities(); return l[l.length - 1]; });
  await runAll(['REC', '0,0', '@100,50']);
  let le = await last();
  ok(le.type === 'pline' && le.closed && le.pts.length === 4 && le.pts[2].x === 100 && le.pts[2].y === 50, 'RECTANG → closed pline');
  await runAll(['C', '2P', '0,0', '10,0']); le = await last();
  ok(le.type === 'circle' && near(le.cx, 5) && near(le.r, 5), 'CIRCLE 2P');
  await runAll(['C', '3P', '0,0', '2,0', '0,2']); le = await last();
  ok(le.type === 'circle' && near(le.r, Math.SQRT2), 'CIRCLE 3P');
  await runAll(['C', '0,0', 'D', '10']); le = await last();
  ok(le.type === 'circle' && near(le.r, 5), 'CIRCLE diameter');
  await runAll(['A', '1,0', '0,1', '-1,0']); le = await last();
  ok(le.type === 'arc' && near(le.r, 1) && near(le.a1 - le.a0, Math.PI), 'ARC 3P');
  await runAll(['A', 'C', '0,0', '5,0', '0,5']); le = await last();
  ok(le.type === 'arc' && near(le.r, 5) && near(le.a0, 0) && near(le.a1, Math.PI / 2), 'ARC center-start-end');
  await runAll(['A', '5,0', 'C', '0,0', '0,5']); le = await last();
  ok(le.type === 'arc' && near(le.r, 5) && near(le.a1, Math.PI / 2), 'ARC start-center-end');
  let n1 = (await ev(() => CAD.entities())).length;
  await runAll(['A', '0,0', '1,1', '2,2']);
  ok((await ev(() => CAD.entities())).length === n1 && (await ev(() => CAD.log())).includes('세 점이 한 직선 위에 있어 호를 만들 수 없습니다.'), 'ARC collinear refused');
  await ev(() => CAD.esc());
  await runAll(['EL', '-10,0', '10,0', '5']); le = await last();
  ok(le.type === 'ellipse' && near(le.cx, 0) && near(Math.hypot(le.mx, le.my), 10) && near(le.ratio, 0.5), 'ELLIPSE axis-end');
  await runAll(['EL', 'C', '0,0', '10,0', '20']); le = await last();
  ok(le.type === 'ellipse' && near(Math.hypot(le.mx, le.my), 20) && near(Math.abs(le.my), 20) && near(le.ratio, 0.5), 'ELLIPSE center, longer second axis becomes major');
  // 선택
  await ev(() => CAD._setEntities([{ id: 1, type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }, { id: 2, type: 'line', x1: 20, y1: 0, x2: 30, y2: 0 }]));
  await ev(() => CAD.boxSelect({ x: -1, y: -1 }, { x: 15, y: 1 }));
  ok(JSON.stringify(await ev(() => CAD.selected())) === '[1]', 'window selection (left→right) only fully inside');
  await ev(() => CAD.esc());
  await ev(() => CAD.boxSelect({ x: 25, y: 1 }, { x: 5, y: -1 }));
  ok(JSON.stringify(await ev(() => CAD.selected())) === '[1,2]', 'crossing selection (right→left)');
  await ev(() => CAD.esc());
  await ev(() => CAD.boxSelect({ x: -1, y: -1 }, { x: 25, y: 1 }));
  ok(JSON.stringify(await ev(() => CAD.selected())) === '[1]', 'window excludes partially inside');
  await ev(() => CAD.esc());
  ents = await ev(() => { CAD.run('E'); CAD.boxSelect({ x: 35, y: 5 }, { x: 25, y: -5 }); CAD.run(''); return CAD.entities(); });
  ok(ents.length === 1 && ents[0].id === 1, 'ERASE with crossing box');
  // 실제 마우스 드래그
  const cvb = await page.locator('#cv').boundingBox();
  const sA = await ev(() => CAD.w2s({ x: -5, y: 5 })), sB = await ev(() => CAD.w2s({ x: 15, y: -5 }));
  await page.mouse.move(cvb.x + sA.x, cvb.y + sA.y); await page.mouse.down();
  await page.mouse.move(cvb.x + sB.x, cvb.y + sB.y, { steps: 4 }); await page.mouse.up();
  ok(JSON.stringify(await ev(() => CAD.selected())) === '[1]', 'mouse drag window selection');
  await page.keyboard.press('Escape');
  // 클릭-클릭 방식 (오토캐드 기본)
  await page.mouse.click(cvb.x + sA.x, cvb.y + sA.y);
  await page.mouse.move(cvb.x + sB.x, cvb.y + sB.y);
  await page.mouse.click(cvb.x + sB.x, cvb.y + sB.y);
  ok(JSON.stringify(await ev(() => CAD.selected())) === '[1]', 'click-click window selection');
  await page.keyboard.press('Escape');
  // 리본
  const titles = await page.$$eval('#ribbon .ptitle', els => els.map(e => e.textContent.trim()));
  ok(JSON.stringify(titles) === JSON.stringify(['그리기', '수정', '주석', '도면층', '블록']), 'five panels ' + titles.join(','));
  for (const c of ['LINE', 'PLINE', 'CIRCLE', 'ARC', 'RECTANG', 'ELLIPSE', 'HATCH', 'MOVE', 'ROTATE', 'TRIM', 'ERASE', 'COPY', 'MIRROR', 'FILLET', 'EXPLODE', 'STRETCH', 'SCALE', 'ARRAY', 'OFFSET', 'TEXT', 'DIM', 'DIMLINEAR', 'MLEADER', 'TABLE', 'LAYER', 'LAYMCUR', 'LAYMCH', 'INSERT', 'DETECT', 'BLOCK', 'BEDIT', 'EATTEDIT'])
    if (!(await page.$(`#ribbon [data-cmd="${c}"]`))) ok(false, 'ribbon button ' + c);
  ok(true, 'all ribbon buttons present');
  await page.click('#ribbon [data-cmd="MOVE"]');
  ok((await ev(() => CAD.log())).slice(-1)[0] === '이동(MOVE)은 2단계에서 추가 예정입니다.' && (await ev(() => CAD.prompt())) === '명령:', 'not-yet button explains');
  await page.click('#ribbon [data-cmd="ARC"]');
  ok((await ev(() => CAD.prompt())) === '호의 시작점 지정 또는 [중심(C)]:', 'ARC button');
  await page.click('[data-menu-for="CIRCLE"]');
  ok(await page.isVisible('#menu-CIRCLE'), 'circle dropdown opens');
  await page.click('#menu-CIRCLE [role="menuitem"]:has-text("2점")');
  ok((await ev(() => CAD.prompt())) === '원 지름의 첫 번째 끝점 지정:' && !(await page.isVisible('#menu-CIRCLE')), 'circle 2P from dropdown');
  await page.keyboard.press('Escape');
  await page.click('.tab[data-tab="삽입"]');
  ok((await ev(() => CAD.log())).slice(-1)[0] === '삽입 탭은 아직 준비 중입니다. 지금은 홈 탭을 사용하세요.', 'other tabs explain');
  ok(await page.isVisible('#qa [data-cmd="UNDO"]') && await page.isVisible('#status [data-cmd="ZOOM_E"]'), 'quick access undo + status zoom');

  finish();
  function finish() {
    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    browser.close();
    console.log(fails ? fails + ' FAILED' : 'ALL PASS');
    process.exit(fails ? 1 : 0);
  }
})().catch(e => { console.error(e); process.exit(1); });
