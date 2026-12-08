// 도약 뒤 다리 각도 유지 판단 (화면·모델과 상관없는 순수 계산)
//
// 생각: 끝까지 하체 힘을 주고 밀었다면, 다리는 뒤로 움직이는 힘을 가진 채 바닥을 떠나서 바로 당겨 올 수 없어요.
//       그래서 발끝이 떨어진 뒤 허벅지가 상체와 일직선을 얼마나 오래 유지하는지를 봐요. 무릎 아래(정강이)는 접혀도 돼요.
//
// 방법
//  1) 발끝 이륙: 뒤꿈치 이륙(landing.js) 조금 앞부터 보면서, 발끝(엄지발가락, 안 보이면 새끼발가락)이 바닥에 있다고
//     마지막으로 확인된 프레임의 다음 프레임. 바닥 위치는 그 직전 0.25초 동안의 발끝 위치 (발을 옮겨도 맞게).
//     흐려서 발끝이 안 보이는 프레임이 있어도 이륙이 늦게 잡히지 않아요. 3프레임 연속 떠 있어야 뜬 것으로 봐요.
//  2) 각도: 상체(골반 가운데 → 목) 선과 허벅지(엉덩이 → 무릎) 선 사이 각도. 180° = 일직선.
//     몸 기준이라 공중에서 몸 전체가 도는 것은 각도를 바꾸지 않고, 스스로 다리를 당긴 것만 잡혀요.
//  3) 이륙 각도 = 발끝 이륙 프레임과 앞뒤 1프레임 중 가장 큰 각도.
//  4) 당기기 시작 = 각도가 (이륙 각도 − 15°) 아래로 내려간 뒤 착지까지 다시 올라오지 않는 첫 프레임.
//     잠깐 접혔다가 다시 펴지면 유지로 봐요.
//  5) 유지 시간 = 당기기 시작 − 발끝 이륙. 착지까지 안 당기면 체공 시간 전체.

export const REL = 0.5;            // 각도 계산에 쓰는 관절 신뢰도 하한
export const TOE_MIN = 0.3;        // 발끝 위치에 쓰는 신뢰도 하한
export const TOE_MOVE = 0.06;      // 발끝이 바닥 위치보다 이만큼(다리 길이 비율) 넘게 위로 올라가면 뜸
export const TOE_BASE_TIME = 0.25; // 발끝 바닥 위치를 잡는 시간(초)
export const TOE_LOOKBACK = 0.15;  // 뒤꿈치 이륙보다 이만큼(초) 앞부터 발끝을 봄
export const HOLD_TOL = 15;        // 유지로 보는 각도 여유(°)
export const MIN_HOLD = 0.13;      // 임시 기준: 이 시간(초) 이상 유지하면 통과

const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function toePoint(kp, side) {
  if (!kp) return null;
  for (const j of side === "L" ? [20, 22] : [21, 23]) if (kp[j] && kp[j][2] >= TOE_MIN) return kp[j];
  return null;
}

export function findToeOff(frames, r) {
  if (!r || !r.takeoff || !r.first) return null;
  const leg = r.leg, T = r.takeoff.i, tT = frames[T].t;
  let start = T;
  while (start > 0 && tT - frames[start - 1].t <= TOE_LOOKBACK + 1e-9) start--;
  const t0 = frames[start].t, ground = {};
  for (const s of ["L", "R"]) {
    const pts = [];
    for (let i = start; i >= 0 && t0 - frames[i].t <= TOE_BASE_TIME + 1e-9; i--) { const q = toePoint(frames[i].kp, s); if (q) pts.push(q); }
    ground[s] = pts.length ? [median(pts.map((q) => q[0])), median(pts.map((q) => q[1]))] : null;
  }
  if (!ground.L && !ground.R) return null;
  const state = (i, s) => {
    const q = toePoint(frames[i].kp, s);
    if (!q || !ground[s]) return null;
    // 위로 뜬 높이만 봄: 바닥에서 발을 굴리며 옆으로 밀리거나 관절이 옆으로 흔들린 것은 뜬 것이 아님
    return ground[s][1] - q[1] > TOE_MOVE * leg ? "off" : "on";
  };
  // 보이는 발끝이 모두 떠 있으면 뜬 것 (한쪽 발끝이 가려진 경우도 다룸)
  const airborne = (i) => { const a = state(i, "L"), b = state(i, "R"); return (a || b) && a !== "on" && b !== "on"; };
  let lastOn = start;
  for (let i = start; i < r.first.i - 1; i++) {
    if (state(i, "L") === "on" || state(i, "R") === "on") lastOn = i;
    // 3프레임 연속 떠 있어야 뜬 것 (발끝 점이 1~2프레임 튀는 것은 무시)
    if (airborne(i) && airborne(i + 1) && (i + 2 >= r.first.i - 1 || airborne(i + 2))) {
      const to = Math.min(lastOn + 1, r.first.i - 1);
      return { i: to, t: frames[to].t };
    }
  }
  return null;
}

