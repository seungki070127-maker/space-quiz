// 엉덩이 높이 (도약 1초 전 → 착지 끝). 서 있을 때 = 100%
// 사용: node longjump/tools/hip_height.mjs <analyze.sh 출력 폴더> > hip.json
//
// 방법 (고정 카메라, 옆에서 찍은 영상)
//  - 엉덩이 = 양쪽 엉덩이(11, 12) 평균, 발 = 엄지발가락·뒤꿈치 4점 평균
//  - 발이 떨어진 순간: 발끝이 직전 6프레임 중앙값보다 발 길이의 30% 넘게 올라가고 다음 2프레임도 떠 있는 첫 프레임
//  - 가장 웅크림: 발이 떨어지기 전 1초 안에서 무릎이 가장 굽은 프레임
//  - 서 있을 때: 가장 웅크림 2초 전 ~ 0.3초 전 사이 무릎 165° 이상 프레임 (없으면 160° 이상)
//  - 착지: 공중 최고점 뒤 발이 착지 바닥(0.1초 동안 발이 발 길이 30% 안에 머문 곳) 높이의 25% 안까지 내려온 첫 프레임
//  - 바닥선: 서 있을 때 발과 착지 뒤 발을 잇는 선 (화면에서 바닥이 기울어 보이는 것 보정)
//  - 크기 보정: 다리 길이(허벅지+정강이)를 서 있을 때와 착지 뒤에 재서 x에 따라 이어 줌 (0.8~1.2로 제한)
//  - 착지 끝: 착지 뒤 0.6초 안에서 엉덩이가 가장 낮은 프레임
import fs from "node:fs";
import path from "node:path";
const L = new URL("../", import.meta.url).pathname;
const { kneeAngle } = await import(L + "arms.js");

const dir = process.argv[2];
// 직접 지정: --land=<처음 닿은 프레임> (카메라가 따라 움직여 착지를 못 찾을 때), --flat (바닥을 수평으로), --until=<마지막 프레임>, --stand=<a-b> (서 있을 때 기준 프레임), --from=<첫 프레임>
const opt = Object.fromEntries(process.argv.slice(3).filter((a) => a.startsWith("--")).map((a) => { const [k, v] = a.slice(2).split("="); return [k, v === undefined ? true : +v]; }));
const info = JSON.parse(fs.readFileSync(path.join(dir, "video.json"), "utf8"));
const by = new Map();
for (const l of fs.readFileSync(path.join(dir, "keypoints.csv"), "utf8").replace(/^﻿/, "").trim().split("\n").slice(1)) {
  const [f, t, k, , x, y, c] = l.split(",");
  if (!by.has(+f)) by.set(+f, { t: +t, kp: Array.from({ length: 26 }, () => [0, 0, 0]) });
  by.get(+f).kp[+k] = [+x, +y, +c];
}
const med = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const ok = (kp, js) => js.every((j) => kp[j][2] >= 0.3);
const fail = (reason) => { console.log(JSON.stringify({ ok: false, reason })); process.exit(0); };

const V = [];
for (let i = 0; i < info.frames; i++) {
  const f = by.get(i);
  if (!f || !ok(f.kp, [11, 12])) continue;
  if (opt.until !== undefined && i > opt.until) break;   // --until=N: 이 프레임까지만 (뒤에서 다른 사람이 가릴 때)
  if (opt.from !== undefined && i < opt.from) continue;  // --from=N: 이 프레임부터 (앞에 걸어 들어오는 장면이 있을 때)
  const k = f.kp, hasFoot = ok(k, [20, 21, 24, 25]);
  V.push({ hasFoot,
    i, t: f.t, kp: k,
    hip: [(k[11][0] + k[12][0]) / 2, (k[11][1] + k[12][1]) / 2],
    foot: !hasFoot ? null : [(k[20][0] + k[21][0] + k[24][0] + k[25][0]) / 4, (k[20][1] + k[21][1] + k[24][1] + k[25][1]) / 4],
    toeY: !hasFoot ? null : (k[20][1] + k[21][1]) / 2,
    fl: !hasFoot ? null : Math.hypot((k[20][0] + k[21][0] - k[24][0] - k[25][0]) / 2, (k[20][1] + k[21][1] - k[24][1] - k[25][1]) / 2),
    knee: kneeAngle(k),
    leg: ok(k, [13, 14, 15, 16]) ? (Math.hypot(k[11][0] - k[13][0], k[11][1] - k[13][1]) + Math.hypot(k[12][0] - k[14][0], k[12][1] - k[14][1]) + Math.hypot(k[13][0] - k[15][0], k[13][1] - k[15][1]) + Math.hypot(k[14][0] - k[16][0], k[14][1] - k[16][1])) / 2 : null,
  });
}
if (V.length < 10) fail("사람을 찾은 프레임이 너무 적어요.");
const VF = V.filter((r) => r.hasFoot);   // 발이 보이는 프레임
const FL = med(VF.filter((r) => r.knee !== null && r.knee >= 160).map((r) => r.fl)) || med(VF.map((r) => r.fl));
const warn = [];

