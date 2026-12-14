// 발로 미는 방향(방법 1)과 몸 기울기 비교 — 밸런스
// 사용: node longjump/tools/push_dir.mjs <analyze.sh 출력 폴더> [hip 결과 JSON = <폴더>/hip2.json]
//
// 원리: 발이 바닥에 붙어 있는 동안 몸에 작용하는 힘은 중력과 바닥이 되미는 힘뿐이에요.
//   바닥이 되미는 힘 / 몸무게 = 무게중심 가속도 + 중력(위로 9.8m/s²)
//   그래서 무게중심이 빨라지는 방향에 중력 몫을 더하면 "발로 민 방향"이 나와요.
// - 무게중심: keypoints.csv 26번 점(없으면 같은 뎀스터 방식으로 계산)
// - 크기: 서 있을 때 엉덩이 높이(hip_height.mjs의 H0px)를 0.9m로 봄
// - 가속도: 각 프레임 앞뒤 0.1초 안의 무게중심 위치에 2차식을 맞춰 구함 (같은 프레임 반복은 뺌) → 그래프용 (흔들림 큼)
// - 대표값(미는 방향): 마지막 0.2초 평균 = (발 떨어질 때 속도 − 0.2초 전 속도)/0.2 + 중력. 0.15·0.25초와 10° 넘게 다르면 "믿기 어려움"
// - 각도: 바닥선 기준, 앞(뛰는 방향) 0°, 똑바로 위 90°
// - 몸 기울기: 발끝(엄지발가락 가운데) → 무게중심 선의 각도 (takeoff_angle.mjs와 같음)
// - 차이 = 미는 방향 − 몸 기울기. + 이면 힘이 무게중심 뒤를 지나 공중에서 앞으로 기울어지는 쪽, − 이면 뒤로 젖혀지는 쪽
import fs from "node:fs";
import path from "node:path";
const [dir, hipArg] = process.argv.slice(2);
const hip = JSON.parse(fs.readFileSync(hipArg || path.join(dir, "hip2.json"), "utf8"));
if (!hip.ok) { console.log(JSON.stringify({ ok: false, reason: hip.reason })); process.exit(0); }
const by = new Map();
for (const l of fs.readFileSync(path.join(dir, "keypoints.csv"), "utf8").replace(/^﻿/, "").trim().split("\n").slice(1)) {
  const [f, t, k, , x, y, s] = l.split(",");
  if (!by.has(+f)) by.set(+f, { t: +t, kp: Array.from({ length: 27 }, () => [0, 0, 0]) });
  by.get(+f).kp[+k] = [+x, +y, +s];
}
const ok = (kp, j) => kp[j][2] >= 0.3;
const SEGS = [[17, 18, 0.5, 0.081], [18, 19, 0.5, 0.497], [5, 7, 0.436, 0.028], [6, 8, 0.436, 0.028], [7, 9, 0.682, 0.022], [8, 10, 0.682, 0.022],
  [11, 13, 0.433, 0.10], [12, 14, 0.433, 0.10], [13, 15, 0.433, 0.0465], [14, 16, 0.433, 0.0465], [24, 20, 0.5, 0.0145], [25, 21, 0.5, 0.0145]];
