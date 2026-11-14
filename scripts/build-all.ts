import { execSync } from 'node:child_process';
import { ROUTE_MAPS } from '../src/maps/route-maps.ts';

// npm run build:data: 루트를 짤 수 있는 맵마다 데이터를 만들고, 맵과 상관없는 데이터(지역 분류, 지도 그림)를 만든다.
// `--map <id>`를 주면 그 맵만 만든다.
const PER_MAP = ['build-cost-grid', 'build-floor-grids', 'build-quest-data', 'build-distance-matrix', 'build-wiki-guides'];
const SHARED = ['build-quest-regions', 'build-task-graph', 'build-maps'];

const i = process.argv.indexOf('--map');
const ids = i >= 0 ? [process.argv[i + 1]] : Object.keys(ROUTE_MAPS);
const run = (script: string, args = '') => execSync(`npx tsx scripts/${script}.ts ${args}`.trim(), { stdio: 'inherit' });

for (const id of ids) {
  console.log(`== ${id} ==`);
  for (const script of PER_MAP) run(script, `--map ${id}`);
}
for (const script of SHARED) run(script);
