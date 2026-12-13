// 사용: node longjump/tools/swing_speed.mjs <출력 폴더>  (hip_height.mjs 결과 hip2.json 필요)
// 팔이 엉덩이를 지나는 순간(상체 기준 팔 각도가 앞으로 0°를 지남)부터
//  팔치기: 그 순간 → 팔치기 최고점까지 걸린 시간, 평균·최대 각속도(°/초)
//  상체: 같은 순간 → 발 떨어짐까지 목이 위로 올라간 높이와 속도 (서 있을 때 엉덩이 높이 = 1)
// 튀는 점 처리: 어깨·팔꿈치 신뢰도 0.5 미만은 빼고, 최고점에서 거꾸로 가며 각도가 줄어드는(10° 여유) 점만 이어 씀
import fs from "node:fs";
const { armAngle } = await import(new URL("../arms.js", import.meta.url).pathname);
const dir = process.argv[2];
const hip = JSON.parse(fs.readFileSync(dir + "/hip2.json"));
const by = {};
for (const l of fs.readFileSync(dir + "/keypoints.csv", "utf8").replace(/^﻿/, "").trim().split("\n").slice(1)) { const [f, t, k, , x, y, s] = l.split(","); (by[f] ??= { t: +t, kp: Array.from({ length: 26 }, () => [0, 0, 0]) }).kp[+k] = [+x, +y, +s]; }
const { g0, g1 } = hip.ground, d = Math.sign(g1[0] - g0[0]) || (hip.dir === "왼쪽" ? -1 : 1);
const dx = g1[0] - g0[0], groundY = (x) => (Math.abs(dx) < 1 ? g0[1] : g0[1] + ((x - g0[0]) * (g1[1] - g0[1])) / dx);
const H0 = hip.H0px, tL = hip.events.find((e) => e.k === "leave").t;
const rows = Object.entries(by).map(([i, f]) => {
  const k = f.kp, good = [[5, 7], [6, 8]].some(([s, e]) => k[s][2] >= 0.5 && k[e][2] >= 0.5);
  return { i: +i, t: f.t - tL, arm: good ? armAngle(k.map((p, j) => ([5, 6, 7, 8].includes(j) && p[2] < 0.5 ? [p[0], p[1], 0] : p)), d) : null, neck: k[18][2] >= 0.3 ? (groundY(k[18][0]) - k[18][1]) / H0 : null };
}).filter((r) => r.t > -0.9 && r.t < 0.35).sort((a, b) => a.t - b.t);
// 최고점
let pk = -1; rows.forEach((r, k) => { if (r.arm !== null && Math.abs(r.t) <= 0.25 && (pk < 0 || r.arm > rows[pk].arm)) pk = k; });
const chain = [rows[pk]]; let cross = null, gap = null;
for (let k = pk - 1; k >= 0; k--) {
  const r = rows[k]; if (r.arm === null) continue;
  const last = chain.at(-1);
  if (r.arm > last.arm + 10) continue;                // 이어지지 않는 점(튐) 건너뜀
  if (r.arm < 0) { const u = -r.arm / (last.arm - r.arm); cross = r.t + u * (last.t - r.t); gap = last.t - r.t; break; }
  chain.push(r);
}
if (cross === null) { console.log(JSON.stringify({ ok: false })); process.exit(0); }
chain.reverse();
let vmax = 0; for (let k = 1; k < chain.length; k++) vmax = Math.max(vmax, (chain[k].arm - chain[k - 1].arm) / (chain[k].t - chain[k - 1].t));
const nk = rows.filter((r) => r.neck !== null);
const near = (t) => nk.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
const sm = (t) => { const c = nk.filter((r) => Math.abs(r.t - t) <= 0.035).map((r) => r.neck).sort((a, b) => a - b); return c.length ? c[c.length >> 1] : near(t).neck; };
const n0 = sm(cross), n1 = sm(0);
const nseg = nk.filter((r) => r.t >= cross - 0.001 && r.t <= 0.001);
let nmax = 0, nmaxT = null; for (let k = 2; k < nseg.length; k++) { const v = (nseg[k].neck - nseg[k - 2].neck) / (nseg[k].t - nseg[k - 2].t); if (v > nmax) { nmax = v; nmaxT = nseg[k - 1].t; } }
const P = rows[pk];
console.log(JSON.stringify({ cross: +cross.toFixed(3), gap: +gap.toFixed(3), peak: Math.round(P.arm), peakT: +P.t.toFixed(3), armTime: +(P.t - cross).toFixed(3), armAvg: Math.round(P.arm / (P.t - cross)), armMax: Math.round(vmax), neck0: +n0.toFixed(2), neck1: +n1.toFixed(2), neckRise: +(n1 - n0).toFixed(2), neckAvg: +((n1 - n0) / -cross).toFixed(2), neckMax: +nmax.toFixed(2), neckMaxT: nmaxT === null ? null : +nmaxT.toFixed(3) }));
