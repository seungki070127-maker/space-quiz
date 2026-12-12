// 제멀 영상 DB 문서 만들기: 영상마다 { 기본 정보, 분석 목록 } → db/records.json
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const S = "/tmp/claude-0/s/171724197279/scratchpad/", T = "/home/user/space-quiz/longjump/tools/";
const { analyzeJump } = await import("/home/user/space-quiz/longjump/jump.js");

const V = [
  ["v01", "영상1", "t_v", "2025_09_14_19_44.mp4", "2026-12-05", "24fps, 카메라가 사람을 따라 움직임"],
  ["v02", "영상2", "t_yt", "Screen_Recording_20261206_042222_YouTube.mp4", "2026-12-06", "60fps 유튜브 화면 녹화"],
  ["v03", "영상3", "t_g1", "Screen_Recording_20261206_055559_Gallery.mp4", "2026-12-06", "35fps 화면 녹화"],
  ["v04", "영상4", "t_g2", "Screen_Recording_20261206_055701_Gallery.mp4", "2026-12-06", "43fps 화면 녹화"],
  ["v05", "영상5", "t_yt2", "Screen_Recording_20261206_055800_YouTube.mp4", "2026-12-06", "59fps 유튜브 화면 녹화"],
  ["v06", "영상6", "t_v6", "band_video_2025_03_02_14_57_56.mp4", "2026-12-06", "30fps, 뒤에 다른 사람이 서 있음"],
  ["v07", "영상7", "t_v7", "Screen_Recording_20261208_110741_Instagram.mp4", "2026-12-08", "인스타그램 화면 녹화, 같은 화면이 2번씩(실제 약 30fps)"],
  ["v08", "영상8", "t_v8", "Screen_Recording_20261208_110918_Instagram.mp4", "2026-12-08", "인스타그램 화면 녹화, 같은 화면이 2번씩(실제 약 30fps)"],
  ["v09", "영상9", "t_v9", "Screen_Recording_20261208_111049_Instagram.mp4", "2026-12-08", "인스타그램 화면 녹화, 어둡고 흐림"],
  ["v10", "영상10", "t_v10", "Screen_Recording_20261209_015549_Gallery.mp4", "2026-12-09", "34fps, 카메라가 따라 움직임, 사람이 작게 찍힘"],
  ["v11", "영상11", "t_v11", "2025_08_18_12_16_1.mp4", "2026-12-09", "30fps, 오래 서 있다가 뜀, 카메라가 따라 움직임"],
  ["v12", "영상12", "t_v12", "2025_08_18_12_16_3.mp4", "2026-12-09", "30fps, 오래 서 있다가 뜀, 카메라가 따라 움직임"],
  ["v13", "영상13", "t_v13", "2025_08_18_12_16_2.mp4", "2026-12-09", "30fps, 카메라가 따라 움직임"],
  ["v14", "영상14", "t_v14", "KakaoTalk_20261212_005224314.mp4", "2026-12-11", "30fps 플레이어 화면 녹화, HEVC 형식, 뒷부분은 다른 영상"],
  ["h1", "엉덩이1", "t_h1", "엉덩이1.mp4", "2026-12-11", "30fps, 뒷부분에 다른 화면"],
  ["h2", "엉덩이2", "t_h2", "엉덩이2.mp4", "2026-12-11", "30fps"],
  ["h3", "엉덩이3", "t_h3", "엉덩이3.mp4", "2026-12-11", "24fps, 착지 전에 화면 밖으로 나감"],
  ["h4", "엉덩이4", "t_h4", "엉덩이4.mp4", "2026-12-11", "30fps, 뒷부분에 다른 화면"],
  ["h5", "엉덩이5", "t_h5", "엉덩이5.mp4", "2026-12-11", "24fps, 작은 화면, 착지 직후 화면 밖"],
  ["v15", "영상15", "t_v15", "Screen_Recording_20261212_012444_YouTube.mp4", "2026-12-11", "60fps, 화면 제목 \"제멀 354cm\", 공중부터 카메라가 따라감"],
  ["v16", "영상16", "t_v16", "Screen_Recording_20261212_012406_YouTube.mp4", "2026-12-11", "60fps 저장, 같은 화면이 2번씩(실제 약 30fps)"],
  ["v17", "영상17", "t_v17", "2026_12_12_11_26.mp4", "2026-12-12", "30fps, 고정 카메라, 바닥이 6° 기울어 보임"],
  ["v18", "영상18", "t_v18", "Screen_Recording_20261212_120227_YouTube.mp4", "2026-12-12", "32fps, 준비 동작 중간부터 시작"],
  ["v19", "영상19", "t_v19", "Screen_Recording_20261212_120323_YouTube.mp4", "2026-12-12", "36fps, 발이 뜬 직후 다른 사람이 카메라 앞을 가림"],
  ["v20", "영상20", "t_v20", "Screen_Recording_20261212_120349_YouTube.mp4", "2026-12-12", "32fps, 앞부분은 유튜브 화면"],
];
// 직접 정한 옵션 (자동으로 못 찾는 영상)
const JOPT = { t_v15: { land: 255 }, t_v19: { until: 56 } };
const ANGLE_ARGS = { t_v15: ["hipflat.json", "--air-end=236"], t_v7: ["hipflat.json"] };

