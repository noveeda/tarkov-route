import { useMemo, useState } from 'react';
import { findMap } from '../maps/registry.ts';
import { App } from './App.tsx';
import { getMapStorage, loadMapId, saveMapId } from './mapChoice.ts';
import { MapPreview } from './MapPreview.tsx';
import { MapSelect } from './MapSelect.tsx';

// 고른 맵에 따라 화면을 고른다. 퀘스트 루트는 쇼어라인만 있고, 다른 맵은 지도만 본다.
export function Root() {
  const storage = useMemo(() => getMapStorage(), []);
  const [mapId, setMapId] = useState(() => loadMapId(storage));
  const choose = (id: string) => {
    setMapId(id);
    saveMapId(storage, id);
  };
  const select = <MapSelect value={mapId} onChange={choose} />;
  const map = findMap(mapId);
  if (!map || map.id === 'shoreline') return <App mapSelect={select} />;
  return <MapPreview key={map.id} map={map} mapSelect={select} />;
}
