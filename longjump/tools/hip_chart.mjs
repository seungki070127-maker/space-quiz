// 엉덩이 높이 그래프 (SVG를 담은 HTML). hip_height.mjs 결과(JSON)를 받아요.
// 한 영상:  node hip_chart.mjs one <hip.json> <out.html> <제목>
// 비교:     node hip_chart.mjs compare <out.html> <이름1>=<hip1.json> <이름2>=<hip2.json> ...
//           (발이 떨어진 순간을 0초로 맞춰 겹침). 이름 앞에 ~ 를 붙이면 회색 배경선 (이름표 없음)
import fs from "node:fs";
const [mode, ...args] = process.argv.slice(2);
const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"]; // 검증한 기본 순서 (밝은 화면)
const W = 960, H = 520, m = { l: 64, r: 120, t: 64, b: 56 };
const css = `:root{--surface:#fff;--text:#191919;--text2:#666;--grid:#e6e6e6}
body{margin:0;background:var(--surface);font-family:"Noto Sans CJK KR","Noto Sans KR",sans-serif;color:var(--text)}
.wrap{width:${W}px;padding:20px 24px 12px}h1{font-size:20px;margin:0 0 4px;font-weight:700}p{margin:0;color:var(--text2);font-size:13px}
.grid{stroke:var(--grid);stroke-width:1}.ref{stroke:#bdbdbd;stroke-dasharray:4 4}.tick{fill:var(--text2);font-size:12px}
.line{fill:none;stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}.dot{stroke:var(--surface);stroke-width:2}
.lab{fill:var(--text);font-size:13px;font-weight:600}.sub{fill:var(--text2);font-size:11px}.air{fill:#257de014}.airlabel{fill:var(--text2);font-size:12px}
.axis{fill:var(--text2);font-size:12px}.legend{display:flex;gap:16px;flex-wrap:wrap;margin:10px 0 0;font-size:13px}.legend i{display:inline-block;width:14px;height:3px;border-radius:2px;margin-right:6px;vertical-align:middle}
.warn{color:var(--text2);font-size:12px;margin-top:6px}`;
const frame = (x0, x1, y0, y1, X, Y, xTitle, xStep) => {
  let g = "";
  for (let h = Math.ceil(y0 / 20) * 20; h <= y1; h += 20) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(h)}" y2="${Y(h)}" class="grid${h === 100 ? " ref" : ""}"/><text x="${m.l - 10}" y="${Y(h) + 4}" class="tick" text-anchor="end">${h}%</text>`;
  for (let t = Math.ceil(x0 / xStep - 1e-9) * xStep; t <= x1 + 1e-9; t += xStep) g += `<text x="${X(t)}" y="${H - m.b + 22}" class="tick" text-anchor="middle">${(+t.toFixed(2)).toFixed(1)}</text>`;
  return g + `<text x="${(W + m.l - m.r) / 2}" y="${H - 8}" class="axis" text-anchor="middle">${xTitle}</text>`;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

