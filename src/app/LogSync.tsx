import { useEffect, useState } from 'react';
import type { ProfileSummary } from './gameLog.ts';
import { hasLogChanges, logPreviewLines, profileLabel, sinceText, type LogConnection, type LogDiff, type LogSettings } from './logSync.ts';

// 게임 로그 연결 칸(진행 상황 창 안)과 미리보기. 상태와 동작은 useGameLog.ts.
// 로그 위치를 찾으면 자동 연결(버튼 없음). 못 찾았을 때만 경로 한 줄 입력·폴더 직접 고르기.
const LOG_PATH_HINT = String.raw`C:\Program Files (x86)\Steam\steamapps\common\Escape from Tarkov\build\Logs`;

export type LogStatus = 'idle' | 'reading' | 'permission' | 'notLogs' | 'error';

export type SectionProps = {
  connection: LogConnection;
  settings: LogSettings;
  status: LogStatus;
  progress: { done: number; total: number } | null;
  message: string | null;
  issues: string[];
  profiles: ProfileSummary[];
  profileKey: string | undefined;
  wipe: number | undefined;
  eventCount: number;
  sessionCount: number;
  canSync: boolean;
  onPick: () => void;
  onUseDir: (dir: string) => void;
  onAllow: () => void;
  onRead: () => void;
  onDisconnect: () => void;
  onReconnect: () => void;
  onChange: (next: LogSettings) => void;
};

function shortReadAt(iso: string | undefined): string {
  if (!iso) return '아직 없음';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '아직 없음' : d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// 탐지 실패 시 대체 화면: 경로 한 줄(개발 서버 통로가 있을 때) + 폴더 직접 고르기(Chrome·Edge)
function MissingLogs({ canInput, canPick, initial, onUseDir, onPick }: { canInput: boolean; canPick: boolean; initial: string; onUseDir: (dir: string) => void; onPick: () => void }) {
  const [dir, setDir] = useState(initial);
  return (
    <>
      <div className="note warn">로그 위치를 못 찾았습니다.</div>
      {canInput && (
        <form
          className="tt-row"
          onSubmit={(e) => {
            e.preventDefault();
            onUseDir(dir);
          }}
        >
          <input className="tt-token" aria-label="로그 폴더 경로" placeholder={LOG_PATH_HINT} value={dir} onChange={(e) => setDir(e.target.value)} />
          <button type="submit" className="lb-btn tt-primary" disabled={!dir.trim()}>
            이 경로 쓰기
          </button>
        </form>
      )}
      {canPick && (
        <div className="tt-row">
          <button type="button" className="lb-btn" onClick={onPick}>
            폴더 직접 고르기
          </button>
        </div>
      )}
      {!canInput && !canPick && <div className="note warn">Chrome·Edge에서만 폴더를 고를 수 있습니다.</div>}
      <div className="tt-hint muted">
        보통 위치: <code className="gl-path">{LOG_PATH_HINT}</code> (Steam판. 런처판은 설치 폴더의 Logs 또는 build\Logs)
      </div>
    </>
  );
}

function readAt(iso: string | undefined): string {
  if (!iso) return '아직 없음';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '아직 없음' : d.toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'medium' });
}

