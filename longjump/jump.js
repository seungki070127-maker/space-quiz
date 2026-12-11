// 점프 판단 (제멀 방식, 2026-12-11 사용자 기준) — 화면·모델과 상관없는 순수 계산
//
// 사용자 기준 (손글씨 사진):
//   엉덩이 높이 107% 이상 (서 있을 때 = 100%, 공중 최고점)  ※ 아직 미완성, 개선 가능
//   몸의 기울기 47° 이상이면 제멀식 점프는 아님
//   각도가 맞는데 엉덩이가 높으면 → 일치
//   각도가 맞는데 엉덩이가 낮으면 → 점프 못함
//   각도가 더 높은데 엉덩이가 높으면 → 수직적 점프
//   각도가 더 높은데 엉덩이가 낮으면 → 심각
//
// 계산 (옆에서 찍은 고정 카메라 영상)
//  - 엉덩이 = 양쪽 엉덩이(11, 12) 평균, 발 = 엄지발가락·뒤꿈치 4점 평균
//  - 발이 떨어진 순간: 발끝이 직전 6프레임 중앙값보다 발 길이의 30% 넘게 올라가고 다음 2프레임도 떠 있는 첫 프레임
//  - 서 있을 때: 가장 웅크린 순간 2초 전 ~ 0.3초 전 무릎 165° 이상 (없으면 160° 이상)
//  - 착지: 공중 최고점 뒤 발이 착지 바닥 높이 근처(발 길이 25% 안)까지 처음 내려온 프레임
//    (착지 바닥 = 0.1초 동안 발이 발 길이 30% 안에 머문 곳)
//  - 엉덩이 높이 = 바닥선(서 있을 때 발 → 착지 뒤 발)에서 엉덩이까지, 멀어지며 작아지는 것은 다리 길이 비율로 보정
//  - 몸 기울기 = 발이 뜬 직후 프레임에서 발끝 → 몸 전체 무게중심 선이 바닥선과 이루는 각도 (90° = 똑바로)
//  - 날아가는 각도(참고) = 공중 무게중심에 포물선을 맞춰 구한, 발이 떨어진 순간의 속도 방향
import { kneeAngle } from "./arms.js";

export const HIP_MIN = 107;   // 공중 최고점이 이 % 이상이면 엉덩이가 높음
export const LEAN_MAX = 47;   // 발이 뜬 직후 몸 기울기가 이 각도 이상이면 제멀식 점프 아님(각도가 더 높음)
export const VERDICT = {
  "ok-high": { label: "일치", text: "각도가 맞고 엉덩이도 높아요. 제멀식 점프를 했어요." },
  "ok-low": { label: "점프 못함", text: "각도는 맞는데 엉덩이가 충분히 뜨지 않았어요." },
  "steep-high": { label: "수직적 점프", text: "엉덩이는 높지만 몸이 너무 서 있어요. 위로 뛴 점프예요." },
  "steep-low": { label: "심각", text: "몸이 너무 서 있고 엉덩이도 뜨지 않았어요." },
};

const KPT = 0.3;
const med = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const ok = (kp, js) => js.every((j) => kp[j] && kp[j][2] >= KPT);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// 몸 부위 무게 비율(뎀스터 근사)로 무게중심. 한쪽이 안 보이면 반대쪽으로 대신
export function centerOfMass(kp) {
  const segs = [[17, 18, 0.5, 0.081], [18, 19, 0.5, 0.497], [5, 7, 0.436, 0.028], [6, 8, 0.436, 0.028], [7, 9, 0.682, 0.022], [8, 10, 0.682, 0.022],
    [11, 13, 0.433, 0.10], [12, 14, 0.433, 0.10], [13, 15, 0.433, 0.0465], [14, 16, 0.433, 0.0465], [24, 20, 0.5, 0.0145], [25, 21, 0.5, 0.0145]];
  const mirror = { 5: 6, 6: 5, 7: 8, 8: 7, 9: 10, 10: 9, 11: 12, 12: 11, 13: 14, 14: 13, 15: 16, 16: 15, 24: 25, 25: 24, 20: 21, 21: 20 };
  let sx = 0, sy = 0, sw = 0;
  for (let [a, b, u, w] of segs) {
    if (!ok(kp, [a, b])) { if (mirror[a] !== undefined && ok(kp, [mirror[a], mirror[b]])) { a = mirror[a]; b = mirror[b]; } else continue; }
    sx += (kp[a][0] + (kp[b][0] - kp[a][0]) * u) * w; sy += (kp[a][1] + (kp[b][1] - kp[a][1]) * u) * w; sw += w;
  }
  return sw > 0.8 ? [sx / sw, sy / sw] : null;
}

export function judge(peakH, lean) {
  const high = peakH >= HIP_MIN, steep = lean >= LEAN_MAX;
  const key = (steep ? "steep" : "ok") + "-" + (high ? "high" : "low");
  return { key, high, steep, ...VERDICT[key] };
}

