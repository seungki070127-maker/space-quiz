// 팔치기 시험: 팔 각도 정의와 "다리가 다 펴진 순간 대비 팔 최고점"
import { test } from "node:test";
import assert from "node:assert/strict";
import { armAngle, analyzeArmSwing } from "../arms.js";

// 몸이 서 있고(목이 골반 바로 위), 오른쪽(+x)으로 뛴다고 할 때 위팔 방향만 바꿈
function body(armDeg, dir = 1) {
  const kp = Array.from({ length: 26 }, () => [0, 0, 0]);
  kp[19] = [500, 500, 0.9]; kp[18] = [500, 300, 0.9];
  const r = (armDeg * Math.PI) / 180, ex = 500 + dir * 100 * Math.sin(r), ey = 300 + 100 * Math.cos(r);
  kp[5] = kp[6] = [500, 300, 0.9]; kp[7] = kp[8] = [ex, ey, 0.9];
  return kp;
}
test("arm angle: 0 down, 90 forward, 180 overhead, negative behind, either direction", () => {
  for (const dir of [1, -1]) {
    for (const g of [0, 90, 180, -40, -120, 200]) assert.ok(Math.abs(armAngle(body(g, dir), dir) - g) < 0.5, `${dir} ${g} → ${armAngle(body(g, dir), dir)}`);
  }
});

// 다리는 30프레임에 다 펴지고, 팔은 peakAt 프레임에 150°로 최고점 (60fps)
function jump(peakAt) {
  const frames = [];
  for (let i = 0; i < 80; i++) {
    const kp = body(i <= peakAt ? -40 + (190 * i) / peakAt : 150 - (i - peakAt) * 2);
    const x = i < 32 ? 0 : 300; // 착지 뒤 오른쪽
    for (const p of kp) p[0] += x;
    const ext = i < 30 ? 120 + 2 * i : 180; // 다리 펴짐: 무릎·엉덩이가 30프레임에 180°
    const k = (ext * Math.PI) / 180;
    kp[11] = kp[12] = [kp[19][0], kp[19][1], 0.9];
    const knee = [kp[19][0] - 100 * Math.sin(Math.PI - k), kp[19][1] + 100 * Math.cos(Math.PI - k)];
    kp[13] = kp[14] = [knee[0], -knee[1] + 2 * kp[19][1] > 0 ? kp[19][1] + 100 * Math.abs(Math.cos(Math.PI - k)) : knee[1], 0.9];
    kp[15] = kp[16] = [kp[13][0], kp[13][1] + 100, 0.9];
    frames.push({ t: i / 60, kp });
  }
  return frames;
}
const r = { ok: true, takeoff: { i: 32, t: 32 / 60 }, first: { i: 60, t: 1 }, leg: 200 };
test("arm still rising when the legs are fully extended", () => {
  const a = analyzeArmSwing(jump(40), r);
  assert.equal(a.ok, true, a.reason);
  assert.equal(a.peak.i, 40);
  assert.ok(a.rise > 10, `더 올라간 각도 ${a.rise}`);
  assert.equal(a.peakedBefore, false);
});
test("arm already at its peak before the legs are fully extended", () => {
  const a = analyzeArmSwing(jump(20), r);
  assert.equal(a.ok, true, a.reason);
  assert.equal(a.peakedBefore, true);
  assert.equal(a.rise, 0);
});

// ---------- 리듬: 팔치기 최고점 시각 vs 다리(엉덩이–무릎–발목) 일자 시각 ----------
import { analyzeRhythm, STRAIGHT_KNEE } from "../arms.js";
// 60fps. 무릎: 10프레임에 가장 굽힘(90°) → kneeStraightAt에 kneeTop°까지 폄. 팔: armPeakAt에 160°로 최고점.
function rhythmJump({ kneeStraightAt = 30, kneeTop = 178, armPeakAt = 30 } = {}) {
  const frames = [];
  for (let i = 0; i < 80; i++) {
    const arm = i <= armPeakAt ? -40 + (200 * i) / armPeakAt : 160 - (i - armPeakAt) * 2;
    const kp = body(arm);
    const knee = i < 10 ? 170 - 8 * i : i <= kneeStraightAt ? 90 + ((kneeTop - 90) * (i - 10)) / (kneeStraightAt - 10) : kneeTop;
    const hip = [500, 500], r = ((180 - knee) * Math.PI) / 180;
    const kn = [500 + 100 * Math.sin(r), 600];         // 무릎이 앞으로 나오며 굽음
    const an = [kn[0] - 100 * Math.sin(r) * 0, kn[1] + 100]; // 정강이는 아래로
    // 무릎 각도를 정확히 맞추려고 발목 위치를 각도로 정함
    const th = Math.atan2(hip[1] - kn[1], hip[0] - kn[0]) + (knee * Math.PI) / 180;
    an[0] = kn[0] + 100 * Math.cos(th); an[1] = kn[1] + 100 * Math.sin(th);
    kp[11] = kp[12] = [...hip, 0.9]; kp[13] = kp[14] = [...kn, 0.9]; kp[15] = kp[16] = [...an, 0.9];
    if (i >= 40) for (const p of kp) p[0] += 300;      // 착지 뒤 오른쪽으로 나감
    frames.push({ t: i / 60, kp });
  }
  return frames;
}
const rr = { ok: true, takeoff: { i: 33, t: 33 / 60 }, first: { i: 60, t: 1 }, leg: 200 };
const toe = { i: 34, t: 34 / 60 };
test("rhythm matches when arm peak and straight legs happen together", () => {
  const h = analyzeRhythm(rhythmJump({ kneeStraightAt: 30, armPeakAt: 30 }), rr, toe);
  assert.equal(h.ok, true, h.reason);
  assert.equal(h.verdict, "일치");
  assert.equal(h.fullPush, true);
});
test("legs slow: legs straighten after the arm peak, by how many seconds", () => {
  const h = analyzeRhythm(rhythmJump({ kneeStraightAt: 32, armPeakAt: 20 }), rr, toe);
  assert.equal(h.verdict, "다리가 느려요");
  // 무릎은 10→32프레임에 90°→178°로 펴져서 30프레임에 처음 170° 이상(일자) → 팔(20프레임)보다 10프레임 늦음
  assert.equal(h.straight.i, 30);
  assert.ok(Math.abs(h.slowBy - 10 / 60) <= 1e-6, `느린 시간 ${h.slowBy}`);
});
test("arm slow: arm peaks after the legs are straight", () => {
  const h = analyzeRhythm(rhythmJump({ kneeStraightAt: 22, armPeakAt: 36 }), rr, toe);
  assert.equal(h.verdict, "팔이 느려요");
  assert.ok(h.slowBy > 0.15, `느린 시간 ${h.slowBy}`);
});
test("foot leaves before the legs straighten: use the frame just before it, and say the push was incomplete", () => {
  const h = analyzeRhythm(rhythmJump({ kneeStraightAt: 40, kneeTop: 160, armPeakAt: 30 }), rr, toe);
  assert.equal(h.ok, true, h.reason);
  assert.equal(h.fullPush, false);
  assert.equal(h.straight.i, toe.i - 1);
  assert.equal(h.straight.assumed, true);
  assert.ok(STRAIGHT_KNEE >= 165);
});
