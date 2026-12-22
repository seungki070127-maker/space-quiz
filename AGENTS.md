# Project rules

- Keep this as a self-contained static app in `index.html`; do not add a server, framework, or external dependencies.
- Keep user-facing text in Korean and preserve the quiz's current behavior unless a change is requested.
- Use semantic, keyboard-accessible HTML and maintain responsive layout, reduced-motion support, and `prefers-color-scheme` styling.
- Keep CSS and JavaScript with the page; organize quiz content as data and avoid unsafe HTML insertion for dynamic text.
- After behavior changes, smoke-test the page in the integrated browser, including answer feedback, score/progress, and the results/restart flow.

# 미니 CAD

- 미니 CAD(`cad.html`, 테스트 `tests/cad.test.js`·`tests/cad2.test.js`·`tests/cad3.test.js`)의 작업 기록과 대화 요약은 `docs/미니CAD-작업기록.md`에 있다. 미니 CAD 작업을 시작할 때 먼저 읽고, 작업이 끝나면 이 파일에 이어서 기록한다.
- 사용자가 준 AutoCAD 기능 참고 문서는 `docs/AutoCAD-기능분류표.md`에 있다(그리기·수정·정밀 제도·레이어·주석·블록·3D·출력·자동화 등 19개 분야). 미니 CAD에 기능을 더할 때 이 표의 명령어 이름과 분류를 기준으로 삼는다.
- 소방서 북카페 예제(AutoCAD·미니 CAD 공용 스크립트, 사용한 도구·차이점)는 `examples/bookcafe/`에 있다.
- 하단 상태 표시줄·객체 스냅 메뉴 참고 문서는 `docs/AutoCAD-상태표시줄.md`에 있다. 상태 표시줄을 고칠 때 이 문서의 항목과 순서를 기준으로 삼는다.
- 사용자 지시(2026-12-21): 미니 CAD 작업이 끝나 테스트(`tests/cad.test.js`·`tests/cad2.test.js`·`tests/cad3.test.js`)가 모두 통과하면, 따로 묻지 않고 작업 브랜치를 메인에 합쳐 푸시하고 아티팩트(slug `7ecb6f27-5256-4a6f-849d-4b44956b75a9`, https://claude.ai/artifact/Gf7e2SSvG9KEnaYrfz7Poe)를 `cad.html`(index.html로)로 업데이트한다. 테스트가 실패하면 합치지 않고 알린다.

# 로블록스 토끼 잡기

- `roblox/`는 웹앱과 별개인 로블록스 게임이다. 위의 정적 웹앱 규칙은 적용하지 않는다. 설명은 `roblox/README.md`, 설계는 `docs/superpowers/specs/2026-12-22-roblox-rabbit-design.md`를 본다.
- 사용자는 Roblox Studio로 직접 개발한다. 코드는 Luau로 쓰고, 고친 뒤 `lune run tests/rules.luau`와 `rojo build -o RabbitCatch.rbxl`을 실행한다.
- 사용자에게는 한국어로 설명한다.
