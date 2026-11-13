import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { XMLParser } from 'fast-xml-parser';
import { planeSize } from '../src/engine/coords.ts';
import { MAPS, type MapEntry, type MapLayer, type PlaceLabel } from '../src/maps/registry.ts';

// 쇼어라인 외 맵의 지도 그림을 받아 public/data/<id>/map.svg에 둔다.
// 쇼어라인의 map.svg는 build:grid가 원본 그대로 복사한다(비용 격자와 같은 그림이어야 한다).

const MAPS_JSON_URL = 'https://raw.githubusercontent.com/the-hideout/tarkov-dev/main/src/data/maps.json';
const MAPS_JSON_PATH = 'data/raw/tarkov-dev/maps.json';
// 지도 그림을 build:grid가 원본 그대로 복사하는 맵. build:maps는 건너뛴다.
export const GRID_OWNS_SVG: ReadonlySet<string> = new Set(['shoreline']);
const ASPECT_TOLERANCE = 0.02; // 지도 그림 가로세로 비와 평면 크기 비의 허용 차이

type Upstream = Record<string, unknown> & { key: string; projection?: string };

async function cached(url: string, path: string): Promise<string> {
  if (!existsSync(path)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`내려받기 실패: ${res.status} ${url}`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, await res.text());
  }
  return readFileSync(path, 'utf8');
}

// 표(registry-data.ts)와 원본 maps.json이 어긋난 곳을 모은다. 비어 있으면 같다.
export function registryDiff(maps: readonly MapEntry[], upstreamGroups: { maps?: Upstream[] }[]): string[] {
  const upstream = upstreamGroups.flatMap((g) => g.maps ?? []).filter((m) => m.projection === 'interactive');
  const out: string[] = [];
  for (const m of maps) {
    const u = upstream.find((v) => v.key === m.id);
    if (!u) {
      out.push(`${m.id}: 원본에 없음`);
      continue;
    }
    const pairs: [string, unknown, unknown][] = [
      ['bounds', m.bounds, u.bounds],
      ['svgBounds', m.svgBounds, u.svgBounds],
      ['rotation', m.rotation, u.coordinateRotation],
      ['transform', m.transform, u.transform],
      ['svgSource', m.svgSource, u.svgPath],
      ['svgLayer', m.svgLayer, u.svgLayer],
      ['heightRange', m.heightRange, u.heightRange],
      ['minZoom', m.minZoom, u.minZoom],
      ['maxZoom', m.maxZoom, u.maxZoom],
      // 타일 주소는 SVG가 없는 맵에만 둔다.
      ['tileUrl', m.tileUrl, m.svgSource ? undefined : u.tilePath],
      ['tileSize', m.tileSize, m.svgSource ? undefined : ((u.tileSize as number | undefined) ?? 256)],
      ['labels', m.labels.map(labelKey), ((u.labels as PlaceLabel[] | undefined) ?? []).map(labelKey)],
      ['layers', m.layers.map(layerKey), ((u.layers as MapLayer[] | undefined) ?? []).map(layerKey)],
    ];
    for (const [field, mine, theirs] of pairs) {
      if (JSON.stringify(mine) !== JSON.stringify(theirs)) {
        out.push(`${m.id}.${field}: 표 ${JSON.stringify(mine)} ≠ 원본 ${JSON.stringify(theirs)}`);
      }
    }
  }
  return out;
}

// 원본의 size: null, rotation: 0은 표에서 뺐다. rotation이 문자열("6")인 라벨이 있어 숫자로 바꿔 비교한다.
function labelKey(l: PlaceLabel): unknown[] {
  return [l.text, l.position, l.size ?? undefined, Number(l.rotation) || undefined, l.top, l.bottom];
}

// 원본 extent bounds의 세 번째 값(설명 문자열 "mall" 등)은 표에서 뺐다.
function layerKey(l: MapLayer): unknown[] {
  const extents = l.extents.map((e) => [e.height, e.bounds?.map((b) => [b[0], b[1]])]);
  return [l.name, l.svgLayer, l.tilePath, Boolean(l.show), extents];
}

