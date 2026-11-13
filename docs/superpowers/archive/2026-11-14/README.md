# 작업 기록 보관 (2026-11-14)

병합이 끝난 하위 워크트리에서 git에 올라가지 않던 작업 기록을 옮겨 둔 것이다. 코드는 모두 `main`에 있다(병합 60b165c, 통합 브랜치 `noveeda/maps-integration`).

| 폴더 | 원래 워크트리 | 내용 |
|---|---|---|
| `woods-map/`, `reserve-map/`, `lighthouse-map/`, `interchange-map/`, `factory-map/`, `ground-zero-map/` | 맵별 작업 | `progress.md`(원장: 판정, 사용자 결정, 미룬 작은 문제), 작업 지시·검토 문서, 실데이터 루트 검사 스크립트(있으면) |
| `maps-integration/` | 여섯 맵 통합 | 원장, 충돌 해결 기록. 결과 문서는 `docs/superpowers/specs/2026-11-14-maps-integration-results.md` |

맵별 결과 문서는 `docs/superpowers/specs/2026-11-13-<맵>-map-results.md`, 캡처는 `data/raw/captures/<워크트리>/`(gitignore)에 있다. 스오타(`streets-map`)는 사용자 문 찍기 대기 중이라 아직 병합하지 않았다.
