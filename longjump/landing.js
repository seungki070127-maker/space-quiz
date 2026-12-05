// 제자리멀리뛰기 착지 계산 (화면·모델과 상관없는 순수 계산)
//
// 입력 frames: [{ t, kp }]
//   t  : 프레임 시각(초)
//   kp : RTMPose Halpe26 관절 26개 [[x, y, score], ...] (픽셀), 사람을 못 찾았으면 null
//
// 방법
//  1) 다리 길이(엉덩이~발목)와 발마다 바닥 위치를 영상 앞부분(30%)에서 잡아요.
//  2) 발이 바닥 위치에서 다리 길이의 15% 넘게 떨어지면 "뜸". 두 발이 모두 뜬 첫 프레임 바로 앞이 이륙이에요.
//  3) 이륙 뒤 발이 앞으로 다리 길이의 50% 넘게 나간 다음, 0.1초 동안 발이 거의 한자리에 모여 있으면
//     (앞뒤 반쪽 위치 차이가 다리 길이의 3% 미만이고, 80% 이상의 프레임이 가운데 위치에서 6% 안)
//     그 구간의 첫 프레임을 그 발의 착지로 봐요. 프레임 사이 속도가 아니라 구간 전체로 봐서,
//     높은 fps에서 관절이 조금씩 흔들려도 멈춤을 놓치지 않아요.
//     바닥 높이를 미리 정하지 않아서, 두 발이 화면에서 다른 높이에 닿아도 발마다 맞게 잡혀요.
//  4) 한쪽 발만 닿아도 착지예요: 먼저 닿은 발이 "착지"(first). 두 발 다 찾으면 늦게 닿은 발이 "두 발 착지"(both).

export const KPT_MIN = 0.3;      // 이 신뢰도 이상인 관절만 씀
export const BASE_PART = 0.3;    // 다리 길이·바닥 위치를 잡는 영상 앞부분 비율
export const LIFT = 0.15;        // 뜸: 바닥 위치에서 다리 길이의 이 비율 넘게 떨어짐
export const ADVANCE = 0.5;      // 착지 전에 앞으로 나가야 하는 거리 (다리 길이 비율)
export const STILL_TIME = 0.1;   // 멈춤을 보는 구간 길이(초)
export const STILL_DRIFT = 0.03; // 구간 앞 반쪽과 뒤 반쪽 가운데 위치 차이 한도 (다리 길이 비율)
export const STILL_SPREAD = 0.06;// 가운데 위치에서 이 거리 안 (다리 길이 비율)
export const STILL_SHARE = 0.8;  // ...에 있어야 하는 프레임 비율

const SIDES = {
  L: { hip: 11, ankle: 15, toe: 20, heel: 24 },
  R: { hip: 12, ankle: 16, toe: 21, heel: 25 },
};

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const ok = (kp, j) => kp && kp[j] && kp[j][2] >= KPT_MIN;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// 발 위치 = 보이는 뒤꿈치·엄지발가락·발목의 평균. 뒤꿈치 위치는 따로 (안 보이면 발 위치)
function footPoint(kp, s) {
  const pts = [s.heel, s.toe, s.ankle].filter((j) => ok(kp, j)).map((j) => kp[j]);
  if (!pts.length) return null;
  const p = [pts.reduce((v, q) => v + q[0], 0) / pts.length, pts.reduce((v, q) => v + q[1], 0) / pts.length];
  return { p, heel: ok(kp, s.heel) ? [kp[s.heel][0], kp[s.heel][1]] : p };
}

// 앞뒤 프레임과 함께 3프레임 중앙값으로 흔들림 줄이기 (빈 프레임은 건너뜀)
function smooth(track) {
  return track.map((f, i) => {
    if (!f) return null;
    const near = [track[i - 1], f, track[i + 1]].filter(Boolean);
    return { ...f, p: [median(near.map((q) => q.p[0])), median(near.map((q) => q.p[1]))] };
  });
}

