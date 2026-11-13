import { useMemo, useState } from 'react';
import { findMap } from '../maps/registry.ts';
import { ROUTE_MAPS } from '../maps/route-maps.ts';
import { App } from './App.tsx';
import { getMapStorage, loadMapId, saveMapId } from './mapChoice.ts';
import { MapPreview } from './MapPreview.tsx';
import { MapSelect } from './MapSelect.tsx';

// 고른 맵에 따라 화면을 고른다. 퀘스트 루트는 ROUTE_MAPS에 있는 맵만 있고, 다른 맵은 지도만 본다.
export function Root() {
  const storage = useMemo(() => getMapStorage(), []);
  const [mapId, setMapId] = useState(() => loadMapId(storage));
  const choose = (id: string) => {
    setMapId(id);
    saveMapId(storage, id);
  };
  const select = <MapSelect value={mapId} onChange={choose} />;
  const map = findMap(mapId);
  const route = map ? ROUTE_MAPS[map.id] : ROUTE_MAPS.shoreline;
  if (route) return <App key={route.id} routeMap={route} mapSelect={select} />;
  return <MapPreview key={map!.id} map={map!} mapSelect={select} />;
}
