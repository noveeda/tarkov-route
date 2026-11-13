import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import type { CostGrid, CostGridMeta } from '../src/engine/grid.ts';
import { bakeApplied, parseWalls } from '../src/engine/walls.ts';
import { findMap } from '../src/maps/registry.ts';
import type { LayerRule, NoWalkArea, RouteMap } from '../src/maps/route-maps.ts';
import { RESORT_WALLS_PATH } from '../src/maps/shoreline-resort.ts';
import { mapFromArgs, outDir } from './map-arg.ts';
import { GRID_OWNS_SVG } from './build-maps.ts';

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

// 텍스트·주석·선언 노드는 그대로 둔다.
function isElement(node: XmlNode): boolean {
  return !/^[#?!]/.test(tagOf(node));
}

function collectIds(nodes: XmlNode[], byId: Map<string, XmlNode>): Map<string, XmlNode> {
  for (const node of nodes) {
    if (!isElement(node)) continue;
    const id = attrsOf(node)['@_id'];
    if (id !== undefined) byId.set(id, node);
    collectIds(childrenOf(node), byId);
  }
  return byId;
}

// <use href="#id">를 참조한 요소의 사본을 담은 <g>로 바꾼다(SVG 규칙: use의 transform 다음에 translate(x y)).
// 레이어만 골라 그리면 <defs>가 빠지므로, 고르기 전에 펼쳐 둔다. use의 id·class는 <g>에 남긴다.
function expandUses(nodes: XmlNode[], byId: Map<string, XmlNode>): XmlNode[] {
  return nodes.map((node) => {
    if (!isElement(node)) return node;
    const tag = tagOf(node);
    const attrs = attrsOf(node);
    if (tag !== 'use') return element(tag, attrs, expandUses(childrenOf(node), byId));
    const target = byId.get((attrs['@_href'] ?? attrs['@_xlink:href'] ?? '').replace(/^#/, ''));
    if (!target) return node;
    const rest = { ...attrs };
    for (const key of ['@_href', '@_xlink:href', '@_x', '@_y', '@_transform']) delete rest[key];
    const transform = [attrs['@_transform'], `translate(${attrs['@_x'] ?? 0} ${attrs['@_y'] ?? 0})`]
      .filter(Boolean)
      .join(' ');
    return element('g', { ...rest, '@_transform': transform }, expandUses([target], byId));
  });
}

// CSS 선언 목록("a:b; c:d")을 속성 객체로 바꾼다.
type Decls = Record<string, string>;

function parseDecls(text: string): Decls {
  const decls: Decls = {};
  for (const part of text.split(';')) {
    const colon = part.indexOf(':');
    if (colon > 0) decls[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
  }
  return decls;
}

// <style>의 단순 클래스 규칙(".a, .b { ... }")만 문서 순서대로 모은다. 다른 선택자는 무시한다.
type StyleSheet = { classes: string[]; decls: Decls }[];

function collectStyleSheet(nodes: XmlNode[], sheet: StyleSheet): StyleSheet {
  for (const node of nodes) {
    if (tagOf(node) !== 'style') {
      collectStyleSheet(childrenOf(node), sheet);
      continue;
    }
    const css = childrenOf(node)
      .map((child) => String(child['#text'] ?? ''))
      .join('')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    for (const block of css.split('}')) {
      const [selectors, body] = block.split('{');
      if (body === undefined) continue;
      const classes = selectors
        .split(',')
        .map((selector) => selector.trim())
        .filter((selector) => /^\.[\w-]+$/.test(selector))
        .map((selector) => selector.slice(1));
      if (classes.length > 0) sheet.push({ classes, decls: parseDecls(body) });
    }
  }
  return sheet;
}

// 래스터화에 쓰는 칠. 색은 검정(#000)과 none 둘뿐이다.
type Paint = { fill: string; stroke: string; strokeWidth: string };

const DEFAULT_PAINT: Paint = { fill: '#000', stroke: 'none', strokeWidth: '1' };

function blacken(color: string): string {
  return color === 'none' ? 'none' : '#000';
}

// 요소의 fill/stroke/stroke-width를 정한다. 우선순위: style 속성 > 클래스 규칙 > 표현 속성 > 부모에게 상속.
function resolvePaint(node: XmlNode, inherited: Paint, sheet: StyleSheet): Paint {
  const attrs = attrsOf(node);
  const specified: Decls = {};
  for (const prop of ['fill', 'stroke', 'stroke-width']) {
    const value = attrs[`@_${prop}`];
    if (value !== undefined) specified[prop] = value;
  }
  const classes = (attrs['@_class'] ?? '').split(/\s+/);
  for (const rule of sheet) {
    if (rule.classes.some((name) => classes.includes(name))) Object.assign(specified, rule.decls);
  }
  Object.assign(specified, parseDecls(attrs['@_style'] ?? ''));
  return {
    fill: specified.fill === undefined ? inherited.fill : blacken(specified.fill),
    stroke: specified.stroke === undefined ? inherited.stroke : blacken(specified.stroke),
    strokeWidth: specified['stroke-width'] ?? inherited.strokeWidth,
  };
}

// 하위 트리의 모든 요소에 정해진 칠을 인라인 style로 박는다. 규칙에 strokeWidth가 있으면 검은 선을 강제한다.
function paintSubtree(node: XmlNode, inherited: Paint, sheet: StyleSheet, rule: LayerRule): XmlNode {
  const tag = tagOf(node);
  if (tag.startsWith('#')) return node; // 텍스트 노드
  const paint = resolvePaint(node, inherited, sheet);
  const stroke = rule.strokeWidth === undefined ? paint.stroke : '#000';
  const strokeWidth = rule.strokeWidth === undefined ? paint.strokeWidth : String(rule.strokeWidth);
  const attrs = attrsOf(node);
  const style = [
    attrs['@_style'],
    `fill:${paint.fill}`,
    `stroke:${stroke}`,
    `stroke-width:${strokeWidth}`,
    'fill-opacity:1',
    'stroke-opacity:1',
    'opacity:1',
  ]
    .filter(Boolean)
    .join(';');
  const children = childrenOf(node).map((child) => paintSubtree(child, paint, sheet, rule));
  return element(tag, { ...attrs, '@_style': style }, children);
}

type FoundLayer = { node: XmlNode; transforms: string[]; paint: Paint };

// ids에 해당하는 <g>를 찾고, 그 조상들의 transform(바깥부터 순서대로)과 조상에게서 상속받는 칠을 모은다.
// 찾은 <g> 안으로는 더 내려가지 않는다(같은 규칙 안에서 두 번 그리지 않도록).
function findLayers(
  nodes: XmlNode[],
  ids: Set<string>,
  transforms: string[],
  paint: Paint,
  sheet: StyleSheet,
  found: FoundLayer[],
): void {
  for (const node of nodes) {
    const attrs = attrsOf(node);
    if (tagOf(node) === 'g' && ids.has(attrs['@_id'] ?? '')) {
      found.push({ node, transforms, paint });
      continue;
    }
    const transform = attrs['@_transform'];
    const nextTransforms = transform ? [...transforms, transform] : transforms;
    findLayers(childrenOf(node), ids, nextTransforms, resolvePaint(node, paint, sheet), sheet, found);
  }
}

// 원본 viewBox(minX minY w h)를 평면 [0, width] × [0, height]로 옮기는 transform. 같으면 null.
function stretchTransform(source: string | undefined, plane: { width: number; height: number }): string | null {
  if (!source) return null;
  const [minX, minY, w, h] = source.trim().split(/[\s,]+/).map(Number);
  if (minX === 0 && minY === 0 && w === plane.width && h === plane.height) return null;
  return `scale(${plane.width / w} ${plane.height / h}) translate(${-minX} ${-minY})`;
}

// 규칙 하나의 레이어만 검게 칠한 SVG 문서. 원본 <style>은 칠을 인라인으로 옮긴 뒤 버린다.
function layerSvg(
  root: XmlNode,
  sheet: StyleSheet,
  viewBox: { width: number; height: number },
  rule: LayerRule,
): string {
  const found: FoundLayer[] = [];
  const rootPaint = resolvePaint(root, DEFAULT_PAINT, sheet);
  findLayers(childrenOf(root), new Set(rule.ids), [], rootPaint, sheet, found);

  let layers = found.map(({ node, transforms, paint }) => {
    let wrapped = paintSubtree(node, paint, sheet, rule);
    for (const transform of transforms.toReversed()) {
      wrapped = element('g', { '@_transform': transform }, [wrapped]);
    }
    return wrapped;
  });
  for (const [x, y, w, h] of rule.rects ?? []) {
    layers.push(element('rect', { '@_x': String(x), '@_y': String(y), '@_width': String(w), '@_height': String(h), '@_style': 'fill:#000' }, []));
  }
  // 원본 viewBox가 평면 크기와 다르면(커스텀) 지도 그림처럼 가로·세로를 따로 늘여 평면을 채운다.
  const stretch = stretchTransform(attrsOf(root)['@_viewBox'], viewBox);
  if (stretch) layers = [element('g', { '@_transform': stretch }, layers)];
  // 평면 좌표로 그린 길(규칙 paths). 늘이기 바깥에 둔다.
  for (const d of rule.paths ?? []) {
    const style = `fill:none;stroke:#000;stroke-width:${rule.strokeWidth ?? 1};stroke-linecap:round;stroke-linejoin:round`;
    layers.push(element('path', { '@_d': d, '@_style': style }, []));
  }

  const svgAttrs = {
    ...attrsOf(root),
    '@_width': String(viewBox.width),
    '@_height': String(viewBox.height),
    '@_viewBox': `0 0 ${viewBox.width} ${viewBox.height}`,
  };
  return new XMLBuilder(XML_OPTIONS).build([element('svg', svgAttrs, layers)]);
}

// supersample: 칸 하나를 supersample×supersample 화소로 잘게 렌더해 칠할지 정한다. 통과 규칙(cost > 0)은 칸의 화소가
// 모두 덮여야, 막힘 규칙(cost 0)은 하나만 덮여도 칠한다. 칸보다 얇은 벽 틈·장애물이 칸 정렬에 따라 사라지지 않게 한다.
// 1이면 화소 하나 = 칸 하나라 지금까지와 같다.
export function buildCostGrid(
  svgText: string,
  viewBox: { width: number; height: number },
  rules: LayerRule[],
  cellSize: number,
  supersample = 1,
): CostGrid {
  const parsed = new XMLParser(XML_OPTIONS).parse(svgText) as XmlNode[];
  const doc = expandUses(parsed, collectIds(parsed, new Map()));
  const root = doc.find((node) => tagOf(node) === 'svg');
  if (!root) throw new Error('<svg> 루트 요소가 없습니다');
  const sheet = collectStyleSheet(doc, []);

  const width = Math.ceil(viewBox.width / cellSize);
  const height = Math.ceil(viewBox.height / cellSize);
  const costs = new Uint8Array(width * height); // 칠해지지 않은 칸은 0
  const k = supersample;

  // 칠하기 순서대로 덮어쓴다.
  for (const rule of rules) {
    const image = new Resvg(layerSvg(root, sheet, viewBox, rule), {
      fitTo: { mode: 'width', value: width * k },
      font: { loadSystemFonts: false },
    }).render();
    // 높이는 resvg가 비율로 반올림한다. 잘게 렌더하면 칸 경계와 화소 줄이 한두 줄 어긋날 수 있어 모자란 줄만 막는다.
    if (image.width !== width * k || (k === 1 ? image.height !== height : image.height < height * k - k)) {
      throw new Error(`렌더링 크기 ${image.width}×${image.height}, 기대값 ${width * k}×${height * k}`);
    }
    const pixels = image.pixels;
    // outside 규칙은 레이어가 덮지 않은 화소를 칠할 화소로 본다.
    const hit = (i: number) => pixels[i * 4 + 3] >= 128 !== Boolean(rule.outside);
    if (k === 1) {
      for (let i = 0; i < costs.length; i++) {
        if (hit(i)) costs[i] = rule.cost;
      }
      continue;
    }
    const passable = rule.cost > 0;
    for (let r = 0; r < height; r++) {
      const y1 = Math.min((r + 1) * k, image.height);
      for (let c = 0; c < width; c++) {
        let covered = 0;
        let total = 0;
        for (let y = r * k; y < y1; y++) {
          for (let x = c * k; x < (c + 1) * k; x++) {
            total++;
            if (hit(y * image.width + x)) covered++;
          }
        }
        if (passable ? total > 0 && covered === total : covered > 0) costs[r * width + c] = rule.cost;
      }
    }
  }
  return { width, height, cellSize, costs };
}

// 걸어서 못 가는 곳(사각형)의 칸을 막는다. 칸 중심이 사각형 안이면 막는다. grid를 고쳐서 돌려준다.
export function blockNoWalkAreas(grid: CostGrid, areas: NoWalkArea[]): CostGrid {
  for (const { rect } of areas) {
    for (let row = 0; row < grid.height; row++) {
      const y = (row + 0.5) * grid.cellSize;
      if (y < rect.y0 || y >= rect.y1) continue;
      for (let col = 0; col < grid.width; col++) {
        const x = (col + 0.5) * grid.cellSize;
        if (x >= rect.x0 && x < rect.x1) grid.costs[row * grid.width + col] = 0;
      }
    }
  }
  return grid;
}

// 맵 하나의 지상 비용 격자: 칠하기 순서대로 칠한 뒤 걸어서 못 가는 곳을 막는다. 빌드(main)와 시험이 같은 함수를 쓴다.
// 칸 크기·잘게 렌더하기는 맵 설정(cellSize, supersample)을 따른다.
export function buildMapCostGrid(svgText: string, map: RouteMap, cellSize = map.cellSize ?? CELL_SIZE): CostGrid {
  const grid = buildCostGrid(svgText, map.config.viewBox, map.paintOrder, cellSize, map.supersample ?? 1);
  return blockNoWalkAreas(grid, map.noWalkAreas ?? []);
}

export const CELL_SIZE = 1;

async function main(): Promise<void> {
  const start = performance.now();
  const map = mapFromArgs(process.argv);
  const RAW_PATH = map.rawSvg;
  const OUT_DIR = outDir(map);

  if (!existsSync(RAW_PATH)) {
    const url = findMap(map.id)?.svgSource;
    if (!url) throw new Error(`${map.id}: 원본 SVG 주소(registry svgSource)가 없음`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`내려받기 실패: ${res.status} ${url}`);
    mkdirSync(dirname(RAW_PATH), { recursive: true });
    writeFileSync(RAW_PATH, await res.text());
  }

  const ground = buildMapCostGrid(readFileSync(RAW_PATH, 'utf8'), map);
  // 리조트 1층 벽·문은 지상 격자에 굽는다(자동 반영했거나 사용자가 확인한 경우만).
  const grid = map.hasFloors ? bakeApplied(ground, 0, 0, parseWalls(readFileSync(RESORT_WALLS_PATH, 'utf8')), '1') : ground;
  const meta: CostGridMeta = {
    mapId: map.id,
    width: grid.width,
    height: grid.height,
    cellSize: grid.cellSize,
    builtAt: new Date().toISOString(),
    paintOrder: map.paintOrder,
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(`${OUT_DIR}/cost-grid.bin`, grid.costs);
  writeFileSync(`${OUT_DIR}/cost-grid.json`, `${JSON.stringify(meta, null, 2)}\n`);
  // 쇼어라인 지도 그림은 비용 격자와 같은 원본 그대로다. 다른 맵은 build:maps가 층을 숨겨 만든다.
  if (GRID_OWNS_SVG.has(map.id)) copyFileSync(RAW_PATH, `${OUT_DIR}/map.svg`);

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
