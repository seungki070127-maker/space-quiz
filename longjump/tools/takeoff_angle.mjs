// 도약 각도: 발이 떨어지기 직전 / 떨어진 직후
// 사용: node longjump/tools/takeoff_angle.mjs <analyze.sh 출력 폴더> <hip_height.mjs 결과 JSON>
//  - 몸 기울기 = 발끝(엄지발가락 가운데) → 무게중심 선이 바닥선과 이루는 각도 (90° = 똑바로 섬, 작을수록 앞으로 누움)
//  - 날아가는 각도 = 공중 무게중심에 x는 직선, y는 포물선을 맞춰 구한, 발이 떨어진 순간의 속도 방향이
//    바닥선과 이루는 각도 (공중 프레임 4개 이상 필요). 무게중심 추정이 프레임마다 흔들려도 공중 전체로 보정돼요.
//  - 바닥선은 hip_height.mjs가 찾은 선 (서 있을 때 발 → 착지 뒤 발), 앞 = 뛰는 방향
import fs from "node:fs";
import path from "node:path";
const [dir, hipFile] = process.argv.slice(2);
// --air-end=<프레임>: 날아가는 각도를 이 프레임까지만 맞춤 (카메라가 따라 움직이기 시작하기 전까지)
const airEnd = +((process.argv.find((a) => a.startsWith("--air-end=")) || "=").split("=")[1]) || null;
const hip = JSON.parse(fs.readFileSync(hipFile, "utf8"));
if (!hip.ok) {
  console.log(JSON.stringify({ ok: false, reason: hip.reason }));
  process.exit(0);
}
const by = new Map();
for (const l of fs.readFileSync(path.join(dir, "keypoints.csv"), "utf8").replace(/^﻿/, "").trim().split("\n").slice(1)) {
  const [f, t, k, , x, y, c] = l.split(",");
  if (!by.has(+f)) by.set(+f, { t: +t, kp: Array.from({ length: 26 }, () => [0, 0, 0]) });
  by.get(+f).kp[+k] = [+x, +y, +c];
}
const ok = (kp, j) => kp[j][2] >= 0.3;
const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
function com(kp) {
  const segs = [[17, 18, 0.5, 0.081], [18, 19, 0.5, 0.497], [5, 7, 0.436, 0.028], [6, 8, 0.436, 0.028], [7, 9, 0.682, 0.022], [8, 10, 0.682, 0.022],
    [11, 13, 0.433, 0.10], [12, 14, 0.433, 0.10], [13, 15, 0.433, 0.0465], [14, 16, 0.433, 0.0465], [24, 20, 0.5, 0.0145], [25, 21, 0.5, 0.0145]];
  const mirror = { 5: 6, 6: 5, 7: 8, 8: 7, 9: 10, 10: 9, 11: 12, 12: 11, 13: 14, 14: 13, 15: 16, 16: 15, 24: 25, 25: 24, 20: 21, 21: 20 };
  let sx = 0, sy = 0, sw = 0;
  for (let [a, b, u, w] of segs) {
    if (!(ok(kp, a) && ok(kp, b))) { if (mirror[a] !== undefined && ok(kp, mirror[a]) && ok(kp, mirror[b])) { a = mirror[a]; b = mirror[b]; } else continue; }
    const p = lerp(kp[a], kp[b], u); sx += p[0] * w; sy += p[1] * w; sw += w;
  }
  return sw > 0.8 ? [sx / sw, sy / sw] : null;
}
const { g0, g1 } = hip.ground;
const d = Math.sign(g1[0] - g0[0]) || (hip.dir === "왼쪽" ? -1 : 1);
// 바닥선 앞쪽 방향 (화면 좌표, y는 아래가 +)
let gx = (g1[0] - g0[0]) * d, gy = (g1[1] - g0[1]) * d;
if (Math.abs(g1[0] - g0[0]) < 1) { gx = 1; gy = 0; }
const gl = Math.hypot(gx, gy); gx /= gl; gy /= gl;
// 화면 벡터 → 바닥선 기준 위쪽 각도 (앞 = 뛰는 방향)
const angle = (vx, vy) => { const fx = vx * d, along = fx * gx + vy * gy, up = -(vy * gx - fx * gy); return (Math.atan2(up, along) * 180) / Math.PI; };
const ev = Object.fromEntries(hip.events.map((e) => [e.k, e]));
const L = ev.leave.i;
const body = (i) => {
  const f = by.get(i); if (!f) return null;
  // 발끝 점이 발목에서 정강이 길이보다 멀면 잘못 찍힌 점이라 버림
  const k = f.kp, near = (toe, ank, knee) => !ok(k, ank) || !ok(k, knee) || Math.hypot(k[toe][0] - k[ank][0], k[toe][1] - k[ank][1]) < Math.hypot(k[knee][0] - k[ank][0], k[knee][1] - k[ank][1]);
  const c = com(k), toes = [[20, 15, 13], [21, 16, 14]].filter(([j, a, n]) => ok(k, j) && near(j, a, n)).map(([j]) => j);
  if (!c || !toes.length) return null;
  const toe = [toes.reduce((a, j) => a + k[j][0], 0) / toes.length, toes.reduce((a, j) => a + k[j][1], 0) / toes.length];
  return { i, t: f.t, deg: angle(c[0] - toe[0], c[1] - toe[1]) };
};
const before = body(L - 1), after = body(L);

const endI = airEnd || (ev.land ? ev.land.i - 1 : Math.max(...hip.series.map((r) => r.i)));
const pts = [];
for (let i = L; i <= endI; i++) { const f = by.get(i), c = f && com(f.kp); if (c) pts.push({ t: f.t - by.get(L).t, x: c[0], y: c[1] }); }
let launch = null;
if (pts.length >= 4) {
  const n = pts.length, S = (f) => pts.reduce((a, p) => a + f(p), 0);
  const mt = S((p) => p.t) / n, mx = S((p) => p.x) / n;
  const vx = S((p) => (p.t - mt) * (p.x - mx)) / S((p) => (p.t - mt) ** 2);
  // y = c0 + c1·t + c2·t² 최소제곱 (크라메르 공식), c1 = 발이 떨어진 순간 세로 속도
  const A = [[n, S((p) => p.t), S((p) => p.t ** 2)], [S((p) => p.t), S((p) => p.t ** 2), S((p) => p.t ** 3)], [S((p) => p.t ** 2), S((p) => p.t ** 3), S((p) => p.t ** 4)]];
  const B = [S((p) => p.y), S((p) => p.t * p.y), S((p) => p.t ** 2 * p.y)];
  const det = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
  const vy = det(A.map((r, k) => [r[0], B[k], r[2]])) / det(A);
  launch = angle(vx, vy);
}
console.log(JSON.stringify({
  ok: true, leave: L,
  before: before && { i: before.i, t: before.t, deg: +before.deg.toFixed(1) },
  after: after && { i: after.i, t: after.t, deg: +after.deg.toFixed(1) },
  launch: launch === null ? null : +launch.toFixed(1), airFrames: pts.length,
  groundTilt: +((Math.atan2(-gy, gx) * 180) / Math.PI).toFixed(1),
}));
