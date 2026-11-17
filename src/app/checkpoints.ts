import type { Poi } from '../data/types.ts';
import type { QuestRoute, RouteStop } from '../engine/questRoute.ts';

// 체크포인트: 루트에서 연달아 나오는, 같은 자리의 정류장(미션)들을 화면용으로 묶은 것.
// 순서 계산(엔진)은 그대로이고, 계산된 루트의 stops를 묶기만 한다.
export type Checkpoint = { stops: number[] }; // route.stops 번호(루트 순서 그대로)

// 같은 자리: 같은 층이고 경로 위치(스냅된 칸)가 이 거리(m, SVG 1단위) 안.
// 층은 경로 위치의 층(층 격자가 있는 맵)과 지점(Poi)의 층(격자가 없는 맵의 건물 층: 기숙사 2층·3층)이 모두 같아야 한다.
export const SAME_SPOT_M = 5;

// 정류장 i의 경로 위치는 그 정류장으로 가는 구간(legs[i])의 끝점이다.
export function groupCheckpoints(
  route: Pick<QuestRoute, 'stops' | 'legs'> | null,
  pois?: Map<number, Pick<Poi, 'floor'>>,
): Checkpoint[] {
  if (!route) return [];
  const out: Checkpoint[] = [];
  let anchor: QuestRoute['legs'][number][number] | undefined; // 현재 묶음의 첫 정류장 위치
  let anchorFloor: string | undefined; // 그 정류장 지점의 층
  route.stops.forEach((_, i) => {
    const at = route.legs[i]?.at(-1);
    const last = out.at(-1);
    const poiFloor = pois?.get(route.stops[i].poiId)?.floor;
    const joins =
      last !== undefined &&
      at !== undefined &&
      anchor !== undefined &&
      at.floor === anchor.floor &&
      poiFloor === anchorFloor &&
      Math.hypot(at.sx - anchor.sx, at.sy - anchor.sy) <= SAME_SPOT_M;
    if (joins) last.stops.push(i);
    else {
      out.push({ stops: [i] });
      anchor = at;
      anchorFloor = poiFloor;
    }
  });
  return out;
}

// 정류장 번호가 든 체크포인트의 번호(0부터). 없으면 -1.
export const checkpointIndexOf = (cps: Checkpoint[], stopIdx: number): number => cps.findIndex((c) => c.stops.includes(stopIdx));

// [완료]로 기록할 미션: 아직 완료하지 않은 것 전부(패스해 둔 것도 완료로 바꾼다).
export function checkpointObjectivesToComplete(cp: Checkpoint, stops: RouteStop[], done: Set<string>): string[] {
  return cp.stops.map((i) => stops[i].objectiveId).filter((id) => !done.has(id));
}

// [패스]할 미션: 완료도 패스도 하지 않은 것.
export function checkpointObjectivesToSkip(cp: Checkpoint, stops: RouteStop[], done: Set<string>, skipped: Set<string>): string[] {
  return cp.stops.map((i) => stops[i].objectiveId).filter((id) => !done.has(id) && !skipped.has(id));
}

// 안의 미션이 모두 완료(또는 패스)면 끝난 체크포인트.
export const checkpointFinished = (cp: Checkpoint, stops: RouteStop[], done: Set<string>, skipped: Set<string>): boolean =>
  cp.stops.every((i) => done.has(stops[i].objectiveId) || skipped.has(stops[i].objectiveId));
