// 엉덩이 높이 그래프 (SVG → HTML). 사용: node hipchart.mjs <hip.json> <out.html> <events.json>
import fs from "node:fs";
const d = JSON.parse(fs.readFileSync(process.argv[2])), ev = JSON.parse(process.argv[4]);
const W = 960, H = 520, m = { l: 64, r: 28, t: 64, b: 56 };
const t0 = d[0].t, t1 = d.at(-1).t, yMax = 125;
const X = (t) => m.l + ((t - t0) / (t1 - t0)) * (W - m.l - m.r), Y = (h) => m.t + (1 - h / yMax) * (H - m.t - m.b);
const at = (i) => d.find((r) => r.i === i);
let g = "";
for (let h = 0; h <= 120; h += 20) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(h)}" y2="${Y(h)}" class="grid${h === 100 ? " ref" : ""}"/><text x="${m.l - 10}" y="${Y(h) + 4}" class="tick" text-anchor="end">${h}%</text>`;
for (let t = Math.ceil(t0 * 10) / 10; t <= t1 + 1e-9; t += 0.2) g += `<text x="${X(t)}" y="${H - m.b + 22}" class="tick" text-anchor="middle">${t.toFixed(1)}</text>`;
const air = [ev.find((e) => e.k === "leave"), ev.find((e) => e.k === "land")];
g += `<rect x="${X(at(air[0].i).t)}" y="${m.t}" width="${X(at(air[1].i).t) - X(at(air[0].i).t)}" height="${H - m.t - m.b}" class="air"/><text x="${(X(at(air[0].i).t) + X(at(air[1].i).t)) / 2}" y="${H - m.b - 10}" class="airlabel" text-anchor="middle">공중</text>`;
const path = d.map((r, k) => `${k ? "L" : "M"}${X(r.t).toFixed(1)},${Y(r.h).toFixed(1)}`).join("");
g += `<path d="${path}" class="line"/>`;
for (const e of ev) {
  const r = at(e.i), x = X(r.t), y = Y(r.h);
  g += `<circle cx="${x}" cy="${y}" r="5" class="dot"/>`;
  const ly = e.below ? y + 26 : y - 16;
  g += `<text x="${x + (e.dx || 0)}" y="${ly}" class="lab" text-anchor="${e.anchor || "middle"}">${e.label} ${Math.round(r.h)}%</text>`;
  g += `<text x="${x + (e.dx || 0)}" y="${ly + (e.below ? 16 : -16) * -1 * -1}" class="sub" text-anchor="${e.anchor || "middle"}">${r.t.toFixed(2)}초</text>`;
}
const html = `<!doctype html><meta charset="utf-8"><style>
:root{--surface:#fff;--text:#191919;--text2:#666;--grid:#e6e6e6;--s1:#257de0;--air:#257de014}
body{margin:0;background:var(--surface);font-family:"Noto Sans CJK KR","Noto Sans KR",sans-serif;color:var(--text)}
.wrap{width:${W}px;padding:20px 24px 12px}
h1{font-size:20px;margin:0 0 4px;font-weight:700}p{margin:0;color:var(--text2);font-size:13px}
.grid{stroke:var(--grid);stroke-width:1}.ref{stroke:#bdbdbd;stroke-dasharray:4 4}
.tick{fill:var(--text2);font-size:12px}.line{fill:none;stroke:var(--s1);stroke-width:2.5;stroke-linejoin:round}
.dot{fill:var(--s1);stroke:var(--surface);stroke-width:2}.lab{fill:var(--text);font-size:13px;font-weight:600}.sub{fill:var(--text2);font-size:11px}
.air{fill:var(--air)}.airlabel{fill:var(--text2);font-size:12px}.axis{fill:var(--text2);font-size:12px}
</style><div class="wrap"><h1>엉덩이 높이 (도약 전 → 착지 끝)</h1><p>바닥에서 엉덩이까지 높이, 서 있을 때 = 100% (점선). 화면에서 바닥 기울기와 멀어지며 작아지는 것은 보정했어요.</p>
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="엉덩이 높이 그래프">${g}
<text x="${(W + m.l - m.r) / 2}" y="${H - 8}" class="axis" text-anchor="middle">영상 시각 (초)</text></svg></div>`;
fs.writeFileSync(process.argv[3], html);
