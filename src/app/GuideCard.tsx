import { useEffect, useRef, useState, type CSSProperties, type Ref } from 'react';
import { imageCredit, WIKI_CREDIT, type CardContent } from './guideCard.ts';
import { Lightbox } from './Lightbox.tsx';
import { stopNumber } from './view.ts';

// 이보다 짧은 글은 3줄 안에 들어가므로 "더 보기"를 두지 않는다(카드 폭 320px, 12px 글꼴 기준 어림).
const LONG_TEXT = 150;

type Props = {
  // content가 null이면 숨긴다. 컨테이너는 늘 DOM에 두어 크롬 번역이 바뀐 내용도 번역하게 한다(설계 5.3).
  content: CardContent | null;
  contentKey: string; // 미션이 바뀌면 안쪽 요소를 통째로 바꾼다(번역이 감싼 글자 노드를 React가 고쳐 쓰지 않게)
  pinned: boolean;
  // 같은 체크포인트(같은 자리)의 미션들. 둘 이상이면 카드 위쪽에 번호 버튼으로 넘길 수 있게 한다.
  siblings: Array<{ objectiveId: string; poiId: number; label: string }>;
  currentId: string;
  onSwitch: (sibling: { objectiveId: string; poiId: number }) => void;
  style: CSSProperties;
  ref: Ref<HTMLDivElement>;
  onClose: () => void;
  onPin: () => void; // 사진을 크게 보면 카드를 고정한다(덮인 카드가 마우스를 놓쳐 닫히지 않게)
  onMouseEnter: () => void;
  onMouseLeave: () => void;
};

// 위키 글과 캡션은 텍스트로만 넣는다(dangerouslySetInnerHTML 금지). 번호·층에는 translate="no".
export function GuideCard({ content, contentKey, pinned, siblings, currentId, onSwitch, style, ref, onClose, onPin, onMouseEnter, onMouseLeave }: Props) {
  return (
    <div
      ref={ref}
      className={pinned ? 'guide-card is-pinned' : 'guide-card'}
      style={style}
      hidden={content === null}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {content && (
        <CardBody key={contentKey} c={content} pinned={pinned} siblings={siblings} currentId={currentId} onSwitch={onSwitch} onClose={onClose} onPin={onPin} />
      )}
    </div>
  );
}

function CardBody({
  c,
  pinned,
  siblings,
  currentId,
  onSwitch,
  onClose,
  onPin,
}: Pick<Props, 'siblings' | 'currentId' | 'onSwitch'> & { c: CardContent; pinned: boolean; onClose: () => void; onPin: () => void }) {
  const [sel, setSel] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null); // 크게 보는 사진의 순번
  const zoomRef = useRef<HTMLButtonElement>(null);
  // 크게 보기를 닫을 때 다른 사진으로 넘겨 두었으면 사진 칸(figure, key에 sel)이 새로 그려져 연 버튼이 사라진다.
  // 그래서 닫은 뒤 새 버튼에 초점을 준다. 이 effect는 Lightbox의 정리(#root inert 해제)보다 늦게 돈다.
  const [closedCount, setClosedCount] = useState(0);
  useEffect(() => {
    if (closedCount > 0) zoomRef.current?.focus();
  }, [closedCount]);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const [expanded, setExpanded] = useState(false);
  const img = c.images[sel] ?? null;
  const noGuide = c.pageUrl === null;
  const markFailed = (thumb: string) => setFailed((s) => new Set(s).add(thumb));

  return (
    <>
      <div className="gc-head">
        {c.stopNo !== null && (
          <span className="gc-stop" translate="no">
            {stopNumber(c.stopNo - 1)}
          </span>
        )}
        <span className="gc-title">{c.title}</span>
        {pinned && (
          <button type="button" className="gc-close" aria-label="카드 닫기" onClick={onClose}>
            닫기
          </button>
        )}
      </div>
      {siblings.length > 1 && (
        <div className="gc-sibs" role="group" aria-label="같은 체크포인트의 미션">
          <span translate="no">미션</span>
          {siblings.map((s, k) => (
            <button
              type="button"
              key={s.objectiveId}
              className={s.objectiveId === currentId ? 'gc-sib is-sel' : 'gc-sib'}
              aria-pressed={s.objectiveId === currentId}
              title={s.label}
              onClick={() => onSwitch(s)}
            >
              {k + 1}
            </button>
          ))}
          <span translate="no">/ {siblings.length}</span>
        </div>
      )}
      <div className="gc-mission">{c.missionKo}</div>
      {c.noWalk && <div className="gc-nowalk">{c.noWalk} · 루트에서 뺌</div>}
      {c.approximate && <div className="gc-nowalk">근사 위치</div>}
      {c.floor && (
        <div className="gc-floor" translate="no">
          {c.floor}
        </div>
      )}
      {c.carry && <div className="gc-carry">{c.carry}</div>}

      {img && (
        <figure className="gc-photo" key={`${sel}:${img.thumb}`}>
          {failed.has(img.thumb) ? (
            <div className="gc-photo-fail">사진을 불러오지 못했습니다</div>
          ) : (
            <button
              ref={zoomRef}
              type="button"
              className="gc-zoom"
              aria-label="사진 크게 보기"
              onClick={() => {
                onPin();
                setZoom(sel);
              }}
            >
              <img
                src={img.thumb}
                alt={img.caption}
                loading="lazy"
                width={img.width || undefined}
                height={img.height || undefined}
                onError={() => markFailed(img.thumb)}
              />
            </button>
          )}
          {img.caption && <figcaption lang="en">{img.caption}</figcaption>}
          <div className="gc-credit">
            {img.source === 'wiki' && c.pageUrl ? (
              <a href={c.pageUrl} target="_blank" rel="noreferrer">
                {imageCredit(img)}
              </a>
            ) : (
              imageCredit(img)
            )}
          </div>
        </figure>
      )}

      {c.images.length > 1 && (
        <div className="gc-thumbs">
          {c.images.map((t, i) => (
            <button
              type="button"
              key={`${i}:${t.thumb}`}
              className={i === sel ? 'gc-thumb is-sel' : 'gc-thumb'}
              aria-label={`사진 ${i + 1}`}
              aria-pressed={i === sel}
              onClick={() => setSel(i)}
            >
              {failed.has(t.thumb) ? <span translate="no">{i + 1}</span> : <img src={t.thumb} alt="" loading="lazy" onError={() => markFailed(t.thumb)} />}
            </button>
          ))}
        </div>
      )}

      {zoom !== null && (
        <Lightbox
          images={c.images}
          index={zoom}
          pageUrl={c.pageUrl}
          onIndex={setZoom}
          onClose={() => {
            // 크게 보다 넘긴 사진을 카드에서도 고른다
            setSel(zoom);
            setZoom(null);
            setClosedCount((n) => n + 1);
          }}
        />
      )}

      {!c.exact && <div className="gc-inexact">이 퀘스트의 사진</div>}

      {noGuide ? (
        <div className="gc-noguide">위키 가이드 없음</div>
      ) : (
        c.text && (
          <div className="gc-guide">
            <p lang="en" className={expanded ? 'gc-text' : 'gc-text is-clamped'}>
              {c.text}
            </p>
            <div className="gc-guide-foot">
              {c.text.length > LONG_TEXT && (
                <button type="button" className="gc-more" onClick={() => setExpanded((v) => !v)}>
                  {expanded ? '접기' : '더 보기'}
                </button>
              )}
              <a href={c.pageUrl!} target="_blank" rel="noreferrer">
                {WIKI_CREDIT}
              </a>
            </div>
          </div>
        )
      )}
    </>
  );
}
