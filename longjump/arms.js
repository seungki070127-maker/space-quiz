// 팔치기 최고점과 다리가 다 펴진 순간 비교 (화면·모델과 상관없는 순수 계산)
//
// 생각(사용자): 다리가 다 펴지는 속도를, 다리가 다 펴진 순간에 팔치기가 이미 최고점인지,
//              아니면 최고점까지 몇 도 더 올라가는지로 본다.
//
// 방법
//  1) 팔 각도: 상체(골반 가운데 19 → 목 18) 기준으로 위팔(어깨 → 팔꿈치)이 내려간 쪽에서 앞으로 돈 각도.
//     0° = 몸 옆으로 내려감, 90° = 앞으로 수평, 180° = 머리 위, 음수 = 몸 뒤쪽 (-150° ~ 210°). 앞 = 뛰는 방향.
//     보이는 팔(신뢰도 0.5 이상) 평균, 앞뒤 1프레임과 3프레임 중앙값.
//  2) 다리 펴짐 = (상체–허벅지 각도 + 무릎 각도) / 2. 뒤꿈치 이륙 0.4초 전 ~ 발끝 이륙 0.1초 뒤에서
//     최댓값의 3° 안에 처음 들어온 프레임 = "다리가 다 펴진 순간".
//  3) 팔치기 최고점 = 다리가 다 펴진 순간 0.4초 전 ~ 착지 사이에서 팔 각도가 가장 큰 프레임.
//  3-1) 엉덩이–무릎–발목 일자 = 같은 구간에서 무릎 각도(엉덩이–무릎–발목)가 최댓값의 3° 안에 처음 들어온 프레임.
//  3-2) 뛴 순간 = 발이 조금이라도 바닥에서 떨어진 순간(발끝 이륙). 다리가 조금 굽어 있어도 뛴 것으로 보고,
//       그때 무릎이 170° 미만이면 "발의 힘을 끝까지 못 줌"으로 표시 (사용자 요청 2026-12-08).
//  4) 결과: 다 펴진 순간 팔 각도, 최고점, 더 올라간 각도(최고점 − 그 순간)와 시간.
import { trunkThighAngle, findToeOff } from "./legs.js";

export const REL = 0.5;
export const EXT_TOL = 3;          // 다리 펴짐 최댓값에서 이만큼(°) 안이면 다 펴진 것
export const EXT_BEFORE = 0.4;     // 뒤꿈치 이륙 이만큼(초) 전부터 다리 펴짐을 봄
export const EXT_AFTER = 0.1;      // 발끝 이륙 이만큼(초) 뒤까지
export const PUSH_KNEE = 170;      // 발이 바닥에서 떨어질 때 무릎이 이 각도 미만이면 힘을 끝까지 못 준 것 (임시)
export const ARM_BEFORE = 0.4;     // 다리가 다 펴진 순간 이만큼(초) 전부터 팔 최고점을 봄

const good = (kp, j) => kp && kp[j] && kp[j][2] >= REL;
const deg = (r) => (r * 180) / Math.PI;
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// dir: 뛰는 방향의 x 부호 (+1 오른쪽, -1 왼쪽)
export function armAngle(kp, dir) {
  if (!good(kp, 18) || !good(kp, 19)) return null;
  const tx = kp[18][0] - kp[19][0], ty = kp[18][1] - kp[19][1], tl = Math.hypot(tx, ty);
  if (!tl) return null;
  const down = [-tx / tl, -ty / tl];
  let front = [-down[1], down[0]];                    // down에 수직인 두 방향 중
  if (front[0] * dir < 0) front = [-front[0], -front[1]]; // 뛰는 방향 쪽
  const a = [];
  for (const [s, e] of [[5, 7], [6, 8]]) {
    if (!good(kp, s) || !good(kp, e)) continue;
    const ax = kp[e][0] - kp[s][0], ay = kp[e][1] - kp[s][1];
    if (!ax && !ay) continue;
    let g = deg(Math.atan2(ax * front[0] + ay * front[1], ax * down[0] + ay * down[1]));
    if (g < -150) g += 360;                           // 머리 위를 넘어가도 이어지게 (몸 뒤로 높이 든 팔 -150°까지는 뒤쪽으로)
    a.push(g);
  }
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
}

export function kneeAngle(kp) {
  const a = [];
  for (const [h, k, an] of [[11, 13, 15], [12, 14, 16]]) {
    if (!good(kp, h) || !good(kp, k) || !good(kp, an)) continue;
    const u = [kp[h][0] - kp[k][0], kp[h][1] - kp[k][1]], v = [kp[an][0] - kp[k][0], kp[an][1] - kp[k][1]];
    const l = Math.hypot(...u) * Math.hypot(...v);
    if (l) a.push(deg(Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / l)))));
  }
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
}

export function legExtension(kp) {
  const h = trunkThighAngle(kp), k = kneeAngle(kp);
  return h === null || k === null ? null : (h + k) / 2;
}