// 발이 떨어진 순간
let leaveK = -1;
for (let k = 6; k + 2 < VF.length; k++) {
  const base = med(VF.slice(k - 6, k).map((q) => q.toeY));
  if (base - VF[k].toeY > 0.3 * FL && VF[k + 1].toeY < VF[k].toeY + 0.1 * FL && VF[k + 2].toeY < VF[k].toeY + 0.1 * FL) { leaveK = k; break; }
}
if (leaveK < 0) fail("발이 떨어지는 순간을 찾지 못했어요.");
const leave = VF[leaveK];
const pre = V.filter((r) => r.i < leave.i && r.t >= leave.t - 1 && r.knee !== null);
if (!pre.length) fail("발이 떨어지기 전 다리가 잘 보이지 않아요.");
const bottomKnee = pre.reduce((a, b) => (b.knee < a.knee ? b : a));
let stand = VF.filter((r) => r.t <= bottomKnee.t - 0.3 && r.t >= bottomKnee.t - 2 && r.knee !== null && r.knee >= 165);
if (stand.length < 3) stand = VF.filter((r) => r.t <= bottomKnee.t - 0.2 && r.knee !== null && r.knee >= 160);
if (process.argv.some((a) => a.startsWith("--stand="))) {
  // --stand=a-b: 이 프레임들을 서 있을 때 기준으로 (영상이 준비 자세 중간에 시작할 때)
  const [a, b] = process.argv.find((x) => x.startsWith("--stand=")).split("=")[1].split("-").map(Number);
  stand = VF.filter((r) => r.i >= a && r.i <= b);
  warn.push(`서 있을 때 기준을 ${a}~${b}번 프레임으로 정했어요 (무릎 ${Math.round(med(stand.map((r) => r.knee)))}°, 완전히 선 자세가 아니라 %가 실제보다 조금 커요).`);
}
if (stand.length < 2) fail("뛰기 전에 서 있는 자세가 영상에 없어요.");

