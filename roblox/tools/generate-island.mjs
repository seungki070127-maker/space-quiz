// 무인도의 소품(야자나무·제트스키)을 만듭니다: node tools/generate-island.mjs  (lune 필요)
// 땅과 바다는 island/IslandShape.luau가 만듭니다. 단위는 스터드, 물 높이는 y = 0.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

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

const shade = (color, k) => color.map((v) => Math.round(Math.max(0, Math.min(255, v * k))));
// 두 점을 잇는 둥근 막대
function rod(group, a, b, width, color, extra) {
  const axis = unit(sub(b, a)), side = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  part(group, "Cylinder", [length(sub(b, a)), width, width], mul(add(a, b), 0.5), [axis, side, cross(axis, side)], color, extra);
}

// ---- 야자나무 ---- [x, z, 높이, 기우는 방향]
export const PALMS = [[-33, -44, 17, 3.6], [21, -30, 20, 5.0], [15, 37, 23, 1.2]];
const heights = execFileSync("lune", ["run", "tools/dump-island", ...PALMS.flatMap(([x, z]) => [String(x), String(z)])], { cwd: new URL("..", import.meta.url), encoding: "utf8" }).trim().split(" ").map(Number);
function palm(index, x, z, tall, lean, ground) {
  const group = `PalmTree${index}`, dir = [Math.cos(lean), 0, Math.sin(lean)], base = [x, ground - 1.5, z], bend = tall * 0.2, N = 6;
  const spine = (k) => add(base, add(mul(dir, bend * k * k), [0, tall * k, 0]));
  for (let i = 0; i < N; i++) {
    const p = spine(i / N), q = spine((i + 1) / N);
    rod(group, p, add(q, mul(unit(sub(q, p)), 0.3)), 2 - 0.9 * (i / N), i % 2 ? [92, 74, 62] : [104, 84, 70]);
  }
  const top = spine(1), LEAVES = 9;
  for (let i = 0; i < LEAVES; i++) {
    const t = (i / LEAVES) * Math.PI * 2 + between(-0.15, 0.15), out = [Math.cos(t), 0, Math.sin(t)], side = [-out[2], 0, out[0]], long = tall * between(0.46, 0.55), drop = between(0.8, 1.2);
    const color = shade(i % 2 ? [28, 122, 62] : [40, 146, 72], between(0.94, 1.06));
    const rib = (k) => add(top, add(mul(out, long * k), [0, 2 * Math.sin(k * 2.2) - long * 0.6 * drop * k ** 2.2, 0]));
    const edge = (k, s) => { const w = 2.1 * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88)) ** 0.7; return add(rib(k), add(mul(side, s * w), [0, -w * 0.45, 0])); };
    const cuts = [0, 0.33, 0.68, 1], leaf = { collide: false };
    for (let j = 0; j < 3; j++) for (const s of [1, -1]) {
      const a = rib(cuts[j]), b = rib(cuts[j + 1]), c = edge(cuts[j], s), d = edge(cuts[j + 1], s);
      triangle(group, a, b, c, [0, 1, 0], 0.18, color, leaf);
      if (j < 2) triangle(group, b, c, d, [0, 1, 0], 0.18, color, leaf);
    }
  }
}
PALMS.forEach(([x, z, tall, lean], i) => palm(i + 1, x, z, tall, lean, heights[i]));

// 물체 안의 좌표(앞, 위, 옆)를 세상 좌표로 옮깁니다.
function frame(origin, yaw, pitch, roll) {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const f = [cy * cp, sp, sy * cp], s0 = [-sy, 0, cy], u0 = cross(s0, f), up = u0[1] < 0 ? mul(u0, -1) : u0;
  const u = add(mul(up, cr), mul(s0, sr)), s = add(mul(s0, cr), mul(up, -sr));
  return (a, b, c) => add(origin, add(mul(f, a), add(mul(u, b), mul(s, c))));
}

// ---- 제트스키 ----
{ const at = frame([72.5, 0.3, -19], -0.05, 0.04, 0), f = unit(sub(at(1, 0, 0), at(0, 0, 0))), u = unit(sub(at(0, 1, 0), at(0, 0, 0))), axes = [f, u, cross(f, u)], LIME = [150, 220, 60], DARK = [34, 38, 48];
  part("JetSki", "Block", [5, 1, 2.6], at(-0.8, 0, 0), axes, LIME); triangle("JetSki", at(1.7, 0.5, 1.3), at(1.7, 0.5, -1.3), at(4.6, 0.7, 0), u, 1, LIME);
  part("JetSki", "Block", [3, 0.8, 1.1], at(-1.4, 0.9, 0), axes, DARK); part("JetSki", "Block", [1.6, 1.1, 1.8], at(1, 0.95, 0), axes, [60, 150, 210]); part("JetSki", "Block", [0.3, 0.3, 2.8], at(0.5, 1.8, 0), axes, DARK); }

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
console.log(`소품 파츠 ${parts.length}개`);
