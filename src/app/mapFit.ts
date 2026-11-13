// 지도를 칸에 맞춘다. 처음에 한 번, 그리고 지도 칸 크기가 바뀔 때(resize)마다 다시 맞춘다.
// 사용자가 직접 확대하거나 옮긴 뒤에는 그 화면을 두고 다시 맞추지 않는다.
// Leaflet의 invalidateSize는 move·moveend·resize만 내므로, 우리가 맞추는 도중이 아닌 movestart·zoomstart는
// 사용자의 확대·이동(끌기, 휠, +/- 단추, 랜드마크 누르기)이다. fit은 애니메이션 없이 맞춰야 한다
// (애니메이션이면 zoomstart가 나중 프레임에 나서 사용자 이동으로 잘못 본다).
type Emitter = {
  on(types: string, fn: () => void): unknown;
  off(types: string, fn: () => void): unknown;
};

export function keepFitted(map: Emitter, fit: () => void): () => void {
  let fitting = false;
  let userMoved = false;
  const refit = () => {
    if (userMoved) return;
    fitting = true;
    try {
      fit();
    } finally {
      fitting = false;
    }
  };
  const onStart = () => {
    if (!fitting) userMoved = true;
  };
  map.on('movestart zoomstart', onStart);
  map.on('resize', refit);
  refit();
  return () => {
    map.off('movestart zoomstart', onStart);
    map.off('resize', refit);
  };
}
