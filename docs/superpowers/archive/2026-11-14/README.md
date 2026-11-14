# 작업 기록 보관 (2026-11-14)

병합이 끝난 하위 워크트리에서 git에 올라가지 않던 작업 기록을 옮겨 둔 것이다. 코드는 모두 `main`에 있다(병합 60b165c, 통합 브랜치 `noveeda/maps-integration`).

| 폴더 | 원래 워크트리 | 내용 |
|---|---|---|
| `woods-map/`, `reserve-map/`, `lighthouse-map/`, `interchange-map/`, `factory-map/`, `ground-zero-map/` | 맵별 작업 | `progress.md`(원장: 판정, 사용자 결정, 미룬 작은 문제), 작업 지시·검토 문서, 실데이터 루트 검사 스크립트(있으면) |
| `maps-integration/` | 여섯 맵 통합 | 원장, 충돌 해결 기록. 결과 문서는 `docs/superpowers/specs/2026-11-14-maps-integration-results.md` |

맵별 결과 문서는 `docs/superpowers/specs/2026-11-13-<맵>-map-results.md`, 캡처는 `data/raw/captures/<워크트리>/`(gitignore)에 있다. 스오타(`streets-map`)는 사용자 문 찍기 대기 중이라 아직 병합하지 않았다.

### 추가 보관(같은 날)

| 폴더 | 원래 워크트리 | 내용 |
|---|---|---|
| `floor-wheel/` | Ctrl+휠 층 바꾸기 | 원장(1틱=1층, 층 그림 미리 불러오기, 전환 시간 실측) |
| `spawn-floor/` | 지하 스폰 표기·팩토리 층 판정 | 원장(리저브·팩토리 스폰 층 표, 팩토리 2층 경계 3→3.5, Gate 3 지상) |
| `quest-availability/` | 퀘스트 상태·필터 | 원장, 검토 보고서. 결과 문서는 `docs/superpowers/specs/2026-11-14-quest-availability-results.md` |
