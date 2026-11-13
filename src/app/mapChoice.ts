import { DEFAULT_MAP_ID, findMap } from '../maps/registry.ts';
import { ROUTE_MAPS } from '../maps/route-maps.ts';

const STORAGE_KEY = 'tarkov-route.v1.map';

// 저장소 속성을 읽기만 해도 예외가 날 수 있다(차단된 쿠키 등). 못 쓰면 null.
export function getMapStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// 고른 맵을 되살린다. 없거나 모르는 id면 쇼어라인.
export function loadMapId(storage: Storage | null): string {
  try {
    const id = storage?.getItem(STORAGE_KEY);
    return findMap(id)?.id ?? DEFAULT_MAP_ID;
  } catch {
    return DEFAULT_MAP_ID;
  }
}

export function saveMapId(storage: Storage | null, id: string): void {
  try {
    storage?.setItem(STORAGE_KEY, id);
  } catch {
    // 저장하지 못해도 이번 화면에서는 고른 맵을 쓴다.
  }
}

// 브라우저 탭 제목. 맵 이름은 맵 선택 목록과 같은 이름(registry label)이다.
export function pageTitle(mapId: string): string {
  const map = findMap(mapId);
  if (!map) return 'Quest Route';
  return `${map.name} ${ROUTE_MAPS[map.id] ? 'Quest Route' : 'Map'}`;
}
