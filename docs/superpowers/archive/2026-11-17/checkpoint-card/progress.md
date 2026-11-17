# checkpoint-card (2026-11-17)

- 용어: 화면 문구 "정류장" → "체크포인트" (범례, 상단 막대, 다음 체크포인트까지 거리, 층 전환 툴팁). 지명 "버스 정류장"은 그대로.
- 자동 카드: `src/app/autoCard.ts`(순수 규칙) + `MapView.tsx` effect. 체크포인트(objectiveId@poiId)가 바뀔 때만 고정 카드를 연다.
  닫은 체크포인트는 다시 열지 않고, 가이드(사진·위키 쪽) 없는 미션·루트 전·끄기에서는 열지 않는다. 지도는 움직이지 않는다.
- 켜기/끄기: 지도 상단 막대 "카드 자동 열기"(기본 켬, localStorage `tarkov-route.v1.autoCard`).
- 시험: tests/app/autoCard.test.ts (9건).
- 확인: 5186에서 스폰 → 자동 카드 01 → [완료] 02 → 닫기(재오픈 없음) → [패스] 03, 세로 1080×1920에서 카드가 지도 칸 안.

## 상인 순서 마무리 (2026-11-17)
- `ProgressSettings.tsx`의 `TRADER_ORDER` 한 곳을 "끝낸 퀘스트" 상인별 묶음(`traderGroups`)과 우호도 칸(`loyaltyTraders`)이 같이 쓴다(`byTrader`). 목록에 없는 상인(등대지기, BTR 조종수)은 뒤.

## 같은 자리 미션 합치기 (2026-11-17)
- 규칙: `src/app/checkpoints.ts` `groupCheckpoints(route, pois)`. 엔진·`route.stops`는 그대로이고, 연달아 나오는 정류장을 화면용 체크포인트로 묶는다.
  같은 자리 = 같은 층(경로 칸의 층 + 지점 Poi 층) + 묶음 첫 정류장 기준 5 m 이내(`SAME_SPOT_M`). 정류장 위치 = 그 정류장으로 가는 구간(`legs[i]`)의 끝점.
  Poi 층까지 보는 이유: 층 격자 없는 맵(커스텀)은 경로 층이 모두 '1'이라 기숙사 203호(2층)와 303호(3층)가 5 m 안에서 묶였다.
- 화면: 체크포인트 번호 하나에 미션 줄(루트 목록·다음 미션 띠·오른쪽 패널), 지도 마커 하나, 상단 막대 "체크포인트 N"은 묶은 뒤 수.
  [완료]·[패스]는 체크포인트 전체(`completeObjectives`·`skipObjectives` 액션), 루트 목록의 미션 줄을 누르면 그 미션만 완료 전환(패스한 줄은 패스 취소).
  체크포인트는 안의 미션이 모두 완료·패스면 끝(마커 done/skipped, 줄 취소선).
- 자동 카드: 키는 묶음 첫 정류장(미션을 하나씩 마쳐도 안 바뀜). 아직 안 한 미션 중 가이드 있는 첫 미션 카드를 연다. 카드 위 "미션 1 2 / 2"로 같은 체크포인트의 다른 미션으로 넘긴다.
- 시험: tests/app/checkpoints.test.ts(묶음 5 m·6 m·층·연달아·번호), state.test.ts(일괄 완료·패스), view.test.ts(체크포인트 마커), autoCard.test.ts(키).
- 실데이터(모든 퀘스트 선택, 스폰 첫 지점, 맵당): 정류장 → 체크포인트(묶음 곳 수)
  커스텀 81→55(14) · 공장 36→26(5) · 그라운드 제로 20→17(3) · 인터체인지 35→34(1) · 등대 56→41(11) · 리저브 58→44(12) · 해안선 82→58(20) · 삼림 56→43(12). 거리·터미널 맵은 퀘스트 데이터 없음.
  예) 커스텀 기숙사 303호 "황금빛 스웩" 숨기기·획득하기 → 체크포인트 하나. (스크립트: loadData + handlePlan + groupCheckpoints를 맵 폴더마다 돌림, 임시 파일)
- 참고: 루트 순서는 엔진이 정한다. 황금빛 스웩은 "숨기기 → 획득하기" 순으로 나온다(찾기→숨기기 아님). 순서 계산은 건드리지 않았다.
- 확인: 5186 커스텀, 황금빛 스웩+떡밥 뿌리기. 가로: 01 단일 → [완료] → 02 (미션 2개, 카드 자동·미션 전환) → 미션 하나 체크 → [완료] → EX. 세로 1080×1920에서 띠에 미션 2줄, 카드는 지도 칸 안.

## 묶음 안 미션 순서 정렬 (2026-11-17)
- 규칙: `checkpoints.ts` `MISSION_RANK` 표 하나. 획득 계열(findItem·findQuestItem·giveItem·giveQuestItem)=0 → 그 밖(visit·shoot·extract 등, 표에 없는 type)=1 → 두기 계열(plantItem·plantQuestItem·mark·useItem)=2. 같은 순위는 루트 순서(번호순).
  `groupCheckpoints(route, pois, objectives)`가 묶은 뒤 `cp.stops`만 정렬한다(엔진·`route.stops`·nextIdx는 그대로). objectives를 안 주면 정렬 안 함.
  루트 목록·다음 미션 띠·오른쪽 패널·마커·카드 번호 모두 `groupCheckpoints`를 쓰므로 호출처 4곳에 `index.objectives`만 넘겼다.
- 자동 카드: 묶음이 정렬돼서 `i >= nextIdx` 비교가 맞지 않아 `autoCard.ts` `firstOpenGuidedStop`(완료·패스 안 한 + 가이드 있는 첫 미션)으로 바꿨다(MapView effect, 레이드 중 완료 퀘스트도 완료로 본다).
- 시험: checkpoints.test.ts(숨기기→획득 → 획득→숨기기, 계열 안 원래 순서, 타입 없음, 순위 표), autoCard.test.ts(정렬된 첫 미션·다음 미션·가이드 없음). 전체 798건 통과, tsc·lint·build 통과.
- 확인: 5186 커스텀 황금빛 스웩, 루트 목록 "획득하기 → 숨기기". 5173은 건드리지 않음.
