import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { placeEntrance } from '../src/app/wallEdit.ts';
import type { CostGrid } from '../src/engine/grid.ts';
import { emptyWalls, parseWalls, serializeWalls, type Seg } from '../src/engine/walls.ts';
import { buildCostGrid, CELL_SIZE } from './build-cost-grid.ts';
import { ringSegments } from './draft-resort-walls.ts';
import { mapFromArgs } from './map-arg.ts';

// 지상 격자의 건물 외벽(스트리트, 사용자 결정 2026-11-14). 건물 덩어리(groundWalls.massLayers)의 가장자리 칸 고리를 외벽 선분으로 뽑아
// 벽 파일(groundWalls.path)의 1층 exterior에 쓴다. 출입구(entrances)는 사용자가 ?edit=walls 출입구 모드로 찍고, 다시 뽑아도 지킨다.
// 고리를 덩어리 바깥이 아니라 가장자리 칸에 두는 것은 건물 사이 좁은 길이 외벽에 막히지 않게 하려는 것이다(리조트 exteriorRing과 다름).
// 쓰기: npm run draft:ground-walls -- --map streets-of-tarkov

// 덩어리(통과 칸) 중 덩어리 밖 칸과 8방향으로 붙은 칸의 고리 → 선분. 격자 밖은 덩어리 밖으로 보지 않는다(지도 끝에는 외벽이 없다).
export function innerEdgeSegments(mass: CostGrid): Seg[] {
  const { width: w, height: h, costs } = mass;
  const ring = new Set<string>();
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (!costs[r * w + c]) continue;
      let edge = false;
      for (let dr = -1; dr <= 1 && !edge; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const [nc, nr] = [c + dc, r + dr];
          if (nc >= 0 && nr >= 0 && nc < w && nr < h && !costs[nr * w + nc]) {
            edge = true;
            break;
          }
        }
      }
      if (edge) ring.add(`${c},${r}`);
    }
  }
  return ringSegments(ring, mass.cellSize);
}

// 출입구를 새 외벽의 가장 가까운 선분 위로 다시 붙인다(가운데 기준). 3 m 넘게 떨어지면 멈춘다.
export function keepEntrances(exterior: Seg[], entrances: Seg[]): Seg[] {
  return entrances.map((e, i) => {
    const seg = placeEntrance(exterior, { sx: (e.a.sx + e.b.sx) / 2, sy: (e.a.sy + e.b.sy) / 2 });
    if (!seg) throw new Error(`출입구 ${i + 1}이 새 외벽에서 3m 넘게 떨어졌습니다`);
    return seg;
  });
}

function main(): void {
  const map = mapFromArgs(process.argv);
  const gw = map.groundWalls;
  if (!gw) {
    console.log(`${map.id}: 지상 외벽 설정 없음, 건너뜀`);
    return;
  }
  const mass = buildCostGrid(readFileSync(map.rawSvg, 'utf8'), map.config.viewBox, gw.massLayers, CELL_SIZE);
  const exterior = innerEdgeSegments(mass);
  const old = existsSync(gw.path) ? parseWalls(readFileSync(gw.path, 'utf8')) : null;
  const entrances = keepEntrances(exterior, old?.floors['1'].entrances ?? []);
  const out = emptyWalls();
  out.floors['1'] = { status: 'auto', walls: [], doors: [], exterior, entrances };
  writeFileSync(gw.path, serializeWalls(out));
  console.log(`${gw.path}: 외벽 ${exterior.length}개, 출입구 ${entrances.length}개${entrances.length ? '' : '(출입구가 없어 건물 통과 20으로 계산)'}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