// <input type="date"> 값 ↔ dt(UTC 초). 날짜는 이 PC의 자정 기준.
const dateValue = (dt: number | undefined) => {
  if (!dt) return '';
  const d = new Date(dt * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dtOfDate = (value: string) => Math.floor(new Date(`${value}T00:00:00`).getTime() / 1000);

export function LogSection(p: SectionProps) {
  const c = p.connection;
  const sinceMode = p.settings.since === undefined ? 'auto' : p.settings.since === 0 ? 'all' : 'date';
  return (
    <section className="tt gl">
      <h4>게임 로그</h4>
      {c.kind === 'checking' ? (
        <div className="muted">로그 위치 찾는 중…</div>
      ) : c.kind === 'off' ? (
        <div className="tt-row">
          <span className="muted">연결을 끊었습니다.</span>
          <button type="button" className="lb-btn tt-primary" onClick={p.onReconnect}>
            다시 연결
          </button>
        </div>
      ) : c.kind === 'missing' ? (
        <MissingLogs canInput={c.canInput} canPick={c.canPick} initial={p.settings.logsDir ?? ''} onUseDir={p.onUseDir} onPick={p.onPick} />
      ) : (
        <>
          <div className="tt-row gl-status" title={`마지막 읽음 ${readAt(p.settings.lastReadAt)}`}>
            <span className="tt-masked">{c.kind === 'server' ? '자동 연결됨' : '폴더 연결됨'}</span>
            <span>·</span>
            <code className="gl-path">{c.kind === 'server' ? c.dir : c.name}</code>
            <span>·</span>
            <span>세션 {p.sessionCount}개</span>
            <span>·</span>
            <span className="muted">마지막 읽음 {shortReadAt(p.settings.lastReadAt)}</span>
          </div>
          <div className="tt-row">
            <button type="button" className="lb-btn" onClick={p.onDisconnect}>
              연결 끊기
            </button>
            <button type="button" className="lb-btn" disabled={!p.canSync || p.status === 'reading'} onClick={p.onRead}>
              {p.status === 'reading' ? '읽는 중…' : '다시 읽기'}
            </button>
            {p.progress && (
              <span className="muted">
                세션 {p.progress.done}/{p.progress.total}
              </span>
            )}
          </div>
          {p.status === 'permission' && (
            <div className="tt-row">
              <span className="note warn">읽기 권한이 필요합니다.</span>
              <button type="button" className="lb-btn tt-primary" onClick={p.onAllow}>
                다시 허용
              </button>
            </div>
          )}
          {p.status === 'error' && <div className="note warn">로그를 읽지 못했습니다. 다음 주기에 다시 읽습니다.</div>}
          <label className="gl-field">
            프로필
            <select
              value={p.profileKey ?? ''}
              disabled={p.profiles.length === 0}
              onChange={(e) => p.onChange({ ...p.settings, profileKey: e.target.value })}
            >
              {p.profiles.length === 0 && <option value="">로그에 프로필 없음</option>}
              {p.profiles.map((pr) => (
                <option key={pr.key} value={pr.key}>
                  {profileLabel(pr)}
                </option>
              ))}
            </select>
          </label>
          <div className="gl-field">
            기준
            <select
              aria-label="기준"
              value={sinceMode}
              onChange={(e) => {
                const v = e.target.value;
                const since = v === 'auto' ? undefined : v === 'all' ? 0 : (p.wipe ?? Math.floor(Date.now() / 1000) - 30 * 86400);
                const { since: _drop, ...rest } = p.settings;
                p.onChange(since === undefined ? rest : { ...rest, since });
              }}
            >
              <option value="auto">와이프 추정</option>
              <option value="all">전체 기록</option>
              <option value="date">이 날짜 이후</option>
            </select>
            {sinceMode === 'date' && (
              <input
                type="date"
                aria-label="이 날짜 이후"
                value={dateValue(p.settings.since)}
                onChange={(e) => e.target.value && p.onChange({ ...p.settings, since: dtOfDate(e.target.value) })}
              />
            )}
            <span className="muted">{sinceText(p.settings.since, p.wipe)}</span>
          </div>
          <label className="ps-cascade">
            <input type="checkbox" checked={p.settings.autoRead} onChange={(e) => p.onChange({ ...p.settings, autoRead: e.target.checked })} />
            탭이 열려 있는 동안 15초마다 새 기록 읽기(받음·완료·실패 자동 반영)
          </label>
          {p.issues.length > 0 && (
            <ul className="gl-issues">
              {p.issues.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </>
      )}
      {p.status === 'notLogs' && <div className="note warn">로그 폴더가 아닙니다. …\Escape from Tarkov\build\Logs를 고르세요.</div>}
      {p.message && <div className="tt-msg">{p.message}</div>}
      <div className="tt-hint muted">로그는 이 PC 안에서만 읽고(읽기 전용) 밖으로 보내지 않습니다. 핀 고정은 로그에 없어 반영되지 않습니다.</div>
    </section>
  );
}

type PreviewProps = { diff: LogDiff; title: string; onMerge: () => void; onCancel: () => void };

// 미리보기: 바뀌는 점(숫자만)과 [합치기] [취소].
export function LogPreview({ diff, title, onMerge, onCancel }: PreviewProps) {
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
  const changed = hasLogChanges(diff);
  return (
    <div className="lightbox tt-preview" role="dialog" aria-modal="true" aria-label="게임 로그 미리보기" onClick={onCancel}>
      <div className="lb-panel tt-panel" onClick={(e) => e.stopPropagation()}>
        <div className="lb-bar">
          <span className="ps-title">{title}</span>
        </div>
        <ul className="tt-lines">
          {logPreviewLines(diff).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {!changed && <div className="note">바뀌는 점이 없습니다.</div>}
        <div className="tt-actions">
          {changed && (
            <button type="button" className="lb-btn tt-primary" onClick={onMerge}>
              합치기
            </button>
          )}
          <button type="button" className="lb-btn" onClick={onCancel}>
            {changed ? '취소' : '닫기'}
          </button>
        </div>
        <div className="tt-hint muted">로그에 나온 퀘스트만 마지막 상태로 맞춥니다. 우리 쪽에만 있는 기록은 그대로입니다.</div>
      </div>
    </div>
  );
}
