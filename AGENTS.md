# Project rules

- Keep this as a self-contained static app in `index.html`; do not add a server, framework, or external dependencies.
- Keep user-facing text in Korean and preserve the quiz's current behavior unless a change is requested.
- Use semantic, keyboard-accessible HTML and maintain responsive layout, reduced-motion support, and `prefers-color-scheme` styling.
- Keep CSS and JavaScript with the page; organize quiz content as data and avoid unsafe HTML insertion for dynamic text.
- After behavior changes, smoke-test the page in the integrated browser, including answer feedback, score/progress, and the results/restart flow.

# 미니 CAD

- 미니 CAD(`cad.html`, 테스트 `tests/cad.test.js`)의 작업 기록과 대화 요약은 `docs/미니CAD-작업기록.md`에 있다. 미니 CAD 작업을 시작할 때 먼저 읽고, 작업이 끝나면 이 파일에 이어서 기록한다.