const NOTES = {
  v01: ["처음 분석한 영상. 착지할 때 포즈 인식이 흔들림.", "공중에서 관절이 흐려서 다리 각도 유지는 판단 못 함."],
  v02: ["사용자: 다리 각도를 잘 유지한 예.", "다리 각도 유지 0.118초로 임시 기준(0.13초)에 1프레임 차이 → 기준을 낮출지 결정 필요."],
  v04: ["팔치기 비교에서 다리가 0.168초 먼저 펴짐(팔 7° 더 올라감)으로 나왔지만, 팔 각도가 150°→98°→157°로 튀는 프레임이 있어 확실하지 않음."],
  v05: ["발이 떨어질 때 무릎 169°로 '힘을 끝까지 못 줌' 기준(170°)과 1° 차이."],
  v06: ["뒤에 서 있는 사람으로 추적이 넘어가던 문제를 이 영상으로 고침.", "팔과 다리 타이밍이 확실히 어긋난 영상: 팔이 먼저 최고점을 지나 내려오는데, 다리는 덜 펴진 채(153°) 떠남."],
  v07: ["화면 제목: \"최대한 가볍게 뛰어본 제멀 329cm\".", "차렷 자세가 영상에 없어 엉덩이 %는 못 잼. 몸 기울기는 바닥을 수평으로 보고 계산.", "다리가 다 펴지기 0.033초 전에 팔치기 최고점을 지남(5° 내려옴)."],
  v08: ["발끝 점이 옆으로 흔들린 것을 '떴다'로 잘못 잡던 문제를 이 영상으로 고침(이제 발끝이 위로 떠야 뜬 것).", "다리가 다 펴진 순간이 바로 팔치기 최고점."],
  v09: ["어둡고 흐려서 이륙하는 동안 사람을 놓침 → 대부분 판단 못 함."],
  v10: ["시작 무게중심: 0.3초까지 82%(알맞은 범위) → 웅크리기 0.1초 전에 발끝(100%)을 넘음 → 웅크리며 127~141%까지 앞으로 쏠림.", "밸런스: 맨 아래에서 0.016초만 머묾, 내려가며 앞으로 가는 속도가 가장 크게 빨라짐(1.67→6.25 발 길이/초), 뒤꿈치가 들린 뒤 2번 다시 내려옴.", "정정: 발끝 점이 2프레임 튄 것을 이륙으로 잘못 잡아 '힘을 못 줌'이라고 했었음 → 실제로는 무릎 178°까지 펴고 떠남."],
  v11: ["사용자: 영상10~12는 발목 가동 범위가 크게 다른 사람들.", "시작 무게중심: 54%까지 뒤로 갔다가 앞으로 옮김, 웅크리기 시작할 때 발끝을 넘음. 같은 깊이에서 영상10보다 20~25% 덜 앞.", "밸런스: 맨 아래 0.1초 머묾, 뒤꿈치가 들린 뒤 다시 안 내려옴."],
  v12: ["시작 무게중심: 웅크리기 시작할 때 발끝을 넘음.", "밸런스: 맨 아래 0.1초 머묾, 뒤꿈치가 들린 뒤 다시 안 내려옴."],
  v13: ["밸런스 기준에 일부만 맞음: 무게중심이 발끝을 넘은 뒤 반응으로 뒤꿈치가 들리고, 들린 뒤 2번 다시 내려옴. 하지만 웅크리기 시작할 때 넘었고, 다리를 끝까지 폈고, 리듬도 맞음 → '조금 흔들렸지만 버팀'."],
  v14: ["엉덩이 높이 그래프를 처음 만든 영상.", "원본이 HEVC(H.265)라 일부 브라우저는 못 엶 → 이 DB의 영상은 H.264로 바꾼 것.", "페이지에서는 발 떨어짐을 1프레임 다르게 잡아 몸 기울기가 37°로 나옴(30fps에서 1프레임에 약 10° 바뀜)."],
  h1: ["맨 아래(73%)에서 약 0.2초 멈췄다가 다시 밀어 올림 → 최고점 100%에 그침."],
  h2: ["웅크림 → 발 떨어짐이 0.40초로 가장 느리게 밀어 올림.", "차렷 기준으로는 +1%지만 발 떨어진 뒤 추가 상승은 +15로 엉덩이4와 같음."],
  h3: ["착지 전에 화면 밖으로 나가서 공중 최고점이 실제로는 더 높았을 수 있음(106.5%로 기준 107%에 아주 조금 모자람)."],
  h4: ["발이 뜬 직후 몸 기울기 47.1°로 기준(47°)을 겨우 넘어 '수직적 점프'."],
  h5: ["가장 깊이 웅크렸지만(60%) 공중 최고점은 가장 낮음(99%) → 깊이만으로 높이가 정해지지 않음.", "착지 직후 화면 밖으로 나가서 바닥을 수평으로 보고 계산."],
  v15: ["화면 제목: \"가천대 체대생의 제멀 354cm\".", "공중부터 카메라가 따라 움직여서 착지(255번)를 직접 정함. 엉덩이 높이는 대략적인 값.", "몸 기울기는 바닥을 수평으로 보고, 날아가는 각도는 카메라가 움직이기 전 0.2초(236번까지)로 계산.", "착지할 때 엉덩이 90%: 다리를 앞으로 길게 뻗어 뒤꿈치가 먼저 닿음."],
  v16: ["158~159번 프레임의 왼쪽 엄지발가락 점이 무릎 높이에 잘못 찍혀 있어, 발목에서 먼 발끝 점은 버리도록 고침(몸 기울기 직전 48°→43°)."],
  v17: ["발이 뜬 직후 몸 기울기 54°로 지금까지 가장 서 있음 → 엉덩이는 높아도(109%) '수직적 점프'."],
  v18: ["준비 동작 중간부터 시작해서 차렷 기준이 처음 4프레임뿐 → 엉덩이 %가 몇 % 틀릴 수 있음. 최고점 106%로 기준과 1% 차이."],
  v19: ["발이 뜬 직후(57번 프레임부터) 다른 사람이 카메라 앞을 지나가 공중이 가려짐 → 몸 기울기만 잴 수 있음."],
  v20: ["공중 최고점 118%로 지금까지 가장 높음. 발이 떨어질 때 엉덩이가 99%로 높아서 추가 상승은 +19."],
};

