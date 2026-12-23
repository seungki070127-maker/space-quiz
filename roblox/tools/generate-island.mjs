// 무인도의 소품(야자나무·난파선·부두·제트스키)을 만듭니다: node tools/generate-island.mjs  (lune 필요)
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

// ---- 난파선 ---- 가운데가 부러져 두 동강 난 배
const HULL = [84, 80, 84], TRIM = [62, 58, 62], DECK = [104, 94, 88], SAIL = [186, 180, 168], ROPE = [48, 46, 50];
// 배 안의 좌표(앞, 위, 옆)를 세상 좌표로 옮깁니다.
function frame(origin, yaw, pitch, roll) {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const f = [cy * cp, sp, sy * cp], s0 = [-sy, 0, cy], u0 = cross(s0, f), up = u0[1] < 0 ? mul(u0, -1) : u0;
  const u = add(mul(up, cr), mul(s0, sr)), s = add(mul(s0, cr), mul(up, -sr));
  return (a, b, c) => add(origin, add(mul(f, a), add(mul(u, b), mul(s, c))));
}
// stations: [앞뒤 위치, 반폭, 바닥 높이, 뱃전 높이]
function hull(at, stations, open) {
  const ring = ([a, w, keel, rail]) => [[0, 0], [0.62, 0.12], [0.93, 0.5], [1, 1]].map(([k, h]) => [a, keel + (rail - keel) * h, w * k]);
  for (let i = 0; i + 1 < stations.length; i++) for (const s of [1, -1]) {
    const p = ring(stations[i]), q = ring(stations[i + 1]);
    for (let j = 0; j < 3; j++) {
      const [a, b, c, d] = [p[j], p[j + 1], q[j], q[j + 1]].map(([x, y, z]) => at(x, y, z * s));
      const outward = sub(at(0, -0.4, s), at(0, 0, 0)), color = shade(j === 2 ? HULL : TRIM, between(0.92, 1.08));
      triangle("Shipwreck", a, b, d, outward, 0.6, color); triangle("Shipwreck", a, d, c, outward, 0.6, color);
    }
    rod("Shipwreck", at(p[3][0], p[3][1], p[3][2] * s), at(q[3][0], q[3][1], q[3][2] * s), 0.9, TRIM);
    const deck = (r) => [at(r[0], r[3] - 1.6, 0), at(r[0], r[3] - 1.6, r[1] * 0.97 * s)], [e, f] = deck(stations[i]), [g, h] = deck(stations[i + 1]);
    if (i !== open) { triangle("Shipwreck", e, f, h, at(0, 1, 0).map((v, n) => v - at(0, 0, 0)[n]), 0.4, DECK); triangle("Shipwreck", e, h, g, at(0, 1, 0).map((v, n) => v - at(0, 0, 0)[n]), 0.4, DECK); }
  }
}
const bow = frame([-38, -1, -70], Math.PI + 0.42, 0.16, 0.22);
hull(bow, [[-2, 5.2, -4, 5], [4, 5, -4, 5.2], [10, 3.6, -3, 6], [15, 1.4, 0, 7.2], [17, 0.2, 3, 7.8]]);
const spritEnd = bow(33, 14, 0); rod("Shipwreck", bow(12, 6.6, 0), spritEnd, 0.8, TRIM);
const stern = frame([-13, -2.5, -68], 0.5, 0.2, -0.32);
hull(stern, [[0, 5.2, -4, 5], [6, 5.4, -4, 5.4], [12, 5, -3.4, 7], [17, 4, -2, 9]]);
{ const t = [stern(17, -2, 0), stern(17, 9, 4), stern(17, 9, -4)]; triangle("Shipwreck", ...t, sub(stern(1, 0, 0), stern(0, 0, 0)), 0.6, TRIM); }
const mast = frame([-26, -9, -68], 0.42, 0, 0), M = (h, c = 0, a = 0) => mast(a - h * 0.16, h, c);
rod("Shipwreck", M(0), M(37), 1.5, TRIM); rod("Shipwreck", M(35.5), M(37.5), 3.6, TRIM); rod("Shipwreck", M(37), M(41), 0.5, TRIM);
triangle("Shipwreck", M(41), M(39), add(M(40), [-3.5, 0.3, 0]), [0, 0, 1], 0.12, ROPE, { collide: false });
{ // 돛: 돛대 옆으로 기울어 매달린 네모 천
  const yardA = M(31, 0, 0.8), yardB = add(yardA, [17, 1, 3]), low = add(M(13, 0, 0.8), [2, 0, 5]), lowB = add(low, [18, 0.5, 4]);
  rod("Shipwreck", add(yardA, [-1.5, 0, -0.3]), add(yardB, [1, 0, 0.2]), 0.7, TRIM); rod("Shipwreck", add(low, [-1.5, 0, 0]), add(lowB, [1, 0, 0]), 0.6, TRIM);
  const grid = (u, v) => { const a = add(mul(yardA, 1 - u), mul(yardB, u)), b = add(mul(low, 1 - u), mul(lowB, u)); return add(add(mul(a, 1 - v), mul(b, v)), mul([0, 0.3, 1], 2.4 * Math.sin(Math.PI * v) * (0.6 + 0.4 * Math.sin(Math.PI * u)))); };
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
    const [a, b, c, d] = [grid(i / 3, j / 4), grid((i + 1) / 3, j / 4), grid(i / 3, (j + 1) / 4), grid((i + 1) / 3, (j + 1) / 4)], cloth = { collide: false };
    triangle("Shipwreck", a, b, d, [0, 0, 1], 0.15, SAIL, cloth); triangle("Shipwreck", a, d, c, [0, 0, 1], 0.15, SAIL, cloth);
  }
  for (const [a, b] of [[M(37), spritEnd], [M(37), bow(8, 5, 4)], [M(37), bow(8, 5, -4)], [M(37), yardB], [yardB, stern(12, 7, 0)], [M(37), stern(15, 8, 0)]]) rod("Shipwreck", a, b, 0.28, ROPE, { collide: false });
}

