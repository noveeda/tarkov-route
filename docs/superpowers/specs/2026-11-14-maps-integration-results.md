# 맵 통합(여섯 맵 브랜치) 결과

- 확인일: 2026-11-14
- 브랜치: `noveeda/maps-integration`(main `ad7cd1a`에서 시작). **main에는 병합하지 않았다. 사용자 승인 대기.**
- 합친 브랜치(이 순서, 모두 `--no-ff`): `noveeda/woods-map`, `reserve-map`, `lighthouse-map`, `interchange-map`, `factory-map`, `ground-zero-map`. `noveeda/streets-map`은 사용자 문 찍기 대기라 넣지 않았다.
- 원장: `.superpowers/sdd/2026-11-14-maps-integration/progress.md`(작업 공간, 저장소에 넣지 않음).
- dev: http://localhost:5181

## 충돌과 해결

모든 충돌은 양쪽 기능을 다 살려 풀었다. 지운 기능은 없다.

| 병합 | 파일 | 충돌 | 해결 |
|---|---|---|---|
| reserve | `src/maps/route-maps.ts` | `ROUTE_MAPS` 항목 | woods·reserve 둘 다 둠 |
| lighthouse | `src/maps/route-maps.ts` | `LayerRule`(woods `outside` ↔ lighthouse `paths`), `RouteMap`(woods `noWalkAreas` ↔ lighthouse `objectiveCarry`), import, `ROUTE_MAPS` | 필드·항목 모두 둠 |
| lighthouse | `src/app/RaidPanel.tsx` | 탈출 안내(reserve `conditionalOnlyExits` ↔ lighthouse `exitNoteText`) | `exitNote = exitNoteText(exit)`(조건부 탈출구 조건 문구를 그대로 포함하는 상위 함수) + reserve `condExits` 유지 |
| lighthouse | `src/app/guideCard.ts` | `CardContent`(woods `noWalk?` ↔ lighthouse `carry`) | 둘 다 둠 |
| lighthouse | `tests/app/view.test.ts` | import | 둘 다 |
| lighthouse | `tests/app/mapChoice.test.ts` | 충돌 아님, 시험 실패 | woods 브랜치가 "루트 맵이 아닌 맵" 예로 lighthouse를 썼는데 이제 루트 맵이다. lighthouse는 "Lighthouse Quest Route", 비루트 예는 the-lab("The Lab Map")으로 바꿈 |
| interchange | `src/maps/route-maps.ts` | import, `ROUTE_MAPS` | 모두 둠 |
| factory | `scripts/build-cost-grid.ts` | 화소 판정(woods `outside` ↔ factory `supersample`), 빌드 main(woods `buildMapCostGrid` ↔ factory `cellSize`·`supersample` 인자) | 화소 판정을 `hit()` 하나로 합쳐 outside가 supersample 1·k 두 길 모두에 적용되게 함. 빌드 main은 `buildMapCostGrid(svg, map)`를 쓰고, 이 함수가 맵 설정 `cellSize`(기본 1)·`supersample`(기본 1)을 따른 뒤 `noWalkAreas`를 막음 |
| factory | `src/maps/route-maps.ts` | `LayerRule`(`outside`·`paths` ↔ `rects`), import, `ROUTE_MAPS` | `LayerRule = { ids, cost, strokeWidth?, outside?, paths?, rects? }` |
| factory | `tests/scripts/build-cost-grid.test.ts` | woods 시험 ↔ factory supersample 시험 | 둘 다 두고, 새 시험 "outside 막힘 규칙은 레이어 밖 화소가 하나라도 걸친 칸을 막는다"(supersample 4)를 더함. supersample 길에서 outside를 빼면 실패하는 것을 확인 |
| ground-zero | `src/maps/route-maps.ts` | import, `ROUTE_MAPS` | 모두 둠 |