export function analyzeArmSwing(frames, r) {
  const fail = (reason) => ({ ok: false, reason });
  if (!r || !r.ok) return fail("착지를 찾지 못해서 팔치기를 볼 수 없어요.");
  const toe = findToeOff(frames, r) || r.takeoff;
  const land = r.first.i;
  // 뛰는 방향: 이륙 전 5프레임과 착지 뒤 5프레임에서 보이는 관절 x 평균
  const meanX = (from, to) => {
    const xs = [];
    for (let i = Math.max(0, from); i <= Math.min(frames.length - 1, to); i++) {
      const kp = frames[i].kp;
      if (kp) for (const q of kp) if (q[2] >= REL) xs.push(q[0]);
    }
    return xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : null;
  };
  const x0 = meanX(r.takeoff.i - 5, r.takeoff.i), x1 = meanX(land, land + 5);
  const dir = x0 !== null && x1 !== null && x1 !== x0 ? Math.sign(x1 - x0) : null;
  if (dir === null) return fail("뛰는 방향을 알 수 없어요.");

  const raw = frames.map((f) => armAngle(f.kp, dir));
  const arm = raw.map((a, i) => { if (a === null) return null; const n = [raw[i - 1], a, raw[i + 1]].filter((v) => v !== null && v !== undefined); return median(n); });

  const tT = frames[r.takeoff.i].t, tToe = frames[toe.i].t;
  // 이륙 앞뒤 0.2초에 사람을 절반 넘게 놓쳤으면 판단하지 않음 (흐려서 다른 순간을 잡지 않게)
  const near = frames.filter((f) => Math.abs(f.t - tT) <= 0.2 + 1e-9);
  if (near.filter((f) => !f.kp).length > near.length / 2) return fail("이륙 순간 사람이 흐려서 잘 보이지 않아요.");
  const ext = [];
  for (let i = 0; i < frames.length; i++) {
    const t = frames[i].t;
    if (t < tT - EXT_BEFORE - 1e-9 || t > tToe + EXT_AFTER + 1e-9 || i >= land) continue;
    const e = legExtension(frames[i].kp);
    if (e !== null) ext.push({ i, e });
  }
  if (ext.length < 3) return fail("이륙 때 다리 관절이 잘 보이지 않아요.");
  const eMax = Math.max(...ext.map((x) => x.e));
  const full = ext.find((x) => x.e >= eMax - EXT_TOL);
  // 엉덩이–무릎–발목이 일자가 된 순간 = 무릎 각도가 같은 구간에서 최댓값의 3° 안에 처음 들어온 프레임
  const kn = ext.map((x) => ({ i: x.i, k: kneeAngle(frames[x.i].kp) })).filter((x) => x.k !== null);
  const kMax = Math.max(...kn.map((x) => x.k));
  const kf = kn.find((x) => x.k >= kMax - EXT_TOL);
  const kneeLine = { i: kf.i, t: frames[kf.i].t, knee: kf.k, kneeMax: kMax };
  // 발이 조금이라도 바닥에서 떨어진 순간(발끝 이륙)을 뛴 순간으로 봄. 그때 다리가 덜 펴졌으면 힘을 끝까지 못 준 것
  const kneeAtLeave = [toe.i, toe.i - 1, toe.i + 1].map((i) => frames[i] && kneeAngle(frames[i].kp)).find((k) => k !== null && k !== undefined) ?? null;
  const leave = { i: toe.i, t: frames[toe.i].t, knee: kneeAtLeave, fullPush: kneeAtLeave === null ? null : kneeAtLeave >= PUSH_KNEE };

  let peak = null;
  for (let i = 0; i <= land; i++) {
    if (frames[i].t < frames[full.i].t - ARM_BEFORE - 1e-9 || arm[i] === null) continue;
    if (!peak || arm[i] > peak.a) peak = { i, t: frames[i].t, a: arm[i] };
  }
  // 다리가 펴진 순간과 팔 최고점 사이에서 사람을 0.1초 넘게 놓쳤으면 판단하지 않음
  for (let i = Math.min(full.i, peak.i), gap = null; i <= Math.max(full.i, peak.i); i++) {
    if (frames[i].kp) { gap = null; continue; }
    if (gap === null) gap = frames[i].t;
    if (frames[i].t - gap >= 0.1 - 1e-9) return fail("다리가 펴진 순간과 팔치기 최고점 사이에 사람이 흐려서 잘 보이지 않아요.");
  }
  const armAtFull = arm[full.i] ?? arm[full.i - 1] ?? arm[full.i + 1];
  if (!peak || armAtFull === null || armAtFull === undefined) return fail("팔 관절이 잘 보이지 않아요.");
  const rise = peak.i > full.i ? peak.a - armAtFull : 0;
  return {
    ok: true, dir, full: { i: full.i, t: frames[full.i].t, ext: full.e, extMax: eMax }, kneeLine, leave,
    armAtFull, peak, rise, riseTime: peak.i > full.i ? peak.t - frames[full.i].t : 0,
    peakedBefore: peak.i <= full.i, series: arm,
  };
}