// ---- 부두 ----
{ const start = [43, 5, -11], end = [72, 3.6, -33], along = unit(sub([end[0], 0, end[2]], [start[0], 0, start[2]])), side = [-along[2], 0, along[0]], total = Math.hypot(end[0] - start[0], end[2] - start[2]), COUNT = 19;
  const at = (k, s, y = 0) => add(add(start, mul(sub(end, start), k)), add(mul(side, s), [0, y, 0]));
  const ahead = unit(sub(end, start)), up = cross(side, ahead)[1] < 0 ? mul(cross(side, ahead), -1) : cross(side, ahead);
  for (let i = 0; i < COUNT; i++) part("Dock", "Block", [total / COUNT - 0.18, 0.5, 9 + between(-0.5, 0.5)], at((i + 0.5) / COUNT, between(-0.2, 0.2)), [ahead, up, cross(ahead, up)], shade([96, 92, 100], between(0.88, 1.1)));
  for (const s of [-3.4, 3.4]) part("Dock", "Block", [total, 0.7, 0.7], at(0.5, s, -0.6), [ahead, up, cross(ahead, up)], [78, 66, 62]);
  for (const k of [0.3, 0.62, 0.96]) { for (const s of [-4.4, 4.4]) rod("Dock", at(k, s, -18), at(k, s, 1.8), 1.1, [88, 72, 66]); rod("Dock", at(k, -5.2, -1.3), at(k, 5.2, -1.3), 0.7, [78, 66, 62]); } }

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
    Color: p.color.map((v) => round(v / 255)), Material: /Ship|Dock/.test(p.group) && p.color !== SAIL ? "Wood" : "SmoothPlastic", Transparency: p.transparency ?? 0, TopSurface: "Smooth", BottomSurface: "Smooth",
  };
  if (p.shape !== "Wedge") properties.Shape = p.shape;
  if (!groups.has(p.group)) groups.set(p.group, []);
  groups.get(p.group).push({ name: p.group.replace(/\d+$/, ""), className: p.shape === "Wedge" ? "WedgePart" : "Part", properties });
}
writeFileSync(new URL("../assets/Island.model.json", import.meta.url),
  JSON.stringify({ className: "Model", children: [...groups].map(([name, children]) => (children.length === 1 ? children[0] : { name, className: "Model", children })) }) + "\n");
console.log(`소품 파츠 ${parts.length}개`);