자동 병합된 공용 파일(`build-quest-data.ts`, `types.ts`, `questRoute.ts`, `view.ts`, `RouteList.tsx`, `GuideCard.tsx`, `MapView.tsx`, `QuestPanel.tsx`, `app.css`)도 각 브랜치의 변경이 모두 남았는지 diff로 확인했다.

## 기준 시험과 생성물

- 병합마다 `npx tsc -b && npx vitest run && npm run lint` 통과(539 → 555 → 572 → 589 → 608 → 620개).
- `data/raw`·`public/data`를 main 체크아웃에서 복사하고 `npm run build:data`(8맵)를 돌렸다. 보정 결과(옮긴 지점 / 10 m 넘게 / 보정 불가)는 각 맵 결과 문서와 같다.
- **생성물이 모두 그대로다**: 쇼어라인·커스텀·`quest-regions.json`은 main 체크아웃 생성물과, 여섯 맵은 각 맵 워크트리 생성물과 `cost-grid.bin`·`distance-matrix.bin`·`map.svg` 바이트가 같고 JSON(`cost-grid`, `distance-matrix`, `guides`, `quests`)은 `builtAt`·`questsBuiltAt`만 다르다.
- 그 뒤 `tsc`·`vitest`(43파일 620개, 건너뜀 0)·`lint`·`build` 통과. 쇼어라인·커스텀 기준 시험(설정 해시, `cost-grid.bin`, `quests.json`)과 각 맵 설정 해시 시험이 바뀌지 않고 통과했다. 병합만으로는 기준이 바뀌지 않았다.
- **기준 갱신 1건(검토 I1 수정)**: 그라운드 제로 설정 해시 `166722687a5ba0b5` → `b813a05bc5dd18c4`. 화면 표시 전용 필드 `undergroundSpawnNote: true`를 더했기 때문이다. 빌드 스크립트가 이 필드를 읽지 않아 생성물은 그대로다. 수정 뒤 `tsc`·`vitest` 622개·`lint` 통과.

## 맵별 확인

루트 검사는 각 맵 워크트리 원장의 `route-check.ts`(퀘스트 하나씩 + 목표 25개 안팎 묶음 × 스폰 무리 전체)를 그대로 돌렸다. 화면은 Orca 브라우저 1400×788에서 맵 선택으로 열고, 퀘스트 5개 + 가운데 스폰으로 루트를 만들었다(쇼어라인은 저장된 루트). 캡처: `data/raw/captures/integration-<맵>.png`. 브라우저 콘솔 오류 없음.

| 맵 | 루트 검사 | 막힌 칸 점 | 비고 | 화면 |
|---|---|---|---|---|
| 쇼어라인 | 기준 시험 | — | 생성물 main과 같음 | 정류장 28 · 4272 m · Tunnel |
| 커스텀 | 기준 시험 | — | 생성물 main과 같음 | 정류장 8 · 1257 m · ZB-1011 |
| 우드 | 2,296회 · 점 1,825,835 | 0 | 못 감 4(Train Depot, 의도) | 정류장 8 · 1602 m · Northern UN Roadblock |
| 리저브 | 1,072회 · 점 143,437 | 0 | 탈출구 없음 1,008(조건부만, 의도) | 정류장 3 · 120 m · 조건부 탈출구만 있음 + 조건 목록 |
| 등대 | 910회 · 점 699,789 | 0 | 섬 루트 26, 섬 길 새는 루트 0, 루트 끝 분포 결과 문서와 같음 | 정류장 4 · 709 m · Armored Train + 탈출 안내 |
| 인터체인지 | 1,170회 · 점 749,608 | 0 | 탈출구 없음·못 감 0 | 정류장 1 · 874 m · Emercom Checkpoint |
| 팩토리 | 748회 · 점 375,032 | 0 | 탈출구 없음·못 감 0 | 정류장 3 · 196 m · Courtyard Gate |
| 그라운드 제로 | 620회 · 점 156,353 | 0 | 탈출구 없음·못 감 0 | 정류장 7 · 1145 m · Police Cordon V-Ex + 조건 |

