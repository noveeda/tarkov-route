import { ROUTE_MAPS, dataDir, type RouteMap } from '../src/maps/route-maps.ts';

// 빌드 스크립트의 맵 인자: `--map <id>`. 없으면 쇼어라인.
export function mapFromArgs(argv: string[]): RouteMap {
  const i = argv.indexOf('--map');
  const id = i >= 0 ? argv[i + 1] : 'shoreline';
  const map = id === undefined ? undefined : ROUTE_MAPS[id];
  if (!map) throw new Error(`모르는 맵: ${id ?? '(빈 값)'}. 루트를 짤 수 있는 맵: ${Object.keys(ROUTE_MAPS).join(', ')}`);
  return map;
}

// 스크립트가 쓰는 맵 데이터 폴더(public/data/<id>). 끝에 '/'가 없다.
export function outDir(map: RouteMap): string {
  return `public/${dataDir(map.id)}`.replace(/\/$/, '');
}
