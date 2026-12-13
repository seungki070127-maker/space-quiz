// 상체 각도 / 팔 각도 두 칸 그래프 (같은 시간축, 칸마다 자기 축). 사용: node trunkarm_chart.mjs out.html 이름=json ...
import fs from "node:fs";
const [out, ...pairs] = process.argv.slice(2);
const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"];
const S = pairs.map((p, n) => { const [name, f] = p.split("="); return { name, color: COLORS[n], ...JSON.parse(fs.readFileSync(f)) }; });
const W = 960, PH = 300, m = { l: 64, r: 90, t: 30, b: 26 };
const all = S.flatMap((s) => s.series), x0 = Math.max(-1, Math.min(...all.map((r) => r.t))), x1 = Math.max(...all.map((r) => r.t));
const X = (t) => m.l + ((t - x0) / (x1 - x0)) * (W - m.l - m.r);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function panel(key, title, lo, hi, step, refs) {
  const Y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (PH - m.t - m.b);
  let g = `<text x="${m.l}" y="18" class="ptitle">${title}</text>`;
  for (let v = lo; v <= hi; v += step) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${m.l - 8}" y="${Y(v) + 4}" class="tick" text-anchor="end">${v}°</text>`;
  for (const [v, lab] of refs) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" class="ref"/><text x="${W - m.r + 6}" y="${Y(v) + 4}" class="tick">${lab}</text>`;
  g += `<line x1="${X(0)}" x2="${X(0)}" y1="${m.t}" y2="${PH - m.b}" class="zero"/>`;
  for (const s of S) {
    let dpath = "", pen = false;
    for (const r of s.series) { if (r.t < x0 || r[key] === null) { pen = false; continue; } dpath += (pen ? "L" : "M") + X(r.t).toFixed(1) + "," + Y(Math.max(lo, Math.min(hi, r[key]))).toFixed(1); pen = true; }
    g += `<path d="${dpath}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"/>`;
    for (const mk of s.marks) { if (mk.k === "peak" || mk.k === "end") continue; const r = s.series.filter((q) => q[key] !== null).reduce((a, b) => (Math.abs(b.t - mk.t) < Math.abs(a.t - mk.t) ? b : a)); g += `<circle cx="${X(r.t)}" cy="${Y(Math.max(lo, Math.min(hi, r[key])))}" r="4.5" fill="${s.color}" stroke="#fff" stroke-width="2"/>`; }
  }
  return `<svg width="${W}" height="${PH}" role="img" aria-label="${title}">${g}</svg>`;
}
let axis = "";
for (let t = Math.ceil(x0 * 5) / 5; t <= x1 + 1e-9; t += 0.2) axis += `<text x="${X(t)}" y="16" class="tick" text-anchor="middle">${t.toFixed(1)}</text>`;
axis = `<svg width="${W}" height="40">${axis}<text x="${X(0)}" y="34" class="tick" text-anchor="middle">발 떨어진 순간 기준 시각 (초)</text></svg>`;
const legend = S.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("") + `<span>● = 가장 웅크림 · 발 떨어짐 · 착지</span>`;
fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#fff;font-family:"Noto Sans CJK KR",sans-serif;color:#191919}.wrap{width:${W}px;padding:20px 24px}h1{font-size:20px;margin:0 0 4px}p{margin:0;color:#666;font-size:13px}.legend{display:flex;gap:18px;margin:10px 0 4px;font-size:13px;flex-wrap:wrap}.legend i{display:inline-block;width:14px;height:3px;margin-right:6px;vertical-align:middle}.grid{stroke:#e6e6e6}.ref{stroke:#bdbdbd;stroke-dasharray:4 4}.zero{stroke:#9c9c9c;stroke-dasharray:3 3}.tick{fill:#666;font-size:12px}.ptitle{fill:#191919;font-size:15px;font-weight:700}</style>
<div class="wrap"><h1>상체 움직임과 팔치기 변화</h1><p>발이 떨어진 순간을 0초로 맞췄어요. 상체 각도 = 골반→목 선과 바닥 사이 (90° 똑바로, 0° 앞으로 누움). 팔 각도 = 상체 기준 위팔 (0° 몸 옆 아래, 90° 앞 수평, 180° 머리 위, 음수 = 몸 뒤).</p>
<div class="legend">${legend}</div>${panel("trunk", "상체 각도", 0, 100, 20, [[90, "똑바로"]])}${panel("arm", "팔 각도", -120, 200, 40, [[0, "몸 옆"], [180, "머리 위"]])}${axis}</div>`);
