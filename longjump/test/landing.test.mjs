// 착지 계산 시험: 일부러 만든 점프 데이터 (30fps, 다리 길이 200px)
import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeLanding } from "../landing.js";

const FPS = 30, LEG = 200, GROUND = 600, START_X = 900;
const T_TAKEOFF = 1.0, FLIGHT = 0.5, T_LAND = T_TAKEOFF + FLIGHT, END = 2.5;
const DIST = 2 * LEG;            // 앞으로(화면 왼쪽으로) 2×다리 길이
const PEAK = 0.6 * LEG;

// 발 하나의 바닥 위치(뒤꿈치 기준)를 t에 대해 돌려줌. lift: 착지 높이 차이(먼 발은 화면에서 위)
function footAt(t, lift = 0, flight = FLIGHT) {
  if (t <= T_TAKEOFF) return [START_X, GROUND];
  if (t >= T_TAKEOFF + flight) return [START_X - DIST, GROUND - lift];
  const u = (t - T_TAKEOFF) / flight;
  return [START_X - DIST * u, GROUND - lift * u - 4 * PEAK * u * (1 - u)];
}
// 26개 관절 중 계산에 쓰는 점만 채움 (나머지는 신뢰도 0)
function makeFrame(t, { liftR = 0, delayR = 0, hideR = false } = {}) {
  const kp = Array.from({ length: 26 }, () => [0, 0, 0]);
  const put = (side, [hx, hy]) => {
    const [hip, ankle, toe, heel] = side === "L" ? [11, 15, 20, 24] : [12, 16, 21, 25];
    kp[heel] = [hx, hy, 0.8];
    kp[toe] = [hx - 50, hy, 0.8];
    kp[ankle] = [hx - 10, hy - 30, 0.8];
    kp[hip] = [hx - 10, hy - 30 - LEG, 0.8];
  };
  put("L", footAt(t));
  put("R", footAt(t, liftR, FLIGHT + delayR));
  if (hideR && t > T_TAKEOFF + 0.1) for (const j of [16, 21, 25]) kp[j][2] = 0;   // 오른발이 가려져 안 보임
  return { t, kp };
}
function makeJump(opts = {}, end = END, fps = FPS, noise = 0) {
  let seed = 12345;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const frames = [];
  for (let i = 0; i * (1 / fps) <= end + 1e-9; i++) {
    const f = makeFrame(i / fps, opts);
    if (noise) for (const p of f.kp) if (p[2] > 0) { p[0] += gauss() * noise * LEG; p[1] += gauss() * noise * LEG; }
    frames.push(f);
  }
  return frames;
}

test("lands on synthetic jump", () => {
  const r = analyzeLanding(makeJump());
  assert.equal(r.ok, true, r.reason);
  assert.ok(Math.abs(r.first.t - T_LAND) <= 1 / FPS, `착지 ${r.first.t}`);
  assert.ok(Math.abs(r.takeoff.t - T_TAKEOFF) <= 1 / FPS, `이륙 ${r.takeoff.t}`);
  for (const f of ["L", "R"]) assert.ok(Math.abs(r.feet[f].heel[0] - (START_X - DIST)) <= 0.05 * LEG);
});

test("wide stance: far foot lands higher on screen", () => {
  const r = analyzeLanding(makeJump({ liftR: 0.3 * LEG }));
  assert.equal(r.ok, true, r.reason);
  assert.ok(Math.abs(r.feet.L.t - T_LAND) <= 1 / FPS);
  assert.ok(Math.abs(r.feet.R.t - T_LAND) <= 1 / FPS);
  assert.ok(Math.abs(r.feet.R.heel[1] - (GROUND - 0.3 * LEG)) <= 0.05 * LEG);
});

test("low confidence frames are skipped", () => {
  const base = analyzeLanding(makeJump());
  const frames = makeJump();
  const mid = Math.round((T_TAKEOFF + FLIGHT / 2) * FPS);
  for (const i of [mid - 1, mid, mid + 1]) frames[i].kp = null;
  const r = analyzeLanding(frames);
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.first.i, base.first.i);
});

test("no landing in video", () => {
  const r = analyzeLanding(makeJump({}, T_TAKEOFF + FLIGHT * 0.8));
  assert.equal(r.ok, false);
  assert.equal(typeof r.reason, "string");
});

// 관절 위치가 프레임마다 조금씩 흔들려도(σ = 다리 길이의 비율), 높은 fps에서도 착지를 찾아야 해요
for (const [fps, noise] of [[30, 0.02], [60, 0.02], [120, 0.02], [240, 0.01], [240, 0.02]]) {
  test(`noisy keypoints at ${fps}fps, noise ${noise * 100}% of leg`, () => {
    const r = analyzeLanding(makeJump({}, END, fps, noise));
    assert.equal(r.ok, true, r.reason);
    assert.ok(Math.abs(r.first.t - T_LAND) <= 0.05, `착지 ${r.first.t} (참값 ${T_LAND})`);
  });
}

// 한쪽 발만 닿아도 그 순간이 착지예요
test("first foot down counts as landing", () => {
  const r = analyzeLanding(makeJump({ delayR: 0.2 }));
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.first.foot, "L");
  assert.ok(Math.abs(r.first.t - T_LAND) <= 1 / FPS, `착지 ${r.first.t}`);
  assert.ok(Math.abs(r.feet.R.t - (T_LAND + 0.2)) <= 1 / FPS, `오른발 ${r.feet.R.t}`);
});

test("landing found when only one foot is visible", () => {
  const r = analyzeLanding(makeJump({ hideR: true }));
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.first.foot, "L");
  assert.equal(r.feet.R, undefined);
  assert.ok(Math.abs(r.first.t - T_LAND) <= 1 / FPS);
});
