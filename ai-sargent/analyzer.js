// AI 서전트 분석기 : 체공 시간 계산 (화면·모델과 상관없는 순수 계산 코드)
// 나중에 AI 서전트 본 앱에 그대로 옮겨 넣을 수 있게 이 파일 하나에만 계산을 모아 둡니다.
//
// 입력 frames: 프레임마다 { t, hipY, legLen, lowL, lowR }
//   t      : 영상 시각(초)
//   hipY   : 양쪽 엉덩이 관절(23, 24) 평균 y  (화면 위 0 → 아래 1), 없으면 null
//   legLen : 엉덩이~발목 길이(화면 비율), 몸 크기에 맞춰 기준값을 정할 때 씀, 없으면 null
//   lowL   : 왼발 점(29 뒤꿈치, 31 앞꿈치) 중 가장 아래 점의 y, 없으면 null
//   lowR   : 오른발 점(30, 32) 중 가장 아래 점의 y, 없으면 null
//
// 방법
//  1) 발마다 "가장 오래 머문 높이"를 바닥선(y=0)으로 잡습니다.
//  2) 두 발이 확실히 떠 있는 구간 중 가장 높이 뜬 구간을 점프로 봅니다.
//  3) 이륙 = 마지막 발이 바닥선을 떠나는 순간.
//  4) 착지 = 발이 내려오다가 더 이상 내려가지 않게 된 경계점 (바닥선에 닿았는지는 보지 않음).
//     떨어지는 구간은 곡선, 멈춘 구간은 직선으로 맞춰 두 선이 만나는 시각을 프레임 사이까지 계산합니다.
//     멈춘 뒤 0.2초 안에 다시 떨어지면(공중에서 잠깐 멈춤) 착지로 보지 않습니다.
//     엉덩이 높이가 이륙 때 높이로 돌아오는 시각(대칭 예측)보다 한참 앞서는 멈춤도 받지 않습니다.
//  5) 멈추는 순간을 못 찾으면(발이 잘 안 보임) 엉덩이 대칭 예측 시각을 씁니다. 어떤 방법을 썼는지 결과에 남깁니다.

export const G = 9.81;
export const heightCm = (flight) => (G * flight * flight / 8) * 100;

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// ---------- 흔들림 줄이기 (영상 전체를 다 본 뒤에 하는 방식) ----------
// 1) 3프레임 중앙값: 한 프레임만 튀는 값(관절을 잘못 짚은 순간)을 없앰
// 2) One Euro 필터를 앞→뒤, 뒤→앞으로 한 번씩 돌려 평균: 가만히 있을 때는 강하게 다듬고,
//    빠르게 움직일 때(점프)는 약하게 다듬음. 양쪽 방향을 평균해서 늦게 따라오는 문제(지연)가 없음
export const SMOOTH = { minCutoff: 1.0, beta: 30, dCutoff: 1.0 };
const lowpass = (cutoff, dt) => { const r = 2 * Math.PI * cutoff * dt; return r / (r + 1); };
function oneEuroPass(v, t, order, o) {
  const out = v.slice();
  let x = null, dx = 0, pt = null;
  for (const k of order) {
    if (x === null) { x = v[k]; pt = t[k]; out[k] = x; continue; }
    const dt = Math.max(Math.abs(t[k] - pt), 1e-4); pt = t[k];
    dx += lowpass(o.dCutoff, dt) * ((v[k] - x) / dt - dx);
    x += lowpass(o.minCutoff + o.beta * Math.abs(dx), dt) * (v[k] - x);
    out[k] = x;
  }
  return out;
}
// vals: 숫자 또는 null 배열, times: 같은 길이의 시각. null 은 그대로 두고, 끊긴 구간은 따로 다듬음
export function smoothSeries(vals, times, o = SMOOTH) {
  const out = vals.slice();
  let k = 0;
  while (k < vals.length) {
    if (vals[k] === null || vals[k] === undefined) { k++; continue; }
    let e = k; while (e + 1 < vals.length && vals[e + 1] !== null && vals[e + 1] !== undefined) e++;
    const idx = []; for (let i = k; i <= e; i++) idx.push(i);
    const v = idx.map((i) => vals[i]), t = idx.map((i) => times[i]);
    const m = v.map((x, i) => (i === 0 || i === v.length - 1 ? x : median([v[i - 1], x, v[i + 1]])));
    if (o.median) { idx.forEach((i, j) => { out[i] = m[j]; }); k = e + 1; continue; }   // 중앙값만 (낮은 fps용)
    const fwd = oneEuroPass(m, t, m.map((_, i) => i), o);
    const bwd = oneEuroPass(m, t, m.map((_, i) => m.length - 1 - i), o);
    idx.forEach((i, j) => { out[i] = (fwd[j] + bwd[j]) / 2; });
    k = e + 1;
  }
  return out;
}
// 분석용 프레임 값(엉덩이, 다리 길이, 왼발·오른발 가장 아래 점)을 다듬은 새 배열
export function smoothFrames(frames, o = SMOOTH) {
  const t = frames.map((f) => f.t), out = frames.map((f) => ({ ...f }));
  for (const key of ["hipY", "legLen", "lowL", "lowR"]) {
    const s = smoothSeries(frames.map((f) => (f[key] === undefined ? null : f[key])), t, o);
    out.forEach((f, i) => { f[key] = s[i]; });
  }
  return out;
}
// 화면에 그릴 관절 33개(x, y)를 다듬은 새 배열. poses[k]가 null(사람 없음)이면 그대로 null
export function smoothPoses(poses, times, o = SMOOTH) {
  const out = poses.map((p) => (p ? p.map((q) => ({ ...q })) : null));
  const n = (poses.find(Boolean) || []).length;
  for (let j = 0; j < n; j++) for (const c of ["x", "y"]) {
    const s = smoothSeries(poses.map((p) => (p && p[j] ? p[j][c] : null)), times, o);
    out.forEach((p, k) => { if (p && p[j]) p[j][c] = s[k]; });
  }
  return out;
}