// tarkov-dev는 기본 층(svgLayer, 또는 data-keep-with-group이 svgLayer인 그룹)만 보이고 나머지 맨 위 그룹(id 있는 <g>)은 숨긴다.
// <img>로 띄우면 바깥 CSS가 닿지 않으므로, 숨길 그룹을 SVG 안의 <style>로 숨긴다. 원본 내용은 바꾸지 않는다.
export function hiddenGroupIds(svgText: string, baseLayer: string): string[] {
  const doc = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: '@_' }).parse(svgText) as Record<
    string,
    unknown
  >[];
  const root = doc.find((n) => 'svg' in n);
  if (!root) throw new Error('<svg> 루트 요소가 없습니다');
  const ids: string[] = [];
  for (const child of root.svg as Record<string, unknown>[]) {
    if (!('g' in child)) continue;
    const attrs = (child[':@'] ?? {}) as Record<string, string>;
    const id = attrs['@_id'];
    if (!id || id === baseLayer || attrs['@_data-keep-with-group'] === baseLayer) continue;
    ids.push(id);
  }
  return ids;
}

export function withHiddenGroups(svgText: string, ids: string[]): string {
  if (ids.length === 0) return svgText;
  const open = /<svg\b[^>]*>/.exec(svgText);
  if (!open) throw new Error('<svg> 여는 태그가 없습니다');
  const at = open.index + open[0].length;
  // 선택자 하나라도 틀리면 규칙 전체가 무시되어 모든 층이 겹쳐 보인다. 그대로 쓸 수 없는 id면 멈춘다.
  const bad = ids.filter((id) => !/^[A-Za-z_][\w-]*$/.test(id));
  if (bad.length > 0) throw new Error(`CSS 선택자로 쓸 수 없는 층 id: ${bad.join(', ')}`);
  const css = `${ids.map((id) => `#${id}`).join(', ')} { display: none; }`;
  return `${svgText.slice(0, at)}<style>${css}</style>${svgText.slice(at)}`;
}

// 지도 그림의 viewBox 가로세로 비가 평면 크기 비와 맞는지(그림을 bounds에 늘여 놓으므로).
export function aspectMismatch(svgText: string, map: MapEntry): number {
  const vb = /<svg\b[^>]*\bviewBox="([^"]+)"/.exec(svgText);
  if (!vb) throw new Error('viewBox가 없습니다');
  const [, , w, h] = vb[1].trim().split(/[\s,]+/).map(Number);
  const plane = planeSize(map);
  return Math.abs(w / h / (plane.width / plane.height) - 1);
}

async function main(): Promise<void> {
  const upstream = JSON.parse(await cached(MAPS_JSON_URL, MAPS_JSON_PATH)) as { maps?: Upstream[] }[];
  const diff = registryDiff(MAPS, upstream);
  if (diff.length > 0) {
    throw new Error(
      `src/maps/registry-data.ts가 tarkov-dev maps.json과 다릅니다. 원본을 확인하고 표를 고치세요` +
        ` (${MAPS_JSON_PATH}를 지우면 다시 받습니다).\n  ${diff.join('\n  ')}`,
    );
  }

  for (const map of MAPS) {
    if (!map.svgSource || !map.svgUrl || GRID_OWNS_SVG.has(map.id)) continue;
    const raw = await cached(map.svgSource, `data/raw/${map.svgSource.split('/').pop()}`);
    const mismatch = aspectMismatch(raw, map);
    if (mismatch > ASPECT_TOLERANCE) {
      throw new Error(`${map.id}: 지도 그림 가로세로 비가 bounds와 ${(mismatch * 100).toFixed(1)}% 다릅니다`);
    }
    const hidden = hiddenGroupIds(raw, map.svgLayer ?? '');
    const out = `public${map.svgUrl}`;
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, withHiddenGroups(raw, hidden));
    console.log(`${map.id}: ${out} (숨긴 층 ${hidden.length ? hidden.join(', ') : '없음'}, 비율 차 ${(mismatch * 100).toFixed(1)}%)`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
