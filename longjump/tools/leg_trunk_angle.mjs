// 다리(발끝→엉덩이)와 상체(골반→목) 선이 바닥선과 이루는 각도, 발이 떨어지기 직전/직후. 사용: node leg_trunk_angle.mjs <출력 폴더> <hip.json>
import fs from "node:fs";
const [dir, hf] = process.argv.slice(2), hip = JSON.parse(fs.readFileSync(hf));
const by = {};
for (const l of fs.readFileSync(dir + "/keypoints.csv", "utf8").replace(/^﻿/, "").trim().split("\n").slice(1)) { const [f, t, k, , x, y, s] = l.split(","); (by[f] ??= { t: +t, kp: [] }).kp[+k] = [+x, +y, +s]; }
const { g0, g1 } = hip.ground, d = Math.sign(g1[0] - g0[0]) || (hip.dir === "왼쪽" ? -1 : 1);
let gx = (g1[0] - g0[0]) * d, gy = (g1[1] - g0[1]) * d; if (Math.abs(g1[0] - g0[0]) < 1) { gx = 1; gy = 0; } const gl = Math.hypot(gx, gy); gx /= gl; gy /= gl;
const ang = (vx, vy) => { const fx = vx * d; return Math.atan2(-(vy * gx - fx * gy), fx * gx + vy * gy) * 180 / Math.PI; };
const L = hip.events.find((e) => e.k === "leave").i;
for (const [name, i] of [["직전", L - 1], ["직후", L]]) {
  const k = by[i].kp, T = [[20, 15, 13], [21, 16, 14]].filter(([j, a, n]) => Math.hypot(k[j][0] - k[a][0], k[j][1] - k[a][1]) < Math.hypot(k[n][0] - k[a][0], k[n][1] - k[a][1])).map(([j]) => k[j]);
  const toe = [T.reduce((s, q) => s + q[0], 0) / T.length, T.reduce((s, q) => s + q[1], 0) / T.length], hp = [(k[11][0] + k[12][0]) / 2, (k[11][1] + k[12][1]) / 2];
  console.log(name, "다리(발끝→엉덩이)", ang(hp[0] - toe[0], hp[1] - toe[1]).toFixed(0), "상체(골반→목)", ang(k[18][0] - k[19][0], k[18][1] - k[19][1]).toFixed(0));
}
