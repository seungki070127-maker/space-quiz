// keypoints.csv 로 착지·발끝 이륙·다리 각도 유지를 계산해서 짧은 결과표와 경고를 출력해요.
// 사용: node report.mjs <출력 폴더>   (pose_csv.py 가 만든 keypoints.csv, video.json 이 있어야 해요)
// 결과는 <출력 폴더>/summary.json 에도 저장해요.
import fs from "node:fs";
import path from "node:path";
import { analyzeLanding } from "../landing.js";
import { analyzeLegHold, HOLD_TOL } from "../legs.js";
import { analyzeArmSwing, analyzeRhythm } from "../arms.js";
import { analyzeJump } from "../jump.js";

const dir = process.argv[2];
const info = JSON.parse(fs.readFileSync(path.join(dir, "video.json"), "utf8"));
const rows = fs.readFileSync(path.join(dir, "keypoints.csv"), "utf8").replace(/^﻿/, "").trim().split("\n").slice(1);

// 프레임 만들기: 사람을 못 찾은 프레임은 kp = null, 시각은 앞뒤에서 채움
const by = new Map();
for (const l of rows) {
  const [f, t, k, , x, y, s] = l.split(",");
  if (!by.has(+f)) by.set(+f, { t: +t, kp: Array.from({ length: 26 }, () => [0, 0, 0]) });
  by.get(+f).kp[+k] = [+x, +y, +s];
}
const frames = [];
for (let i = 0; i < info.frames; i++) frames.push(by.get(i) || { t: null, kp: null });
const known = frames.map((f, i) => (f.t === null ? null : i)).filter((i) => i !== null);
const dt = known.length > 1 ? (frames[known.at(-1)].t - frames[known[0]].t) / (known.at(-1) - known[0]) : 1 / 30;
frames.forEach((f, i) => {
  if (f.t !== null) return;
  const j = known.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a), known[0] ?? 0);
  f.t = (frames[j]?.t ?? 0) + (i - j) * dt;
});

const r = analyzeLanding(frames);
const h = analyzeLegHold(frames, r);
const a = analyzeArmSwing(frames, r);
const rh = analyzeRhythm(frames, r, h.ok ? h.toeOff : undefined);
const jp = analyzeJump(frames);
const warn = [];
const fps = 1 / dt;
// 화면 녹화는 같은 화면이 두 번씩 저장되기도 함 → 실제 프레임 수로 계산
let dup = 0;
for (let i = 1; i < frames.length; i++) if (frames[i].kp && frames[i - 1].kp && frames[i].kp.every((q, j) => Math.abs(q[0] - frames[i - 1].kp[j][0]) < 1 && Math.abs(q[1] - frames[i - 1].kp[j][1]) < 1)) dup++;
if (dup > 0.2 * frames.length) warn.push(`같은 화면이 반복된 프레임이 ${dup}개라 실제로는 초당 약 ${Math.round(fps * (1 - dup / frames.length))}프레임이에요. 시간이 그만큼 덜 정확해요.`);
if (fps < 50) warn.push(`초당 ${fps.toFixed(0)}프레임이라 시간이 ±${(1000 / fps).toFixed(0)}ms 정도 틀릴 수 있어요 (60fps 이상 권장).`);

// 점프 구간 (이륙 0.3초 전 ~ 착지 0.3초 뒤)
let lo = 0, hi = frames.length - 1;
if (r.ok) {
  lo = frames.findIndex((f) => f.t >= frames[r.takeoff.i].t - 0.3);
  hi = frames.findLastIndex((f) => f.t <= r.first.t + 0.3);
}
const miss = [];
for (let i = lo; i <= hi; i++) if (!frames[i].kp) miss.push(i);
if (miss.length) warn.push(`점프 구간에서 사람을 못 찾은 프레임 ${miss.length}개: ${miss.slice(0, 8).join(", ")}${miss.length > 8 ? " …" : ""}`);

// 사람이 바뀐 것 같은 순간: 골반 가운데가 한 프레임에 다리 길이의 60% 넘게 움직임
const leg = r.leg;
if (leg) {
  const pel = (f) => (f.kp && f.kp[19][2] >= 0.3 ? f.kp[19] : null);
  for (let i = lo + 1, prev = pel(frames[lo] || {}); i <= hi; i++) {
    const p = pel(frames[i]);
    if (p && prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.6 * leg) warn.push(`${i}번 프레임에서 몸 위치가 갑자기 튀어요. 다른 사람으로 바뀌었을 수 있어요.`);
    if (p) prev = p;
  }
}