// 착지: 공중에서 발이 가장 높았던 뒤, 발이 3프레임 동안 한자리에 머문 첫 프레임 = 착지한 바닥
const air = VF.filter((r) => r.i > leave.i && r.t <= leave.t + 1.2);
const footTop = air.length ? air.reduce((a, b) => (b.foot[1] < a.foot[1] ? b : a)) : null;
let landK = -1;
// 0.1초(최소 3프레임) 동안 발이 모두 그 구간 가운데 위치에서 발 길이 30% 안에 있으면 멈춘 것 (관절 흔들림 허용)
if (footTop) for (let k = VF.indexOf(footTop) + 1; k < VF.length && VF[k].t <= leave.t + 1.5; k++) {
  const w = []; for (let j = k; j < VF.length && VF[j].t <= VF[k].t + 0.1 + 1e-9; j++) w.push(VF[j]);
  if (w.length < 3 || w.at(-1).i - w[0].i > w.length + 2) continue;
  const cx = med(w.map((r) => r.foot[0])), cy = med(w.map((r) => r.foot[1]));
  if (w.every((r) => Math.hypot(r.foot[0] - cx, r.foot[1] - cy) < 0.3 * FL)) { landK = k; break; }
}
let after;
if (opt.land) {
  landK = VF.findIndex((r) => r.i >= opt.land);
  after = VF.filter((r) => r.i >= opt.land && r.t <= VF[landK].t + 0.2);
  warn.push(`착지를 ${opt.land}번 프레임으로 직접 정했어요.`);
} else if (landK >= 0) after = VF.slice(landK, landK + 5);
else {
  // 착지 뒤가 거의 안 찍힘: 바닥이 수평이라고 보고, 발이 서 있을 때 높이 근처까지 내려온 프레임을 착지로
  const gy = med(stand.map((r) => r.foot[1]));
  const k = footTop ? VF.findIndex((r) => r.i > footTop.i && r.foot[1] >= gy - 0.25 * FL) : -1;
  if (k >= 0) { landK = k; after = [VF[k]]; warn.push("착지 뒤가 거의 안 찍혀서 바닥을 수평으로 보고 계산했어요."); }
  else { after = null; warn.push("착지가 영상에 없어요 (사람이 화면 밖으로 나감). 보이는 데까지만 그렸어요."); }
}
const g0 = [med(stand.map((r) => r.foot[0])), med(stand.map((r) => r.foot[1]))];
let g1 = after ? [med(after.map((r) => r.foot[0])), med(after.map((r) => r.foot[1]))] : [g0[0], g0[1]];
const g1real = g1;
if (opt.flat) { g1 = [g1[0], g0[1]]; warn.push("바닥을 수평으로 보고 계산했어요."); }
// 착지 = 공중 최고점 뒤 발이 착지 바닥 높이의 발 길이 25% 안까지 처음 내려온 프레임
const land = landK < 0 ? null : opt.land ? VF[landK] : VF.slice(VF.indexOf(footTop) + 1, landK + 1).find((r) => r.foot[1] >= g1[1] - 0.25 * FL) || VF[landK];
const dx = g1[0] - g0[0];
const groundY = (x) => (Math.abs(dx) < 1 ? g0[1] : g0[1] + ((x - g0[0]) * (g1[1] - g0[1])) / dx);
const s0 = med(stand.map((r) => r.leg).filter(Boolean));
const s1raw = land ? med(V.filter((r) => r.i >= land.i && r.i < land.i + 10).map((r) => r.leg).filter(Boolean)) : null;
const ratio = s0 && s1raw ? Math.max(0.8, Math.min(1.2, s1raw / s0)) : 1;
const scale = (x) => (Math.abs(dx) < 1 ? 1 : 1 + ((x - g0[0]) / dx) * (ratio - 1));
const height = (r) => (groundY(r.hip[0]) - r.hip[1]) / scale(r.hip[0]);
const H0 = med(stand.map(height));

// 착지 뒤 0.6초 안, 사람이 이어서 보이는 동안만 (엉덩이가 한 프레임에 발 길이 3배 넘게 튀거나 0.2초 넘게 안 보이면 다른 장면)
const endWin = [];
if (land) for (const r of V.filter((r) => r.i >= land.i && r.t <= land.t + 0.6)) {
  const p = endWin.at(-1);
  if (p && (r.t - p.t > 0.2 || Math.hypot(r.hip[0] - p.hip[0], r.hip[1] - p.hip[1]) > 3 * FL)) break;
  endWin.push(r);
}
const end = endWin.length ? endWin.reduce((a, b) => (height(b) < height(a) ? b : a)) : V.at(-1);
if (land && end === endWin.at(-1) && end.t < land.t + 0.3) warn.push("착지 끝(가장 낮은 곳)이 영상 끝이라 실제로는 더 낮았을 수 있어요.");
const series = V.filter((r) => r.t >= leave.t - 1 - 1e-9 && r.i <= end.i).map((r) => ({ i: r.i, t: +r.t.toFixed(3), h: +((100 * height(r)) / H0).toFixed(1) }));
const pick = (r) => series.find((s) => s.i === r.i);
const crouch = series.filter((s) => s.i < leave.i).reduce((a, b) => (b.h < a.h ? b : a));
const peak = series.filter((s) => s.i > leave.i && (!land || s.i < land.i)).reduce((a, b) => (b.h > a.h ? b : a), { h: -1 });
const dirX = Math.sign(g1[0] - g0[0]) || Math.sign(V.at(-1).hip[0] - leave.hip[0]);
console.log(JSON.stringify({
  ok: true, warn, fps: info.fps, ground: { g0: g0.map((v) => +v.toFixed(1)), g1: g1.map((v) => +v.toFixed(1)) }, dir: dirX < 0 ? "왼쪽" : "오른쪽", ratio: +ratio.toFixed(2), H0px: Math.round(H0),
  standFrames: [stand[0].i, stand.at(-1).i], series,
  events: [
    { k: "crouch", label: "가장 웅크림", ...crouch },
    { k: "leave", label: "발 떨어짐", ...pick(leave) },
    ...(peak.h >= 0 ? [{ k: "peak", label: "공중 최고점", ...peak }] : []),
    ...(land ? [{ k: "land", label: "착지", ...pick(land) }, { k: "end", label: "착지 끝(최저)", ...pick(end) }] : []),
  ],
}));
