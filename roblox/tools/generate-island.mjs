// 무인도 모델을 만듭니다: node tools/generate-island.mjs
// 결과: assets/Island.model.json (Rojo로 Island.rbxm 빌드). 단위는 스터드, 물 높이는 y = 0.
import { writeFileSync } from "node:fs";

export const RUN_SPEED = 16; // 로블록스 기본 달리기 속도(스터드/초)
export const LENGTH = RUN_SPEED * 10; // 끝에서 끝까지 10초
const SEGMENTS = 32;

let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + (b - a) * random();

// ---- 벡터 ----
const sub = (a, b) => a.map((v, i) => v - b[i]);
const add = (a, b) => a.map((v, i) => v + b[i]);
const mul = (a, k) => a.map((v) => v * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a) => Math.hypot(...a);
const unit = (a) => mul(a, 1 / length(a));

// ---- 파츠 ----
export const parts = [];
// right·up·back은 파츠의 X·Y·Z축입니다.
function part(group, shape, size, position, axes, color, extra = {}) {
  parts.push({ group, shape, size, position, axes, color, ...extra });
}
const UPRIGHT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

// 삼각형 하나를 쐐기 파츠 두 개로 만듭니다. 두께는 앞면(보이는 면) 반대쪽으로 들어갑니다.
function triangle(group, p, q, r, facing, thickness, color, extra) {
  let [a, b, c] = [p, q, r];
  const sides = [[length(sub(b, c)), a, b, c], [length(sub(a, c)), b, a, c], [length(sub(a, b)), c, a, b]].sort((m, n) => n[0] - m[0]);
  [, a, b, c] = sides[0]; // a는 가장 긴 변의 맞은편 꼭짓점
  const back = unit(sub(c, b));
  const foot = add(b, mul(back, dot(sub(a, b), back)));
  const height = length(sub(a, foot));
  if (height < 0.02) return;
  const up = unit(sub(a, foot));
  let normal = cross(up, back);
  if (dot(normal, facing) < 0) normal = mul(normal, -1);
  const inward = mul(normal, -thickness / 2);
  for (const [corner, direction] of [[b, back], [c, mul(back, -1)]]) {
    const run = length(sub(foot, corner));
    if (run < 0.02) continue;
    part(group, "Wedge", [thickness, height, run], add(mul(add(a, corner), 0.5), inward), [cross(up, direction), up, direction], color, extra);
  }
}

// ---- 땅 ----
const SAND = [240, 214, 150], WET = [214, 184, 122], GRASS = [122, 184, 82], GRASS2 = [96, 160, 70], BOTTOM = [205, 190, 140];
// 방향마다 해안선까지의 거리. 동서 끝에서 끝까지가 정확히 LENGTH입니다.
const wobble = (t) => 1 + 0.07 * Math.sin(3 * t + 0.6) + 0.05 * Math.sin(5 * t + 2) + 0.03 * Math.sin(7 * t);
const rawShore = (t) => wobble(t) / Math.hypot(Math.cos(t) / 80, Math.sin(t) / 60);
const fit = [rawShore(0), rawShore(Math.PI)];
export const shore = (t) => {
  const k = (1 + Math.cos(t)) / 2;
  return rawShore(t) * ((LENGTH / 2 / fit[0]) * k + (LENGTH / 2 / fit[1]) * (1 - k));
};
const RINGS = [[0, 9], [0.17, 8.4], [0.34, 6.6], [0.5, 4.8], [0.64, 3.4], [0.76, 2.3], [0.88, 1.1], [1, 0], [1.16, -3], [1.36, -8]];
const point = (ring, s) => {
  s %= SEGMENTS; // 한 바퀴 돌아 처음과 정확히 이어지게
  const [r, y] = RINGS[ring], t = s / SEGMENTS * Math.PI * 2;
  const bump = ring > 0 && ring < 6 ? 0.55 * Math.sin(s * 2.4 + ring * 1.9) : 0;
  const inner = ring > 0 && ring < 7 ? 1 + 0.035 * Math.sin(s * 3.1 + ring * 2.3) : 1;
  return [Math.cos(t) * shore(t) * r * inner, y + bump, Math.sin(t) * shore(t) * r * inner];
};
const shade = (color, k) => color.map((v) => Math.round(Math.max(0, Math.min(255, v * k))));
const ringColor = (ring) => (ring < 3 ? GRASS2 : ring < 4 ? GRASS : ring < 6 ? SAND : ring < 7 ? WET : BOTTOM);
export const ground = [];
for (let ring = 0; ring < RINGS.length - 1; ring++)
  for (let s = 0; s < SEGMENTS; s++) {
    const a = point(ring, s), b = point(ring, s + 1), c = point(ring + 1, s), d = point(ring + 1, s + 1);
    for (const t of ring === 0 ? [[a, c, d]] : (s + ring) % 2 ? [[a, b, c], [b, c, d]] : [[a, b, d], [a, c, d]]) {
      ground.push(t);
      triangle("Ground", ...t, [0, 1, 0], 1.5, shade(ringColor(ring), between(0.96, 1.04)));
    }
  }
