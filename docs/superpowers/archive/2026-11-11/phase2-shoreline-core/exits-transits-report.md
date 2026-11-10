# 탈출구·맵 이동 반영 보고 (8ef2c46..bc481b1)

- 기준: EFT Library(eftlibrary.com/map-of-tarkov/shoreline, 2026-11-10 확인). 손으로 옮긴 정적 표 `src/maps/shoreline.ts`에 출처 주석을 달았다. 빌드할 때 스크래핑하지 않고, 이미지·지도도 쓰지 않는다. 위치는 tarkov.dev 원본 그대로다.
- 리뷰: Orca 리뷰 워커(claude, `claude-opus-5-5`, effort xhigh, dispatch `ctx_4c826cafe77c`). 보고만 했다. Critical 0, Important 2, Minor 4. 전문은 `exits-transits-review.md`에 있다.

## 커밋

| 커밋 | 내용 |
|---|---|
| `d668638` | 탈출구 표(제외 3개, 조건 문구 5개)와 `MapData.transits`(맵 이동 4개, 지점 아님). 빌드 테스트 |
| `e572a03` | 지도에 맵 이동 표시: 빨간 겹화살표 SVG(`--transit: #d9534f`), 이름 "<맵> »", 툴팁 "<맵>으로/로 이동" + 조건, 범례 "맵 이동". 루트 전후 늘 보이고, 루트 후보가 아니다 |
| `162cda2` | 리뷰 I1: `transits`가 없는 예전 quests.json은 `loadData`가 다시 빌드하라는 안내와 함께 거부한다(전에는 화면 전체가 비었다) |
| `d0115bd` | 리뷰 I2·M3: 조건 없는 탈출구도 표(`SHORELINE_EXIT_UNCONDITIONAL`)에 적는다. 표와 원본이 어긋나면 `build:quests`가 멈춘다(`curatedTableMismatches`). 협동 탈출 자동 문구를 표 문구와 같게 맞췄다 |
| `bc481b1` | 리뷰 M1·M4: 쇄빙선 이름을 겹화살표 왼쪽에 둔다(아래에 두면 Pier Boat 표지에 깔렸다). 탈출구와 맵 이동의 겹치는 CSS를 합쳤다 |

## 데이터 (다시 생성함)

- `npm run build:quests` → `npm run build:matrix`. `distance-matrix.json`의 `n`은 135이고, `questsBuiltAt`이 `builtAt`과 같다. 새 표 검사를 실제 원본이 통과한다.
- 지점은 135개다(스폰 26, 목표 100, 탈출구 9). 전에는 탈출구가 12개였고, 3개를 빼서 탈출구 지점 번호가 바뀌었다.
- 탈출구 9개 (지점 id, 원본 키, 표시 이름):
  - 조건 없음: 127 `Tunnel`, 129 `Lighthouse_pass` (Path to Lighthouse), 130 `Road to Customs`, 131 `Road_at_railbridge` (Railway bridge)
  - 조건부:
    - 126 `RedRebel_alp` (Climber's Trail): "Red Rebel 아이스 픽 + 파라코드 · 방탄조끼 미장착"
    - 128 `Smugglers_Trail_coop`: "협동 탈출 (스캐브 + PMC)"
    - 132 `Pier Boat`: "확률 개방 (초록 신호탄 = 열림)"
    - 133 `shoreline_secret_heartbeat` (Mountain Bunker): "Heartbeat 암호 쪽지 필요"
    - 134 `Shorl_V-Ex` (Road to North V-Ex): "1인당 5,000루블 (최대 5명, 스캐브 카르마에 따라 변동) · 1회용"
  - 뺀 것(지점 없음): `Alpinist` (Cliff Descent), `Rock Passage`, `CCP Temporary`. 원본에서 `Alpinist`를 탈출구로 요구하는 퀘스트는 리저브 목표 하나뿐이라, 쇼어라인 데이터에는 영향이 없다.
- 맵 이동 4개 (`transits`, 지점 아님):

  | 대상 | 트랜짓 id | 층 | 조건 |
  |---|---|---|---|
  | 등대 | 24 | 지상 | 레이드 시작 1분 후 · 등대로 가는 길 탈출구 앞 |
  | 터미널 | 25 | 지상 | 레이드 시작 1분 후, 21:00~06:00 · 항구 인터폰에 출입 아이템 제시 필요 |
  | 미궁 | 43 | 지하 | 레이드 시작 1분 후 · 1인당 출입 아이템 · 서관 지하, Knossos LLC 시설 키 필요 |
  | 쇄빙선 | 51 | 지상 | 레이드 시작 1분 후 · 1인당 Sudak-Tudak 선박 수리 키트 (최대 3명) · 스토리 Boreas 진행으로 해금 |

## 화면 확인 (Orca 내장 브라우저, 따로 연 탭. 5173 서버는 건드리지 않았다)

- 루트 전 화면: 맵 이동 표지 4개, 이름 4개(등대 », 터미널 », 미궁 », 쇄빙선 »), 탈출구 9개가 보인다. 범례에 "맵 이동"이 있다.
- 툴팁 4개가 위 표의 문구와 같다: "등대로 이동", "터미널로 이동", "미궁으로 이동", "쇄빙선으로 이동" 다음 줄에 조건.
- 이름 위치: 줌 −1, −0.5, 0에서 이름이 다른 표지나 글자와 겹치는 넓이를 쟀다. 아래가 셋에게 가장 좋고, 쇄빙선만 왼쪽이 낫다(어느 줌에서도 겹치지 않음).

## 검사 (bc481b1)

- `npx tsc -b`: 오류 없음
- `npm test`: 15개 파일, 205개 통과(전 197개). 제외, 정확한 문구, 표가 원본 통행료를 대신하는 경우, 트랜짓 배열, 이동할 맵이 없을 때 빌드가 멈추는 경우, 표와 원본 맞춰 보기, 예전 quests.json 거부, 로/으로 선택을 테스트한다.
- `npm run lint`: 경고 0, 오류 0
- `npm run build`: 성공(index 397.51 kB)

## 남긴 것 (메인 탭 판단)

- **M1 일부**: 등대 겹화살표 자체가 "Path to Lighthouse" 이름 일부를 덮고, 미궁·쇄빙선 표지가 "서관"·"선착장" 지명에 걸친다. 둘 다 원본 좌표 그대로라 이름 위치로는 풀 수 없다. 줌을 키우면 사라진다.
- **M2**: 설계서가 이번 결정과 맞지 않는다. 고칠 곳은 83행(출처 표에 `Map.transits`와 EFT Library 표 추가), 192행(강조색 예외에 맵 이동 빨강 추가), 207-208행(스폰 선택 후에도 맵 이동은 보임)이다. 설계서 갱신은 메인 탭이 정한다. `--transit`은 `--warn`과 같은 빨강이다. 요청한 예시 색을 따랐고, 토큰은 따로 두었다.
- 범위 밖 (리뷰어 참고):
  - Climber's Trail(y −1)이 층 규칙 때문에 "2층"으로 나온다.
  - 탈출구 이름은 여전히 영어다(지난 리뷰 M1).
- 사용자 탭(5173): 데이터와 코드가 바뀌었다. 핫 리로드만 된 상태에서는 예전 데이터로 그리다 오류가 날 수 있으니 새로고침해야 한다.