// ---------- 리듬 (2026-12-08 사용자 기준) ----------
// 팔치기 최고점(어깨–팔꿈치) 시각을 기준으로 다리(엉덩이–무릎–발목)가 일자가 된 시각이 얼마나 차이 나는지.
//  1) 가장 굽힘 = 뒤꿈치 이륙 0.8초 전 ~ 발이 떨어지기 직전 사이에서 무릎 각도가 가장 작은 프레임
//  2) 다리 일자 = 가장 굽힌 뒤 무릎이 처음 STRAIGHT_KNEE° 이상이 된 프레임 (발이 떨어지기 직전까지).
//     발이 떨어질 때까지 일자가 안 되면, 발이 떨어지기 직전 프레임을 일자로 보고 "다리 힘을 다 못 줌".
//  3) 팔치기 최고점 = 가장 굽힌 뒤 ~ 착지 사이에서 팔 각도가 가장 큰 프레임
//  4) 차이 = 다리 일자 시각 − 팔 최고점 시각. RHYTHM_TOL 안이면 "일치",
//     + 면 다리가 늦음 → "다리가 느려요", − 면 팔이 늦음 → "팔이 느려요". 몇 초 느린지 함께.
export const STRAIGHT_KNEE = 170;  // 이 각도 이상이면 엉덩이–무릎–발목이 일자 (임시)
export const BEND_BEFORE = 0.8;    // 뒤꿈치 이륙 이만큼(초) 전부터 가장 굽힌 순간을 찾음
export const RHYTHM_TOL = 0.035;   // 이 시간(초) 이하 차이는 일치 (30fps 영상의 1프레임 정도, 임시)

export function analyzeRhythm(frames, r, toe = r && r.ok ? findToeOff(frames, r) : null) {
  const fail = (reason) => ({ ok: false, reason });
  if (!r || !r.ok) return fail("착지를 찾지 못해서 리듬을 볼 수 없어요.");
  if (!toe) toe = r.takeoff;
  const land = r.first.i, last = toe.i - 1;   // 발이 떨어지기 직전 프레임
  if (last < 1) return fail("발이 떨어지기 전 프레임이 없어요.");
  const meanX = (from, to) => {
    const xs = [];
    for (let i = Math.max(0, from); i <= Math.min(frames.length - 1, to); i++) {
      const kp = frames[i].kp;
      if (kp) for (const q of kp) if (q[2] >= REL) xs.push(q[0]);
    }
    return xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : null;
  };
  const x0 = meanX(r.takeoff.i - 5, r.takeoff.i), x1 = meanX(land, land + 5);
  if (x0 === null || x1 === null || x0 === x1) return fail("뛰는 방향을 알 수 없어요.");
  const dir = Math.sign(x1 - x0);

  const tStart = frames[r.takeoff.i].t - BEND_BEFORE;
  const knees = [];
  for (let i = 0; i <= last; i++) if (frames[i].t >= tStart - 1e-9) { const k = kneeAngle(frames[i].kp); if (k !== null) knees.push({ i, k }); }
  if (knees.length < 3) return fail("발이 떨어지기 전 다리 관절이 잘 보이지 않아요.");
  const bend = knees.reduce((a, b) => (b.k < a.k ? b : a));
  const up = knees.find((x) => x.i > bend.i && x.k >= STRAIGHT_KNEE);
  const fullPush = !!up;
  const sIdx = up ? up.i : last;
  const sKnee = up ? up.k : kneeAngle(frames[last].kp);
  const straight = { i: sIdx, t: frames[sIdx].t, knee: sKnee, assumed: !up };

  const raw = frames.map((f) => armAngle(f.kp, dir));
  const arm = raw.map((a, i) => { if (a === null) return null; const n = [raw[i - 1], a, raw[i + 1]].filter((v) => v !== null && v !== undefined); return median(n); });
  let peak = null;
  for (let i = bend.i; i <= land; i++) if (arm[i] !== null && (!peak || arm[i] > peak.a)) peak = { i, t: frames[i].t, a: arm[i] };
  if (!peak) return fail("팔 관절이 잘 보이지 않아요.");
  for (let i = Math.min(straight.i, peak.i), gap = null; i <= Math.max(straight.i, peak.i); i++) {
    if (frames[i].kp) { gap = null; continue; }
    if (gap === null) gap = frames[i].t;
    if (frames[i].t - gap >= 0.1 - 1e-9) return fail("다리가 펴지는 순간과 팔치기 최고점 사이에 사람이 흐려서 잘 보이지 않아요.");
  }
  const diff = straight.t - peak.t;
  const verdict = Math.abs(diff) <= RHYTHM_TOL + 1e-9 ? "일치" : diff > 0 ? "다리가 느려요" : "팔이 느려요";
  return {
    ok: true, dir, bend: { i: bend.i, t: frames[bend.i].t, knee: bend.k }, straight, armPeak: peak,
    leave: { i: toe.i, t: frames[toe.i].t }, fullPush, diff, verdict, slowBy: verdict === "일치" ? 0 : Math.abs(diff), tol: RHYTHM_TOL,
  };
}