const MIR = { 5: 6, 6: 5, 7: 8, 8: 7, 9: 10, 10: 9, 11: 12, 12: 11, 13: 14, 14: 13, 15: 16, 16: 15, 24: 25, 25: 24, 20: 21, 21: 20 };
function com(kp) {
  if (kp[26][2] > 0) return [kp[26][0], kp[26][1]];
  let sx = 0, sy = 0, sw = 0;
  for (let [a, b, u, w] of SEGS) {
    if (!(ok(kp, a) && ok(kp, b))) { if (MIR[a] !== undefined && ok(kp, MIR[a]) && ok(kp, MIR[b])) { a = MIR[a]; b = MIR[b]; } else continue; }
    sx += (kp[a][0] + (kp[b][0] - kp[a][0]) * u) * w; sy += (kp[a][1] + (kp[b][1] - kp[a][1]) * u) * w; sw += w;
  }
  return sw >= 0.8 ? [sx / sw, sy / sw] : null;
}
// 바닥선 좌표계: 앞(뛰는 방향) = +x, 위 = +y (미터)
//   화면 (x 오른쪽, y 아래) → x' = x·d (뛰는 방향이 +), y' = −y (위가 +) → 바닥선 방향 u, 그 위쪽 수직 n 성분
const { g0, g1 } = hip.ground;
const d = Math.sign(g1[0] - g0[0]) || (hip.dir === "왼쪽" ? -1 : 1);
let ux = (g1[0] - g0[0]) * d, uy = -(g1[1] - g0[1]);
if (Math.abs(g1[0] - g0[0]) < 1) { ux = 1; uy = 0; }
const ul = Math.hypot(ux, uy); ux /= ul; uy /= ul;
const nx = -uy, ny = ux;
const M = 0.9 / hip.H0px;                       // 미터 / 픽셀
const W = ([x, y]) => { const X = x * d, Y = -y; return [(X * ux + Y * uy) * M, (X * nx + Y * ny) * M]; };
const ev = Object.fromEntries(hip.events.map((e) => [e.k, e]));
const L = ev.leave.i, tL = ev.leave.t;
// 발이 붙어 있는 동안(발 떨어짐 0.6초 전 ~ 발 떨어짐 프레임)의 무게중심, 같은 프레임 반복은 뺌
const pts = [];
let last = null;
for (const [i, f] of [...by.entries()].sort((a, b) => a[0] - b[0])) {
  if (i > L || f.t < tL - 0.7) continue;
  const c = com(f.kp); if (!c) continue;
  if (last && c[0] === last[0] && c[1] === last[1]) continue;
  last = c;
  const toes = [20, 21].filter((j) => ok(f.kp, j));
  const toe = toes.length ? [toes.reduce((s, j) => s + f.kp[j][0], 0) / toes.length, toes.reduce((s, j) => s + f.kp[j][1], 0) / toes.length] : null;
  pts.push({ i, t: f.t - tL, c: W(c), toe: toe ? W(toe) : null });
}
// 2차식 맞추기 (가중 없는 최소제곱): p(t) = a + b t + c t², 가속도 = 2c
function quad(ts, vs) {
  const n = ts.length; let S = [0, 0, 0, 0, 0], T = [0, 0, 0];
  for (let k = 0; k < n; k++) { let p = 1; for (let e = 0; e < 5; e++) { S[e] += p; if (e < 3) T[e] += p * vs[k]; p *= ts[k]; } }
  const A = [[S[0], S[1], S[2]], [S[1], S[2], S[3]], [S[2], S[3], S[4]]];
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(A); if (Math.abs(D) < 1e-12) return null;
  const sol = [0, 1, 2].map((col) => det(A.map((row, r) => row.map((v, c) => (c === col ? T[r] : v)))) / D);
  return sol;
}
const HW = 0.1;
const series = [];
for (const p of pts) {
  if (p.t < -0.5) continue;
  // 발 떨어짐 프레임 뒤(공중)는 힘이 달라서 쓰지 않음 → 끝쪽은 한쪽 창으로
  const win = pts.filter((q) => Math.abs(q.t - p.t) <= HW);
  if (win.length < 4) continue;
  const ts = win.map((q) => q.t - p.t);
  const qx = quad(ts, win.map((q) => q.c[0])), qy = quad(ts, win.map((q) => q.c[1]));
  if (!qx || !qy) continue;
  const ax = 2 * qx[2], ay = 2 * qy[2] + 9.8;             // 바닥 힘 / 몸무게 (m/s²)
  const push = (Math.atan2(ay, ax) * 180) / Math.PI;
  const lean = p.toe ? (Math.atan2(p.c[1] - p.toe[1], p.c[0] - p.toe[0]) * 180) / Math.PI : null;
  series.push({ i: p.i, t: +p.t.toFixed(3), push: +push.toFixed(1), lean: lean === null ? null : +lean.toFixed(1), g: +(Math.hypot(ax, ay) / 9.8).toFixed(2),
    x: +(p.c[0]).toFixed(3), y: +(p.c[1]).toFixed(3), vx: +qx[1].toFixed(2), vy: +qy[1].toFixed(2),
    tx: p.toe ? +p.toe[0].toFixed(3) : null, ty: p.toe ? +p.toe[1].toFixed(3) : null });
}
if (series.length < 4) { console.log(JSON.stringify({ ok: false, reason: "발이 붙어 있는 구간의 무게중심이 모자라요." })); process.exit(0); }
// 튄 프레임: 힘이 몸무게의 4.5배를 넘으면 사람이 제멀로 낼 수 없는 값 → 관절 점이 튄 것으로 보고 그래프에서 표시
for (const s of series) s.glitch = s.g > 4.5;
// 마지막으로 민 평균 방향 (속도만 씀 → 가속도보다 덜 흔들림):
//   평균 힘/몸무게 = (발 떨어질 때 속도 − w초 전 속도) / w + 중력, w = 0.15·0.2·0.25초. 대표값은 0.2초
function vel(t0) {
  const win = pts.filter((q) => Math.abs(q.t - t0) <= 0.13);   // 속도는 앞뒤 0.13초 (발 떨어짐 순간은 앞쪽만)
  if (win.length < 4) return null;
  const ts = win.map((q) => q.t - t0), qx = quad(ts, win.map((q) => q.c[0])), qy = quad(ts, win.map((q) => q.c[1]));
  return qx && qy ? [qx[1], qy[1]] : null;
}
const v0 = vel(0);
const avgPush = (w) => { const vw = vel(-w); if (!v0 || !vw) return null; const ax = (v0[0] - vw[0]) / w, ay = (v0[1] - vw[1]) / w + 9.8; return { ang: (Math.atan2(ay, ax) * 180) / Math.PI, g: Math.hypot(ax, ay) / 9.8 }; };
const med = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const ws = [0.15, 0.2, 0.25].map((w) => ({ w, ...avgPush(w) }));
const main = avgPush(0.2);
const angs = ws.filter((x) => x.ang !== undefined && x.ang !== null && !Number.isNaN(x.ang)).map((x) => x.ang);
const spread = angs.length >= 2 ? Math.max(...angs) - Math.min(...angs) : null;
const leanEnd = med(pts.filter((q) => q.t >= -0.2 && q.toe).map((q) => (Math.atan2(q.c[1] - q.toe[1], q.c[0] - q.toe[0]) * 180) / Math.PI));
const pushEnd = main ? main.ang : null;
const diff = pushEnd !== null && leanEnd !== null ? pushEnd - leanEnd : null;
const reliable = spread !== null && spread <= 10 && main && main.g >= 1 && main.g <= 4.5;
const verdict = diff === null ? "판단 못 함" : !reliable ? "믿기 어려움" : Math.abs(diff) <= 5 ? "균형" : diff > 0 ? "앞으로 기울어지는 쪽" : "뒤로 젖혀지는 쪽";
const r1 = (v) => (v === null || v === undefined ? null : +v.toFixed(1));
const good = series.filter((s) => !s.glitch);
const peak = good.length ? good.reduce((a, b) => (b.g > a.g ? b : a)) : null;
console.log(JSON.stringify({ ok: true, leave: L, scale_m_per_px: +M.toFixed(5), push_end: r1(pushEnd), push_g: main && r1(main.g), lean_end: r1(leanEnd), diff: r1(diff),
  spread: r1(spread), reliable, verdict, windows: ws.map((x) => ({ w: x.w, ang: r1(x.ang), g: r1(x.g) })), v_leave: v0 && v0.map((v) => +v.toFixed(2)),
  peak: peak && { t: peak.t, g: peak.g, push: peak.push }, glitches: series.length - good.length, series }));
