import type { Floor, Lock, Poi } from '../data/types.ts';
import type { FloorKey, FloorsMeta } from '../engine/layered.ts';
import type { QuestRoute, RoutePoint } from '../engine/questRoute.ts';
import { FLOOR_LABEL, FLOOR_ORDER } from '../maps/shoreline-resort.ts';

// 지도 층 전환(층 버튼·자동 전환)의 순수 도우미.

// 4층은 층 격자가 없는 커스텀에만 있어 층 버튼에 쓰이지 않는다. 가장 높은 층 키로 둔다.
export const FLOOR_OF: Record<Floor, FloorKey> = { 지상: '1', 지하: 'U', '2층': '2', '3층': '3', '4층': '3' };

// 다른 층 마커의 불투명도.
export const DIM_OPACITY = 0.35;

// 마커가 속한 층. 스폰·탈출구는 지상이다(높이 때문에 2층으로 잡힌 스폰이 있다).
export function poiFloor(p: Pick<Poi, 'kind' | 'floor'>): FloorKey {
  return p.kind === 'objective' ? FLOOR_OF[p.floor] : '1';
}

export function markerOpacity(floor: FloorKey, shown: FloorKey): number {
  return floor === shown ? 1 : DIM_OPACITY;
}

// 자동 전환할 층: 루트 전에는 1층, 루트 뒤에는 다음 정류장(다 마쳤으면 탈출구)의 층.
// legs[k]는 정류장 k(마지막은 탈출구)로 가는 구간이므로 그 끝점의 층이다.
export function autoFloor(route: QuestRoute | null, nextIdx: number | null): FloorKey {
  if (!route) return '1';
  const leg = route.legs[nextIdx ?? route.stops.length];
  return leg?.at(-1)?.floor ?? '1';
}

// "다음 정류장"을 가리키는 키. 진행 기록이나 루트 재계산으로 다음 정류장이 바뀌면 키가 바뀐다.
function followKey(route: QuestRoute | null, nextIdx: number | null): string {
  if (!route) return 'none';
  return `${route.spawnPoiId}:${route.stops.map((s) => s.poiId).join(',')}:${route.exitPoiId}|${nextIdx}`;
}

// 사용자가 층 버튼으로 고른 층과 그때의 다음 정류장 키.
export type FloorChoice = { manual: FloorKey | null; key: string | null };

export function chooseFloor(floor: FloorKey, route: QuestRoute | null, nextIdx: number | null): FloorChoice {
  return { manual: floor, key: followKey(route, nextIdx) };
}

// 지금 보일 층. 자동이면 직접 고른 층을 다음 정류장이 바뀔 때까지만 유지한다. 자동을 끄면 고른 층(없으면 1층).
export function shownFloor(auto: boolean, choice: FloorChoice, route: QuestRoute | null, nextIdx: number | null): FloorKey {
  if (choice.manual && (!auto || choice.key === followKey(route, nextIdx))) return choice.manual;
  return auto ? autoFloor(route, nextIdx) : '1';
}

// 경로 구간을 층이 같은 토막으로 나눈다. 계단을 건너는 두 점은 서로 다른 토막에 들어간다.
export function legSegments(leg: RoutePoint[]): Array<{ floor: FloorKey; points: RoutePoint[] }> {
  const out: Array<{ floor: FloorKey; points: RoutePoint[] }> = [];
  for (const p of leg) {
    const last = out.at(-1);
    if (last && last.floor === p.floor) last.points.push(p);
    else out.push({ floor: p.floor, points: [p] });
  }
  return out;
}

export function locksOn(locks: Lock[] | undefined, floor: FloorKey): Lock[] {
  return (locks ?? []).filter((l) => FLOOR_OF[l.floor] === floor);
}

// 리조트 1층 출입구 표시: 1층을 볼 때만, 랜드마크를 합치는 줌에서는 계단·잠긴 문처럼 그리지 않는다.
export type EntranceInfo = NonNullable<FloorsMeta['entrances']>[number];

export function entrancesToShow(entrances: EntranceInfo[], floor: FloorKey, merging: boolean): EntranceInfo[] {
  return floor === '1' && !merging ? entrances : [];
}

export const entranceTip = (e: EntranceInfo) => `리조트 출입구 ${e.n}`;

// 계단: 링크로 이어진 층(아래에서 위로)과 층별 중심(SVG 좌표).
export type StairInfo = { id: string; label: string; floors: FloorKey[]; centers: Partial<Record<FloorKey, { sx: number; sy: number }>> };

export function stairInfos(meta: FloorsMeta): StairInfo[] {
  return meta.stairs.map((s) => {
    const linked = new Set<FloorKey>();
    for (const l of meta.links) {
      if (l.stair !== s.id) continue;
      linked.add(meta.layers[l.a.layer].key);
      linked.add(meta.layers[l.b.layer].key);
    }
    return { id: s.id, label: s.label, floors: FLOOR_ORDER.filter((k) => linked.has(k)), centers: s.centers };
  });
}

// 예: "서관 외측 계단 · 지하/2층/3층 연결".
export function stairTip(s: StairInfo, floor: FloorKey): string {
  return `${s.label} · ${s.floors.filter((k) => k !== floor).map((k) => FLOOR_LABEL[k]).join('/')} 연결`;
}

