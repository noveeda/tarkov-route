# GitHub Flow

운영 기준은 `main`이다. 한 PR에는 함께 배포할 변경만 담는다.

1. `git status`로 작업을 확인한다. 변경이 없는 상태에서 `git fetch origin`을 실행하고 `git switch -c fix/short-description origin/main`으로 새 브랜치를 만든다. 기능은 `feat/`, 수정은 `fix/`, 유지보수는 `chore/`를 권장한다.
2. Node.js 24 환경에서 아래 명령을 실행한다. 변경한 화면이나 로그인 흐름도 직접 확인한다.
3. `git add -- <파일>`과 `git diff --cached`로 반영 범위를 점검한다. `git commit -m "변경 목적"` 후 `git push -u origin HEAD`로 올린다.
4. `gh pr create --base main --fill`로 PR을 연다. 변경 내용과 복구 방법을 작성하고 GitHub Actions의 verify 결과를 확인한다. 운영 반영이 결정되면 PR을 병합한다.
5. Cloudflare의 배포 목록에서 main 커밋과 운영 응답을 확인한다. 성공 후 병합된 작업 브랜치를 정리한다. 새 작업은 최신 main에서 시작한다.
6. 문제가 있으면 Cloudflare에서 보호 정책이 포함된 정상 배포로 복구한다. 최신 main에서 복구 브랜치를 만들어 GitHub의 Revert PR로 변경을 되돌린다. 공유 이력을 강제로 덮어쓰지 않는다.

## PR 검증 명령 (Bash)

```bash
npm ci && npm test && npm run build:pages
```

GitHub Actions는 PR을 검증한다. 운영 배포는 Cloudflare Git 연동에서 처리한다. 운영 키는 저장소와 PR 로그에 넣지 않는다.
