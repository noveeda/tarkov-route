import type { GuideData, GuideImage } from '../data/types.ts';
import type { QuestRoute } from '../engine/questRoute.ts';
import { checkpointIndexOf, groupCheckpoints } from './checkpoints.ts';
import { carryText, floorText, type DataIndex } from './view.ts';

// 미션 카드(지도 마커 호버)에 보여 줄 값을 정하는 순수 함수들.

export type CardContent = {
  title: string; missionKo: string; floor: string; stopNo: number | null; images: GuideImage[]; exact: boolean; text: string;
  pageUrl: string | null;
  approximate?: boolean; // 손 표로 근처에 둔 위치(정확한 지점을 모름)
  noWalk?: string; // 걸어서 못 가는 곳의 미션이면 그 사유(루트에서 빠짐)
  carry: string | null; // "<아이템> 소지 필요"(등대 섬 미션). 소지품이 없으면 null
};

// poiId: 마우스를 올린 마커의 지점. 루트 정류장이 아닌 후보 지점이면 그 지점의 층을 보여 준다.
// 없으면 루트 정류장 지점, 그것도 없으면 첫 후보 지점.
export function cardContent(
  objectiveId: string,
  guides: GuideData | null,
  index: DataIndex,
  route: QuestRoute | null,
  poiId?: number,
): CardContent {
  const o = index.objectives.get(objectiveId);
  const stopIdx = route ? route.stops.findIndex((s) => s.objectiveId === objectiveId) : -1;
  const stop = stopIdx >= 0 ? route!.stops[stopIdx] : null;
  const atStop = stop !== null && (poiId === undefined || poiId === stop.poiId);
  const poi = index.pois.get(atStop ? stop.poiId : (poiId ?? o?.candidates[0] ?? -1));
  const guide = o ? guides?.quests[o.taskId] : undefined;
  const match = guides?.objectiveImages[objectiveId];
  const images = guide && match ? match.images.map((i) => guide.images[i]).filter((img) => img !== undefined) : [];
  return {
    title: (o && index.quests.get(o.taskId)?.name) ?? '',
    missionKo: o?.description ?? '',
    floor: o?.area ? '영역 안에서 수행' : poi ? floorText(poi.floor, atStop && stop.approx, index.roughFloors) : '',
    // 체크포인트 번호(같은 자리 미션은 번호가 같다)
    stopNo: atStop ? checkpointIndexOf(groupCheckpoints(route, index.pois, index.objectives), stopIdx) + 1 : null,
    images,
    exact: images.length === 0 || (match?.exact ?? true),
    text: guide?.text ?? '',
    pageUrl: guide?.pageUrl ? guide.pageUrl : null,
    ...(o?.noWalk && { noWalk: o.noWalk }),
    ...(o?.approximate && { approximate: true }),
    carry: carryText(o),
  };
}

export const WIKI_CREDIT = '출처: EFT Wiki (CC BY-NC-SA)';
export const LOCAL_CREDIT = '직접 촬영 · Escape from Tarkov © Battlestate Games';

export const imageCredit = (img: GuideImage) => (img.source === 'local' ? LOCAL_CREDIT : WIKI_CREDIT);

const GAP = 16; // 마커와 카드 사이
const MARGIN = 8; // 지도 칸 가장자리와 카드 사이

// 한 축의 위치를 [MARGIN, size - card - MARGIN]에 맞춘다. 카드가 칸보다 크면 0(왼쪽·위)에 붙인다.
function clampAxis(v: number, size: number, card: number): number {
  const hi = size - card - MARGIN;
  if (hi < MARGIN) return Math.max(0, Math.min(MARGIN, size - card));
  return Math.min(Math.max(v, MARGIN), hi);
}

// 카드 위치(지도 칸 기준 px). 마커 반대쪽에 띄운다: 오른쪽 절반의 마커면 왼쪽, 위쪽 절반의 마커면 아래쪽.
export function cardPlacement(
  marker: { x: number; y: number },
  box: { w: number; h: number },
  card: { w: number; h: number },
): { left: number; top: number } {
  const left = marker.x > box.w / 2 ? marker.x - GAP - card.w : marker.x + GAP;
  const top = marker.y < box.h / 2 ? marker.y + GAP : marker.y - GAP - card.h;
  return { left: clampAxis(left, box.w, card.w), top: clampAxis(top, box.h, card.h) };
}

// 사진 크게 보기의 이전·다음: 끝에서 반대쪽 끝으로 돈다. n은 1 이상.
export const wrapIndex = (i: number, n: number) => ((i % n) + n) % n;

// 크게 볼 사진 주소. 위키 썸네일(…/revision/latest/scale-to-width-down/480?cb=…)에서 축소 경로를 빼면 원본이다.
// 사진은 받지 않고 위키 CDN 주소를 그대로 쓴다(설계 5.5).
export function fullImageUrl(img: GuideImage): string {
  return img.source === 'wiki' ? img.thumb.replace(/\/scale-to-width-down\/\d+(?=[?/]|$)/, '') : img.thumb;
}