const loadFrames = (d, until) => {
  const info = JSON.parse(fs.readFileSync(S + d + "/video.json"));
  const by = new Map();
  for (const l of fs.readFileSync(S + d + "/keypoints.csv", "utf8").replace(/^﻿/, "").trim().split("\n").slice(1)) { const [f, t, k, , x, y, c] = l.split(","); if (!by.has(+f)) by.set(+f, { t: +t, kp: Array.from({ length: 26 }, () => [0, 0, 0]) }); by.get(+f).kp[+k] = [+x, +y, +c]; }
  const n = until !== undefined ? Math.min(info.frames, until + 1) : info.frames, fr = [];
  for (let i = 0; i < n; i++) fr.push(by.get(i) || { t: null, kp: null });
  fr.forEach((f, i) => { if (f.t === null) { const p = fr.slice(0, i).reverse().find((q) => q.t !== null); f.t = p ? p.t + 1 / 30 : i / 30; } });
  return { info, frames: fr };
};
const r1 = (x) => Math.round(x), f3 = (x) => x.toFixed(3), deg = (x) => (x === null || x === undefined ? "–" : Math.round(x) + "°");

const out = [];
V.forEach(([id, code, d, source, date, cam], k) => {
  const { info } = loadFrames(d);
  const doc = { order: k + 1, code, file: `videos/${id}.mp4`, source, sentDate: date, about: cam, frames: info.frames, analyses: [] };
  const A = (a) => doc.analyses.push({ date: "2026-12-12", ...a });
  // 엉덩이 높이
  let hip = null;
  try { hip = JSON.parse(fs.readFileSync(S + d + "/hip2.json")); } catch {}
  if (id === "v09") hip = null;   // 어둡고 흐려서 엉뚱한 값
  if (hip && hip.ok && hip.series.length > 3) {
    const ev = Object.fromEntries(hip.events.map((e) => [e.k, e]));
    const rows = [];
    for (const [k2, lab] of [["crouch", "가장 웅크림"], ["leave", "발 떨어짐"], ["peak", "공중 최고점"], ["land", "착지"], ["end", "착지 끝(최저)"]]) if (ev[k2]) rows.push([lab, `${r1(ev[k2].h)}% · ${f3(ev[k2].t)}초 (${ev[k2].i}번)`]);
    if (ev.peak && ev.leave) rows.push(["발 떨어진 뒤 추가 상승", `+${r1(ev.peak.h - ev.leave.h)}`]);
    A({ kind: "hip", title: "엉덩이 높이", note: "바닥에서 엉덩이까지, 서 있을 때 = 100%. 바닥 기울기와 멀어지며 작아지는 것은 보정." + (hip.warn.length ? " " + hip.warn.join(" ") : ""), rows, series: hip.series.map((s) => [+s.t.toFixed(3), +s.h.toFixed(1)]), events: hip.events.map((e) => ({ label: e.label, t: +e.t.toFixed(3), h: +e.h.toFixed(1) })) });
  } else A({ kind: "text", title: "엉덩이 높이", text: code === "영상7" ? "차렷 자세가 영상에 없어 잴 수 없어요." : "잴 수 없어요 (사람을 놓치거나 화면이 가려짐)." });
  // 도약 각도
  if (hip && (hip.ok || ANGLE_ARGS[d])) {
    const [hf, ...extra] = ANGLE_ARGS[d] || ["hip2.json"];
    let ang = null;
    try { ang = JSON.parse(execFileSync("node", [T + "takeoff_angle.mjs", S + d, S + d + "/" + hf, ...extra]).toString()); } catch {}
    let lt = null;
    try { lt = execFileSync("node", [T + "leg_trunk_angle.mjs", S + d, S + d + "/" + hf]).toString(); } catch {}
    if (ang && ang.ok && code !== "영상9") {
      const rows = [["몸 기울기 (도약 직전)", deg(ang.before?.deg)], ["몸 기울기 (발이 뜬 직후)", deg(ang.after?.deg)], ["날아가는 각도", deg(ang.launch)]];
      const m = lt && lt.match(/직전 다리\(발끝→엉덩이\) (-?\d+) 상체\(골반→목\) (-?\d+)\s+직후 다리\(발끝→엉덩이\) (-?\d+) 상체\(골반→목\) (-?\d+)/);
      if (m) rows.push(["다리 선 (직전 → 직후)", `${m[1]}° → ${m[3]}°`], ["상체 선 (직전 → 직후)", `${m[2]}° → ${m[4]}°`]);
      A({ kind: "table", title: "도약 각도", note: "몸 기울기 = 발끝 → 몸 전체 무게중심 선과 바닥 사이 각도 (90° = 똑바로). 날아가는 각도 = 발이 뜬 순간 무게중심이 날아가기 시작한 방향. 30fps에서는 1프레임에 몇 도씩 바뀔 수 있어요.", rows });
    }
  }
  // 점프 판단
  if (code !== "영상7" && code !== "영상9") {
    const o = JOPT[d] || {};
    const { frames } = loadFrames(d, o.until);
    const j = analyzeJump(frames, o.land !== undefined ? { land: o.land } : {});
    if (j.ok && code !== "영상19") A({ kind: "table", title: "점프 판단 (제멀 방식)", verdict: j.verdict.label, note: "엉덩이 최고점 107% 이상 = 높음, 발이 뜬 직후 몸 기울기 47° 이상 = 제멀식 점프 아님 (사용자 손글씨 기준)." + (code === "영상15" ? " 이 영상은 카메라가 따라 움직여서 바닥을 어떻게 보느냐에 따라 '일치'(46°)와 '수직적 점프'(51°)가 바뀌어요." : ""), rows: [["결과", j.verdict.label], ["엉덩이 최고점", r1(j.peak.h) + "%"], ["몸 기울기 (발이 뜬 직후)", deg(j.leanAfter)]] });
    else A({ kind: "text", title: "점프 판단 (제멀 방식)", text: code === "영상19" ? "몸 기울기(41°)는 기준에 맞지만 공중이 가려져 엉덩이 최고점을 몰라서 판단 못 함." : "판단 못 함: " + (j.reason || "") });
  } else A({ kind: "text", title: "점프 판단 (제멀 방식)", text: "판단 못 함 (엉덩이 높이를 잴 수 없음)." });
  // 다리 각도 유지 · 리듬 (자동 이륙이 엉덩이 분석과 다르면 표시)
  const s = JSON.parse(fs.readFileSync(S + d + "/summary.json"));
  const leaveHip = hip && hip.ok ? hip.events.find((e) => e.k === "leave")?.i : null;
  const toe = s.legs && s.legs.toeOff ? s.legs.toeOff.i : null;
  const off = leaveHip !== null && leaveHip !== undefined && toe !== null && Math.abs(leaveHip - toe) > 3;
  const offNote = off ? ` 주의: 이 분석의 발끝 이륙(${toe}번)이 엉덩이 분석의 발 떨어짐(${leaveHip}번)과 달라 믿기 어려워요.` : "";
  if (s.legs && s.legs.hold !== undefined) A({ kind: "table", title: "다리 각도 유지", verdict: s.legs.pass ? "통과" : "문제", note: "발끝이 떨어진 뒤 상체(목–골반)와 허벅지 각도가 15° 넘게 줄기 전까지 시간. 임시 기준 0.13초." + offNote, rows: [["발끝 이륙", `${s.legs.toeOff.i}번 (${f3(s.legs.toeOff.t)}초)`], ["이륙 때 상체–허벅지", deg(s.legs.angle0)], ["당기기 시작", s.legs.pull ? `${s.legs.pull.i}번 (${f3(s.legs.pull.t)}초)` : "착지까지 안 당김"], ["유지 시간", `${f3(s.legs.hold)}초 (체공의 ${r1(100 * s.legs.holdPct)}%)`], ["판단", s.legs.pass ? "통과" : "문제"]] });
  else A({ kind: "text", title: "다리 각도 유지", text: "판단 못 함: " + (s.legs?.reason || "") });
  if (s.rhythm && s.rhythm.verdict) A({ kind: "table", title: "리듬 (팔치기 최고점 vs 다리 일자)", verdict: s.rhythm.verdict, note: "팔 = 어깨–팔꿈치, 다리 = 엉덩이–무릎–발목(170° 이상이 일자). 0.035초 이하 차이는 일치. 발이 그 전에 떨어지면 떨어지기 직전을 일자로 보고 '다리 힘을 다 못 주었어요'." + offNote, rows: [["결과", s.rhythm.verdict === "일치" ? "일치" : `${s.rhythm.verdict} (${f3(s.rhythm.slowBy)}초)`], ["팔치기 최고점", `${s.rhythm.armPeak.i}번 (${f3(s.rhythm.armPeak.t)}초) ${r1(s.rhythm.armPeak.a)}°`], ["다리 일자", `${s.rhythm.straight.i}번 (${f3(s.rhythm.straight.t)}초) 무릎 ${s.rhythm.straight.knee === null ? "–" : r1(s.rhythm.straight.knee) + "°"}${s.rhythm.straight.assumed ? " (떨어지기 직전으로 봄)" : ""}`], ["다리 힘", s.rhythm.fullPush ? "끝까지 밀었어요" : "다리 힘을 다 못 주었어요"]] });
  for (const t of NOTES[id] || []) A({ kind: "text", title: "메모", text: t });
  out.push({ id, ...doc });
});
fs.writeFileSync(S + "db/records.json", JSON.stringify(out));
console.log(out.length, "records", (JSON.stringify(out).length / 1024).toFixed(0) + "KB", "max", Math.max(...out.map((o) => JSON.stringify(o).length)));
for (const o of out) console.log(o.code, o.analyses.map((a) => a.title.slice(0, 6) + (a.verdict ? "=" + a.verdict : "")).join(" | "));