export function analyzeJump(frames, opt = {}) {
  const fail = (reason) => ({ ok: false, reason });
  const warn = [];
  const V = [];
  frames.forEach((f, i) => {
    if (!f || !f.kp || !ok(f.kp, [11, 12])) return;
    const k = f.kp, hasFoot = ok(k, [20, 21, 24, 25]);
    V.push({
      i, t: f.t, kp: k, hasFoot,
      hip: [(k[11][0] + k[12][0]) / 2, (k[11][1] + k[12][1]) / 2],
      foot: hasFoot ? [(k[20][0] + k[21][0] + k[24][0] + k[25][0]) / 4, (k[20][1] + k[21][1] + k[24][1] + k[25][1]) / 4] : null,
      toeY: hasFoot ? (k[20][1] + k[21][1]) / 2 : null,
      fl: hasFoot ? Math.hypot((k[20][0] + k[21][0] - k[24][0] - k[25][0]) / 2, (k[20][1] + k[21][1] - k[24][1] - k[25][1]) / 2) : null,
      knee: kneeAngle(k),
      leg: ok(k, [13, 14, 15, 16]) ? (dist(k[11], k[13]) + dist(k[12], k[14]) + dist(k[13], k[15]) + dist(k[14], k[16])) / 2 : null,
    });
  });
  if (V.length < 10) return fail("사람을 찾은 프레임이 너무 적어요.");
  const VF = V.filter((r) => r.hasFoot);
  const FL = med(VF.filter((r) => r.knee !== null && r.knee >= 160).map((r) => r.fl)) || med(VF.map((r) => r.fl));
  if (!FL) return fail("발이 잘 보이지 않아요.");

  let leaveK = -1;
  for (let k = 6; k + 2 < VF.length; k++) {
    const base = med(VF.slice(k - 6, k).map((q) => q.toeY));
    if (base - VF[k].toeY > 0.3 * FL && VF[k + 1].toeY < VF[k].toeY + 0.1 * FL && VF[k + 2].toeY < VF[k].toeY + 0.1 * FL) { leaveK = k; break; }
  }
  if (leaveK < 0) return fail("발이 떨어지는 순간을 찾지 못했어요.");
  const leave = VF[leaveK];
  const pre = V.filter((r) => r.i < leave.i && r.t >= leave.t - 1 && r.knee !== null);
  if (!pre.length) return fail("발이 떨어지기 전 다리가 잘 보이지 않아요.");
  const bottomKnee = pre.reduce((a, b) => (b.knee < a.knee ? b : a));
  let stand = VF.filter((r) => r.t <= bottomKnee.t - 0.3 && r.t >= bottomKnee.t - 2 && r.knee !== null && r.knee >= 165);
  if (stand.length < 3) stand = VF.filter((r) => r.t <= bottomKnee.t - 0.2 && r.knee !== null && r.knee >= 160);
  if (stand.length < 2) return fail("뛰기 전에 서 있는 자세가 영상에 없어요.");

  const air = VF.filter((r) => r.i > leave.i && r.t <= leave.t + 1.2);
  const footTop = air.length ? air.reduce((a, b) => (b.foot[1] < a.foot[1] ? b : a)) : null;
  let landK = -1, after = null;
  if (footTop) for (let k = VF.indexOf(footTop) + 1; k < VF.length && VF[k].t <= leave.t + 1.5; k++) {
    const w = []; for (let j = k; j < VF.length && VF[j].t <= VF[k].t + 0.1 + 1e-9; j++) w.push(VF[j]);
    if (w.length < 3 || w.at(-1).i - w[0].i > w.length + 2) continue;
    const cx = med(w.map((r) => r.foot[0])), cy = med(w.map((r) => r.foot[1]));
    if (w.every((r) => Math.hypot(r.foot[0] - cx, r.foot[1] - cy) < 0.3 * FL)) { landK = k; break; }
  }
  if (opt.land !== undefined) {
    landK = VF.findIndex((r) => r.i >= opt.land);
    if (landK >= 0) { after = VF.filter((r) => r.i >= opt.land && r.t <= VF[landK].t + 0.2); warn.push(`착지를 ${opt.land}번 프레임으로 정했어요.`); }
  } else if (landK >= 0) after = VF.slice(landK, landK + 5);
  else {
    const gy = med(stand.map((r) => r.foot[1]));
    const k = footTop ? VF.findIndex((r) => r.i > footTop.i && r.foot[1] >= gy - 0.25 * FL) : -1;
    if (k >= 0) { landK = k; after = [VF[k]]; warn.push("착지 뒤가 거의 안 찍혀서 바닥을 수평으로 보고 계산했어요."); }
    else warn.push("착지가 영상에 없어요 (사람이 화면 밖으로 나감). 보이는 데까지만 계산했어요.");
  }
  const g0 = [med(stand.map((r) => r.foot[0])), med(stand.map((r) => r.foot[1]))];
  let g1 = after ? [med(after.map((r) => r.foot[0])), med(after.map((r) => r.foot[1]))] : [g0[0], g0[1]];
  if (opt.flat) { g1 = [g1[0], g0[1]]; warn.push("바닥을 수평으로 보고 계산했어요."); }
  const land = landK < 0 ? null : opt.land !== undefined ? VF[landK]
    : VF.slice(VF.indexOf(footTop) + 1, landK + 1).find((r) => r.foot[1] >= g1[1] - 0.25 * FL) || VF[landK];
  const dx = g1[0] - g0[0];
  const groundY = (x) => (Math.abs(dx) < 1 ? g0[1] : g0[1] + ((x - g0[0]) * (g1[1] - g0[1])) / dx);
  const s0 = med(stand.map((r) => r.leg).filter(Boolean));
  const s1 = land ? med(V.filter((r) => r.i >= land.i && r.i < land.i + 10).map((r) => r.leg).filter(Boolean)) : null;
  const ratio = s0 && s1 ? Math.max(0.8, Math.min(1.2, s1 / s0)) : 1;
  const scale = (x) => (Math.abs(dx) < 1 ? 1 : 1 + ((x - g0[0]) / dx) * (ratio - 1));
  const height = (r) => (groundY(r.hip[0]) - r.hip[1]) / scale(r.hip[0]);
  const H0 = med(stand.map(height));
  if (!(H0 > 0)) return fail("서 있을 때 엉덩이 높이를 잴 수 없어요.");
  const pct = (r) => (100 * height(r)) / H0;

  // 공중 최고점 (발 떨어짐 ~ 착지 전)
  const flight = V.filter((r) => r.i > leave.i && (!land || r.i < land.i) && r.t <= leave.t + 1.2);
  if (!flight.length) return fail("공중 구간이 보이지 않아요.");
  const peak = flight.reduce((a, b) => (pct(b) > pct(a) ? b : a));
  if (!land && peak === flight.at(-1)) warn.push("공중 최고점 전에 영상이 끝나서 실제로는 더 높았을 수 있어요.");

  // 바닥선 앞쪽 방향과 각도
  const d = Math.sign(dx) || Math.sign(V.at(-1).hip[0] - leave.hip[0]) || 1;
  let gx = Math.abs(dx) < 1 ? 1 : dx * d, gy = Math.abs(dx) < 1 ? 0 : (g1[1] - g0[1]) * d;
  const gl = Math.hypot(gx, gy); gx /= gl; gy /= gl;
  const angle = (vx, vy) => { const fx = vx * d; return (Math.atan2(-(vy * gx - fx * gy), fx * gx + vy * gy) * 180) / Math.PI; };
  const lean = (r) => {
    const k = r.kp, c = centerOfMass(k);
    // 발목에서 정강이 길이보다 먼 발끝 점은 잘못 찍힌 것
    const toes = [[20, 15, 13], [21, 16, 14]].filter(([j, a, n]) => ok(k, [j]) && (!ok(k, [a, n]) || dist(k[j], k[a]) < dist(k[n], k[a]))).map(([j]) => k[j]);
    if (!c || !toes.length) return null;
    const tx = toes.reduce((s, q) => s + q[0], 0) / toes.length, ty = toes.reduce((s, q) => s + q[1], 0) / toes.length;
    return angle(c[0] - tx, c[1] - ty);
  };
  const before = V.filter((r) => r.i < leave.i).at(-1);
  const leanBefore = before ? lean(before) : null, leanAfter = lean(leave);
  if (leanAfter === null) return fail("발이 뜬 순간 몸이 잘 보이지 않아요.");

  // 날아가는 각도 (참고): 공중 무게중심 x 직선, y 포물선
  const airEnd = opt.airEnd ?? (land ? land.i - 1 : flight.at(-1).i);
  const pts = V.filter((r) => r.i >= leave.i && r.i <= airEnd).map((r) => ({ t: r.t - leave.t, c: centerOfMass(r.kp) })).filter((p) => p.c).map((p) => ({ t: p.t, x: p.c[0], y: p.c[1] }));
  let launch = null;
  if (pts.length >= 4) {
    const n = pts.length, S = (f) => pts.reduce((a, p) => a + f(p), 0);
    const mt = S((p) => p.t) / n, mx = S((p) => p.x) / n;
    const vx = S((p) => (p.t - mt) * (p.x - mx)) / S((p) => (p.t - mt) ** 2);
    const A = [[n, S((p) => p.t), S((p) => p.t ** 2)], [S((p) => p.t), S((p) => p.t ** 2), S((p) => p.t ** 3)], [S((p) => p.t ** 2), S((p) => p.t ** 3), S((p) => p.t ** 4)]];
    const B = [S((p) => p.y), S((p) => p.t * p.y), S((p) => p.t ** 2 * p.y)];
    const det = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    const D = det(A);
    if (Math.abs(D) > 1e-12) launch = angle(vx, det(A.map((r, k) => [r[0], B[k], r[2]])) / D);
  }

  const peakH = pct(peak), leaveH = pct(leave);
  return {
    ok: true, warn, H0, ground: { g0, g1 },
    stand: { from: stand[0].i, to: stand.at(-1).i },
    leave: { i: leave.i, t: leave.t, h: leaveH },
    peak: { i: peak.i, t: peak.t, h: peakH },
    land: land ? { i: land.i, t: land.t, h: pct(land) } : null,
    rise: peakH - leaveH,
    leanBefore, leanAfter, launch,
    verdict: judge(peakH, leanAfter),
  };
}
