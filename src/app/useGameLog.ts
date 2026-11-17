import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TaskGraph } from '../data/types.ts';
import { attributeProfiles, estimateWipe, foldEvents, type LogQuestState } from './gameLog.ts';
import {
  DATA_KEY,
  EMPTY_LOG_DATA,
  HANDLE_KEY,
  idbDelete,
  idbGet,
  idbSet,
  isSupported,
  pickFolder,
  requestReadPermission,
  resolveLogsDir,
  syncLogs,
  type LogData,
  type LogHandle,
} from './logFolder.ts';
import type { LogStatus, SectionProps } from './LogSync.tsx';
import {
  applyLogDiff,
  diffLogState,
  hasLogChanges,
  loadLogSettings,
  logIssueLines,
  logToastText,
  onlyTouched,
  saveLogSettings,
  type LogDiff,
  type LogSettings,
} from './logSync.ts';
import type { Progress } from './state.ts';

// 게임 로그 연결 상태와 동작(폴더 고르기, 권한, 15초 주기 읽기, 미리보기·자동 합치기). 화면은 LogSync.tsx.
// 규칙: docs/superpowers/specs/2026-11-17-game-log-structure.md (오류 분류 표 7장, 합치기 8장).
const POLL_MS = 15_000;

type Preview = { diff: LogDiff; title: string };

type Options = {
  storage: Storage | null;
  graph: TaskGraph | null | undefined;
  // 비동기 결과가 도착한 때의 진행 기록
  getProgress: () => Progress;
  onApply: (progress: Progress) => void;
  onToast: (text: string) => void;
};

// 읽은 기록 → 프로필(고른 것, 없으면 가장 최근), 와이프 추정, 기준 시각(0=전체), 퀘스트 상태
function foldLog(d: LogData, s: LogSettings, g: TaskGraph | null | undefined) {
  const attributed = attributeProfiles(d.sessions);
  const profileKey = s.profileKey && attributed.profiles.some((p) => p.key === s.profileKey) ? s.profileKey : attributed.profiles[0]?.key;
  const wipe = profileKey ? estimateWipe(attributed.events, profileKey, (id) => g?.tasks[id] !== undefined) : undefined;
  const since = s.since === 0 ? undefined : (s.since ?? wipe);
  const state: LogQuestState = profileKey ? foldEvents(attributed.events, { profileKey, since }) : new Map();
  return { ...attributed, profileKey, wipe, since, state };
}

