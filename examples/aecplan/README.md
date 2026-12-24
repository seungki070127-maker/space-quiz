# AEC Plan Elev Sample 평면도 — 미니 CAD로 따라 그리기

사용자가 보낸 AutoCAD 2023 화면(`AEC Plan Elev Sample.dwg`, [평면도][2D 와이어프레임])을 미니 CAD에서 같은 구성으로 다시 그렸습니다.
원본 dwg는 없어서 **스크린샷 픽셀 좌표를 그대로 옮겨**(월드 X = px × 10, Y = (560 − py) × 10) 배치를 맞췄습니다.

| 파일 | 내용 |
|---|---|
| `make-script.js` | 스크립트 생성기 (`node examples/aecplan/make-script.js`) |
| `aecplan.scr` | 미니 CAD · AutoCAD 공용 스크립트 (658줄) |
| `minicad-result.png` | 미니 CAD 실행 결과 (어두운 테마) |

실행 방법: 미니 CAD 명령 `SCRIPT` → `aecplan.scr`. AutoCAD에서도 `SCRIPT`로 같은 파일이 돌아가도록 명령행 형식으로 썼습니다.

## 그린 것과 사용한 도구

| 내용 | 도면층(색) | 명령 |
|---|---|---|
| 기준선 14 × 8개 | A-GRID (3 초록) | `LINE` |
| 기준선 기호 ①~⑭, Ⓐ~Ⓗ (위·아래·왼쪽·오른쪽) | A-GRID-IDEN (3) | `CIRCLE`, `TEXT J MC` |
| 외벽 이중선 (본동 · 오른쪽 위 동 · 아래 돌출부), 복도 | A-WALL (2 노랑) | `RECTANG`, `LINE` |
| 칸막이 벽 | A-WALL-PRTN (202 보라) | `LINE` |
| 여닫이 문 21개 | A-DOOR (2) | 블록 `DOOR`(`LINE` + `ARC C`) → `-INSERT`(회전 0°/180°) |
| 침대·협탁·세면대 가구 | A-FURN (3) | 블록 `UNIT` → `-INSERT` |
| 방 이름표 27개 (A101~A120, A201~A203, A301~A304) | A-AREA-IDEN (3), A-AREA-IDEN-NUMB (2) | 블록 `TAG` → `-INSERT`, `TEXT J MC` |
| 계단 2곳 (디딤판 · 손잡이 · 화살표) | A-FLOR-STRS (7) | `RECTANG`, `LINE` → `-ARRAY`(행 12·16), `PLINE` |
| 승강기 2대 (X 표시) | A-FLOR-EVTR (7) | `RECTANG`, `LINE` |
| 로비 둥근 경계 | A-AREA-IDEN | `RECTANG F`(모깎기) |
| 45° 사선 동 | A-WALL · PRTN · FURN · AREA · GLAZ | 옆에 그린 뒤 `ROTATE`(W 창 선택) 45° → `MOVE`(P 이전 선택) |
| 입면 표시 (마름모 + 화살) | A-ELEV-IDEN (3) | `PLINE`, `LINE` |
| 치수: 위·아래 연속 + 전체, 왼쪽 연속 + 전체, 오른쪽 연속 (피트-인치, 건축 눈금) | A-ANNO-DIMS (1 빨강) | `DIMSCALE 20`, `DIMLUNIT 4`, `DIMBLK _ARCHTICK`, `DIMDLE`, `DIMLINEAR`, `DIMCONTINUE` |
| 보기 · 현재 도면층 | — | `-VIEW TOP`, `VSCURRENT 2`, `ZOOM` 창, `-LAYER S TEXT` |

## 이번에 미니 CAD에 더하거나 고친 것

- **뷰포트 컨트롤 표시**: 화면 왼쪽 위에 `[−][평면도][2D 와이어프레임]`이 AutoCAD처럼 보입니다.
  - 뷰 이름은 평면도·정면도·남동 등각투영 등으로, 표시 스타일 이름과 함께 바뀝니다.
  - `VPCONTROL 0/1`로 끄고 켭니다.
