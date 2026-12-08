import { DEFAULT_MAP_ID, findMap } from '../maps/registry.ts';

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
