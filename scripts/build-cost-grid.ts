import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import type { CostGrid, CostGridMeta } from '../src/engine/grid';
import { SHORELINE, SHORELINE_PAINT_ORDER, type LayerRule } from '../src/maps/shoreline';

// fast-xml-parser preserveOrder 형식: { 태그: 자식[], ':@': { '@_속성': 값 } }
type XmlNode = Record<string, unknown>;
type Attrs = Record<string, string>;

const ATTRS = ':@';
const XML_OPTIONS = {
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
};

function tagOf(node: XmlNode): string {
  return Object.keys(node).find((key) => key !== ATTRS) ?? '';
}

function attrsOf(node: XmlNode): Attrs {
  return (node[ATTRS] as Attrs | undefined) ?? {};
}

function childrenOf(node: XmlNode): XmlNode[] {
  const children = node[tagOf(node)];
  return Array.isArray(children) ? (children as XmlNode[]) : [];
}

function element(tag: string, attrs: Attrs, children: XmlNode[]): XmlNode {
  return { [tag]: children, [ATTRS]: attrs };
}

// ids에 해당하는 <g>를 찾고, 그 조상들의 transform을 바깥부터 순서대로 모은다.
// 찾은 <g> 안으로는 더 내려가지 않는다(같은 규칙 안에서 두 번 그리지 않도록).
function findLayers(
  nodes: XmlNode[],
  ids: Set<string>,
  transforms: string[],
  found: { node: XmlNode; transforms: string[] }[],
): void {
  for (const node of nodes) {
    const attrs = attrsOf(node);
    if (tagOf(node) === 'g' && ids.has(attrs['@_id'] ?? '')) {
      found.push({ node, transforms });
      continue;
    }
    const transform = attrs['@_transform'];
    findLayers(childrenOf(node), ids, transform ? [...transforms, transform] : transforms, found);
  }
}

// 규칙 하나의 레이어만 검게 칠한 SVG 문서. 원본 <style>은 옮기지 않는다.
function layerSvg(root: XmlNode, viewBox: { width: number; height: number }, rule: LayerRule): string {
  const found: { node: XmlNode; transforms: string[] }[] = [];
  findLayers(childrenOf(root), new Set(rule.ids), [], found);

  const forced = ['fill:#000', 'fill-opacity:1'];
  if (rule.strokeWidth !== undefined) forced.push('stroke:#000', `stroke-width:${rule.strokeWidth}`);

  const layers = found.map(({ node, transforms }) => {
    const attrs = attrsOf(node);
    const style = attrs['@_style'] ? `${attrs['@_style']};${forced.join(';')}` : forced.join(';');
    let wrapped = element('g', { ...attrs, '@_style': style }, childrenOf(node));
    for (const transform of transforms.toReversed()) {
      wrapped = element('g', { '@_transform': transform }, [wrapped]);
    }
    return wrapped;
  });

  const svgAttrs = {
    ...attrsOf(root),
    '@_width': String(viewBox.width),
    '@_height': String(viewBox.height),
    '@_viewBox': `0 0 ${viewBox.width} ${viewBox.height}`,
  };
  return new XMLBuilder(XML_OPTIONS).build([element('svg', svgAttrs, layers)]);
}

export function buildCostGrid(
  svgText: string,
  viewBox: { width: number; height: number },
  rules: LayerRule[],
  cellSize: number,
): CostGrid {
  const doc = new XMLParser(XML_OPTIONS).parse(svgText) as XmlNode[];
  const root = doc.find((node) => tagOf(node) === 'svg');
  if (!root) throw new Error('<svg> 루트 요소가 없습니다');

  const width = Math.ceil(viewBox.width / cellSize);
  const height = Math.ceil(viewBox.height / cellSize);
  const costs = new Uint8Array(width * height); // 칠해지지 않은 칸은 0

  // 칠하기 순서대로 덮어쓴다.
  for (const rule of rules) {
    const image = new Resvg(layerSvg(root, viewBox, rule), {
      fitTo: { mode: 'width', value: width },
      font: { loadSystemFonts: false },
    }).render();
    if (image.width !== width || image.height !== height) {
      throw new Error(`렌더링 크기 ${image.width}×${image.height}, 기대값 ${width}×${height}`);
    }
    const pixels = image.pixels;
    for (let i = 0; i < costs.length; i++) {
      if (pixels[i * 4 + 3] >= 128) costs[i] = rule.cost;
    }
  }
  return { width, height, cellSize, costs };
}

const SOURCE_URL = 'https://assets.tarkov.dev/maps/svg/Shoreline.svg';
const RAW_PATH = 'data/raw/Shoreline.svg';
const OUT_DIR = 'public/data/shoreline';
const CELL_SIZE = 1;

async function main(): Promise<void> {
  const start = performance.now();

  if (!existsSync(RAW_PATH)) {
    const res = await fetch(SOURCE_URL);
    if (!res.ok) throw new Error(`내려받기 실패: ${res.status} ${SOURCE_URL}`);
    mkdirSync(dirname(RAW_PATH), { recursive: true });
    writeFileSync(RAW_PATH, await res.text());
  }

  const grid = buildCostGrid(readFileSync(RAW_PATH, 'utf8'), SHORELINE.viewBox, SHORELINE_PAINT_ORDER, CELL_SIZE);
  const meta: CostGridMeta = {
    mapId: SHORELINE.id,
    width: grid.width,
    height: grid.height,
    cellSize: grid.cellSize,
    builtAt: new Date().toISOString(),
    paintOrder: SHORELINE_PAINT_ORDER,
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(`${OUT_DIR}/cost-grid.bin`, grid.costs);
  writeFileSync(`${OUT_DIR}/cost-grid.json`, `${JSON.stringify(meta, null, 2)}\n`);
  copyFileSync(RAW_PATH, `${OUT_DIR}/map.svg`);

  const counts = new Map<number, number>();
  for (const cost of grid.costs) counts.set(cost, (counts.get(cost) ?? 0) + 1);
  console.log(`격자 ${grid.width}×${grid.height} (칸 ${grid.costs.length}개)`);
  for (const [cost, count] of [...counts].sort((a, b) => a[0] - b[0])) {
    console.log(`  비용 ${cost}: ${count}칸`);
  }
  console.log(`소요 시간: ${Math.round(performance.now() - start)} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