// 해안 물거품
for (let s = 0; s < SEGMENTS; s++) {
  const at = (n, k) => { const t = (n % SEGMENTS) / SEGMENTS * Math.PI * 2; return [Math.cos(t) * shore(t) * k, 0.12, Math.sin(t) * shore(t) * k]; };
  const w = (n) => 1.035 + 0.012 * Math.sin((n % SEGMENTS) * 1.9);
  for (const t of [[at(s, 0.992), at(s + 1, 0.992), at(s, w(s))], [at(s + 1, 0.992), at(s, w(s)), at(s + 1, w(s + 1))]])
    triangle("Foam", ...t, [0, 1, 0], 0.1, [255, 255, 255], { transparency: 0.25, collide: false });
}
part("Water", "Block", [512, 0.2, 512], [0, -0.1, 0], UPRIGHT, [40, 165, 200], { transparency: 0.35, collide: false });
part("Seabed", "Block", [512, 2, 512], [0, -9, 0], UPRIGHT, [70, 150, 165]);

// (x, z)에서 땅의 높이
export function heightAt(x, z) {
  for (const [a, b, c] of ground) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) return u * a[1] + v * b[1] + (1 - u - v) * c[1];
  }
  return -8;
}

// ---- 야자나무 ----
export const PALMS = [[-52, 8, 21, 2.9], [-38, -24, 25, 4.0], [-14, 12, 28, 1.9], [6, -22, 24, 5.2], [30, 16, 26, 0.7], [47, -14, 22, 5.9], [12, 40, 20, 1.3]];
function palm(index, x, z, tall, lean) {
  const group = `PalmTree${index}`, dir = [Math.cos(lean), 0, Math.sin(lean)], base = [x, heightAt(x, z) - 0.8, z], bend = tall * 0.3, N = 8;
  const spine = (k) => add(base, add(mul(dir, bend * k * k), [0, tall * k, 0]));
  for (let i = 0; i < N; i++) {
    const p = spine(i / N), q = spine((i + 1) / N), axis = unit(sub(q, p)), side = unit(cross(axis, [dir[2], 0, -dir[0]])), w = 2.5 - 1.1 * (i / N);
    part(group, "Cylinder", [length(sub(q, p)) + 0.35, w, w], mul(add(p, q), 0.5), [axis, side, cross(axis, side)], i % 2 ? [150, 108, 68] : [168, 124, 80]);
  }
  const top = spine(1), LEAVES = 8;
  for (let i = 0; i < 3; i++) { const t = lean + i * 2.1; part(group, "Ball", [1.5, 1.5, 1.5], add(top, [Math.cos(t) * 1.2, -0.9, Math.sin(t) * 1.2]), UPRIGHT, [105, 70, 42]); }
  for (let i = 0; i < LEAVES; i++) {
    const t = (i / LEAVES) * Math.PI * 2 + between(-0.15, 0.15), out = [Math.cos(t), 0, Math.sin(t)], side = [-out[2], 0, out[0]], long = tall * between(0.44, 0.52), drop = between(0.8, 1.15);
    const color = shade(i % 2 ? [74, 150, 62] : [92, 172, 70], between(0.95, 1.06));
    const rib = (k) => add(top, add(mul(out, long * k), [0, 2.2 * Math.sin(k * 2.2) - long * 0.62 * drop * k ** 2.2, 0]));
    const edge = (k, s) => { const w = 2.3 * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88)) ** 0.7; return add(rib(k), add(mul(side, s * w), [0, -w * 0.45, 0])); };
    const cuts = [0, 0.33, 0.68, 1];
    for (let j = 0; j < 3; j++) for (const s of [1, -1]) {
      const a = rib(cuts[j]), b = rib(cuts[j + 1]), c = edge(cuts[j], s), d = edge(cuts[j + 1], s), leaf = { collide: false };
      triangle(group, a, b, c, [0, 1, 0], 0.18, color, leaf);
      if (j < 2) triangle(group, b, c, d, [0, 1, 0], 0.18, color, leaf);
    }
  }
}
PALMS.forEach(([x, z, tall, lean], i) => palm(i + 1, x, z, tall, lean));

