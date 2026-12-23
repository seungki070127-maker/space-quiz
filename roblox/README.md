# 토끼 잡기 (로블록스)

훈련으로 속도를 올려 높은 등급의 토끼를 잡고, 토끼가 벌어온 돈으로 훈련 효율을 높이는 게임입니다.

## 시작하기
1. `RabbitCatch.rbxl`을 Roblox Studio에서 엽니다.
2. **Play(F5)** 를 누릅니다. 훈련은 화면 아래 버튼이나 F키입니다.
3. 저장까지 시험하려면 게임을 게시한 뒤 **Game Settings → Security → Enable Studio Access to API Services** 를 켭니다. 켜기 전에는 "저장되지 않아요" 알림이 뜨는 것이 정상입니다.
4. 농장이 12곳이므로 최대 인원은 12명 이하로 설정합니다.

## 어디를 고치나
| 하고 싶은 일 | Studio 위치 |
|---|---|
| 등급·필요 속도·수입·가격 바꾸기 | ReplicatedStorage › Shared › Config |
| 훈련·구매·교체 규칙 | ReplicatedStorage › Shared › GameRules |
| 토끼가 도망가는 방식 | ReplicatedStorage › Shared › RabbitMotion |
| 저장, 자동 수입 | ServerScriptService › Server › PlayerData |
| 잡기 판정, 다시 나타나기 | ServerScriptService › Server › Rabbits |
| 버튼과 화면 | StarterPlayerScripts › Client › Hud |
| 토끼 생김새 | StarterPlayerScripts › Client › RabbitVisuals |
| 맵 | Workspace › Map (토끼 활동 범위는 Field의 크기와 위치) |

## 개발용
- 빌드: `rojo build -o RabbitCatch.rbxl`
- 규칙 테스트: `lune run tests/rules.luau`
- Studio에서 고친 내용은 이 폴더에 자동으로 돌아오지 않습니다. 다시 빌드하면 Studio에서 고친 내용이 없는 파일이 만들어집니다.

## 무인도 모델

- `assets/Island.rbxm`: Studio의 탐색기에서 Workspace를 마우스 오른쪽 단추로 누르고 "파일에서 삽입"으로 넣는다. 끝에서 끝까지 160스터드(기본 속도 16으로 10초), 야자나무 7그루.
- 모양을 바꾸려면 `tools/generate-island.mjs`를 고치고 `node tools/generate-island.mjs`, `rojo build island.project.json -o assets/Island.rbxm`을 차례로 실행한다.
- 아직 토끼 잡기 게임의 맵에는 연결하지 않았다.
