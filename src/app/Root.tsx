import { useCallback, useMemo, useRef, useState } from 'react';
import { findMap } from '../maps/registry.ts';
import { ROUTE_MAPS } from '../maps/route-maps.ts';
import { App } from './App.tsx';
import { getMapStorage, loadMapId, saveMapId } from './mapChoice.ts';
import { MapPreview } from './MapPreview.tsx';
import { MapSelect } from './MapSelect.tsx';
import { hasSavedRaid, migrateLegacyState } from './state.ts';

const RAID_SWITCH_CONFIRM = '레이드 중인 루트가 있습니다. 다른 맵으로 바꿀까요?\n이 맵의 루트는 저장되어, 다시 돌아오면 이어서 볼 수 있습니다.';

// 고른 맵에 따라 화면을 고른다. 퀘스트 루트는 ROUTE_MAPS에 있는 맵만 있고, 다른 맵은 지도만 본다.
export function Root() {
  // 맵별 저장 키 이전의 쇼어라인 상태는 어느 맵 화면이 뜨기 전에 쇼어라인 키로 옮긴다(한 번만).
  // 맵별 키에 있던 진행 기록도 이때 맵 공통 진행 키로 합친다(한 번만).
  const storage = useMemo(() => {
    const s = getMapStorage();
    migrateLegacyState(s, Object.keys(ROUTE_MAPS));
    return s;
  }, []);
  const [mapId, setMapId] = useState(() => loadMapId(storage));
  const restoreMapFocus = useRef(false);
  const mapSelectRef = useCallback((node: HTMLSelectElement | null) => {
    if (!node) return;
    if (restoreMapFocus.current) node.focus({ preventScroll: true });
    restoreMapFocus.current = false;
    return () => {
      restoreMapFocus.current = document.activeElement === node;
    };
  }, []);
  const map = findMap(mapId);
  const route = map ? ROUTE_MAPS[map.id] : ROUTE_MAPS.shoreline;
  // 상태는 맵별로 저장되므로 바꿔도 이 맵의 루트는 남는다. 그래도 레이드 중이면 실수로 바꾸지 않게 확인을 받는다.
  const choose = (id: string) => {
    if (id === mapId) return;
    if (route && hasSavedRaid(storage, route.id) && !window.confirm(RAID_SWITCH_CONFIRM)) return;
    setMapId(id);
    saveMapId(storage, id);
  };
  const select = <MapSelect ref={mapSelectRef} value={mapId} onChange={choose} />;
  if (route) return <App key={route.id} routeMap={route} mapLabel={map?.label ?? '쇼어라인'} mapSelect={select} />;
  return <MapPreview key={map!.id} map={map!} mapSelect={select} />;
}
