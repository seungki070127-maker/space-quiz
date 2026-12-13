// 5프레임 중앙값. --from-t=초: 그 전은 뺌. 상체 각도(골반→목 선과 바닥선, 90° = 똑바로)와 팔 각도(상체 기준 위팔, 0° 아래 · 180° 머리 위)를 발 떨어진 순간 기준 시간으로
import fs from "node:fs";
const { armAngle } = await import(new URL("../arms.js", import.meta.url).pathname);
const [dir, ...rest] = process.argv.slice(2);
const fromT = +((rest.find((a) => a.startsWith("--from-t=")) || "=-99").split("=")[1]);   // 이 시각(발 떨어짐 기준) 전은 빼기
const hip = JSON.parse(fs.readFileSync(dir + "/hip2.json"));
const by = {};
for (const l of fs.readFileSync(dir + "/keypoints.csv", "utf8").replace(/^﻿/, "").trim().split("\n").slice(1)) { const [f, t, k, , x, y, s] = l.split(","); (by[f] ??= { t: +t, kp: Array.from({ length: 26 }, () => [0, 0, 0]) }).kp[+k] = [+x, +y, +s]; }
const { g0, g1 } = hip.ground, d = Math.sign(g1[0] - g0[0]) || (hip.dir === "왼쪽" ? -1 : 1);
let gx = (g1[0] - g0[0]) * d, gy = (g1[1] - g0[1]) * d; if (Math.abs(g1[0] - g0[0]) < 1) { gx = 1; gy = 0; } const gl = Math.hypot(gx, gy); gx /= gl; gy /= gl;
const ang = (vx, vy) => { const fx = vx * d; return Math.atan2(-(vy * gx - fx * gy), fx * gx + vy * gy) * 180 / Math.PI; };
const ev = Object.fromEntries(hip.events.map((e) => [e.k, e]));
const t0 = ev.leave.t, i0 = hip.series[0].i, i1 = hip.series.at(-1).i;
const raw = [];
for (let i = i0; i <= i1; i++) {
  const f = by[i]; if (!f) continue; const k = f.kp;
  const trunk = k[18][2] >= 0.3 && k[19][2] >= 0.3 ? ang(k[18][0] - k[19][0], k[18][1] - k[19][1]) : null;
  if (f.t - t0 < fromT) continue;
  raw.push({ i, t: +(f.t - t0).toFixed(3), trunk, arm: armAngle(k, d) });
}
const med3 = (key) => raw.map((r, k) => { const v = [raw[k - 2]?.[key], raw[k - 1]?.[key], r[key], raw[k + 1]?.[key], raw[k + 2]?.[key]].filter((x) => x !== null && x !== undefined).sort((a, b) => a - b); return r[key] === null ? null : v[v.length >> 1]; });
const tr = med3("trunk"), ar = med3("arm");
const series = raw.map((r, k) => ({ i: r.i, t: r.t, trunk: tr[k] === null ? null : +tr[k].toFixed(1), arm: ar[k] === null ? null : +ar[k].toFixed(1) }));
const at = (i) => series.find((s) => s.i === i) || series.reduce((a, b) => (Math.abs(b.i - i) < Math.abs(a.i - i) ? b : a));
const marks = ["crouch", "leave", "peak", "land", "end"].filter((k) => ev[k]).map((k) => ({ k, label: ev[k].label, ...at(ev[k].i) }));
const ok = series.filter((s) => s.arm !== null);
const armPeak = ok.filter((s) => s.t > -0.6 && s.t < 0.4).reduce((a, b) => (b.arm > a.arm ? b : a), { arm: -999 });
const armLow = ok.filter((s) => s.t > -1 && s.t < armPeak.t).reduce((a, b) => (b.arm < a.arm ? b : a), { arm: 999 });
console.log(JSON.stringify({ series, marks, armPeak, armLow }));
