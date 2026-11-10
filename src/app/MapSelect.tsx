import { MAPS } from '../maps/registry.ts';
import './maps.css';

type Props = { value: string; onChange: (id: string) => void };

// 맵 선택. 목록 순서와 이름은 registry-data.ts를 따른다.
export function MapSelect({ value, onChange }: Props) {
  return (
    <select className="map-select" aria-label="맵 선택" value={value} onChange={(e) => onChange(e.target.value)}>
      {MAPS.map((m) => (
        <option key={m.id} value={m.id}>
          {m.label}
        </option>
      ))}
    </select>
  );
}