// ---- 바위 · 덤불 · 떠밀려 온 나무 ----
function rock(x, z, size) {
  const t = between(0, 6.28), k = between(-0.2, 0.2), axes = [[Math.cos(t), k, Math.sin(t)], null, null];
  axes[0] = unit(axes[0]); axes[2] = unit(cross(axes[0], [0, 1, 0])); axes[1] = cross(axes[2], axes[0]);
  part("Rocks", "Block", [size * 1.3, size * 0.9, size], [x, heightAt(x, z) + size * 0.2, z], axes, shade([140, 142, 146], between(0.88, 1.08)));
}
for (const [x, z, s] of [[-64, -10, 5], [-60, -15, 3.4], [-67, -4.5, 2.6], [22, -38, 5.5], [28, -36, 3.2], [58, 14, 4], [62, 10, 2.4], [-22, 42, 3.4]]) rock(x, z, s);
for (const [x, z, s] of [[-26, 2, 5], [-22, 5.5, 3.8], [18, 0, 5.4], [22, 4, 4], [-6, -26, 4.4], [36, -4, 4], [-6, 28, 4.6]])
  part("Bushes", "Ball", [s, s, s], [x, heightAt(x, z) + s * 0.22, z], UPRIGHT, shade([70, 140, 60], between(0.92, 1.12)), { collide: false });
{ const a = [36, heightAt(36, 33) + 0.8, 33], b = [48, heightAt(48, 28) + 1, 28], axis = unit(sub(b, a)), side = unit(cross(axis, [0, 0, 1]));
  part("Driftwood", "Cylinder", [length(sub(b, a)), 1.7, 1.7], mul(add(a, b), 0.5), [axis, side, cross(axis, side)], [176, 150, 118]); }

// ---- Rojo 모델로 저장 ----
const round = (v) => Math.round(v * 1e4) / 1e4;
const groups = new Map();
for (const p of parts) {
  const [x, y, z] = p.axes, properties = {
    Anchored: true, CanCollide: p.collide !== false, Size: p.size.map((v) => round(Math.max(0.05, v))),
    CFrame: [...p.position, x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]].map(round),
    Color: p.color.map((v) => round(v / 255)), Material: "SmoothPlastic", Transparency: p.transparency ?? 0, TopSurface: "Smooth", BottomSurface: "Smooth",
  };
  if (p.shape !== "Wedge") properties.Shape = p.shape;
  if (!groups.has(p.group)) groups.set(p.group, []);
  groups.get(p.group).push({ name: p.group.replace(/\d+$/, ""), className: p.shape === "Wedge" ? "WedgePart" : "Part", properties });
}
writeFileSync(new URL("../assets/Island.model.json", import.meta.url),
  JSON.stringify({ className: "Model", children: [...groups].map(([name, children]) => (children.length === 1 ? children[0] : { name, className: "Model", children })) }) + "\n");
const slope = Math.max(...ground.filter((t) => t.some((p) => p[1] > 0.01)).map(([a, b, c]) => { const n = unit(cross(sub(b, a), sub(c, a))); return Math.acos(Math.abs(n[1])) * 180 / Math.PI; }));
console.log(`가장 가파른 땅 ${slope.toFixed(0)}도`);
console.log(`파츠 ${parts.length}개, 길이 ${round(shore(0) + shore(Math.PI))} 스터드`);
