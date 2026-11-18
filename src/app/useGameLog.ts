import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TaskGraph } from '../data/types.ts';
import { attributeProfiles, estimateWipe, foldEvents, type LogQuestState } from './gameLog.ts';
import {
  DATA_KEY,
  EMPTY_LOG_DATA,
  fetchServerStatus,
  HANDLE_KEY,
  idbDelete,
  idbGet,
  idbSet,
  isSupported,
  pickFolder,
  requestReadPermission,
  resolveLogsDir,
  syncLogs,
  syncServer,
  type LogData,
  type LogHandle,
  type ServerStatus,
} from './logFolder.ts';
import type { LogStatus, SectionProps } from './LogSync.tsx';
import {
  applyLogDiff,
  chooseConnection,
  connectionId,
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

// 게임 로그 연결 상태와 동작. 화면은 LogSync.tsx. 캔버스: docs/canvases/game-log-sync.md
// 사이트가 열리면 개발 서버 통로(원천 A)에 로그 위치를 묻고, 찾았으면 사람이 고르는 것 없이 자동으로 연결한다.
// 첫 연결(읽은 기록 없음)은 미리보기, 이후 15초 주기 자동 읽기. 못 찾았을 때만 경로 입력·폴더 직접 고르기(원천 B).
// 규칙: docs/superpowers/specs/2026-11-17-game-log-structure.md (오류 분류 표 7장, 합치기 8장).
const POLL_MS = 15_000;
const serverFetch = (url: string) => fetch(url, { cache: 'no-store' });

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
  const [loaded, setLoaded] = useState(false);
  // 개발 서버 통로의 답(null = 묻는 중)
  const [server, setServer] = useState<ServerStatus | null>(null);
  const [settings, setSettingsState] = useState<LogSettings>(() => loadLogSettings(storage));
  const [status, setStatus] = useState<LogStatus>('idle');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [counts, setCounts] = useState({ failedFiles: 0, unknownFolders: 0 });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const busy = useRef(false);

  const connection = useMemo(
    () => chooseConnection({ server, folderName: handle ? (settings.folderName ?? handle.name) : undefined, off: !!settings.off, pickSupported: supported }),
    [server, handle, settings.folderName, settings.off, supported],
  );
  const connId = connectionId(connection, settings.logsDir);
  // 읽은 기록이 지금 연결의 것이어야 읽기 시작한다(아래 효과가 맞춘다).
  const ready = loaded && connId !== undefined && settings.connectedTo === connId;

  const live = useRef({ handle, data, settings, graph, connection });
  useEffect(() => {
    live.current = { handle, data, settings, graph, connection };
  }, [handle, data, settings, graph, connection]);

  const setSettings = useCallback(
    (next: LogSettings) => {
      setSettingsState(next);
      saveLogSettings(storage, next);
      live.current.settings = next;
    },
    [storage],
  );

  const view = useMemo(() => foldLog(data, settings, graph), [data, settings, graph]);

  // 전체를 접어 미리보기(첫 연결, 프로필·기준 시각 변경, [다시 읽기])
  const openPreview = useCallback((d: LogData, s: LogSettings, title: string) => {
    const g = live.current.graph;
    if (!g) return;
    setPreview({ diff: diffLogState(getProgress(), foldLog(d, s, g).state, g), title });
  }, [getProgress]);

  const checkServer = useCallback(async () => {
    setServer(await fetchServerStatus(serverFetch, live.current.settings.logsDir));
  }, []);

  const read = useCallback(
    async (mode: 'auto' | 'preview') => {
      const c = live.current.connection;
      const h = live.current.handle;
      if (busy.current || (c.kind !== 'server' && !(c.kind === 'folder' && h))) return;
      busy.current = true;
      setStatus('reading');
      setMessage(null);
      try {
        const onProgress = (done: number, total: number) => setProgress({ done, total });
        const r =
          c.kind === 'server'
            ? await syncServer(serverFetch, live.current.settings.logsDir, live.current.data, onProgress)
            : await syncLogs(h!, live.current.data, onProgress);
        setProgress(null);
        if (r.status === 'notFound') {
          // 위치가 사라짐: 다시 물어 대체 화면으로
          setStatus('idle');
          void checkServer();
          return;
        }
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
    [checkServer, getProgress, onApply, onToast, openPreview, setSettings],
  );

  // 처음: 저장한 읽은 기록(과 폴더 핸들)을 불러오고, 개발 서버 통로에 로그 위치를 묻는다.
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [h, d] = await Promise.all([supported ? idbGet<LogHandle>(HANDLE_KEY) : undefined, idbGet<LogData>(DATA_KEY)]);
        if (!alive) return;
        if (h) {
          live.current.handle = h;
          setHandle(h);
        }
        if (d) {
          live.current.data = d;
          setData(d);
        }
      } catch {
        // IndexedDB를 못 쓰면 읽은 기록 없이 시작한다.
      }
      if (alive) setLoaded(true);
    })();
    void checkServer();
    return () => {
      alive = false;
    };
  }, [supported, checkServer]);

  // 연결한 원천·위치가 저장한 기록의 것과 다르면 기록을 새로 시작한다(첫 읽기 = 미리보기).
  useEffect(() => {
    if (!loaded || connId === undefined || live.current.settings.connectedTo === connId) return;
    live.current.data = EMPTY_LOG_DATA;
    setData(EMPTY_LOG_DATA);
    void idbDelete(DATA_KEY).catch(() => undefined);
    const { lastReadAt: _drop, ...rest } = live.current.settings;
    setSettings({ ...rest, connectedTo: connId });
  }, [loaded, connId, setSettings]);

  // 탭이 보이는 동안 15초마다(그래프가 있어야 합친다). 보이게 되면 바로 한 번.
  useEffect(() => {
    if (!ready || !settings.autoRead || !graph) return;
    const tick = () => {
      // 읽은 기록이 없으면(첫 연결) 자동으로 합치지 않고 미리보기를 띄운다.
      if (document.visibilityState === 'visible') void read(live.current.data.sessions.length === 0 ? 'preview' : 'auto');
    };
    tick();
    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [ready, settings.autoRead, graph, read]);

  // 대체 수단 B: 폴더 직접 고르기
  const pick = useCallback(async () => {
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
    setStatus('idle');
    live.current.handle = h;
    setHandle(h);
    setSettings({ ...live.current.settings, folderName: h.name, off: false });
    void idbSet(HANDLE_KEY, h).catch(() => undefined);
  }, [setSettings]);

  // 탐지 실패 때 직접 입력한 경로: 개발 서버가 같은 검사(log_* 폴더가 있는 절대 경로)로 받아 주면 저장한다.
  const submitDir = useCallback(
    async (dir: string) => {
      const path = dir.trim();
      if (!path) return;
      const st = await fetchServerStatus(serverFetch, path);
      if (st.kind !== 'found') {
        setMessage('그 경로에서 로그 세션 폴더(log_…)를 찾지 못했습니다.');
        return;
      }
      setMessage(null);
      setSettings({ ...live.current.settings, logsDir: path, off: false });
      setServer(st);
    },
    [setSettings],
  );

  const disconnect = useCallback(() => {
    live.current.handle = null;
    live.current.data = EMPTY_LOG_DATA;
    setHandle(null);
    setData(EMPTY_LOG_DATA);
    setStatus('idle');
    setPreview(null);
    setMessage(null);
    const { autoRead, logsDir } = live.current.settings;
    setSettings({ autoRead, ...(logsDir ? { logsDir } : {}), off: true });
    void idbDelete(HANDLE_KEY).catch(() => undefined);
    void idbDelete(DATA_KEY).catch(() => undefined);
  }, [setSettings]);

  const reconnect = useCallback(() => {
    const { off: _off, ...rest } = live.current.settings;
    setSettings(rest);
    setServer(null);
    void checkServer();
  }, [checkServer, setSettings]);

  const allow = useCallback(async () => {
    const h = live.current.handle;
    if (!h) return;
    if (await requestReadPermission(h)) await read('auto');
    else setStatus('permission');
  }, [read]);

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
      connection,
      settings,
      status,
      progress,
      message,
      issues,
      profiles: view.profiles,
      profileKey: view.profileKey,
      wipe: view.wipe,
      eventCount: view.events.length,
      sessionCount: data.sessions.length || (connection.kind === 'server' ? connection.sessions : 0),
      canSync: !!graph && ready,
      onPick: () => void pick(),
      onUseDir: (dir: string) => void submitDir(dir),
      onAllow: () => void allow(),
      onRead: () => void read('preview'),
      onDisconnect: disconnect,
      onReconnect: reconnect,
      onChange: changeSettings,
    } satisfies SectionProps,
    preview: preview && { ...preview, onMerge: applyPreview, onCancel: () => setPreview(null) },
  };
}
