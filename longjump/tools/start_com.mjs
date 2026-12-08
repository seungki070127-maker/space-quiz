// 사용: node longjump/tools/start_com.mjs <analyze.sh 출력 폴더> <마지막 프레임>
// 시작 무게중심 위치: 몸 부위 무게(뎀스터 근사)로 무게중심을 잡고, 발(뒤꿈치 0% → 엄지발가락 100%, 뛰는 방향) 위 어디에 있는지
import fs from "node:fs";
const L = new URL("../", import.meta.url).pathname;
const { kneeAngle } = await import(L + "arms.js");
const dir = process.argv[2], until = +process.argv[3];
const by = new Map();
for (const l of fs.readFileSync(dir + "/keypoints.csv", "utf8").replace(/^﻿/, "").trim().split("\n").slice(1)) {
  const [f, t, k, , x, y, c] = l.split(","); if (!by.has(+f)) by.set(+f, { t: +t, kp: Array.from({ length: 26 }, () => [0, 0, 0]) }); by.get(+f).kp[+k] = [+x, +y, +c];
}
const ok = (kp, j) => kp[j][2] >= 0.3;
const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
function com(kp) {
  const segs = [[17, 18, 0.5, 0.081], [18, 19, 0.5, 0.497],
    [5, 7, 0.436, 0.028], [6, 8, 0.436, 0.028], [7, 9, 0.682, 0.022], [8, 10, 0.682, 0.022],
    [11, 13, 0.433, 0.10], [12, 14, 0.433, 0.10], [13, 15, 0.433, 0.0465], [14, 16, 0.433, 0.0465], [24, 20, 0.5, 0.0145], [25, 21, 0.5, 0.0145]];
  const mirror = { 5: 6, 6: 5, 7: 8, 8: 7, 9: 10, 10: 9 };
  let sx = 0, sy = 0, sw = 0;
  for (let [a, b, u, w] of segs) {
    if (!(ok(kp, a) && ok(kp, b))) { if (mirror[a] !== undefined && ok(kp, mirror[a]) && ok(kp, mirror[b])) { a = mirror[a]; b = mirror[b]; } else continue; }
    const p = lerp(kp[a], kp[b], u); sx += p[0] * w; sy += p[1] * w; sw += w;
  }
  return sw > 0.85 ? [sx / sw, sy / sw] : null;
}
const rows = [];
let dsign = null;
for (let i = 0; i <= until; i++) {
  const f = by.get(i); if (!f) continue; const kp = f.kp;
  if (![20, 21, 24, 25].every((j) => ok(kp, j))) continue;
  const heel = (kp[24][0] + kp[25][0]) / 2, toe = (kp[20][0] + kp[21][0]) / 2;
  dsign ??= Math.sign(toe - heel);
  const c = com(kp); if (!c) continue;
  const pct = ((c[0] - heel) / (toe - heel)) * 100;
  const kn = kneeAngle(kp);
  // 정강이 앞 기울기(수직 기준): 발목 → 무릎이 뛰는 방향으로 얼마나 기울었나
  const sh = [[15, 13], [16, 14]].filter(([a, k]) => kp[a][2] >= .5 && kp[k][2] >= .5).map(([a, k]) => Math.atan2((kp[k][0] - kp[a][0]) * dsign, kp[a][1] - kp[k][1]) * 180 / Math.PI);
  const heelUp = Math.min(kp[24][1], kp[25][1]);
  rows.push({ i, t: f.t, pct, kn, shank: sh.length ? sh.reduce((x, y) => x + y) / sh.length : null, heelY: (kp[24][1] + kp[25][1]) / 2, footLen: Math.abs(toe - heel) });
}
for (const r of rows) console.log(`${r.i} ${r.t.toFixed(3)} 무게중심 ${r.pct.toFixed(0)}% 무릎 ${r.kn?.toFixed(0)} 정강이 ${r.shank?.toFixed(0)}° 뒤꿈치y ${r.heelY.toFixed(0)} 발길이 ${r.footLen.toFixed(0)}`);
