# 작업 3 보고: 후보 선택을 포함한 방문 순서

**Status:** DONE
**Commit:** `b517469 feat: grouped visit-order solver with candidate choice` (branch `noveeda/phase2-shoreline-core`)

## 구현 (`src/engine/order.ts`)

- `solveOrder`, `OrderInput`, `OrderResult`를 지우고 브리프의 인터페이스 그대로 `GroupedOrderInput`, `GroupedOrderResult`, `solveGroupedOrder`를 export한다.
- 전처리: 그룹마다 `dist(start, n) === Infinity`인 후보를 버린다. 남은 후보가 없는 그룹은 `unreachableGroups`(원래 그룹 인덱스, 오름차순)에 넣는다. 남은 후보는 로컬 배열 하나로 편다. `cands[c]`는 노드, `cg[c]`는 로컬 그룹, `groupIds[local]`은 원래 그룹 인덱스, `byGroup[local]`은 후보 인덱스들이다.
- `dist`는 함수라서 후보끼리의 작은 표(`fromStart[m]`, `between[m*m]`)와 후보마다 가장 가까운 탈출구(`exitCost`, `exitOf`)를 한 번만 만든다. 큰 행렬은 복사하지 않는다.
- 정확 해와 근사 해는 **도달 가능한 그룹 수** `p.k`로 나눈다(≤12면 정확 해).
- **Held-Karp:** 상태는 `dp[mask * m + c]`(방문한 그룹 집합 mask, 마지막 후보 c, c의 그룹은 mask 안)이다. 시작값은 후보마다 `dp[(1<<cg[c])*m + c] = dist(start, c)`이다. 전이는 mask에 없는 그룹 g의 모든 후보로 간다. 부모는 `Int32Array`에 저장하므로 후보가 127개를 넘어도 된다. 복원할 때는 `mask ^= 1 << cg[c]`로 거슬러 올라간다.
- **탈출구 항(`pickEnd`):** `min_c (끝 비용[c] + 가장 가까운 탈출구[c])`로 구하며, 이는 (마지막 후보, 탈출구)를 함께 최소화한 값과 같다. 탈출구로 끝낼 수 있는 후보가 하나도 없으면 `exit = null`이고 총합은 마지막 방문까지다(1단계 규칙과 같다).
- **13개 이상:** 그룹 단위 최근접 이웃을 쓴다. 그룹까지의 거리는 그 그룹 후보 중 최솟값이고, 다음 기준점은 그 후보다. 이어서 그룹 순서에 2-opt를 적용한다. 순서 하나의 비용은 `layered(p, order).total`이다. 이 값은 층마다 후보를 고르고 마지막에 탈출구를 붙이는 정확한 동적 계획으로 구한다. 마지막 결과도 같은 `layered`로 복원한다.
- **도달 가능한 그룹이 0개:** `visits = []`이고, 시작점에서 가장 가까운 도달 가능 탈출구를 쓴다. 그런 탈출구가 없으면 `exit = null`, `total = 0`이다.

## 테스트 (`tests/engine/order.test.ts`, 14개)

1단계 테스트 8개를 모두 후보 1개짜리 그룹으로 옮겼고, 기대 총합은 그대로 두었다.
- 20개 시드 완전 탐색: group과 node가 맞는지, 그룹이 중복되지 않는지 함께 확인한다.
- 도달 불가 제외
- 탈출구 없음 → null
- 탈출구 동시 최적화: `visits [{group:1,node:2},{group:0,node:1}]`, exit 4, total 3
- 20개 1초 미만
- 도달 가능 0개 → 가장 가까운 탈출구 / null
- 13개 직선 배치 22.5
- 14개 중 2개 도달 불가 → 26(정확 해). `unreachableGroups`는 그룹 인덱스 `[6, 13]`이다.

새로 넣은 테스트:
- 후보 완전 탐색 비교: 시드 1~20, 그룹 4개(후보 1~3개), 탈출구 2개. 순열 × 후보 조합 × 탈출구를 모두 따진 최솟값과 1e-9 안에서 같다.
- 후보 선택의 의미: A{−10, 2}, B{3}, 탈출구 4 → total 4, A의 node는 2
- 근사 해의 후보 선택: 13개 그룹, 각 그룹에 직선 위 후보와 먼 후보를 둔다. 먼 후보를 배열 앞에 놓았다. 모든 node가 직선 위 후보이고, total ≈ 14다.
- 도달 가능한 그룹 0개: 후보 2개짜리 그룹이 둘 다 도달 불가일 때
- 그룹 안의 도달 불가 후보 버리기
- 그룹 12개 × 후보 3개, 1초 미만(정확 해 경로)

