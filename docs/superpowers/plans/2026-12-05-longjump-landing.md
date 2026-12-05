# 제자리멀리뛰기 착지 지점 찾기 시험 페이지 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 영상을 넣으면 RTMPose로 관절을 찾고, 두 발의 착지 프레임·시각·뒤꿈치 위치를 보여 주는 독립 시험 페이지.

**Architecture:** `longjump/index.html`(화면·영상 읽기·모델 실행)과 `longjump/landing.js`(화면과 무관한 순수 착지 계산, node로 시험)로 나눈다. 프레임은 mp4box.js + WebCodecs로 파일에서 직접 풀고, 안 되면 `<video>`를 프레임 간격으로 넘겨 읽는다. 모델은 onnxruntime-web(wasm)으로 브라우저에서 돈다.

**Tech Stack:** HTML/CSS/JS(ES module), onnxruntime-web 1.30.0, RTMDet-nano, RTMPose-m Halpe26, mp4box.js, node:test, Playwright(스모크 시험).

**Spec:** `docs/superpowers/specs/2026-12-05-longjump-landing-design.md`

## Global Constraints
- 새 폴더 `longjump/`. `ai-sargent/` 코드는 가져다 쓰지 않음. 복사하는 것은 모델·엔진·mp4box 파일뿐.
- 화면 글은 한국어. 키보드로 쓸 수 있는 의미 있는 HTML, 휴대폰 폭, reduced-motion, 밝은/어두운 테마.
- 동적 글자는 `textContent`로만 넣음 (innerHTML 금지).
- 외부 주소에서 받지 않음 (파일은 모두 폴더 안).
- 관절 번호(Halpe26, 왼/오른): 엉덩이 11/12, 발목 15/16, 엄지발가락 20/21, 새끼발가락 22/23, 뒤꿈치 24/25.

## Review Focus
1. 카메라가 움직이거나 착지가 화면 밖 → 착지를 못 찾으면 "못 찾음"과 이유를 보여 주고 멈추지 않아야 함.
2. 관절 신뢰도가 낮은 프레임(번짐) → 그 프레임은 건너뛰고 계산이 이어져야 함.
3. 두 발이 다른 높이(넓게 벌린 착지)에 닿음 → 발마다 따로 판단.
4. webm 등 직접 못 푸는 형식 → 영상 재생기로 읽기로 넘어감.
5. 영상 첫 부분에 사람이 없음 → 사람이 나온 뒤부터 처리.

---

### Task 1: 착지 계산 `landing.js`

**Files:** Create `longjump/landing.js`, Test `longjump/test/landing.test.mjs`

**Interfaces:**
- Produces: `analyzeLanding(frames) -> Result`
  - `frames`: `[{ t: number, kp: [[x, y, score] × 26] | null }]` (x, y 픽셀)
  - `Result`: `{ ok: boolean, reason?: string, leg: number, takeoff?: { i, t }, feet: { L?: Foot, R?: Foot }, both?: { i, t } }`, `Foot = { i, t, heel: [x, y] }`
- 정한 값: 관절 신뢰도 하한 0.3. 다리 길이 `leg` = 앞 30% 프레임의 엉덩이–발목 거리 중앙값. 발 위치 = 뒤꿈치·엄지발가락·발목 중 보이는 점 평균, 3프레임 중앙값으로 흔들림 줄임. 바닥 위치 = 발마다 앞 30% 프레임 위치 중앙값. 뜸 = 바닥에서 0.15×leg 넘게 떨어짐. 이륙 = 두 발이 모두 뜬 첫 프레임의 바로 앞. 착지(발마다) = 이륙 뒤 바닥에서 0.5×leg 넘게 앞으로 나간 다음, 속도 < 1.0×leg/초가 0.1초 이상 이어지는 구간의 첫 프레임. `both` = 두 발 중 늦은 착지.

- [ ] Step 1: 시험 작성 — 합성 궤적: 정지 1초 → 포물선 비행 0.5초(앞으로 2×leg) → 정지 1초, 30fps.
  - `lands on synthetic jump`: `ok === true`, `|both.t - 착지 참값| <= 1/30`, 착지 heel x가 참값 ±0.05×leg.
  - `wide stance`: 오른발 착지 y가 왼발보다 0.3×leg 위(먼 발) → 두 발 모두 찾음.
  - `low confidence frames`: 비행 중 3프레임 `kp = null` → 결과 같음.
  - `no landing`: 비행 뒤 영상 끝 → `ok === false`, `reason`이 문자열.
- [ ] Step 2: `node --test longjump/test` → 실패 확인.
- [ ] Step 3: 구현.
- [ ] Step 4: `node --test longjump/test` → 통과.
- [ ] Step 5: 커밋.

### Task 2: 페이지 — 영상 읽기 + RTMPose

**Files:** Create `longjump/index.html`; 복사 `ai-sargent/rtm/*` → `longjump/rtm/`, `ai-sargent/ort/*` → `longjump/ort/`, `ai-sargent/mp4/*` → `longjump/mp4/`.

**Interfaces:**
- Produces (페이지 안): `readFrames(file, onFrame(bitmap, t, i)) -> Promise<void>`, `poseFrame(bitmap) -> kp | null` (사람 찾기 결과 중 앞 프레임 영역과 가장 많이 겹치는 상자, 처음엔 가장 큰 사람). 결과는 `frames` 배열(Task 1 형식)과 그림 다시 그리기용 축소 프레임.
- 전처리: RTMDet 320×320 BGR, 평균 [103.53,116.28,123.675] 표준편차 [57.375,57.12,58.395], 회색 114 채움; RTMPose 192×256 RGB, 영역 1.25배, SimCC 384/512 칸 → 픽셀(÷2).

- [ ] Step 1: 시험 — Playwright 스크립트(스크래치패드)로 받은 영상(`2025_09_14_19_44.mp4`)을 넣고, 211프레임 모두 `kp`가 있고 첫 프레임 왼발목 위치가 파이썬 결과(`keypoints.csv`)와 10px 안인지 확인.
- [ ] Step 2: 실행 → 실패(페이지 없음).
- [ ] Step 3: 구현 (진행률 표시, × 로 영상 지우기).
- [ ] Step 4: 시험 통과.
- [ ] Step 5: 커밋.

### Task 3: 결과 화면

**Files:** Modify `longjump/index.html`

- [ ] Step 1: 시험 — Playwright: 분석 뒤 결과 칸에 착지 시각 또는 "못 찾음" 이유가 보임, ◀ ▶ 로 프레임 이동, 뼈대 캔버스가 그려짐, 착지 프레임 버튼이 그 프레임으로 이동.
- [ ] Step 2: 실패 확인.
- [ ] Step 3: 구현 — 뼈대(왼 주황 / 오른 하늘 / 가운데 흰색), 두 발 뒤꿈치 착지 지점 표시, 발 높이 그래프는 넣지 않음.
- [ ] Step 4: 시험 통과 + 휴대폰 폭 화면 캡처 확인.
- [ ] Step 5: 커밋, 푸시, 아티팩트로 발행.
