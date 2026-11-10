import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { AppState } from './state.ts';

// 화면 배치. 세로 모니터(예: 1080×1920)에서는 위에서부터 다음 미션 띠, 지도, 탭 패널을 쌓는다.
// 가로·넓은 화면은 3열(퀘스트 | 지도 | 다음 미션·준비물) 그대로다.
export const PORTRAIT_QUERY = '(orientation: portrait) and (max-width: 1200px)';

export type Tab = 'quests' | 'route' | 'kit';

export const TAB_LABEL: Record<Tab, string> = { quests: '퀘스트', route: '루트', kit: '준비물' };

// 가로 배치의 준비물은 오른쪽 패널에 있으므로 탭이 둘이다.
export function panelTabs(portrait: boolean): Tab[] {
  return portrait ? ['quests', 'route', 'kit'] : ['quests', 'route'];
}

// 고른 탭이 없거나 지금 배치에 없는 탭이면 스폰 전에는 퀘스트, 스폰 뒤에는 루트.
export function effectiveTab(choice: Tab | null, hasSpawn: boolean, portrait: boolean): Tab {
  if (choice !== null && panelTabs(portrait).includes(choice)) return choice;
  return hasSpawn ? 'route' : 'quests';
}

// 세로 배치 맨 위 띠에 보일 것.
export type MissionBarView =
  | { kind: 'error'; message: string }
  | { kind: 'pickSpawn'; selected: number }
  | { kind: 'planning' }
  | { kind: 'route' };

export function missionBarView(state: AppState, error: string | null): MissionBarView {
  if (error) return { kind: 'error', message: error };
  if (state.spawnPoiId === null) return { kind: 'pickSpawn', selected: state.selectedTaskIds.length };
  if (!state.route) return { kind: 'planning' };
  return { kind: 'route' };
}

// 집합에 있으면 빼고 없으면 넣은 새 집합(준비물 체크 표시).
export function toggleInSet(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

// 미디어 쿼리가 맞는지. 창 크기나 방향이 바뀌면 다시 그린다.
export function useMediaQuery(query: string): boolean {
  const mql = useMemo(() => window.matchMedia(query), [query]);
  const subscribe = useCallback(
    (onChange: () => void) => {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [mql],
  );
  return useSyncExternalStore(subscribe, () => mql.matches);
}