### TDD 증거
- RED(구현 전): `Tests 14 failed (14)`, 모두 `TypeError: solveGroupedOrder is not a function`
- GREEN: `npx vitest run tests/engine/order.test.ts` → `Tests 14 passed (14)`. 12×3 시간 테스트는 15ms, 20개 근사 해는 2ms였다.
- 전체: `npx vitest run` → 9 files, 73 tests passed
- `npx tsc -b` exit 0, `npm run lint`(oxlint) exit 0, `npm run build` 성공

### 추가 성능 확인(스크래치, 커밋 안 함)
`Float32Array` 행렬을 감싼 `dist`로 쟀다. 12×3은 10ms, 12×6은 16ms, 12×10은 35ms, 25×3은 4ms, 25×6은 5ms였다.

## 지운 파일
- `src/engine/route.ts`
- `src/engine/route.worker.ts`
- `src/spike/SpikeApp.tsx`
- `src/spike/spike.css`(`src/spike/` 폴더 전체)
- `tests/engine/route.test.ts`

`src/main.tsx`는 이제 `<p>준비 중</p>`만 렌더링한다(spike import 없음). 지운 모듈과 `solveOrder`, `planRoute`를 찾아보니 남은 참조가 없다. `components.ts`, `dijkstra.ts`, `grid.ts`, `coords.ts`, `heap.ts`와 그 테스트, `tests/engine/helpers.ts`는 그대로 두었다.

## 자체 점검
- Held-Karp 상태, 전이, 복원과 탈출구 항을 확인했다. 그룹 인덱스와 node 매핑은 `unreachableGroups [6,13]`, `visits` 기대값으로 검증된다. 정확/근사 전환은 도달 가능 그룹 수 기준이다. 26 테스트가 근사 해(27)와 구분해 준다. 2-opt는 `layered` 동적 계획 비용을 쓴다.

## 참고 / 우려
- `leaflet` 의존성을 쓰던 곳은 `src/spike`뿐이었다. 지금은 src에서 쓰지 않지만 작업 8에서 다시 쓸 것으로 보고 package.json은 건드리지 않았다.
- 같은 비용이 나오면 먼저 나온 후보와 탈출구를 고른다. 시작점에서는 도달 가능하지만 서로는 도달 불가인 후보 조합(비대칭 행렬)은 고려하지 않았다. 격자 거리는 대칭이라 생기지 않는다.
- Orca 워크트리 코멘트를 두 번 갱신했다(RED, 완료).

---

## 수정 1차 (리뷰 지적: 13개 이상 근사 해 품질)

**Commit:** `41d0602 fix: add Or-opt to the grouped approximate solver`

### 변경
- `approximate`(`src/engine/order.ts`): 최근접 이웃 다음에 **2-opt를 더 줄지 않을 때까지** 돌리고, 이어서 **Or-opt 한 바퀴**를 돈다. Or-opt는 그룹 하나를 빼서 다른 모든 자리에 넣어 보는 이동이다. 이것을 Or-opt가 더 줄이지 못할 때까지 반복한다(`do { while (twoOptPass()); } while (orOptPass())`). 두 이동 모두 비용은 `layered(...).total`이고, `EPS`보다 크게 줄 때만 받아들인다. `EXACT_LIMIT = 12`는 그대로다.
- 두 이동을 한 바퀴씩 섞는 방식에서 바꾼 이유가 있다. 처음에는 리뷰어 하네스처럼 2-opt와 Or-opt를 한 바퀴씩 섞었는데, 시드 9(13×1~3)에서 기존 NN+2-opt보다 나쁜 국소 최적(+6.8% 대 +5.3%)에 멈췄다. 2-opt를 끝까지 돌린 뒤 Or-opt를 하면 첫 단계가 기존 NN+2-opt와 같다. 이후에는 엄격히 줄 때만 받아들이므로 결과가 기존보다 나빠질 수 없다. 컨트롤러 판정(둘 다 개선이 없을 때까지 번갈아)도 만족한다.