경로 점 수는 각 맵 결과 문서 값과 같다(인터체인지 원장의 748,484는 그 브랜치 검토 수정 전 값). 최대 계산 시간은 우드 퀘스트 하나 209 ms(브라우저·빌드와 동시에 돌려 원래 133.6 ms보다 느림), 나머지 90 ms 안. 기준 1,500 ms.

## 검토

검토 워커(Orca, Claude `claude-opus-5-5`, 보고만 함)가 `main...HEAD`를 봤다. 여섯 브랜치가 공용 파일에 더하고 지운 줄을 HEAD와 기계적으로 대조했고, 충돌을 푼 파일과 자동 병합된 파일을 브랜치 diff와 나란히 읽었다. **사라지거나 약해진 맵 기능은 없었다.** Critical 0, Important 1, Minor 4. 보고서: `.superpowers/sdd/2026-11-14-maps-integration/review-report.md`.

### 고친 것

- **I1 지하 스폰 툴팁이 리저브·팩토리에 새로 붙음**(통합이 만든 새 동작): 그라운드 제로가 넣은 "지하" 표기가 모든 맵에 붙어, 리저브 4무리·팩토리 6무리에도 나왔다. 두 맵의 스폰 층 판정은 아무도 확인하지 않았다. 리저브는 지상 스폰이 높이 −5~−11인데, 높이 12.6(지상보다 20 m 위) 스폰이 Bunkers 범위(−10000~18)에 걸려 지하로 잡히므로 판정이 틀린 예가 분명하다. → `RouteMap.undergroundSpawnNote`(선택)를 더하고 그라운드 제로만 켰다. 시험 2개(RED→GREEN)를 더했다. 브라우저 확인 결과, 그라운드 제로 지하 툴팁은 스폰 4·8·9·10·14로 데이터와 같고 리저브·팩토리는 0이다. 그라운드 제로 결과 문서의 "지하 스폰이 있는 다른 맵에도 같이 붙는다"는 이제 맞지 않는다. 맵별로 켜는 방식으로 바뀌었다.
- **M1** `buildMapCostGrid`의 `cellSize` 인자를 없앴다. 칸 크기와 supersample을 모두 맵 설정에서만 받는다.
- **M3** `LayerRule` 주석에 좌표계를 한 줄 적었다. `rects`는 원본 SVG 좌표이고 `paths`·`NoWalkArea.rect`는 평면 좌표다.
- 고친 뒤 우드·팩토리 `cost-grid.bin`을 다시 만들었고, 각 맵 워크트리 생성물과 바이트가 같다.

### 미룬 것 (Minor)

- **M2** 우드 말고 다른 맵 시험은 빌드 함수(`buildMapCostGrid`) 대신 `buildCostGrid`에 인자를 옮겨 적어 쓴다. 지금은 결과가 같다. 어느 맵에 `noWalkAreas`·`cellSize`·`supersample`이 새로 붙으면 시험만 옛 격자를 보게 된다.
- **M4** `mapChoice` 시험의 비루트 맵 예가 the-lab으로 하드코딩돼 있다. 랩이 루트 맵이 되면 다시 깨진다.

## 남은 것

- 사용자 확인 뒤 main 병합.
- **사용자 확인**: 리저브·팩토리 스폰 툴팁에도 "지하"를 붙일지. 켜려면 그 맵의 `floorOf` 스폰 판정부터 확인해야 한다. 리저브 높이 12.6 스폰은 지금 판정으로 지하가 된다.
- 스트리트(`noveeda/streets-map`)는 사용자 문 찍기 뒤 따로 합친다. 공용 코드(`build-cost-grid.ts` 지상 벽, `route-maps.ts` `GroundWalls` 등)가 이 브랜치와 겹친다.
- 각 맵 결과 문서의 미룬 항목은 그대로다.