// 경로가 층을 바꾸는 곳. at은 출발 층의 마지막 점.
export type StairStep = { stairId: string | null; label: string; from: FloorKey; to: FloorKey; at: { sx: number; sy: number } };

// 계단 중심과 경로 점이 이만큼 안이면 그 계단으로 본다(링크 끝점은 계단 칸 위에 있다).
const STAIR_MATCH_M = 8;

const rank = (k: FloorKey) => FLOOR_ORDER.indexOf(k);

// 같은 계단으로 같은 방향으로 잇달아 오르내리면 한 걸음으로 합친다(3층 → 2층 → 1층 → 지하 = "→ 지하").
export function stairSteps(leg: RoutePoint[], stairs: StairInfo[]): StairStep[] {
  const steps: StairStep[] = [];
  for (let i = 1; i < leg.length; i++) {
    const [a, b] = [leg[i - 1], leg[i]];
    if (a.floor === b.floor) continue;
    let best: StairInfo | null = null;
    let bestD = STAIR_MATCH_M;
    for (const s of stairs) {
      const c = s.centers[a.floor];
      if (!c || !s.centers[b.floor]) continue;
      const d = Math.hypot(c.sx - a.sx, c.sy - a.sy);
      if (d <= bestD) [best, bestD] = [s, d];
    }
    const prev = steps.at(-1);
    const up = rank(b.floor) > rank(a.floor);
    if (prev && best && prev.stairId === best.id && prev.to === a.floor && rank(prev.to) > rank(prev.from) === up) {
      prev.to = b.floor;
      continue;
    }
    steps.push({ stairId: best?.id ?? null, label: best?.label ?? '계단', from: a.floor, to: b.floor, at: { sx: a.sx, sy: a.sy } });
  }
  return steps;
}

export function stairStepText(s: StairStep): string {
  return `${s.label} → ${FLOOR_LABEL[s.to]}`;
}

export function stairBadge(s: StairStep): string {
  return `${rank(s.to) > rank(s.from) ? '↑' : '↓'} ${FLOOR_LABEL[s.to]}`;
}

// 정류장 k(루트 목록·다음 미션 띠)의 계단 안내: 그 정류장으로 가는 구간에서 건너는 계단. 층이 안 바뀌면 null.
export function stopStairText(route: QuestRoute, k: number, stairs: StairInfo[]): string | null {
  const leg = route.legs[k];
  if (!leg) return null;
  const steps = stairSteps(leg, stairs);
  return steps.length > 0 ? steps.map(stairStepText).join(' · ') : null;
}

// 층 자동 전환 켜기/끄기는 로컬 저장소에 기억한다. 기본은 켬.
export const FLOOR_AUTO_KEY = 'tarkov-route.v1.floorAuto';

export function parseFloorAuto(raw: string | null): boolean {
  return raw !== 'false';
}

// 벽을 확인하지 않은(draft) 지하·2층·3층을 지나는 구간은 층 안 경로가 벽을 뚫을 수 있으므로 "대략"으로 알린다.
// 지상(1층)은 리조트 밖과 같은 격자라 이 표시에서 뺀다. status가 null이면 층 격자가 없는 맵.
export function roughLegText(leg: RoutePoint[], status: FloorsMeta['walls'] | null): string | null {
  if (!status) return null;
  return leg.some((p) => p.floor !== '1' && status[p.floor] === 'draft') ? '층 안 경로 대략(벽 미확인)' : null;
}

// 휠 한 칸(마우스 휠 1틱)에 해당하는 deltaY. Chrome/Windows는 보통 100 안팎이다. 줄 단위(deltaMode 1)면 1줄 = 1틱.
export const WHEEL_TICK = 100;

// Ctrl+휠 한 번의 처리. consume: 브라우저 확대·지도 확대를 막아야 하는가(층 있는 맵의 Ctrl+휠).
// deltaY를 acc에 모아 한 칸(WHEEL_TICK)이 되면 바로 한 층 바꾸고 acc를 비운다. 방향이 바뀌면 acc를 비우고 다시 모은다.
// 마우스는 1틱 = 1층이 즉시, 트랙패드는 작은 이벤트가 모여야 바뀌어 한 번에 여러 층을 넘지 않는다.
// next: 바꿀 층(없으면 null: 아직 덜 모였거나 끝 층). 휠 위(deltaY < 0) = 한 층 위.
export function wheelFloor(i: {
  floor: FloorKey;
  deltaY: number;
  deltaMode?: number;
  ctrl: boolean;
  acc: number;
  hasFloors: boolean;
}): { consume: boolean; next: FloorKey | null; acc: number } {
  if (!i.hasFloors || !i.ctrl) return { consume: false, next: null, acc: i.acc };
  const d = i.deltaMode ? Math.sign(i.deltaY) * WHEEL_TICK : i.deltaY;
  const base = i.acc * d < 0 ? 0 : i.acc;
  const acc = base + d;
  if (Math.abs(acc) < WHEEL_TICK) return { consume: true, next: null, acc };
  return { consume: true, next: FLOOR_ORDER[rank(i.floor) + (acc < 0 ? 1 : -1)] ?? null, acc: 0 };
}
