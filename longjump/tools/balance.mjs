// 뒤꿈치가 들린 뒤에도 밸런스를 통제했는지 보는 값들 (옆에서 찍은 영상)
// 사용: node longjump/tools/balance.mjs <analyze.sh 출력 폴더> [뛰는 방향 -1|1]
//
// 기준 (2026-12-08 대화):
//  1) 무게중심 위치: 발끝 기준 발 길이 %(서 있을 때 발 길이로 나눔). 100% = 엄지발가락 위
//  2) 웅크려 내려가는 동안 무게중심이 앞으로 가는 속도(발 길이/초), 앞 절반 → 뒤 절반 (맨 아래로 갈수록 빨라지면 넘어지는 중)
//  3) 뒤꿈치 높이(발끝 대비, 발 길이 비율)가 들린 뒤 일정한지 (오르내림 횟수)
//  4) 발 각도(뒤꿈치–엄지발가락 선)가 들린 뒤 커지다가 되돌아간 횟수
//  5) 뒤꿈치가 들리는 시점: 무게중심이 발끝을 넘기 전인지 뒤인지
//  7) 맨 아래(무릎 가장 굽힘)에서 머문 시간 (무릎이 최소값 +5° 안)
//  8) 발이 떨어질 때 무릎 각도
// 카메라가 따라 움직여도 되도록 모든 위치는 같은 프레임 안의 발 기준으로 계산해요.
import fs from "node:fs";
import path from "node:path";
const L = new URL("../", import.meta.url).pathname;
const { kneeAngle } = await import(L + "arms.js");

