import { useEffect, useState } from 'react';
import type { TrackerSettings } from './state.ts';
import { currentApiBase, maskToken, modeLabel, tokenMode } from './tarkovTracker.ts';
import { hasChanges, previewLines, type SyncDiff } from './trackerSync.ts';

// TarkovTracker 연동 칸(진행 상황 창 안). 토큰은 가려서 보이고(앞 4자), 이 브라우저에만 저장된다.
type SectionProps = {
  settings: TrackerSettings;
  busy: boolean;
  message: string | null;
  canImport: boolean;
  onChange: (next: TrackerSettings) => void;
  onImport: () => void;
};

function importedAt(iso: string | undefined): string {
  if (!iso) return '아직 없음';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '아직 없음' : d.toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' });
}

export function TrackerSection({ settings, busy, message, canImport, onChange, onImport }: SectionProps) {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(settings.token === '');
  const available = currentApiBase() !== null;
  const saveToken = () => {
    const token = draft.trim();
    if (token === '') return;
    // 토큰을 바꾸면 이전 토큰의 ETag는 맞지 않는다.
    onChange({ ...settings, token, etag: undefined });
    setDraft('');
    setEditing(false);
  };
  const clearToken = () => {
    onChange({ ...settings, token: '', etag: undefined, lastImportedAt: undefined, autoImport: false, writeEnabled: false });
    setEditing(true);
  };

  return (
    <section className="tt">
      <h4>TarkovTracker 연동</h4>
      {!available && <div className="note warn">연동은 개발 서버에서만 됩니다.</div>}
      <div className="tt-row">
        {editing ? (
          <>
            <input
              className="tt-token"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="API 토큰 (PVE_… / PVP_…)"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && saveToken()}
            />
            <button type="button" className="lb-btn" disabled={draft.trim() === ''} onClick={saveToken}>
              저장
            </button>
            {settings.token !== '' && (
              <button type="button" className="lb-btn" onClick={() => setEditing(false)}>
                취소
              </button>
            )}
          </>
        ) : (
          <>
            <span className="tt-masked">{maskToken(settings.token)}</span>
            <span className={tokenMode(settings.token) === 'unknown' ? 'tt-mode warn' : 'tt-mode'}>{modeLabel(settings.token)}</span>
            <button type="button" className="lb-btn" onClick={() => setEditing(true)}>
              바꾸기
            </button>
            <button type="button" className="lb-btn" onClick={clearToken}>
              지우기
            </button>
          </>
        )}
      </div>
      <div className="tt-hint muted">
        이 브라우저에만 저장됩니다. 토큰 만들기:{' '}
        <a href="https://tarkovtracker.org/settings" target="_blank" rel="noreferrer">
          tarkovtracker.org/settings
        </a>
      </div>
      {tokenMode(settings.token) === 'pve' && (
        <div className="tt-hint muted">PvE 토큰입니다. 우리 퀘스트 데이터는 PvP 기준이라 일부 퀘스트는 없을 수 있습니다.</div>
      )}
      <div className="tt-row">
        <button type="button" className="lb-btn" disabled={!available || !canImport || busy || settings.token === ''} onClick={onImport}>
          {busy ? '가져오는 중…' : '가져오기'}
        </button>
        <span className="muted">마지막 가져온 시각: {importedAt(settings.lastImportedAt)}</span>
      </div>
      {message && <div className="tt-msg">{message}</div>}
      <label className="ps-cascade">
        <input
          type="checkbox"
          checked={settings.autoImport}
          disabled={settings.token === ''}
          onChange={(e) => onChange({ ...settings, autoImport: e.target.checked })}
        />
        사이트를 열 때 자동으로 가져오기
      </label>
      <label className="ps-cascade">
        <input
          type="checkbox"
          checked={settings.writeEnabled}
          disabled={settings.token === ''}
          onChange={(e) => onChange({ ...settings, writeEnabled: e.target.checked })}
        />
        완료를 TarkovTracker에도 기록
        {settings.writeEnabled && <span className="muted"> (토큰에 쓰기 권한 WP가 필요합니다)</span>}
      </label>
    </section>
  );
}

// 가져오기 미리보기: 바뀌는 점(숫자만)과 [합치기(추천)] [TarkovTracker 그대로 따르기] [취소].
type PreviewProps = { diff: SyncDiff; onMerge: () => void; onFollow: () => void; onCancel: () => void };

export function TrackerPreview({ diff, onMerge, onFollow, onCancel }: PreviewProps) {
  useEffect(() => {
    // 진행 상황 창의 Escape보다 먼저 받아 미리보기만 닫는다.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onCancel();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onCancel]);
  const changed = hasChanges(diff);

  return (
    <div className="lightbox tt-preview" role="dialog" aria-modal="true" aria-label="TarkovTracker 가져오기 미리보기" onClick={onCancel}>
      <div className="lb-panel tt-panel" onClick={(e) => e.stopPropagation()}>
        <div className="lb-bar">
          <span className="ps-title">TarkovTracker 가져오기</span>
        </div>
        <ul className="tt-lines">
          {previewLines(diff).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {!changed && <div className="note">바뀌는 점이 없습니다.</div>}
        <div className="tt-actions">
          {changed && (
            <>
              <button type="button" className="lb-btn tt-primary" onClick={onMerge}>
                합치기(추천)
              </button>
              <button type="button" className="lb-btn" onClick={onFollow}>
                TarkovTracker 그대로 따르기
              </button>
            </>
          )}
          <button type="button" className="lb-btn" onClick={onCancel}>
            {changed ? '취소' : '닫기'}
          </button>
        </div>
        {changed && diff.onlyOurs.length > 0 && (
          <div className="tt-hint muted">따르기는 우리에만 완료로 둔 {diff.onlyOurs.length}개를 완료에서 풉니다.</div>
        )}
      </div>
    </div>
  );
}

// 작은 알림(쓰기 실패, 자동 가져오기 결과). 몇 초 뒤 사라진다.
export function Toast({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, 6000);
    return () => window.clearTimeout(t);
  }, [text, onDone]);
  return (
    <div className="tt-toast" role="status" onClick={onDone}>
      {text}
    </div>
  );
}
