# 작업 기록 보관 (2026-11-13)

병합이 끝난 하위 워크트리에서 git에 올라가지 않던 작업 기록을 옮겨 둔 것이다. 코드는 모두 `main`에 있다(병합 5828574).

| 폴더 | 원래 워크트리 | 내용 |
|---|---|---|
| `resort-landmarks/` | 리조트·랜드마크 | `progress.md`(원장: 판정 Ruling, 사용자 결정, 미룬 작은 문제), 최종 검토 범위(`review-spec.md`), 실제 경로 검사 스크립트(`verify-routes*.ts`, 워크트리 경로 기준이라 그대로는 안 돌 수 있음) |

결과 문서는 `docs/superpowers/specs/2026-11-11-resort-landmarks-results.md`에 있다. 확인용 화면 캡처는 `data/raw/captures/resort-landmarks/`(gitignore)에 복사했다.

| 폴더 | 원래 워크트리 | 내용 |
|---|---|---|
| `customs-map/` | 커스텀 맵 루트 | `progress.md`(원장), 작업별 지시(`task-N-brief.md`), 최종 검토(`review-spec.md`, `review-findings.md`), 실데이터 루트 검사(`route-check.ts`). 결과 문서는 `docs/superpowers/specs/2026-11-13-customs-map-results.md`, 캡처는 `data/raw/captures/customs-map/`(gitignore) |