const dir = process.argv[2];
const info = JSON.parse(fs.readFileSync(path.join(dir, "video.json"), "utf8"));
const by = new Map();
for (const l of fs.readFileSync(path.join(dir, "keypoints.csv"), "utf8").replace(/^﻿/, "").trim().split("\n").slice(1)) {
  const [f, t, k, , x, y, c] = l.split(",");
  if (!by.has(+f)) by.set(+f, { t: +t, kp: Array.from({ length: 26 }, () => [0, 0, 0]) });
  by.get(+f).kp[+k] = [+x, +y, +c];
}
const F = []; for (let i = 0; i < info.frames; i++) F.push(by.get(i) || null);
const ok = (kp, j) => kp[j][2] >= 0.3;
const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
function com(kp) {
  const segs = [[17, 18, 0.5, 0.081], [18, 19, 0.5, 0.497], [5, 7, 0.436, 0.028], [6, 8, 0.436, 0.028], [7, 9, 0.682, 0.022], [8, 10, 0.682, 0.022],
    [11, 13, 0.433, 0.10], [12, 14, 0.433, 0.10], [13, 15, 0.433, 0.0465], [14, 16, 0.433, 0.0465], [24, 20, 0.5, 0.0145], [25, 21, 0.5, 0.0145]];
  const mirror = { 5: 6, 6: 5, 7: 8, 8: 7, 9: 10, 10: 9 };
  let sx = 0, sy = 0, sw = 0;
  for (let [a, b, u, w] of segs) {
    if (!(ok(kp, a) && ok(kp, b))) { if (mirror[a] !== undefined && ok(kp, mirror[a]) && ok(kp, mirror[b])) { a = mirror[a]; b = mirror[b]; } else continue; }
    const p = lerp(kp[a], kp[b], u); sx += p[0] * w; sy += p[1] * w; sw += w;
  }
  return sw > 0.85 ? [sx / sw, sy / sw] : null;
}
// 프레임별 값
const R = F.map((f, i) => {
  if (!f || ![20, 21, 24, 25].every((j) => ok(f.kp, j))) return null;
  const kp = f.kp, toe = [(kp[20][0] + kp[21][0]) / 2, (kp[20][1] + kp[21][1]) / 2], heel = [(kp[24][0] + kp[25][0]) / 2, (kp[24][1] + kp[25][1]) / 2];
  return { i, t: f.t, kp, toe, heel, com: com(kp), knee: kneeAngle(kp) };
});
const valid = R.filter((r) => r && r.com && r.knee !== null);
// 뛰는 방향: 처음 서 있을 때 뒤꿈치 → 발끝 방향
const d = +process.argv[3] || Math.sign(median(valid.slice(0, 20).map((r) => r.toe[0] - r.heel[0])));
// 서 있을 때 발 길이 (무릎 165° 이상인 프레임들)
const stand = valid.filter((r) => r.knee >= 165);
const FL = median(stand.map((r) => Math.hypot(r.toe[0] - r.heel[0], r.toe[1] - r.heel[1])));
const heelH0 = median(stand.map((r) => (r.toe[1] - r.heel[1]) / FL));
for (const r of valid) {
  r.pct = 100 + ((r.com[0] - r.toe[0]) * d / FL) * 100;            // 발끝 기준 무게중심 %
  r.heelH = (r.toe[1] - r.heel[1]) / FL - heelH0;                   // 뒤꿈치 높이 (서 있을 때 대비, 발 길이 비율)
  r.footAng = Math.atan2(r.toe[1] - r.heel[1], (r.toe[0] - r.heel[0]) * d) * -180 / Math.PI; // 발 각도(뒤꿈치 들수록 +)
}
// 발이 떨어진 순간 = 발끝이 직전 6프레임 중앙값보다 발 길이의 30% 넘게 올라가고 다음 2프레임도 떠 있는 첫 프레임
const upAt = (k) => {
  const r = valid[k], prev = valid.slice(Math.max(0, k - 6), k);
  const base = median(prev.map((q) => q.toe[1]));
  return base !== null && base - r.toe[1] > 0.3 * FL;
};
let leave = null;
for (let k = 6; k + 2 < valid.length; k++) if (upAt(k) && valid[k + 1].toe[1] < valid[k].toe[1] + 0.1 * FL && valid[k + 2].toe[1] < valid[k].toe[1] + 0.1 * FL) { leave = valid[k]; break; }
if (!leave) { console.log("발이 떨어지는 순간을 찾지 못했어요."); process.exit(0); }
// 맨 아래 = 발이 떨어지기 전 1초 안에서 무릎이 가장 굽은 프레임
const win = valid.filter((r) => r.i < leave.i && r.t >= leave.t - 1);
const bottom = win.reduce((x, y) => (y.knee < x.knee ? y : x));
// 웅크리기 시작 = 맨 아래 앞에서 무릎이 마지막으로 160° 이상이었던 프레임
const before = valid.filter((r) => r.i < bottom.i);
const crouch = [...before].reverse().find((r) => r.knee >= 160) || before[0];
const lastOn = leave ? [...valid].reverse().find((r) => r.i < leave.i) : null;
// 뒤꿈치 들림 = 웅크리기 시작 뒤 뒤꿈치 높이가 발 길이의 15% 넘게 올라간 뒤 2프레임 유지된 첫 프레임
const seg = valid.filter((r) => r.i >= crouch.i && (!leave || r.i < leave.i));
let lift = null;
for (let k = 0; k + 2 < seg.length; k++) if (seg[k].heelH > 0.15 && seg[k + 1].heelH > 0.15 && seg[k + 2].heelH > 0.15) { lift = seg[k]; break; }
// 무게중심이 발끝(100%)을 넘은 첫 프레임 (웅크리기 0.5초 전부터)
const pre = valid.filter((r) => r.t >= crouch.t - 0.5 && (!leave || r.i < leave.i));
const cross = pre.find((r) => r.pct >= 100);
// 속도 (발 길이/초): 앞뒤 프레임 중앙 차분
const speed = (r) => { const a = valid.find((q) => q.i < r.i && r.i - q.i <= 3 && q === valid[valid.indexOf(r) - 1]); const b = valid[valid.indexOf(r) + 1]; if (!a || !b) return null; return ((b.pct - a.pct) / 100) / (b.t - a.t); };
const fmt = (r) => (r ? `${r.i}번 ${r.t.toFixed(3)}초` : "-");
const sp = (r) => { const v = r && speed(r); return v === null || v === undefined ? "-" : v.toFixed(2); };
// 들린 뒤 ~ 떨어지기 직전: 뒤꿈치 오르내림(발 길이 10% 넘게), 발 각도 되돌아감
let ups = 0;
const liftSeg = lift ? valid.filter((r) => r.i >= lift.i && lastOn && r.i <= lastOn.i) : [];
for (let k = 1; k < liftSeg.length; k++) if (liftSeg[k].heelH < liftSeg[k - 1].heelH - 0.1) ups++;
let wob = 0;   // 발 각도가 커지다가 5° 넘게 되돌아간 횟수
for (let k = 1; k < liftSeg.length; k++) if (liftSeg[k].footAng < liftSeg[k - 1].footAng - 5) wob++;
const angs = liftSeg.map((r) => r.footAng), angMean = angs.length ? angs.reduce((a, b) => a + b, 0) / angs.length : null;
const angSd = angs.length ? Math.sqrt(angs.reduce((a, b) => a + (b - angMean) ** 2, 0) / angs.length) : null;
// 맨 아래 머문 시간
let b0 = valid.indexOf(bottom), b1 = b0;
while (b0 > 0 && valid[b0 - 1].knee <= bottom.knee + 5) b0--;
while (b1 + 1 < valid.length && valid[b1 + 1].i < leave.i && valid[b1 + 1].knee <= bottom.knee + 5) b1++;
const stay = valid[b1].t - valid[b0].t;
// 속도 흐름: 웅크리기 시작 ~ 떨어지기 직전 4등분 평균 속도
const flow = valid.filter((r) => r.i >= crouch.i && r.i <= bottom.i);   // 내려가는 동안(밀기 전)만
const q = 2, parts = [];
for (let k = 0; k < q; k++) {
  const s = flow.slice(Math.floor((k * flow.length) / q), Math.floor(((k + 1) * flow.length) / q));
  if (s.length >= 2) parts.push((((s.at(-1).pct - s[0].pct) / 100) / (s.at(-1).t - s[0].t)).toFixed(2));
}
console.log(`발 길이 ${FL.toFixed(0)}px, 뛰는 방향 ${d < 0 ? "왼쪽" : "오른쪽"}, 초당 ${(1 / median(valid.slice(1).map((r, k) => r.t - valid[k].t))).toFixed(0)}프레임`);
console.log(`| 항목 | 값 |\n|---|---|`);
console.log(`| 웅크리기 시작 | ${fmt(crouch)} 무게중심 ${crouch.pct.toFixed(0)}% |`);
console.log(`| 무게중심이 발끝(100%)을 넘음 | ${cross ? fmt(cross) + ` 무릎 ${cross.knee.toFixed(0)}° (웅크리기 ${(cross.t - crouch.t >= 0 ? "시작 " + (cross.t - crouch.t).toFixed(3) + "초 뒤" : (crouch.t - cross.t).toFixed(3) + "초 전")})` : "안 넘음"} |`);
console.log(`| 뒤꿈치 들림 | ${lift ? fmt(lift) + ` 무게중심 ${lift.pct.toFixed(0)}% 무릎 ${lift.knee.toFixed(0)}°` : "안 들림"} |`);
console.log(`| 맨 아래 | ${fmt(bottom)} 무릎 ${bottom.knee.toFixed(0)}° 무게중심 ${bottom.pct.toFixed(0)}%, 머문 시간 ${stay.toFixed(3)}초 |`);
console.log(`| 발이 떨어지기 직전 | ${lastOn ? fmt(lastOn) + ` 무릎 ${lastOn.knee.toFixed(0)}° 무게중심 ${lastOn.pct.toFixed(0)}%` : "-"} |`);
console.log(`| 내려가는 동안 무게중심 앞으로 가는 속도 (발 길이/초, 앞 절반 → 뒤 절반) | ${parts.join(" → ")} |`);
console.log(`| 들린 뒤 뒤꿈치 내려옴 횟수 | ${lift ? ups + "번" : "-"} |`);
console.log(`| 들린 뒤 발 각도 되돌아감 (5° 넘게) | ${lift ? wob + "번" : "-"} |`);
if (process.argv.includes("--frames")) for (const r of valid.filter((r) => r.i >= crouch.i - 10 && (!leave || r.i <= leave.i))) console.log(r.i, r.t.toFixed(3), `무게중심 ${r.pct.toFixed(0)}% 무릎 ${r.knee.toFixed(0)} 뒤꿈치 ${r.heelH.toFixed(2)} 발각 ${r.footAng.toFixed(0)} 속도 ${sp(r)}`);