const center = (pts) => [median(pts.map((p) => p[0])), median(pts.map((p) => p[1]))];
// i부터 STILL_TIME 동안 발이 한자리에 모여 있는지. 영상이 그 시간만큼 남지 않았으면 멈춤으로 보지 않아요.
function stillAt(tr, frames, i, leg) {
  const end = frames[i].t + STILL_TIME - 1e-6;
  if (frames[frames.length - 1].t < end) return false;
  const pts = [];
  for (let j = i; j < frames.length && frames[j].t <= end + STILL_TIME * 0.5; j++) {
    if (frames[j].t > end && pts.length >= 2) break;
    if (tr[j]) pts.push(tr[j].p);
  }
  if (pts.length < 3) return false;
  const h = pts.length >> 1;
  if (dist(center(pts.slice(0, h)), center(pts.slice(pts.length - h))) >= STILL_DRIFT * leg) return false;
  const c = center(pts);
  return pts.filter((p) => dist(p, c) < STILL_SPREAD * leg).length >= STILL_SHARE * pts.length;
}

export function analyzeLanding(frames) {
  const n = frames.length;
  const fail = (reason, extra = {}) => ({ ok: false, reason, feet: {}, ...extra });
  if (n < 5) return fail("프레임이 너무 적어요.");

  // 사람이 처음 나온 프레임부터 앞부분 30%
  const first = frames.findIndex((f) => f.kp);
  if (first < 0) return fail("영상에서 사람을 찾지 못했어요.");
  const baseEnd = first + Math.max(3, Math.round((n - first) * BASE_PART));

  const legs = [];
  for (let i = first; i < baseEnd && i < n; i++) {
    const kp = frames[i].kp;
    for (const s of Object.values(SIDES)) if (ok(kp, s.hip) && ok(kp, s.ankle)) legs.push(dist(kp[s.hip], kp[s.ankle]));
  }
  const leg = median(legs);
  if (!leg) return fail("서 있는 자세에서 다리(엉덩이·발목)가 보이지 않아요.");

  const tracks = {}, ground = {};
  for (const [name, s] of Object.entries(SIDES)) {
    tracks[name] = smooth(frames.map((f) => (f.kp ? footPoint(f.kp, s) : null)));
    const base = tracks[name].slice(first, baseEnd).filter(Boolean);
    if (!base.length) return fail("서 있는 자세에서 발이 보이지 않아요.", { leg });
    ground[name] = [median(base.map((q) => q.p[0])), median(base.map((q) => q.p[1]))];
  }

  // 이륙: 두 발이 모두 뜬 상태가 2프레임 이어지는 첫 프레임의 바로 앞 프레임
  const off = (name, i) => tracks[name][i] && dist(tracks[name][i].p, ground[name]) > LIFT * leg;
  const bothOff = (i) => off("L", i) && off("R", i);
  let liftI = -1;
  for (let i = first + 1; i < n - 1; i++) {
    if (!bothOff(i)) continue;
    let j = i + 1;
    while (j < n && !frames[j].kp) j++;
    if (j < n && bothOff(j)) { liftI = i; break; }
  }
  if (liftI < 0) return fail("두 발이 바닥을 떠나는 순간(이륙)을 찾지 못했어요.", { leg });
  let toI = liftI - 1;
  while (toI > first && !frames[toI].kp) toI--;
  const takeoff = { i: toI, t: frames[toI].t };

  // 발마다 착지
  const feet = {};
  for (const name of Object.keys(SIDES)) {
    const tr = tracks[name];
    let advanced = false;
    for (let i = liftI; i < n && !feet[name]; i++) {
      if (!tr[i]) continue;
      if (!advanced) { advanced = Math.abs(tr[i].p[0] - ground[name][0]) > ADVANCE * leg; if (!advanced) continue; }
      if (stillAt(tr, frames, i, leg)) feet[name] = { i, t: frames[i].t, heel: tr[i].heel };
    }
  }
  if (!feet.L && !feet.R) return fail("발이 바닥에 멈춘 순간(착지)을 찾지 못했어요. 착지 뒤까지 찍혔는지, 카메라가 고정됐는지 확인해 주세요.", { leg, takeoff, feet });
  // 한쪽 발만 닿아도 착지: 먼저 닿은 발
  const [foot, f] = Object.entries(feet).reduce((a, b) => (b[1].i < a[1].i ? b : a));
  const both = feet.L && feet.R ? (feet.L.i >= feet.R.i ? feet.L : feet.R) : null;
  return { ok: true, leg, takeoff, feet, first: { i: f.i, t: f.t, foot }, both: both ? { i: both.i, t: both.t } : null };
}
