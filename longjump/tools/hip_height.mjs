// 엉덩이 높이(바닥선·크기 보정, 서 있을 때 = 100%). 사용: node hip_height.mjs <출력 폴더> <시작 프레임> <끝 프레임> > hip.json
// 주의: 서 있는 프레임(10~40)과 착지 뒤 프레임(77~80)은 영상14 기준으로 적혀 있어요. 다른 영상은 고쳐서 써야 해요.
import fs from "node:fs";
const [dir, A, B] = [process.argv[2], +process.argv[3], +process.argv[4]];
const by = {};
for (const l of fs.readFileSync(dir + "/keypoints.csv", "utf8").replace(/^﻿/, "").trim().split("\n").slice(1)) { const [f, t, k, , x, y, s] = l.split(","); (by[f] ??= { t: +t, kp: [] }).kp[+k] = [+x, +y, +s]; }
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const foot = (k) => [(k[20][0] + k[21][0] + k[24][0] + k[25][0]) / 4, (k[20][1] + k[21][1] + k[24][1] + k[25][1]) / 4];
const hip = (k) => [(k[11][0] + k[12][0]) / 2, (k[11][1] + k[12][1]) / 2];
const legLen = (k) => (Math.hypot(k[11][0] - k[13][0], k[11][1] - k[13][1]) + Math.hypot(k[12][0] - k[14][0], k[12][1] - k[14][1]) + Math.hypot(k[13][0] - k[15][0], k[13][1] - k[15][1]) + Math.hypot(k[14][0] - k[16][0], k[14][1] - k[16][1])) / 2;
const S = [], E = [];
for (let i = 10; i <= 40; i++) S.push(by[i].kp);
for (let i = 77; i <= 80; i++) E.push(by[i].kp);
// 바닥선: 서 있을 때 발 위치, 착지 뒤 발 위치를 잇는 선 (화면에서 바닥이 기울어 보이는 것 보정)
const g0 = [med(S.map((k) => foot(k)[0])), med(S.map((k) => foot(k)[1]))], g1 = [med(E.map((k) => foot(k)[0])), med(E.map((k) => foot(k)[1]))];
const groundY = (x) => g0[1] + ((x - g0[0]) * (g1[1] - g0[1])) / (g1[0] - g0[0]);
// 크기 보정: 멀어지면 작게 보임. 다리 길이(허벅지+정강이) 비율을 바닥선처럼 x에 따라 이어 줌
const s0 = med(S.map(legLen)), s1 = med([76, 79, 80, 81, 82].map((i) => legLen(by[i].kp)));
const scale = (x) => 1 + (((x - g0[0]) / (g1[0] - g0[0])) * (s1 - s0)) / s0;
const H0 = med(S.map((k) => groundY(hip(k)[0]) - hip(k)[1]));
const out = [];
for (let i = A; i <= B; i++) { const k = by[i].kp, h = hip(k); out.push({ i, t: +by[i].t.toFixed(3), h: +((100 * (groundY(h[0]) - h[1])) / scale(h[0]) / H0).toFixed(1) }); }
console.error(`바닥선 ${g0.map(Math.round)} → ${g1.map(Math.round)}, 크기 비율 ${(s1 / s0).toFixed(2)}, 서 있을 때 엉덩이 높이 ${H0.toFixed(0)}px`);
console.log(JSON.stringify(out));