- **`DIMSCALE`**: AutoCAD와 같은 "전체 축척"입니다. 새 치수의 문자와 화살표 크기에 곱합니다.
  - 측정값에 곱하는 배수는 따로 `DIMLFAC`로 둡니다.
  - `DIMTXT`도 받습니다.
- **건축 치수**:
  - 치수 단위 `DIMLUNIT`: 1 과학 / 2 십진 / 3 공학 / 4 건축(피트-인치) / 5 분수. 도면 단위와 따로 정할 수 있습니다.
  - 화살촉 `DIMBLK`: 닫고 채움 / ARCHTICK 건축 눈금 / OBLIQUE 사선 / DOT 점 / OPEN 열림 / NONE 없음.
  - 그 밖의 변수: `DIMTSZ`, `DIMDLE`(사선 밖 치수선 연장), `DIMASZ`, `DIMDEC`, `LUNITS`.
  - 치수 스타일 관리자(`DIMSTYLE`)에도 "화살촉", "치수 단위", "사선일 때 치수선 연장" 칸을 더했습니다.
- **`DIMCONTINUE`·`DIMBASELINE` 끝내기**: AutoCAD처럼 엔터를 두 번 칩니다. 첫 엔터에서 "연속 치수 선택:"이 나오고, 다음 엔터에서 끝납니다.

## 똑같이 안 되는 곳

1. **원본 도면 그 자체가 아닙니다.**
   - 원본 `AEC Plan Elev Sample.dwg`가 없어 낮은 해상도 스크린샷을 보고 배치를 따라 그렸습니다.
   - 방 개수·가구 모양·치수 값·기준선 번호는 비슷하게 만든 것이고, 실제 샘플의 값과 다릅니다.
   - 미니 CAD는 **DWG를 열 수 없습니다**(DXF만 가져오기).
   - 완전히 같게 하려면 AutoCAD에서 그 도면을 `다른 이름으로 저장 → DXF`로 저장해 미니 CAD `IMPORT`로 여는 방법이 있습니다.
   - 그래도 미니 CAD가 모르는 객체(AEC 객체, 프록시, 일부 MLINE·필드·동적 블록 매개변수 등)는 빠지거나 단순해질 수 있습니다.
2. ~~치수 모양~~ → **추가했습니다 (2026-12-24)**: 원본처럼 **피트-인치 치수(예: 29'-2")와 건축 눈금(사선) 끝 표시**로 그립니다.
   - 스크립트에 `DIMLUNIT 4`, `DIMBLK _ARCHTICK`, `DIMDLE 1.25`를 넣었습니다.
   - 도면 단위는 인치로 봅니다.
   - 치수 숫자는 여전히 스크린샷에서 추정한 길이라 원본 값과 다릅니다.
3. **둥근 사각형**: `RECTANG F`의 모서리는 미니 CAD에서 짧은 선분들로 저장됩니다. AutoCAD는 폴리선 호(bulge)로 저장합니다. 보기는 같지만, DXF로 내보내면 점이 많아집니다.
4. **화면 차이**:
   - 문서 탭 이름이 `Drawing1*`로 나옵니다(원본: `AEC Plan Elev Sample*`). 스크립트로는 문서 이름을 바꿀 수 없습니다.
   - 리본은 AutoCAD 2025 배치를 따라 만들어서 2023 화면과 버튼 위치가 조금 다릅니다.
   - 오른쪽 위의 뷰 큐브 대신 미니 CAD의 방향 버튼판이 있습니다.
5. **AutoCAD에서는 실행해 보지 못했습니다**: 같은 스크립트를 AutoCAD에서 돌리는 것은 확인하지 못했습니다. 멈추는 줄이 있으면 알려 주세요.
