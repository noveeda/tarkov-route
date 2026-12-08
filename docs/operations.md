# 공개 사이트 운영

## 상태 확인

[GitHub Actions](https://github.com/noveeda/tarkov-route/actions/workflows/site-health.yml)의 ‘공개 사이트 상태 확인’이 공개 주소의 첫 화면, 쇼어라인 퀘스트 JSON, 거리 행렬 파일 크기를 15분 간격으로 확인한다. 공개 저장소의 표준 GitHub 러너를 사용한다. 예약 실행은 GitHub 부하에 따라 지연될 수 있다.

1. 첫 배포가 끝나면 GitHub **Settings → Secrets and variables → Actions → Variables**에서 `SITE_URL`에 공개 사이트의 HTTPS 주소를 저장한다. 주소가 없으면 점검을 건너뛴다.
2. **Actions → 공개 사이트 상태 확인 → Run workflow**로 한 번 실행하고 결과를 확인한다. GitHub 개인 알림 설정에서 Actions 실패 알림을 켠다.
3. Cloudflare **Notifications → Pages → Project updates**에서 운영 프로젝트의 **Deployment failed** 이메일 알림을 켠다. 배포 실패는 사이트 접속 점검과 별도로 확인한다.

## 제보와 대응

- 사이트의 ‘버그 제보’ 링크는 공개 GitHub 제보 양식을 연다. 재현 가능한 제보는 맵, 퀘스트, 스폰과 브라우저 정보를 확인하고 수정 커밋 또는 PR을 연결한다.
- 접속 오류나 데이터 오류가 새 배포에서 시작됐으면 Cloudflare **Deployments**에서 이전 정상 프로덕션 배포로 롤백한다. 원인 수정 후 배포하고, Actions를 다시 실행한 뒤 실제 사이트에서 쇼어라인 루트를 생성한다.

[Cloudflare 배포 알림](https://developers.cloudflare.com/notifications/notification-available/) · [Cloudflare 롤백](https://developers.cloudflare.com/pages/configuration/rollbacks/)