// 값이 가장 많이 몰린 높이(= 가장 오래 머문 높이)와 그 주변의 흔들림
export function findGround(vals, bin = 0.004) {
  const sorted = [...vals].sort((a, b) => a - b);
  let best = { n: 0, lo: sorted[0], hi: sorted[0] };
  for (let i = 0, j = 0; i < sorted.length; i++) {
    while (sorted[j] < sorted[i] - bin * 2) j++;
    if (i - j + 1 > best.n) best = { n: i - j + 1, lo: sorted[j], hi: sorted[i] };
  }
  const near = sorted.filter((v) => v >= best.lo && v <= best.hi);
  const ground = near.reduce((s, v) => s + v, 0) / near.length;
  const noise = Math.sqrt(near.reduce((s, v) => s + (v - ground) ** 2, 0) / near.length);
  return { ground, noise };
}

export function analyzeJump(frames) {
  const n = frames.length;
  const t = frames.map((f) => f.t);
  const legLen = median(frames.map((f) => f.legLen).filter((v) => v > 0)) || 0.25;

  // 발마다 바닥선과 "바닥선보다 얼마나 위인지"(+가 위) 줄
  const feet = [];
  for (const key of ["lowL", "lowR"]) {
    const vals = frames.map((f) => f[key]).filter((v) => v !== null && v !== undefined);
    if (vals.length < 10) continue;
    const { ground, noise } = findGround(vals);
    feet.push({
      key, ground, noise,
      S: frames.map((f) => (f[key] === null || f[key] === undefined ? null : ground - f[key])),
      touch: Math.max(noise * 3, legLen * 0.035),  // 이 안이면 바닥에 닿은 것
      flat: Math.max(noise * 2, 0.003)             // 이 안이면 바닥에 완전히 붙어 있음
    });
  }
  if (!feet.length) return { error: "발이 보이는 프레임이 너무 적어요. 발 전체가 나오게 옆에서 찍어 주세요", legLen };

  // 가장 낮은 발의 높이 (두 발 중 바닥에 더 가까운 쪽) → 이 값이 크면 두 발 모두 떠 있음
  const H = t.map((_, k) => {
    const v = feet.map((f) => f.S[k]).filter((x) => x !== null);
    return v.length ? Math.min(...v) : null;
  });
  const noiseAll = Math.max(...feet.map((f) => f.noise));
  const AIR = Math.max(legLen * 0.12, noiseAll * 6);    // 확실히 떠 있다고 볼 높이

  // 확실히 뜬 구간 찾기 (발이 안 보이는 프레임은 2개까지 이어서 봄)
  let best = null;
  for (let i = 0; i < n; i++) {
    if (H[i] === null || H[i] <= AIR) continue;
    let j = i, peak = H[i], gap = 0, last = i;
    while (j + 1 < n) {
      const v = H[j + 1];
      if (v === null) { if (++gap > 2) break; j++; continue; }
      if (v <= AIR) break;
      gap = 0; j++; last = j; peak = Math.max(peak, v);
    }
    if (last > i && (!best || peak > best.peak)) best = { s: i, e: last, peak };
    i = j;
  }
  if (!best) return { error: "점프를 찾지 못했어요. 발이 잘 보이게 옆에서 찍었는지 확인해 주세요", legLen, feet, H };

  // 가장 높은 순간: 엉덩이가 가장 위(y가 가장 작음), 엉덩이가 없으면 발이 가장 높은 프레임
  let peakAt = best.s;
  const hasHip = frames.slice(best.s, best.e + 1).some((f) => f.hipY !== null);
  for (let k = best.s; k <= best.e; k++) {
    if (hasHip) { if (frames[k].hipY !== null && (frames[peakAt].hipY === null || frames[k].hipY < frames[peakAt].hipY)) peakAt = k; }
    else if (H[k] !== null && H[k] > H[peakAt]) peakAt = k;
  }

  const SPAN = 0.03;   // 속도를 잴 때 쓰는 시간 폭 (고속 촬영에서 흔들림에 덜 휘둘리게)
  const prevValid = (S, k, stop = -1) => { let q = k - 1; while (q > stop && S[q] === null) q--; return q > stop ? q : -1; };
  const nextValid = (S, k, stop = n) => { let q = k + 1; while (q < stop && S[q] === null) q++; return q < stop ? q : -1; };

  // ---------- 이륙: 발마다 바닥선을 떠난 시각, 그중 늦은 쪽(마지막 발) ----------
  const leaves = [];
  for (const f of feet) {
    const S = f.S;
    let a = -1;                                   // 이 발이 떠 있는 첫 프레임
    for (let k = best.s; k >= 0 && t[k] >= t[best.s] - 0.4; k--) {
      if (S[k] === null) continue;
      if (S[k] <= f.touch) break;
      a = k;
    }
    if (a < 0) continue;
    // 확실히 바닥에 있던 마지막 프레임 (발이 들리기 시작한 프레임은 건너뜀)
    let g = prevValid(S, a);
    while (g >= 0 && S[g] > f.flat) { const q = prevValid(S, g); if (q < 0) break; g = q; }
    if (g < 0) continue;
    // 떠난 직후(약 0.03초)의 올라가는 속도로 거꾸로 그어 높이 0이었던 시각을 찾음 (g와 a 사이로 제한)
    let a2 = nextValid(S, a);
    while (a2 > 0 && t[a2] - t[a] < SPAN) { const q = nextValid(S, a2); if (q < 0 || S[q] <= S[a2]) break; a2 = q; }
    let t0;
    if (a2 > 0 && S[a2] > S[a] && S[a] > 0) {
      const v = (S[a2] - S[a]) / (t[a2] - t[a]);
      t0 = t[a] - S[a] / v;
    } else {
      const u = (0 - S[g]) / (S[a] - S[g]);
      t0 = t[g] + Math.min(1, Math.max(0, u)) * (t[a] - t[g]);
    }
    leaves.push(Math.min(t[a], Math.max(t[g], t0)));
  }
  if (!leaves.length) return { error: "발이 떠나는 순간을 찾지 못했어요. 뛰기 전 서 있는 모습부터 찍어 주세요", legLen, feet, H };
  const takeoff = Math.max(...leaves);

  // ---------- 엉덩이 대칭 예측: 엉덩이가 이륙 때 높이로 다시 내려오는 시각 ----------
  const hipAt = (time) => {
    let k = 0; while (k + 1 < n && t[k + 1] <= time) k++;
    const a = frames[k].hipY, b = k + 1 < n ? frames[k + 1].hipY : null;
    if (a === null) return b;
    if (b === null) return a;
    return a + ((time - t[k]) / (t[k + 1] - t[k])) * (b - a);
  };
  let predicted = null;
  const hipTake = hasHip ? hipAt(takeoff) : null;
  if (hipTake !== null) {
    let p = peakAt;
    for (let k = peakAt + 1; k < n; k++) {
      const y = frames[k].hipY;
      if (y === null) continue;
      if (y >= hipTake) {
        const yp = frames[p].hipY;
        predicted = yp === null || y === yp ? t[k] : t[p] + ((hipTake - yp) / (y - yp)) * (t[k] - t[p]);
        break;
      }
      p = k;
    }
  }
  if (predicted === null) predicted = t[peakAt] + (t[peakAt] - takeoff);
  const half = Math.max(predicted - takeoff, 0.05) / 2;
  const earliest = Math.max(t[peakAt], predicted - half * 0.6);   // 이보다 이른 "착지"는 공중으로 봄

  // ---------- 착지: 발이 내려오다가 더 이상 내려가지 않게 된 경계점 ----------
  // 바닥선(y = 0)에 닿았는지는 보지 않습니다. 발이 떨어지다가 갑자기 멈추거나 다시 올라가는 순간이 착지입니다.
  // 정밀하게: 경계 앞(떨어지는 구간)은 곡선(2차식), 경계 뒤(멈춘 구간)는 직선으로 맞추고
  // 두 선이 만나는 시각을 프레임 사이까지 계산합니다.
  const dtF = median(t.slice(1).map((x, i) => x - t[i])) || 1 / 30;
  const W_PRE = Math.max(0.12, 3.5 * dtF);       // 떨어지는 구간으로 맞출 길이
  const W_POST = Math.max(0.07, 2.5 * dtF);      // 멈춘 구간으로 맞출 길이
  const HOLD = 0.2;                              // 멈춘 뒤 이만큼은 더 내려가지 않아야 진짜 착지
  const V_MIN = legLen * 0.4;                    // 이보다 빨리 내려오고 있어야 "떨어지는 중"

  // 최소제곱 다항식 맞추기 (deg 1 또는 2), 시각은 t0 기준
  function fit(ids, S, deg, t0) {
    const m = deg + 1, A = Array.from({ length: m }, () => new Array(m + 1).fill(0));
    for (const i of ids) {
      const x = t[i] - t0, pw = [1, x, x * x];
      for (let r = 0; r < m; r++) { for (let c = 0; c < m; c++) A[r][c] += pw[r] * pw[c]; A[r][m] += pw[r] * S[i]; }
    }
    for (let c = 0; c < m; c++) {                // 가우스 소거
      let piv = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      [A[c], A[piv]] = [A[piv], A[c]];
      if (Math.abs(A[c][c]) < 1e-12) return null;
      for (let r = 0; r < m; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k]; }
    }
    const co = A.map((row, r) => row[m] / row[r]);
    while (co.length < 3) co.push(0);
    const at = (tt) => { const x = tt - t0; return co[0] + co[1] * x + co[2] * x * x; };
    const slope = (tt) => co[1] + 2 * co[2] * (tt - t0);
    let sse = 0; for (const i of ids) sse += (S[i] - at(t[i])) ** 2;
    return { co, at, slope, sse, t0 };
  }

  function stopOf(f) {
    const S = f.S, tol = Math.max(f.noise * 4, legLen * 0.03);
    const valid = []; for (let k = peakAt; k < n; k++) if (S[k] !== null) valid.push(k);
    let cluster = [];
    for (let v = 1; v + 1 < valid.length; v++) {
      const i = valid[v], j = valid[v + 1];       // 경계는 i(아직 떨어지는 중)와 j(멈춤) 사이
      if (t[j] < earliest) continue;
      const pre = valid.filter((k) => k <= i && t[k] >= t[i] - W_PRE);
      const post = valid.filter((k) => k >= j && t[k] <= t[j] + W_POST);
      let ok = pre.length >= 3 && post.length >= 2;
      let A = null, B = null;
      if (ok) {
        A = fit(pre, S, pre.length >= 4 ? 2 : 1, t[i]);
        B = fit(post, S, 1, t[j]);
        ok = !!A && !!B;
        // 긴 구간으로는 떨어지는 중이 아니라고 나오면, 마지막 두 프레임만으로 다시 봄
        // (공중에서 머물다가 짧게 툭 떨어지며 닿는 경우)
        if (ok && A.slope(t[i]) >= -V_MIN) {
          const p2 = valid.filter((k) => k <= i).slice(-2);
          const A2 = p2.length === 2 ? fit(p2, S, 1, t[i]) : null;
          if (A2 && A2.slope(t[i]) < -V_MIN) A = A2;
        }
      }
      if (ok) {
        const vPre = A.slope(t[i]), vPost = B.slope(t[j]);
        // 떨어지던 중이었고, 경계 뒤에는 속도가 70% 넘게 줄었거나 올라감
        ok = vPre < -V_MIN && vPost > vPre * 0.3;
        // 멈춘 뒤 HOLD초 동안 더 내려가지 않음 (공중에서 잠깐 멈췄다 다시 떨어지면 착지가 아님)
        if (ok) for (const k of valid) {
          if (t[k] <= t[j]) continue;
          if (t[k] > t[j] + HOLD) break;
          if (S[k] < B.at(t[j]) - tol) { ok = false; break; }
        }
      }
      if (ok) cluster.push({ i, j, A, B, err: (A.sse + B.sse) / (pre.length + post.length) });
      else if (cluster.length) break;            // 처음 나온 경계 후보 묶음만 봄
    }
    if (!cluster.length) return null;
    const c = cluster.reduce((x, y) => (y.err < x.err ? y : x));
    // 두 선이 만나는 시각: A(t) = B(t)  →  2차 방정식 풀기 (기준 시각 t[i])
    const base = t[c.i], sh = t[c.j] - base;
    const qa = c.A.co[2], qb = c.A.co[1] - c.B.co[1], qc = c.A.co[0] - (c.B.co[0] - c.B.co[1] * sh);
    let roots = [];
    if (Math.abs(qa) < 1e-12) { if (Math.abs(qb) > 1e-12) roots = [-qc / qb]; }
    else { const d = qb * qb - 4 * qa * qc; if (d >= 0) roots = [(-qb - Math.sqrt(d)) / (2 * qa), (-qb + Math.sqrt(d)) / (2 * qa)]; }
    const lo = t[c.i] - dtF, hi = t[c.j] + dtF, mid = (t[c.i] + t[c.j]) / 2;
    const cand = roots.map((r) => base + r).filter((x) => x >= lo && x <= hi);
    const tc = cand.length ? cand.reduce((x, y) => (Math.abs(y - mid) < Math.abs(x - mid) ? y : x)) : mid;
    return Math.min(hi, Math.max(lo, tc));
  }

  const stops = feet.map(stopOf).filter((v) => v !== null);
  let landing, method;
  if (stops.length) { landing = Math.min(...stops); method = "stop"; }   // 먼저 멈춘 발 = 먼저 닿은 발
  else { landing = predicted; method = "symmetry"; }

  const flight = landing - takeoff;
  if (!(flight > 0.1 && flight < 1.5)) {
    return { error: "체공 시간이 이상해요(" + flight.toFixed(3) + "초). 영상 프레임 수가 맞는지 확인해 주세요", legLen, feet, H };
  }
  return {
    takeoff, landing, flight, cm: heightCm(flight), method, predicted,
    peakT: t[peakAt], legLen, air: AIR, feet, H
  };
}

