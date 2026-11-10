# 다른 맵 지도 불러오기 보고 (2026-11-11)

브랜치 `noveeda/multi-map-base` (기준 `noveeda/phase3-mission-cards` = 0bf1b8a). 맵만, 퀘스트는 아직 없다.

## 한 일

| 항목 | 파일 |
|---|---|
| 좌표 일반화(rotation 0/90/180/270, svgBounds, transform 부호), 타일 정렬 변환 | `src/engine/coords.ts` |
| 맵 표(11개): id, 한국어 이름, SVG/타일 주소, bounds, svgBounds, rotation, transform, heightRange, layers, labels, routable | `src/maps/registry.ts`, `src/maps/registry-data.ts` |
| 지도 그림 받기 + 원본 대조 | `scripts/build-maps.ts`, `npm run build:maps` (`build:data` 끝에 붙음) |
| 맵 선택(왼쪽 패널 머리글, localStorage 저장) | `src/app/MapSelect.tsx`, `src/app/mapChoice.ts`, `src/app/Root.tsx` |
| 쇼어라인 외 맵 화면(지도 + 영어 지명 + 출처, 양쪽 패널 "이 맵의 퀘스트는 준비 중입니다") | `src/app/MapPreview.tsx`, `src/app/maps.css` |
| 기존 파일 변경은 최소: `main.tsx`(Root), `App.tsx`·`Planner.tsx`·`QuestPanel.tsx`(선택 상자 prop 전달), `package.json`(스크립트) | |

`MapView.tsx`는 건드리지 않았다. 쇼어라인 화면은 그대로이고, 다른 맵은 새 컴포넌트(`MapPreview`)가 그린다.
(MapView는 마커·루트 전부가 쇼어라인 데이터에 묶여 있어 MapConfig를 받게 바꾸는 것보다 분리하는 편이 충돌이 적다.)

## 좌표 (tarkov-dev와 대조)

- tarkov-dev `src/pages/map/index.jsx`의 `getCRS`/`applyRotation`을 읽고 옮겼다:
  `(rx, ry) = (x cos − z sin, x sin + z cos)`, 화면 = `(t0·rx + t1, −t2·ry + t3)`, SVG는 svgBounds 두 모서리를 옮긴 사각형을 채운다.
- 이 앱의 평면 좌표: 원점 = svgBounds의 화면 왼쪽 위, 단위 1 = 1m. 배율·여백은 그림과 좌표에 똑같이 걸리므로 부호만 쓴다.
- 90도 단위 cos/sin은 정수로 써서 부동소수점 오차를 없앴다. 쇼어라인 결과는 비트 단위로 같다(기존 테스트 그대로 통과).
- 테스트: rotation마다 tarkov-dev 식을 그대로 옮긴 기준 계산과 화면 점을 비교(transform 부호 +/− 포함), 모서리·크기, 왕복, 방향, 실제 맵(팩토리 90, 랩 270, 쇼어라인, 리저브)의 모든 라벨.
- 리저브는 svgBounds가 bounds와 달라 원점이 svgBounds 모서리다. 모든 SVG의 viewBox 비율이 평면 비율과 1% 안에서 맞는다(`build:maps`가 2% 넘으면 멈춤).

## 지도 그림

- SVG 9개(그라운드 제로, 커스텀, 스오타, 인터체인지, 리저브, 팩토리, 우드, 등대, 터미널)를 `data/raw/<Name>.svg`에 받아 `public/data/<id>/map.svg`로 둔다. 둘 다 gitignore.
- tarkov-dev는 기본 층(svgLayer, data-keep-with-group) 외의 맨 위 그룹을 숨긴다. `<img>`에는 바깥 CSS가 닿지 않으므로 SVG 안에 `<style>#id{display:none}</style>`만 넣어 숨긴다(원본 내용은 그대로).
  예: 팩토리는 지하·2·3층, 인터체인지는 2·3층을 숨긴다. 층 바꾸기는 나중 일(layers 보존).
- 쇼어라인 `map.svg`는 지금처럼 `build:grid`가 원본 그대로 복사한다(손대지 않음). 그래서 쇼어라인은 지금도 모든 층이 겹쳐 보인다. 바꿀지는 결정 필요.
- `build:maps`는 원본 maps.json을 받아(`data/raw/tarkov-dev/maps.json`) 표와 비교하고 어긋나면 멈춘다(bounds, svgBounds, rotation, transform, SVG·타일 주소, svgLayer, heightRange, zoom, 라벨 전체, 층 이름).
- 랩: SVG가 없어 tarkov-dev 타일(`assets.tarkov.dev/maps/labs_v4/1st/{z}/{x}/{y}.png`, 175px)을 그대로 불러 보기만 한다. `routable: false`. 타일은 내려받거나 저장하지 않는다.

## 지명 라벨