export function trunkThighAngle(kp) {
  if (!kp || !kp[18] || !kp[19] || kp[18][2] < REL || kp[19][2] < REL) return null;
  const tx = kp[18][0] - kp[19][0], ty = kp[18][1] - kp[19][1], tl = Math.hypot(tx, ty);
  if (!tl) return null;
  const a = [];
  for (const [h, k] of [[11, 13], [12, 14]]) {
    if (kp[h][2] < REL || kp[k][2] < REL) continue;
    const dx = kp[k][0] - kp[h][0], dy = kp[k][1] - kp[h][1], dl = Math.hypot(dx, dy);
    if (dl) a.push((Math.acos(Math.max(-1, Math.min(1, (tx * dx + ty * dy) / (tl * dl)))) * 180) / Math.PI);
  }
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
}

export function analyzeLegHold(frames, r, minHold = MIN_HOLD) {
  const fail = (reason) => ({ ok: false, reason });
  if (!r || !r.ok) return fail("착지를 찾지 못해서 다리 각도를 볼 수 없어요.");
  const toeOff = findToeOff(frames, r);
  if (!toeOff) return fail("발끝이 바닥에서 떨어지는 순간을 찾지 못했어요.");
  const land = r.first.i, flight = r.first.t - toeOff.t;
  const near = [toeOff.i - 1, toeOff.i, toeOff.i + 1].map((i) => trunkThighAngle(frames[i] && frames[i].kp)).filter((a) => a !== null);
  if (!near.length) return fail("발끝이 떨어질 때 상체·허벅지 관절이 잘 보이지 않아요.");
  const angle0 = Math.max(...near), limit = angle0 - HOLD_TOL;
  const series = [];
  for (let i = toeOff.i; i <= land; i++) series.push({ i, t: frames[i].t, a: trunkThighAngle(frames[i].kp) });
  let pull = null;
  for (let k = series.length - 2; k >= 1; k--) {   // 착지 프레임 바로 앞에서부터 거꾸로
    const a = series[k].a;
    if (a === null) continue;
    if (a >= limit) break;
    pull = series[k].i;
  }
  const end = pull === null ? land : pull;
  const skipped = series.filter((s) => s.i > toeOff.i && s.i < end && s.a === null).length;
  const seen = series.filter((s) => s.i > toeOff.i && s.i < end).length;
  const hold = (pull === null ? r.first.t : frames[pull].t) - toeOff.t;
  const dip = Math.min(...series.filter((s) => s.i <= end && s.a !== null).map((s) => s.a));
  if (seen >= 3 && skipped > seen / 2) return { ok: false, reason: "공중 구간의 관절이 흐려서 판단할 수 없어요.", toeOff, angle0, series };
  return {
    ok: true, toeOff, angle0, limit, pull: pull === null ? null : { i: pull, t: frames[pull].t },
    hold, flight, holdPct: flight > 0 ? hold / flight : null, dip, skipped, minHold, pass: hold >= minHold, series,
  };
}
