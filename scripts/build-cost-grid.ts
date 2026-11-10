import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import type { CostGrid, CostGridMeta } from '../src/engine/grid.ts';
import { bakeApplied, parseWalls } from '../src/engine/walls.ts';
import { RESORT_WALLS_PATH } from '../src/maps/shoreline-resort.ts';
import { SHORELINE, SHORELINE_PAINT_ORDER, type LayerRule } from '../src/maps/shoreline.ts';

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

  const layers = found.map(({ node, transforms, paint }) => {
    let wrapped = paintSubtree(node, paint, sheet, rule);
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
  const parsed = new XMLParser(XML_OPTIONS).parse(svgText) as XmlNode[];
  const doc = expandUses(parsed, collectIds(parsed, new Map()));
  const root = doc.find((node) => tagOf(node) === 'svg');
  if (!root) throw new Error('<svg> 루트 요소가 없습니다');
  const sheet = collectStyleSheet(doc, []);

  const width = Math.ceil(viewBox.width / cellSize);
  const height = Math.ceil(viewBox.height / cellSize);
  const costs = new Uint8Array(width * height); // 칠해지지 않은 칸은 0

  // 칠하기 순서대로 덮어쓴다.
  for (const rule of rules) {
    const image = new Resvg(layerSvg(root, sheet, viewBox, rule), {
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
export const CELL_SIZE = 1;

async function main(): Promise<void> {
  const start = performance.now();

  if (!existsSync(RAW_PATH)) {
    const res = await fetch(SOURCE_URL);
    if (!res.ok) throw new Error(`내려받기 실패: ${res.status} ${SOURCE_URL}`);
    mkdirSync(dirname(RAW_PATH), { recursive: true });
    writeFileSync(RAW_PATH, await res.text());
  }

  // 리조트 1층 벽·문은 지상 격자에 굽는다(자동 반영했거나 사용자가 확인한 경우만).
  const walls = parseWalls(readFileSync(RESORT_WALLS_PATH, 'utf8'));
  const grid = bakeApplied(
    buildCostGrid(readFileSync(RAW_PATH, 'utf8'), SHORELINE.viewBox, SHORELINE_PAINT_ORDER, CELL_SIZE),
    0,
    0,
    walls,
    '1',
  );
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