### 품질 측정 (스크래치, 테스트 쪽과 같은 정확 Held-Karp 기준, 유클리드, 탈출구 3개)
| 배치 | NN+2-opt 평균/최악 | 수정 후 평균/최악 | 수정 후가 기존보다 나쁜 경우 |
|---|---|---|---|
| 13 × 후보 1 (40개) | 2.7% / 12.9% | 1.7% / 12.9% | 0 |
| 13 × 후보 1~3 (40개) | 7.2% / 41.0% | 1.9% / 23.5% | 0 |
| 15 × 후보 1~3 (20개) | 11.2% / 25.5% | 2.7% / 8.8% | 0 |

최악은 여전히 20%대(13×1~3의 한 시드)다. 국소 탐색의 한계이므로 아래 "우려"에 적는다.

### 추가한 테스트 (`tests/engine/order.test.ts`, 14개 → 16개, 1개는 기존 테스트 보강)
1. **근사 해는 Or-opt로 최근접 이웃 + 2-opt보다 나빠지지 않고 정확한 최적의 5% 안**: 시드 3, 13그룹 × 후보 1~3, 탈출구 3개를 쓴다. 테스트 안에 별도 구현한 `exactTotal`(후보 단위 Held-Karp)과 `plainTwoOptTotal`(NN + 2-opt + 층별 DP)로 기준값을 낸다. 먼저 이 배치에서 기존 방식이 최적의 105%를 넘는지 확인한다(189.08 > 171.15). 그다음 `total ≤ plain`과 `total ≤ exact × 1.05`를 확인한다. 실제 값은 exact 163.004, plain 189.082, 수정 후 163.004다.
2. **함정 후보**: 직선 위에 시작 0을 두고, 그룹 0의 후보는 −1(시작점에서 가장 가까운 함정)과 14다. 그룹 1~12는 2..13, 탈출구는 15다. 최적은 손으로 15이고, 함정을 고르면 최선이 17이다. 함정 노드를 고르지 않고 group 0의 node가 14인지, total이 15인지, exit이 15인지 확인한다.
3. **매핑**: "14개 중 2개 도달 불가 → 26" 테스트에서 visits의 group이 입력 범위 안의 정수이고, `groups[group]`에 node가 들어 있는지 확인한다. 또 visits의 group과 `unreachableGroups`를 합쳐 정렬하면 정확히 `0..13`이 되는지(그룹마다 한 번) 확인한다.

### TDD 증거
- RED(테스트 추가 후 `order.ts`만 이전 커밋으로 stash):
  `Tests 2 failed | 14 passed (16)`
  - Or-opt 테스트: `AssertionError: expected 189.0824879323922 to be less than or equal to 171.15396049481274`
  - 함정 테스트: `AssertionError: expected [ Array(13) ] to not include 1`. 기존 코드는 NN이 함정을 맨 앞에 두면 2-opt 뒤집기로는 그룹 하나만 끝으로 옮길 수 없어 17에 머문다. Or-opt가 이 이동을 해 준다.
- GREEN: `npx vitest run tests/engine/order.test.ts` → `Tests 16 passed (16)`. Or-opt 테스트는 13ms, 함정 테스트는 1ms, 12×3 시간 테스트는 15ms, 20개 근사 해는 2ms였다.
- 전체: `npx vitest run` → `Test Files 9 passed (9)`, `Tests 75 passed (75)`
- `npx tsc -b` exit 0, `npx oxlint` exit 0, `npm run build` 성공(`built in 88ms`)

### 시간 (스크래치, Float32Array 행렬을 감싼 dist)
12×3은 9ms, 12×6은 16ms, 12×10은 40ms, 25×3은 16ms, 25×6은 12ms였다. 근사 해 25그룹 배치에서도 Or-opt를 더해 수 ms가 늘었을 뿐이다.

### 우려
- 근사 해 최악은 여전히 최적보다 20%대 길 수 있다(13×1~3, 40개 중 1개 시드 +23.5%). 더 줄이려면 다중 시작이나 Or-opt 구간 길이 2~3 같은 확장이 필요하다. 이번 판정 범위 밖이라 하지 않았다.
