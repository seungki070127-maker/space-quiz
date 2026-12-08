// 다리 각도 유지 시험: 일부러 만든 점프 (60fps, 다리 길이 200px)
// 발끝이 T_TOE에 떨어지고, 몸은 공중에서 앞으로 돌며, 허벅지는 HOLD초 동안 상체와 일직선을 유지한 뒤 당겨져요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeLanding } from "../landing.js";
import { findToeOff, trunkThighAngle, analyzeLegHold, MIN_HOLD } from "../legs.js";

const FPS = 60, LEG = 200, GROUND = 600, START_X = 900, DIST = 2 * LEG, PEAK = 0.6 * LEG;
const T_TOE = 1.0, FLIGHT = 0.55, T_LAND = T_TOE + FLIGHT, END = 2.5, TRUNK = 220, THIGH = 110;
const rot = (v, deg) => { const r = (deg * Math.PI) / 180; return [v[0] * Math.cos(r) - v[1] * Math.sin(r), v[0] * Math.sin(r) + v[1] * Math.cos(r)]; };

// opts.hold: 유지 시간, opts.dip: [시작, 끝, 각도] 잠깐 접힘, opts.blur: 관절 신뢰도를 낮출 [시작, 끝]
function makeJump({ hold = 0.2, dip = null, blur = null, heelRaise = 0.15 } = {}) {
  const frames = [];
  for (let i = 0; i / FPS <= END + 1e-9; i++) {
    const t = i / FPS, kp = Array.from({ length: 26 }, () => [0, 0, 0]);
    // 발: 이륙 전 heelRaise초 동안 뒤꿈치만 들림(발끝은 바닥), 그 뒤 포물선으로 왼쪽(앞)으로 날아감
    let toe, heel;
    if (t <= T_TOE) {
      toe = [START_X - 50, GROUND];
      const u = Math.max(0, Math.min(1, (t - (T_TOE - heelRaise)) / heelRaise));
      heel = [START_X, GROUND - 0.25 * LEG * u];
    } else if (t >= T_LAND) { toe = [START_X - DIST - 50, GROUND]; heel = [START_X - DIST, GROUND]; }
    else {
      const u = (t - T_TOE) / FLIGHT, dx = -DIST * u, dy = -4 * PEAK * u * (1 - u);
      toe = [START_X - 50 + dx, GROUND + dy]; heel = [START_X + dx, GROUND - 0.25 * LEG * (1 - u) + dy];
    }
    // 몸: 공중에서 앞으로 40°까지 돎. 허벅지는 hold 뒤 0.15초 동안 100° 접힘 (+ 잠깐 접힘)
    const air = Math.max(0, Math.min(1, (t - T_TOE) / FLIGHT));
    const bodyRot = -40 * air;
    let flex = t > T_TOE + hold ? Math.min(100, ((t - T_TOE - hold) / 0.15) * 100) : 0;
    if (dip && t - T_TOE >= dip[0] && t - T_TOE <= dip[1]) flex = Math.max(flex, dip[2]);
    if (t >= T_LAND) flex = 100;
    const pelvis = [heel[0] - 10, heel[1] - 30 - LEG];
    const neck = [pelvis[0] + rot([0, -TRUNK], bodyRot)[0], pelvis[1] + rot([0, -TRUNK], bodyRot)[1]];
    const thigh = rot([0, THIGH], bodyRot - flex);   // 앞(왼쪽)으로 접히면 허벅지가 몸 앞쪽으로
    const knee = [pelvis[0] + thigh[0], pelvis[1] + thigh[1]];
    for (const [hip, kn, ank, bt, st, hl] of [[11, 13, 15, 20, 22, 24], [12, 14, 16, 21, 23, 25]]) {
      kp[hip] = [...pelvis, 0.9]; kp[kn] = [...knee, 0.9];
      kp[ank] = [heel[0] - 10, heel[1] - 30, 0.9]; kp[hl] = [...heel, 0.9]; kp[bt] = [...toe, 0.9]; kp[st] = [toe[0] + 5, toe[1], 0.9];
    }
    kp[18] = [...neck, 0.9]; kp[19] = [...pelvis, 0.9];
    if (blur && t - T_TOE >= blur[0] && t - T_TOE <= blur[1]) for (const p of kp) p[2] = 0.2;
    frames.push({ t, kp });
  }
  return frames;
}
const run = (opts) => { const f = makeJump(opts); const r = analyzeLanding(f); assert.equal(r.ok, true, r.reason); return analyzeLegHold(f, r); };

test("trunk–thigh angle is 180° when straight and ignores whole-body rotation", () => {
  const f = makeJump();
  const at = (s) => trunkThighAngle(f[Math.round((T_TOE + s) * FPS)].kp);
  assert.ok(Math.abs(at(-0.5) - 180) < 1, `서 있을 때 ${at(-0.5)}`);
  assert.ok(Math.abs(at(0.1) - 180) < 1, `몸이 돌아도 ${at(0.1)}`);
});

test("toe-off is when the toes leave, not when the heel lifts", () => {
  const f = makeJump({ heelRaise: 0.2 }), r = analyzeLanding(f), to = findToeOff(f, r);
  assert.ok(to, "발끝 이륙을 찾아야 해요");
  assert.ok(Math.abs(to.t - T_TOE) <= 2 / FPS, `발끝 이륙 ${to.t} (참값 ${T_TOE})`);
});

test("long hold passes", () => {
  const h = run({ hold: 0.2 });
  assert.equal(h.ok, true, h.reason);
  assert.ok(Math.abs(h.hold - 0.2) <= 3 / FPS, `유지 ${h.hold}`);
  assert.equal(h.pass, true);
});

test("early pull is a problem", () => {
  const h = run({ hold: 0.05 });
  assert.equal(h.ok, true, h.reason);
  assert.ok(h.hold < MIN_HOLD, `유지 ${h.hold}`);
  assert.equal(h.pass, false);
});

test("a brief fold that straightens again still counts as held", () => {
  const h = run({ hold: 0.25, dip: [0.08, 0.12, 25] });
  assert.ok(Math.abs(h.hold - 0.25) <= 3 / FPS, `유지 ${h.hold}`);
  assert.equal(h.pass, true);
});

test("blurred frames during the hold are skipped", () => {
  const h = run({ hold: 0.2, blur: [0.05, 0.09] });
  assert.equal(h.ok, true, h.reason);
  assert.ok(Math.abs(h.hold - 0.2) <= 3 / FPS, `유지 ${h.hold}`);
  assert.ok(h.skipped >= 2);
});

test("never pulling before landing holds for the whole flight", () => {
  const h = run({ hold: 5 });
  assert.equal(h.pull, null);
  assert.ok(Math.abs(h.hold - FLIGHT) <= 2 / FPS, `유지 ${h.hold}`);
});

test("a toe point that jumps up for two frames is not toe-off", () => {
  const f = makeJump({ heelRaise: 0.2 }), r = analyzeLanding(f);
  // 이륙 0.12초 전 두 프레임 동안 발끝 점이 위로 튐 (관절 인식 흔들림)
  for (const k of [-8, -7]) { const kp = f[Math.round(T_TOE * FPS) + k].kp; kp[20][1] -= 40; kp[21][1] -= 40; kp[22][1] -= 40; kp[23][1] -= 40; }
  const to = findToeOff(f, r);
  assert.ok(Math.abs(to.t - T_TOE) <= 2 / FPS, `발끝 이륙 ${to.t} (참값 ${T_TOE})`);
});
