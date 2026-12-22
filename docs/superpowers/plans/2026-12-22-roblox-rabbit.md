# 로블록스 토끼 잡기 구현 계획

**Spec:** docs/superpowers/specs/2026-12-22-roblox-rabbit-design.md

1. `src/shared/Config.luau`, `GameRules.luau`, `RabbitMotion.luau`: 로블록스 API를 쓰지 않는 규칙. `tests/rules.luau`로 검사.
2. `tools/generate-map.mjs` → `src/map/Map.model.json`: 들판, 울타리, 농장 12곳. Studio에서 편집 가능.
3. `src/server/`: `PlayerData`(저장·돈·구매), `Farms`(농장 표시), `Rabbits`(이동·잡기), `Main.server`(연결).
4. `src/client/`: `Hud.client`(화면), `RabbitVisuals.client`(토끼 모습).
5. Rojo로 `RabbitCatch.rbxl` 빌드, 다시 풀어서 구성 확인. 실제 플레이 확인은 사용자의 Studio에서.

## 특히 확인할 것
- 저장 불러오기 실패 시 기존 기록을 덮어쓰지 않는다.
- 훈련 원격 호출을 연타해도 속도 제한을 넘지 못한다.
- 농장이 꽉 찼을 때 같거나 낮은 등급은 들어가지 않는다.
- 손상된 저장 데이터(NaN, 없는 등급)는 안전한 값으로 바뀐다.
- 기준 속도를 막 넘긴 플레이어는 그 토끼보다 빠르다.