export function useGameLog({ storage, graph, getProgress, onApply, onToast }: Options) {
  const supported = useMemo(() => isSupported(window), []);
  const [handle, setHandle] = useState<LogHandle | null>(null);
  const [data, setData] = useState<LogData>(EMPTY_LOG_DATA);
  const [settings, setSettingsState] = useState<LogSettings>(() => loadLogSettings(storage));
  const [status, setStatus] = useState<LogStatus>('idle');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [counts, setCounts] = useState({ failedFiles: 0, unknownFolders: 0 });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const busy = useRef(false);
  const live = useRef({ handle, data, settings, graph });
  useEffect(() => {
    live.current = { handle, data, settings, graph };
  }, [handle, data, settings, graph]);

  const setSettings = useCallback(
    (next: LogSettings) => {
      setSettingsState(next);
      saveLogSettings(storage, next);
      live.current.settings = next;
    },
    [storage],
  );

  const view = useMemo(() => foldLog(data, settings, graph), [data, settings, graph]);

  // 전체를 접어 미리보기(첫 연결, 프로필·기준 시각 변경, [로그 기준으로 맞추기])
  const openPreview = useCallback((d: LogData, s: LogSettings, title: string) => {
    const g = live.current.graph;
    if (!g) return;
    setPreview({ diff: diffLogState(getProgress(), foldLog(d, s, g).state, g), title });
  }, [getProgress]);

  const read = useCallback(
    async (mode: 'auto' | 'preview') => {
      const h = live.current.handle;
      if (!h || busy.current) return;
      busy.current = true;
      setStatus('reading');
      setMessage(null);
      try {
        const r = await syncLogs(h, live.current.data, (done, total) => setProgress({ done, total }));
        setProgress(null);
        if (r.status !== 'ok') {
          setStatus(r.status);
          return;
        }
        setStatus('idle');
        setCounts({ failedFiles: r.failedFiles, unknownFolders: r.unknownFolders });
        setData(r.data);
        live.current.data = r.data;
        void idbSet(DATA_KEY, r.data).catch(() => undefined);
        const s = { ...live.current.settings, lastReadAt: new Date().toISOString() };
        setSettings(s);
        if (mode === 'preview') return openPreview(r.data, s, '게임 로그 합치기');
        const g = live.current.graph;
        if (!g || r.newEventIds.length === 0) return;
        // 자동: 새 이벤트가 건드린 퀘스트만 마지막 상태로 맞춘다.
        const { state, events, profileKey } = foldLog(r.data, s, g);
        const fresh = new Set(r.newEventIds);
        const touched = events.filter((e) => fresh.has(e.id) && e.profileKey === profileKey).map((e) => e.taskId);
        const diff = diffLogState(getProgress(), onlyTouched(state, touched), g);
        if (!hasLogChanges(diff)) return;
        onApply(applyLogDiff(getProgress(), diff));
        const text = logToastText(diff);
        if (text) onToast(text);
      } catch {
        setProgress(null);
        setStatus('error');
      } finally {
        busy.current = false;
      }
    },
    [getProgress, onApply, onToast, openPreview, setSettings],
  );

  // 처음: 저장한 핸들과 읽은 기록을 불러오고, 권한이 있으면 새로 늘어난 것만 읽는다.
  useEffect(() => {
    if (!supported) return;
    let alive = true;
    void (async () => {
      try {
        const [h, d] = await Promise.all([idbGet<LogHandle>(HANDLE_KEY), idbGet<LogData>(DATA_KEY)]);
        if (!alive || !h) return;
        live.current.handle = h;
        setHandle(h);
        if (d) {
          live.current.data = d;
          setData(d);
        }
      } catch {
        // IndexedDB를 못 쓰면 연결 전 상태로 둔다.
      }
    })();
    return () => {
      alive = false;
    };
  }, [supported]);

  // 탭이 보이는 동안 15초마다(그래프가 있어야 합친다). 보이게 되면 바로 한 번.
  useEffect(() => {
    if (!handle || !settings.autoRead || !graph) return;
    const tick = () => {
      // 읽은 기록이 없으면(첫 읽기) 자동으로 합치지 않고 미리보기를 띄운다.
      if (document.visibilityState === 'visible') void read(live.current.data.sessions.length === 0 ? 'preview' : 'auto');
    };
    tick();
    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [handle, settings.autoRead, graph, read]);

  const connect = useCallback(async () => {
    let h: LogHandle;
    try {
      h = await pickFolder();
    } catch {
      return; // 사용자가 창을 닫음
    }
    if (!(await resolveLogsDir(h))) {
      setStatus('notLogs');
      return;
    }
    live.current.handle = h;
    live.current.data = EMPTY_LOG_DATA;
    setHandle(h);
    setData(EMPTY_LOG_DATA);
    setSettings({ ...live.current.settings, folderName: h.name });
    void idbSet(HANDLE_KEY, h).catch(() => undefined);
    await read('preview');
  }, [read, setSettings]);

  const allow = useCallback(async () => {
    const h = live.current.handle;
    if (!h) return;
    if (await requestReadPermission(h)) await read('auto');
    else setStatus('permission');
  }, [read]);

  const disconnect = useCallback(() => {
    live.current.handle = null;
    live.current.data = EMPTY_LOG_DATA;
    setHandle(null);
    setData(EMPTY_LOG_DATA);
    setStatus('idle');
    setPreview(null);
    setSettings({ autoRead: settings.autoRead });
    void idbDelete(HANDLE_KEY).catch(() => undefined);
    void idbDelete(DATA_KEY).catch(() => undefined);
  }, [setSettings, settings.autoRead]);

  const changeSettings = useCallback(
    (next: LogSettings) => {
      setSettings(next);
      if (next.profileKey !== settings.profileKey || next.since !== settings.since) openPreview(live.current.data, next, '설정을 바꿨습니다 — 다시 맞추기');
    },
    [openPreview, setSettings, settings.profileKey, settings.since],
  );

  const applyPreview = useCallback(() => {
    if (!preview) return;
    onApply(applyLogDiff(getProgress(), preview.diff));
    setMessage('합쳤습니다');
    setPreview(null);
  }, [getProgress, onApply, preview]);

  const issues = logIssueLines({
    unattributed: view.unattributed,
    skipped: data.skipped,
    badTemplate: data.badTemplate,
    unknownFolders: counts.unknownFolders,
    failedFiles: counts.failedFiles,
  });

  return {
    section: {
      supported,
      connected: handle !== null,
      settings,
      status,
      progress,
      message,
      issues,
      profiles: view.profiles,
      profileKey: view.profileKey,
      wipe: view.wipe,
      eventCount: view.events.length,
      canSync: !!graph,
      onConnect: () => void connect(),
      onAllow: () => void allow(),
      onRead: () => void read('preview'),
      onDisconnect: disconnect,
      onChange: changeSettings,
    } satisfies SectionProps,
    preview: preview && { ...preview, onMerge: applyPreview, onCancel: () => setPreview(null) },
  };
}

