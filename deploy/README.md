# Cloudflare Pages 자동 배포

GitHub 연동으로 `noveeda/tarkov-route`의 `main`을 배포할 때 아래 값을 사용한다.

| 설정 | 값 |
| --- | --- |
| 저장소 | `noveeda/tarkov-route` |
| Production branch | `main` |
| Build command | `npm run build:pages` |
| Build output directory | `dist` |
| Root directory | 저장소 루트 |
| Environment variable | `NODE_VERSION=24.18.0` |

Cloudflare의 GitHub 앱 접근 권한은 이 저장소에만 준다. Pages의 Production 배포가 활성화되면 새 `main` 푸시마다 빌드한다. 다른 브랜치의 미리보기 주소가 필요 없으면 Preview deployments를 끈다.

최초 배포 버튼을 누르기 전에 [첫 공개 계획](../docs/superpowers/plans/2026-11-22-public-launch.md)의 공개 빌드 준비와 공개 범위를 확인한다. 배포 후에는 실제 주소에서 지원 맵을 열고 스폰 선택부터 루트 표시까지 확인한다. 정적 배포에서는 TarkovTracker 중계 주소를 설정하지 않는다.

## 지도 데이터 갱신

`public/data/`는 Git에서 제외된다. Pages 빌드에서는 `pages-data.tar.gz`에 담긴 런타임 데이터와 지도를 `dist/data/`에 푼다. 스냅샷은 격자·퀘스트·거리 행렬을 함께 갱신하며, 생성 입력인 `data/raw/`와 배포에 쓰지 않는 `quest-locations.json`은 포함하지 않는다.

데이터 생성 입력이나 맵 설정을 바꾸면 `npm run build:data`로 데이터를 갱신하고 저장소 루트에서 스냅샷을 다시 만든다.

```sh
tar --exclude=quest-locations.json -czf deploy/pages-data.tar.gz -C public data
npm run build:pages
```

로컬에 `public/data/`가 있으면 Vite가 해당 폴더도 복사한다. 실제 Pages 조건을 재현하려면 새 체크아웃에서 스냅샷만으로 빌드한다.