// 발이 닿은 뒤 미끄러지면 착지(멈춤)가 늦게 잡혀요. 발이 내려오기를 멈춘 프레임과 비교
let touch = null;
if (r.ok) {
  const S = r.first.foot === "L" ? [24, 20, 15] : [25, 21, 16];
  const fy = (i) => { const kp = frames[i].kp; if (!kp) return null; const ys = S.filter((j) => kp[j][2] >= 0.3).map((j) => kp[j][1]); return ys.length ? ys.reduce((a, b) => a + b) / ys.length : null; };
  const yLand = fy(r.first.i);
  let peak = r.takeoff.i, py = Infinity;
  for (let i = r.takeoff.i; i <= r.first.i; i++) { const y = fy(i); if (y !== null && y < py) { py = y; peak = i; } }
  if (yLand !== null) for (let i = peak; i <= r.first.i; i++) { const y = fy(i); if (y !== null && y >= yLand - 0.05 * leg) { touch = i; break; } }
  if (touch !== null && r.first.t - frames[touch].t > 0.05)
    warn.push(`발은 ${touch}번 프레임쯤 바닥에 닿았는데 착지는 ${r.first.i}번으로 잡혔어요 (닿은 뒤 미끄러짐?). 유지 시간 판단에는 영향이 적어요.`);
}
if (h.ok) {
  if (h.flight < 0.25 || h.flight > 0.9) warn.push(`체공 시간 ${h.flight.toFixed(2)}초가 보통 범위(0.25~0.9초) 밖이에요. 발끝 이륙이나 착지가 잘못 잡혔을 수 있어요.`);
  if (Math.abs(h.hold - h.minHold) <= 1.5 * dt) warn.push(`유지 시간이 기준(${h.minHold}초)과 1프레임 정도밖에 차이 나지 않아요. 관절 위치가 조금만 흔들려도 결과가 바뀔 수 있어요.${fps < 50 ? " 60fps 이상으로 찍으면 더 정확해요." : ""}`);
  if (frames[r.takeoff.i].t - h.toeOff.t > 2.5 * dt) warn.push(`발끝 이륙(${h.toeOff.i}번)이 뒤꿈치 이륙(${r.takeoff.i}번)보다 먼저 잡혔어요. 발끝 이륙이 일찍 잡혀서 유지 시간이 길게 나왔을 수 있어요.`);
  if (h.skipped) warn.push(`공중 구간에서 관절이 흐린 프레임 ${h.skipped}개는 건너뛰었어요.`);
  if (h.angle0 < 160) warn.push(`참고: 발끝이 떨어질 때 상체–허벅지 ${h.angle0.toFixed(0)}° (170° 이상이면 끝까지 편 것). 끝까지 밀었는지 따로 확인이 필요해요.`);
}

