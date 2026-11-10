# 리뷰 요청: 준비물 행에 퀘스트 표시 (74fc910..b4e2d2b)

보고만 한다. 코드·데이터·문서를 고치지 말고, 커밋하지 말고, 5173 개발 서버를 멈추거나 다시 띄우지 말 것.
결과는 `.superpowers/sdd/2026-11-10-phase2-shoreline-core/kit-quest-review.md`에 한국어로 쓰고(이전 `mission-ll-review.md` 형식 참고), 끝나면 worker_done으로 요약(Critical/Important/Minor 수)을 보낸다.

## 사용자 요청 (2026-11-10)

오른쪽 패널 준비물 목록에서 각 아이템이 어느 퀘스트 때문인지 보이게.
- 엔진: `src/engine/questRoute.ts`의 `buildKit`이 돌려주는 모든 행(열쇠·마커·설치·FIR 묶음)에 기여한 퀘스트 id `taskIds`를 넣는다. 고른 순서(`taskIds` 인자 순서), 중복 없음. 여러 퀘스트가 합쳐진 행(개수 합산, 열쇠 중복 제거)은 기여한 퀘스트를 모두 적는다. 기존 완료 목표 제외 규칙을 따른다(아직 세는 목표가 있는 퀘스트만). 사격 조건은 원래 `taskId`가 있다.
- 화면: `src/app/RaidPanel.tsx` + `src/app/view.ts` 순수 함수. 행 아래 작은 흐린 줄에 한국어 퀘스트 이름을 " · "로 잇는다. 넷 이상이면 셋 + " 외 N개", 전체 목록은 행의 title 툴팁. 사격 조건 행도 같은 방식. JSX 글자로만(HTML 주입 금지). PDA 스타일, 한국어, "미션"(목표)/"퀘스트" 용어를 지금 화면과 맞게.
- 테스트: buildKit 귀속(한 퀘스트, 두 퀘스트가 같은 아이템 → 둘 다, 중복 제거, 완료 목표 제외 시 귀속도 맞음), 화면 함수(≤3, >3 → "외 N개").

## 커밋

- `3155fdc` 엔진: `KitGroup.taskIds`, `KitKey { names, taskIds }`(전엔 `string[]`), `KitItem`(마커). 데이터 순서로 돌고 끝에서 고른 순서로 정렬.
- `b4e2d2b` 화면: `kitQuestLine`, `KitRow.quests`, `detail`에 대안 목록 + 빈 줄 + "퀘스트 N개\n이름…". 사격 행 문장 앞의 퀘스트 이름을 아래 줄로 옮김. `.kit-quests` CSS.

## 볼 것

정확성(특히 FIR의 퀘스트 안 최대값·찾기 완료 시 건네기 제외와 귀속의 일관성, 같은 열쇠 묶음의 다른 순서), 요청 누락, 툴팁 내용, 체크 행 id 안정성, 접근성(버튼 안 줄 구조), 스타일 일관성, 테스트가 요청 항목을 다 덮는지. `npx tsc -b && npm test && npm run lint && npm run build`를 직접 돌려 확인. 심각도: Critical(틀린 결과·깨짐) / Important(요청 누락·오해 소지) / Minor.