- maps.json 원문(영어), 크기(size %)와 기울기(rotation, 스오타 거리 이름 등) 반영.
- tarkov-dev가 층을 고르지 않은 화면에서 숨기는 라벨은 숨긴다(`isOnBaseLevel`, markerIsOnActiveLayer 이식). 예: 팩토리 27개 중 16개, 인터체인지 77개 중 14개(몰 2·3층 가게 이름 63개 숨김), 랩 31개 중 19개.
- tarkov-dev는 인터체인지에서 "2nd Floor" 층을 기본으로 켜지만(show: true), 이 앱은 모든 맵에서 기본 층만 보인다.
- 터미널은 원본에 라벨이 없다(0개).
- 원본의 rotation 일부가 문자열("6")이라 표에는 숫자로 옮겼다.

## 라이선스 (타일)

조사한 것만 적는다.
- tarkov-dev 저장소(코드, `src/data/maps.json`): MIT (`LICENSE`, Copyright 2019 Oskar Risberg).
- SVG 지도(the-hideout/tarkov-dev-svg-maps): CC BY-NC-SA 4.0 + 치트·레이더류 사용 금지 조항(README "License & Use Restrictions").
- 타일 이미지(assets.tarkov.dev/maps/...png): **라이선스 표기를 찾지 못했다.** 확인한 곳: tarkov-dev README, LICENSE, about 페이지 소스, map 페이지 소스·CSS, the-hideout 조직 저장소 목록. `the-hideout/leaflet-tiles`(GPL-3.0)는 이미지로 타일을 만드는 도구의 코드 라이선스이고 타일 그림 자체의 라이선스가 아니다. maps.json의 랩 author는 "Tarkov.dev".
- 그래서 랩 화면 출처 표기는 "지도 타일·데이터: tarkov.dev · Escape from Tarkov © Battlestate Games"로 하고 CC 표기는 붙이지 않았다. 공개 배포 전에 tarkov.dev 쪽에 확인이 필요하다.

## 검증

- `npx tsc -b`, `npm test`(21 파일 320개), `npm run lint`, `npm run build` 모두 통과(검토 수정 후 다시 확인).
- 새 테스트: `tests/engine/coords.test.ts`(rotation별), `tests/maps/registry.test.ts`(11개 완비, 랩 타일, 리저브 svgBounds, SVG 맵마다 기본 층 라벨이 그림 안, isOnBaseLevel), `tests/scripts/build-maps.test.ts`(원본 대조, 층 숨기기, 비율), `tests/app/mapChoice.test.ts`(저장·복원·예외).
- Orca 내장 브라우저에서 11개 맵 모두 확인(1500×850). 화면: `data/raw/captures/<id>.png`.
  라벨 위치 확인 예: 커스텀 Big Red·Dorms·Fortress, 팩토리(90도) Silos가 사일로 위·Boilers가 보일러 위, 랩(270도 타일) Server Room이 서버 랙 위·Parking이 차 위, 리저브(svgBounds) Tarmac이 헬기 위·K 건물들, 스오타 거리 이름이 거리 따라 세로로.
- 쇼어라인: 선택 상자 외 기존 화면 그대로(스폰 27, 라벨 33). 새로고침 후 고른 맵 유지(localStorage `tarkov-route.v1.map`).
- 개발 서버: http://localhost:5180/ (Orca 터미널 dev-maps).

## 검토 (별도 Claude 워커, 보고만)

Critical 0, Important 0, Minor 9. 좌표·타일 변환, 쇼어라인 동일성, isOnBaseLevel 이식, 표와 원본 일치(층 범위·라벨 전체), HTML 주입, Leaflet 수명은 문제 없다고 확인.
고친 것(551d18e):
- build:maps 원본 대조가 층 이름만 보던 것을 층 전체(extents, show, svgLayer, tilePath)와 tileSize까지 보게 함.
- 숨길 층 id가 CSS 선택자로 못 쓰는 모양이면 멈춤(하나라도 틀리면 규칙 전체가 무시되어 모든 층이 겹치므로).
- 낮은 화면에서 지도 전체가 안 들어가던 것(getBoundsZoom이 0에서 잘림) 수정. 900×320에서 등대가 칸 안에 들어오는 것 확인(`data/raw/captures/lighthouse-small.png`).
- 쇼어라인 "데이터 불러오는 중" 화면에도 맵 선택 상자.
- 인터체인지는 기본 층만 보인다는 결정을 테스트로 고정.
남긴 것(Minor):
- 쇼어라인으로 돌아올 때마다 Worker를 새로 띄워 데이터를 다시 읽는다(동작은 맞고 비용만 있음).
- 원본 SVG를 같은 출처로 그대로 내보낸다(`<img>` 안에서는 스크립트가 돌지 않음. 파일을 직접 열 때만 해당. 쇼어라인도 같은 방식).
- maxBounds 없음(tarkov-dev는 bounds 1.5배로 묶음). 지도를 화면 밖으로 끌 수 있다.
- Root·MapPreview 화면 테스트 없음(컴포넌트 테스트 환경이 아직 없다).

## 남은 것 / 결정 필요

- 쇼어라인 지도 그림도 다른 맵처럼 기본 층만 보일지.
- 랩 타일 라이선스 확인.
- 지명 한국어 이름, 층 바꾸기, 다른 맵 비용 격자·퀘스트.