// 결과 출력
const fr = (i) => `${i}번 (${frames[i].t.toFixed(3)}초)`;
const line = (k, v) => console.log(`| ${k} | ${v} |`);
console.log(`영상: ${info.width}x${info.height}, ${info.frames}프레임, ${fps.toFixed(0)}fps${info.crop && info.crop !== `${info.width}:${info.height}:0:0` ? ", 테두리 자름 " + info.crop : ""}`);
console.log("| 항목 | 값 |\n|---|---|");
if (r.ok) {
  line("뒤꿈치 이륙", fr(r.takeoff.i));
  line("착지(먼저 닿은 발)", `${fr(r.first.i)} ${r.first.foot === "L" ? "왼발" : "오른발"}`);
  if (r.both) line("두 발 착지", fr(r.both.i));
} else line("착지", "못 찾음: " + r.reason);
if (h.ok) {
  line("발끝 이륙", fr(h.toeOff.i));
  line("이륙 때 상체–허벅지", `${h.angle0.toFixed(0)}°`);
  line("당기기 시작", h.pull ? `${fr(h.pull.i)} (${(h.angle0 - HOLD_TOL).toFixed(0)}° 아래로)` : "착지까지 안 당김");
  line("유지 시간", `${h.hold.toFixed(3)}초 (체공의 ${Math.round(100 * h.holdPct)}%, 기준 ${h.minHold}초)`);
}
if (a.ok) {
  line("다리가 다 펴진 순간", `${fr(a.full.i)} (다리 펴짐 ${a.full.ext.toFixed(0)}°)`);
  line("그때 팔 각도", `${a.armAtFull.toFixed(0)}°`);
  line("팔치기 최고점", `${fr(a.peak.i)} ${a.peak.a.toFixed(0)}°`);
  const d = a.peak.t - a.kneeLine.t;
  line("엉덩이–무릎–발목 일자", `${fr(a.kneeLine.i)} (무릎 ${a.kneeLine.knee.toFixed(0)}°, 가장 펴졌을 때 ${a.kneeLine.kneeMax.toFixed(0)}°)`);
  if (a.leave.knee !== null) {
    const dl = a.peak.t - a.leave.t;
    line("발이 떨어진 순간", `${fr(a.leave.i)} 무릎 ${a.leave.knee.toFixed(0)}° → ${a.leave.fullPush ? "끝까지 밀었어요" : "발의 힘을 끝까지 못 줬어요"}`);
    line("팔 최고점 − 발이 떨어진 순간", Math.abs(dl) < 1e-6 ? "0초 (같은 순간)" : `${dl > 0 ? "+" : ""}${dl.toFixed(3)}초 (팔이 ${dl > 0 ? "늦게" : "먼저"})`);
  }
  line("팔 최고점 − 일자 순간", Math.abs(d) < 1e-6 ? "0초 (같은 순간)" : `${d > 0 ? "+" : ""}${d.toFixed(3)}초 (팔이 ${d > 0 ? "늦게" : "먼저"})`);
  line("팔치기", a.peak.i === a.full.i ? "다리가 다 펴진 순간이 바로 팔치기 최고점 (더 안 올라감)"
    : a.peakedBefore ? `이미 최고점을 지남 (다리가 펴지기 ${(frames[a.full.i].t - a.peak.t).toFixed(3)}초 전, 그 뒤 ${(a.peak.a - a.armAtFull).toFixed(0)}° 내려옴)` : `${a.rise.toFixed(0)}° 더 올라감 (${a.riseTime.toFixed(3)}초)`);
} else line("팔치기", "판단 못 함: " + a.reason);
if (rh.ok) {
  line("리듬", (rh.verdict === "일치" ? "일치" : `${rh.verdict} (${rh.slowBy.toFixed(3)}초)`) + (rh.fullPush ? "" : " · 다리 힘을 다 못 주었어요"));
  line("리듬: 팔치기 최고점", `${fr(rh.armPeak.i)} 팔 ${rh.armPeak.a.toFixed(0)}°`);
  line("리듬: 다리 일자", `${fr(rh.straight.i)} 무릎 ${rh.straight.knee === null ? "-" : rh.straight.knee.toFixed(0) + "°"}${rh.straight.assumed ? " (발이 떨어지기 직전으로 봄)" : ""}`);
} else line("리듬", "판단 못 함: " + rh.reason);
if (jp.ok) {
  line("점프 판단 (제멀 방식)", `${jp.verdict.label} · 엉덩이 최고점 ${jp.peak.h.toFixed(0)}%, 몸 기울기(발 뜬 직후) ${jp.leanAfter.toFixed(0)}°, 추가 상승 +${jp.rise.toFixed(0)}, 날아가는 각도 ${jp.launch === null ? "-" : jp.launch.toFixed(0) + "°"}`);
  for (const w of jp.warn) warn.push("점프 판단: " + w);
} else line("점프 판단 (제멀 방식)", "판단 못 함: " + jp.reason);
console.log();
const verdict = !h.ok ? "판단 못 함: " + h.reason
  : h.pass ? `자세가 완벽해요. 발끝이 떨어진 뒤 ${h.hold.toFixed(3)}초 동안 다리 각도를 유지했어요.`
  : `문제: 발끝이 떨어진 뒤 ${h.hold.toFixed(3)}초만 유지하고 다리를 당겼어요. 끝까지 밀어 주세요.`;
console.log("결과: " + verdict);
if (warn.length) { console.log("\n경고:"); for (const w of warn) console.log("- " + w); }

const keyFrames = r.ok ? { legFull: a.ok ? a.full.i : null, armPeak: a.ok ? a.peak.i : null, toeOff: h.ok ? h.toeOff.i : null, pull: h.ok && h.pull ? h.pull.i : null, landing: r.first.i, touch } : {};
fs.writeFileSync(path.join(dir, "summary.json"), JSON.stringify({
  verdict, warn, keyFrames, fps,
  jump: jp.ok ? { verdict: jp.verdict.label, peak: jp.peak, leave: jp.leave, rise: jp.rise, leanBefore: jp.leanBefore, leanAfter: jp.leanAfter, launch: jp.launch } : { reason: jp.reason },
  rhythm: rh.ok ? { verdict: rh.verdict, diff: rh.diff, slowBy: rh.slowBy, fullPush: rh.fullPush, armPeak: rh.armPeak, straight: rh.straight, leave: rh.leave } : { reason: rh.reason },
  arms: a.ok ? { full: a.full, kneeLine: a.kneeLine, leave: a.leave, armAtFull: a.armAtFull, peak: a.peak, rise: a.rise, riseTime: a.riseTime, angles: a.series.map((v) => (v === null ? null : Math.round(v))) } : { reason: a.reason },
  landing: r.ok ? { takeoff: r.takeoff, first: r.first, both: r.both, leg: r.leg } : { reason: r.reason },
  legs: h.ok ? { toeOff: h.toeOff, angle0: h.angle0, pull: h.pull, hold: h.hold, flight: h.flight, holdPct: h.holdPct, dip: h.dip, pass: h.pass,
    angles: h.series.map((s) => [s.i, s.a === null ? null : Math.round(s.a)]) } : { reason: h.reason },
}, null, 1));
