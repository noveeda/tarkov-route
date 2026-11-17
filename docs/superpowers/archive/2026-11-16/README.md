# 작업 기록 보관 (2026-11-16)

| 폴더 | 원래 워크트리 | 내용 |
|---|---|---|
| `quest-locations/` | 퀘스트 수행 맵(위키 기준) | 원장, 진단·루트 검사 스크립트. 결과 문서는 `docs/superpowers/specs/2026-11-16-quest-locations.md`(`npm run build:locations`가 만듦) |

`public/data/quest-locations.json`은 `build:data`에 들어가지 않는다. 위키·EFT Library를 다시 받으려면 `npm run build:locations`를 따로 돌린 뒤 `build:data`를 돌린다.
| `tarkov-tracker/` | TarkovTracker 연동(4-B) | 원장(가져오기 전용, 개발 서버 중계, 쓰기 제거 판정). 결과 문서 `docs/superpowers/specs/2026-11-16-tarkov-tracker-sync-results.md` |