if (mode === "one") {
  const [file, out, title] = args, j = JSON.parse(fs.readFileSync(file)), d = j.series;
  const t0 = d[0].t, t1 = d.at(-1).t, y0 = Math.min(0, Math.floor(Math.min(...d.map((r) => r.h)) / 20) * 20), y1 = Math.max(120, Math.ceil(Math.max(...d.map((r) => r.h)) / 20) * 20);
  const X = (t) => m.l + ((t - t0) / (t1 - t0)) * (W - m.l - m.r), Y = (h) => m.t + (1 - (h - y0) / (y1 - y0)) * (H - m.t - m.b);
  let g = frame(t0, t1, y0, y1, X, Y, "영상 시각 (초)", 0.2);
  const ev = Object.fromEntries(j.events.map((e) => [e.k, e]));
  const airEnd = ev.land ? ev.land.t : t1;
  g += `<rect x="${X(ev.leave.t)}" y="${m.t}" width="${X(airEnd) - X(ev.leave.t)}" height="${H - m.t - m.b}" class="air"/><text x="${(X(ev.leave.t) + X(airEnd)) / 2}" y="${H - m.b - 10}" class="airlabel" text-anchor="middle">공중</text>`;
  g += `<path d="${d.map((r, k) => `${k ? "L" : "M"}${X(r.t).toFixed(1)},${Y(r.h).toFixed(1)}`).join("")}" class="line" stroke="${COLORS[0]}"/>`;
  const place = { crouch: { below: true }, leave: { anchor: "end", dx: -8 }, peak: {}, land: { anchor: "start", dx: 10 }, end: { anchor: "end", dx: -10, below: true } };
  for (const e of j.events) {
    const p = place[e.k] || {}, x = X(e.t), y = Y(e.h), ly = p.below ? y + 26 : y - 16, a = p.anchor || "middle", lx = x + (p.dx || 0);
    g += `<circle cx="${x}" cy="${y}" r="5" class="dot" fill="${COLORS[0]}"/><text x="${lx}" y="${ly}" class="lab" text-anchor="${a}">${e.label} ${Math.round(e.h)}%</text><text x="${lx}" y="${p.below ? ly + 16 : ly - 16}" class="sub" text-anchor="${a}">${e.t.toFixed(2)}초</text>`;
  }
  const warn = j.warn && j.warn.length ? `<div class="warn">${j.warn.map(esc).join(" ")}</div>` : "";
  fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><style>${css}</style><div class="wrap"><h1>${esc(title)}</h1><p>바닥에서 엉덩이까지 높이, 서 있을 때 = 100% (점선). 바닥 기울기와 멀어지며 작아지는 것은 보정했어요.</p><svg width="${W}" height="${H}" role="img" aria-label="${esc(title)}">${g}</svg>${warn}</div>`);
} else if (mode === "compare") {
  const [out, ...pairs] = args;
  let ci = 0;
  const S = pairs.map((p) => { const [raw, file] = p.split("="); const bg = raw.startsWith("~"), name = bg ? raw.slice(1) : raw; const j = JSON.parse(fs.readFileSync(file)); const t0 = j.events.find((e) => e.k === "leave").t; return { name, bg, color: bg ? "#c8c8c8" : COLORS[ci++], j, d: j.series.map((r) => ({ t: r.t - t0, h: r.h })) }; });
  S.sort((a, b) => b.bg - a.bg);   // 회색 선을 먼저(아래에) 그림
  const all = S.flatMap((s) => s.d), x0 = Math.min(...all.map((r) => r.t)), x1 = Math.max(...all.map((r) => r.t));
  const y0 = Math.min(0, Math.floor(Math.min(...all.map((r) => r.h)) / 20) * 20), y1 = Math.max(120, Math.ceil(Math.max(...all.map((r) => r.h)) / 20) * 20);
  const X = (t) => m.l + ((t - x0) / (x1 - x0)) * (W - m.l - m.r), Y = (h) => m.t + (1 - (h - y0) / (y1 - y0)) * (H - m.t - m.b);
  let g = frame(x0, x1, y0, y1, X, Y, "발이 떨어진 순간 기준 시각 (초)", 0.2);
  g += `<line x1="${X(0)}" x2="${X(0)}" y1="${m.t}" y2="${H - m.b}" stroke="#9c9c9c" stroke-dasharray="3 3"/><text x="${X(0)}" y="${m.t - 8}" class="sub" text-anchor="middle">발 떨어짐</text>`;
  // 선끝 이름: 겹치지 않게 14px 간격으로 밀어냄
  const ends = S.filter((s) => !s.bg).map((s) => ({ s, y: Y(s.d.at(-1).h), x: X(s.d.at(-1).t) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 15) ends[k].y = ends[k - 1].y + 15;
  for (const s of S) {
    g += `<path d="${s.d.map((r, k) => `${k ? "L" : "M"}${X(r.t).toFixed(1)},${Y(r.h).toFixed(1)}`).join("")}" class="line" stroke="${s.color}"${s.bg ? ' stroke-width="1.5"' : ""}/>`;
    if (s.bg) continue;
    const pk = s.j.events.find((e) => e.k === "peak");
    if (pk) { const t = pk.t - s.j.events.find((e) => e.k === "leave").t; g += `<circle cx="${X(t)}" cy="${Y(pk.h)}" r="4.5" class="dot" fill="${s.color}"/>`; }
  }
  for (const e of ends) g += `<text x="${e.x + 8}" y="${e.y + 4}" class="lab">${esc(e.s.name)}</text>`;
  const bgNames = S.filter((s) => s.bg).map((s) => s.name);
  const legend = `<div class="legend">${S.filter((s) => !s.bg).map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}${bgNames.length ? `<span><i style="background:#c8c8c8"></i>${esc(bgNames.join(", "))}</span>` : ""}</div>`;
  fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><style>${css}</style><div class="wrap"><h1>엉덩이 높이 비교</h1><p>서 있을 때 = 100%. 발이 떨어진 순간을 0초로 맞췄어요. 점 = 공중 최고점.</p>${legend}<svg width="${W}" height="${H}" role="img" aria-label="엉덩이 높이 비교">${g}</svg></div>`);
}
