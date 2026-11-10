import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GuideImage } from '../data/types.ts';
import { fullImageUrl, imageCredit, wrapIndex } from './guideCard.ts';

type Props = {
  images: GuideImage[];
  index: number;
  pageUrl: string | null;
  onIndex: (i: number) => void;
  onClose: () => void;
};

// 사진 크게 보기: 앱 전체를 덮는 모달. body에 그리고, 열려 있는 동안 앱(#root)을 inert로 막아 초점이 밖으로 나가지 않게 한다.
// Esc·배경 클릭·닫기 버튼으로 닫고, 연 요소가 남아 있으면 그리로 초점을 돌려준다(새로 그려졌으면 부모가 맡는다).
// Esc는 window 캡처 단계에서 먼저 받아 지도의 Esc(카드 닫기)까지 가지 않게 한다.
export function Lightbox({ images, index, pageUrl, onIndex, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const downOnBackdrop = useRef(false); // 패널 안에서 끌다가 배경에서 놓은 클릭은 닫지 않는다
  const keys = useRef({ index, n: images.length, onIndex, onClose });
  useEffect(() => {
    keys.current = { index, n: images.length, onIndex, onClose };
  });

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById('root');
    if (root) root.inert = true;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        k.onClose();
      } else if (k.n > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)) {
        e.preventDefault();
        k.onIndex(wrapIndex(k.index + (e.key === 'ArrowLeft' ? -1 : 1), k.n));
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (root) root.inert = false;
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // 열려 있는 동안 사진 목록이 줄면 마지막 사진을 보인다.
  const i = Math.min(index, images.length - 1);
  if (i < 0) return null;
  const img = images[i];
  const many = images.length > 1;
  return createPortal(
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="사진 크게 보기"
      onPointerDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && downOnBackdrop.current) onClose();
      }}
    >
      <div className="lb-panel">
        <div className="lb-bar">
          <span className="lb-count" translate="no">
            {many ? `${i + 1} / ${images.length}` : ''}
          </span>
          <button type="button" ref={closeRef} className="lb-btn" aria-label="크게 보기 닫기" onClick={onClose}>
            닫기
          </button>
        </div>
        <LightboxPhoto key={`${i}:${img.thumb}`} img={img} />
        {img.caption && (
          <div className="lb-caption" lang="en">
            {img.caption}
          </div>
        )}
        <div className="lb-credit">
          {img.source === 'wiki' && pageUrl ? (
            <a href={pageUrl} target="_blank" rel="noreferrer">
              {imageCredit(img)}
            </a>
          ) : (
            imageCredit(img)
          )}
        </div>
        {many && (
          <div className="lb-nav">
            <button type="button" className="lb-btn" onClick={() => onIndex(wrapIndex(i - 1, images.length))}>
              이전
            </button>
            <button type="button" className="lb-btn" onClick={() => onIndex(wrapIndex(i + 1, images.length))}>
              다음
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

// 원본을 먼저 보이고, 못 불러오면 카드의 썸네일, 그것도 안 되면 안내 글.
function LightboxPhoto({ img }: { img: GuideImage }) {
  const full = fullImageUrl(img);
  const [src, setSrc] = useState<string | null>(full);
  if (src === null) return <div className="lb-fail">사진을 불러오지 못했습니다</div>;
  return (
    <img
      className="lb-img"
      src={src}
      alt={img.caption}
      onError={() => setSrc(src !== img.thumb ? img.thumb : null)}
    />
  );
}
