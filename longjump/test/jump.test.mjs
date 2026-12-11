// 점프 판단 시험: 사용자 기준 4칸 + 일부러 만든 점프 (60fps, 왼쪽으로 뜀)
import { test } from "node:test";
import assert from "node:assert/strict";
import { judge, analyzeJump, centerOfMass, HIP_MIN, LEAN_MAX } from "../jump.js";

test("criteria: 107% hip and 47° lean split the four verdicts", () => {
  assert.equal(HIP_MIN, 107); assert.equal(LEAN_MAX, 47);
  assert.equal(judge(117, 46.6).label, "일치");
  assert.equal(judge(100, 39.5).label, "점프 못함");
  assert.equal(judge(108, 47.1).label, "수직적 점프");
  assert.equal(judge(99, 50).label, "심각");
  assert.equal(judge(107, 46.99).label, "일치");       // 경계: 107% 이상은 높음
  assert.equal(judge(106.9, 47).label, "심각");        // 경계: 47° 이상은 각도가 더 높음
});

// 몸 전체가 발끝에서 한 직선 위에 있을 때 무게중심도 그 직선 위
const line = (toe, deg, s) => { const r = (deg * Math.PI) / 180; return [toe[0] - s * Math.cos(r), toe[1] - s * Math.sin(r)]; };
function pose(P) { const kp = Array.from({ length: 26 }, () => [0, 0, 0]); for (const [j, p] of Object.entries(P)) kp[j] = [p[0], p[1], 0.9]; return kp; }
const both = (P, a, b, p) => { P[a] = p; P[b] = p; };

test("center of mass of a straight body lies on the body line", () => {
  const P = {}, toe = [500, 600];
  for (const [js, s] of [[[20, 21], 0], [[24, 25], 0], [[15, 16], 15], [[13, 14], 105], [[11, 12], 205], [[5, 6], 345], [[7, 8], 430], [[9, 10], 480]]) both(P, js[0], js[1], line(toe, 40, s));
  P[19] = line(toe, 40, 205); P[18] = line(toe, 40, 350); P[17] = line(toe, 40, 400);
  const c = centerOfMass(pose(P)), ang = (Math.atan2(600 - c[1], 500 - c[0]) * 180) / Math.PI;
  assert.ok(Math.abs(ang - 40) < 0.5, `${ang}`);
});

// 일부러 만든 점프: 서 있음(~1.0초) → 웅크림(1.25초) → 몸이 일직선으로 theta° 기운 채 발이 뜸(1.5초)
// → 포물선으로 날아 엉덩이가 서 있을 때의 peak%까지 → 착지 뒤 웅크린 채 멈춤
function makeJump({ theta = 40, peak = 115 } = {}) {
  const FPS = 60, g = 2000, toe = [500, 600], H0 = 200;
  const stand = { 20: [500, 600], 21: [500, 600], 24: [540, 600], 25: [540, 600], 15: [535, 590], 16: [535, 590], 13: [535, 500], 14: [535, 500], 11: [535, 400], 12: [535, 400], 19: [535, 400], 18: [535, 250], 17: [535, 200], 5: [535, 260], 6: [535, 260], 7: [535, 320], 8: [535, 320], 9: [535, 380], 10: [535, 380] };
  const crouch = { ...stand, 13: [466.1, 532.1], 14: [466.1, 532.1], 11: [516.1, 445.5], 12: [516.1, 445.5], 19: [516.1, 445.5], 18: [420, 360], 17: [385, 340], 5: [425, 365], 6: [425, 365], 7: [470, 400], 8: [470, 400], 9: [515, 425], 10: [515, 425] };
  const leave = { 24: [535, 595], 25: [535, 595] };
  for (const [js, s] of [[[20, 21], 0], [[15, 16], 15], [[13, 14], 105], [[11, 12], 205], [[5, 6], 345], [[7, 8], 430], [[9, 10], 480]]) both(leave, js[0], js[1], line(toe, theta, s));
  leave[19] = line(toe, theta, 205); leave[18] = line(toe, theta, 350); leave[17] = line(toe, theta, 400);
  const hipLeave = 205 * Math.sin((theta * Math.PI) / 180);
  const vy = Math.sqrt(2 * g * Math.max(1, (peak / 100) * H0 - hipLeave)), tf = (2 * vy) / g, vx = 400 / tf;
  const mix = (A, B, u) => Object.fromEntries(Object.keys(A).map((j) => [j, [A[j][0] + (B[j][0] - A[j][0]) * u, A[j][1] + (B[j][1] - A[j][1]) * u]]));
  const move = (A, dx, dy) => Object.fromEntries(Object.entries(A).map(([j, p]) => [j, [p[0] + dx, p[1] + dy]]));
  const frames = [];
  for (let i = 0; i / FPS <= 1.5 + tf + 0.6; i++) {
    const t = i / FPS; let P;
    if (t <= 1.0) P = stand;
    else if (t <= 1.25) P = mix(stand, crouch, (t - 1.0) / 0.25);
    else if (t <= 1.5) P = mix(crouch, leave, (t - 1.25) / 0.25);
    else if (t < 1.5 + tf) { const u = t - 1.5; P = move(leave, -vx * u, -(vy * u - 0.5 * g * u * u)); }
    else P = move(crouch, -400 - 40, 0);   // 착지: 발끝이 400px 앞, 웅크린 채 멈춤
    frames.push({ t, kp: pose(P) });
  }
  return frames;
}

test("a forward jump with enough hip height is 일치", () => {
  const r = analyzeJump(makeJump({ theta: 40, peak: 115 }));
  assert.equal(r.ok, true, r.reason);
  assert.ok(Math.abs(r.leanAfter - 40) < 2, `몸 기울기 ${r.leanAfter}`);
  assert.ok(Math.abs(r.peak.h - 115) < 2, `최고점 ${r.peak.h}`);
  assert.equal(r.verdict.label, "일치");
});

test("an upright body with enough hip height is 수직적 점프", () => {
  const r = analyzeJump(makeJump({ theta: 52, peak: 115 }));
  assert.equal(r.ok, true, r.reason);
  assert.ok(r.leanAfter >= 50, `몸 기울기 ${r.leanAfter}`);
  assert.equal(r.verdict.label, "수직적 점프");
});

test("good angle but low hip is 점프 못함", () => {
  const r = analyzeJump(makeJump({ theta: 40, peak: 100 }));
  assert.equal(r.ok, true, r.reason);
  assert.ok(Math.abs(r.peak.h - 100) < 2, `최고점 ${r.peak.h}`);
  assert.equal(r.verdict.label, "점프 못함");
});

test("no standing pose before the jump cannot be judged", () => {
  const r = analyzeJump(makeJump().filter((f) => f.t > 1.1));
  assert.equal(r.ok, false);
});
