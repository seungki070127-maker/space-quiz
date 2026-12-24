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
| 농장·시작 자리·바깥 벽 | Workspace › Map |
| 섬 땅 모양, 토끼가 다닐 수 있는 곳 | Workspace › Island › IslandShape |

## 개발용
- 빌드: `rojo build -o RabbitCatch.rbxl`
- 규칙 테스트: `lune run tests/rules.luau`
- Studio에서 고친 내용은 이 폴더에 자동으로 돌아오지 않습니다. 다시 빌드하면 Studio에서 고친 내용이 없는 파일이 만들어집니다.

## 무인도 맵

사용자가 준 참고 화면(부드러운 Terrain, 분홍빛 모래, 바위 구덩이·동굴)의 스타일로 만들었다. 난파선과 부두는 사용자 요청으로 뺐다. 가장 먼 두 해안 사이가 160스터드(기본 속도 16으로 10초).

- 게임(`RabbitCatch.rbxl`)에 연결되어 있다. 토끼는 섬 위만 다니고(바다·동굴 제외), 농장 12곳은 섬 둘레의 작은 모래섬에 있다. 맵은 `lune run tools/generate-map`으로 만든다.
- `assets/Island.rbxm`: 섬만 다른 게임에 넣을 때 쓴다. Studio 탐색기에서 Workspace를 마우스 오른쪽 단추로 누르고 "파일에서 삽입"으로 넣는다.
- 땅과 바다는 Terrain이라 모델에 담기지 않는다. 게임을 시작하면 `BuildOnStart`가 만든다. 편집 화면에서 미리 만들려면 명령 모음에 `require(workspace.Island.TerrainBuilder).build()`를 입력한다. x·z ±256, y -20~40의 기존 지형은 덮어쓴다. 저장한 뒤 농장(Plots)을 옮겼다면 이 명령을 다시 실행해야 모래섬도 옮겨진다.
- 해안은 너비 13스터드의 모래사장이 빙 두르고, 물속에서 섬 가운데까지 턱 없이 완만하게 올라간다(`BeachWidth`). 땅 모양을 바꾸면 `TerrainBuilder.Version`을 1 올린다.
- 땅 모양은 `island/IslandShape.luau`, 색과 물은 `island/TerrainBuilder.luau`, 소품은 `tools/generate-island.mjs`에서 고친다. 고친 뒤 `node tools/generate-island.mjs`(lune 필요), `rojo build island.project.json -o assets/Island.rbxm`을 차례로 실행한다.