// 예시 그래프용 가짜 점프 데이터 (30fps, 체공 약 0.5초). 화면 첫 상태에 "예시"로만 씀
export function sampleFrames(fps = 30) {
  const frames = [], g = 0.72, leg = 0.26, tk = 1.0, fl = 0.5;
  const v0 = (9.81 * fl) / 2, scale = 0.0035 * 100;          // m → 화면 비율 (대략)
  for (let k = 0; k < 2.2 * fps; k++) {
    const t = k / fps;
    let lift = 0, hip = 0.48;
    if (t < tk - 0.35) hip = 0.48;
    else if (t < tk) hip = 0.48 + 0.06 * Math.sin(((t - (tk - 0.35)) / 0.35) * Math.PI);   // 웅크렸다 펴기
    if (t >= tk && t <= tk + fl) { const s = t - tk; lift = (v0 * s - 4.905 * s * s) * scale; hip = 0.48 - lift; }
    else if (t > tk + fl && t < tk + fl + 0.3) hip = 0.48 + 0.07 * Math.sin(((t - tk - fl) / 0.3) * Math.PI);
    const wob = (i) => Math.sin(k * 1.7 + i) * 0.0015;
    frames.push({ t, hipY: hip, legLen: leg, lowL: g - lift + wob(1), lowR: g - 0.01 - lift + wob(2) });
  }
  return frames;
}

// 분석에 넣기 전 다듬기: 튀는 값만 없앱니다(3프레임 중앙값). 강하게 다듬으면 "떨어지다 멈추는" 꺾이는 점이
// 둥글어져 착지 시각이 흐려지므로 쓰지 않습니다 (가짜 점프 테스트로 정함). 화면의 관절은 따로 강하게 다듬습니다.
export function smoothForAnalysis(frames, fps) {
  return smoothFrames(frames, { median: true });
}
