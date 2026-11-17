// 게임 로그(EFT build\Logs) 해석. React·브라우저 API에 기대지 않는 순수 모듈이다.
// 구조와 규칙의 근거: docs/superpowers/specs/2026-11-17-game-log-structure.md
// - 레코드 = 머리 줄(`YYYY-MM-DD HH:MM:SS.mmm|버전|수준|분류|내용`) + 다음 머리 줄 전까지의 몸통(여러 줄 JSON).
// - 머리 줄 시각은 현지 시각, 알림의 dt는 UTC 초. 프로필 귀속은 머리 시각끼리 비교한다(시간대 변환 없음).
// - 퀘스트 알림에는 프로필이 없다. application 로그의 프로필 선택 줄로 붙인다(attributeProfiles).
// 글(text)·닉네임·계정 id는 꺼내지 않는다.

export type QuestKind = 'accepted' | 'completed' | 'failed';

// at: 머리 줄 시각(현지 시각을 UTC인 것처럼 읽은 ms). 같은 PC의 다른 로그 줄과 비교하는 데만 쓴다.
export type RawQuestEvent = { id: string; dt: number; at: number; kind: QuestKind; taskId: string; version: string };
export type ModeHint = { at: number; mode: string };
export type ProfileSelect = { at: number; profileId: string };

export type NotificationParse = {
  events: RawQuestEvent[];
  modes: ModeHint[];
  // 닫힌 레코드인데 JSON이 깨진 수(E7)
  skipped: number;
  // templateId 첫 칸이 24자리 hex가 아닌 퀘스트 알림 수(E11)
  badTemplate: number;
  // 읽은 것으로 칠 글자 수. 나머지(덜 써진 마지막 레코드, 줄바꿈 없는 마지막 줄)는 다음 읽기에 다시 읽는다(E8).
  consumed: number;
};

const HEAD = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)\.(\d{3})\|([^|]*)\|([^|]*)\|([^|]*)\|(.*)$/;
const KIND: Record<number, QuestKind> = { 10: 'accepted', 11: 'failed', 12: 'completed' };
const HEX24 = /^[0-9a-f]{24}$/;

function headTime(m: RegExpMatchArray): number {
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]);
}

type Line = { start: number; text: string };

// 앞 BOM은 건너뛰고(글자 위치는 원문 기준), 마지막 줄바꿈까지의 줄만 돌려준다.
function completeLines(text: string): Line[] {
  const out: Line[] = [];
  let pos = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (;;) {
    const nl = text.indexOf('\n', pos);
    if (nl < 0) return out;
    out.push({ start: pos, text: text.slice(pos, text[nl - 1] === '\r' ? nl - 1 : nl) });
    pos = nl + 1;
  }
}

type Rec = { start: number; head: RegExpMatchArray; body: string[] };

export function parseNotificationLog(text: string, opts: { final?: boolean } = {}): NotificationParse {
  const out: NotificationParse = { events: [], modes: [], skipped: 0, badTemplate: 0, consumed: 0 };
  const lines = completeLines(text);
  const recs: Rec[] = [];
  for (const line of lines) {
    const m = line.text.match(HEAD);
    if (m) recs.push({ start: line.start, head: m, body: [] });
    else recs[recs.length - 1]?.body.push(line.text);
  }
  // 줄바꿈까지 읽은 끝(\r\n이면 \r 포함). 줄이 없으면 BOM만 넘긴다.
  const lastLine = lines[lines.length - 1];
  out.consumed = lastLine ? text.indexOf('\n', lastLine.start) + 1 : 0;

  recs.forEach((rec, i) => {
    const isLast = i === recs.length - 1;
    const rest = rec.head[11];
    const body = rec.body.join('\n').trim();
    let json = body;
    if (json === '' && rest.includes('{')) json = rest.slice(rest.indexOf('{'));
    // 마지막 레코드는 몸통이 아직 없거나 JSON이 안 닫혔을 수 있다 → 끝난 파일이 아니면 다음 읽기로 넘긴다.
    let parsed: unknown = undefined;
    if (json.startsWith('{')) {
      try {
        parsed = JSON.parse(json);
      } catch {
        if (isLast && !opts.final) {
          out.consumed = rec.start;
          return;
        }
        out.skipped++;
        return;
      }
    } else if (isLast && !opts.final && json === '') {
      out.consumed = rec.start;
      return;
    }
    const at = headTime(rec.head);
    const wsn = rest.match(/wsn-([a-z]+)-/);
    if (wsn) out.modes.push({ at, mode: wsn[1] });
    if (parsed === undefined) return;
    const o = parsed as { type?: unknown; message?: { _id?: unknown; type?: unknown; dt?: unknown; templateId?: unknown } };
    const msg = o.message;
    if (o.type !== 'new_message' || !msg || typeof msg.type !== 'number' || !KIND[msg.type]) return;
    const taskId = String(msg.templateId ?? '').split(' ')[0];
    if (!HEX24.test(taskId)) {
      out.badTemplate++;
      return;
    }
    if (typeof msg.dt !== 'number' || typeof msg._id !== 'string') {
      out.skipped++;
      return;
    }
    out.events.push({ id: msg._id, dt: msg.dt, at, kind: KIND[msg.type], taskId, version: rec.head[8] });
  });
  return out;
}

const SELECT = /SelectedProfile\w*\s+ProfileId:([0-9a-f]{24})\b/;

export function parseApplicationLog(text: string): { selects: ProfileSelect[]; consumed: number } {
  const lines = completeLines(text);
  const selects: ProfileSelect[] = [];
  for (const line of lines) {
    const m = line.text.match(HEAD);
    const s = m && m[11].match(SELECT);
    if (m && s) selects.push({ at: headTime(m), profileId: s[1] });
  }
  const lastLine = lines[lines.length - 1];
  return { selects, consumed: lastLine ? text.indexOf('\n', lastLine.start) + 1 : 0 };
}

// 세션 폴더 이름: log_<YYYY>.<MM>.<DD>_<H>-<MM>-<SS>_<버전>. 시(H)는 0을 채우지 않으므로 이름순 정렬을 쓰면 안 된다.
export function parseSessionName(name: string): { start: number; version: string } | null {
  const m = name.match(/^log_(\d{4})\.(\d{1,2})\.(\d{1,2})_(\d{1,2})-(\d{1,2})-(\d{1,2})_(.+)$/);
  if (!m) return null;
  return { start: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]), version: m[7] };
}

export type SessionLog = { name: string; selects: ProfileSelect[]; events: RawQuestEvent[]; modes: ModeHint[] };
// profileKey: 프로필 id. ''이면 판정 불가(그 세션에 프로필 선택 줄이 없음, E6).
export type LogEvent = RawQuestEvent & { profileKey: string };
// mode: 'pve' | 'pvp' | '?'(단서가 없거나 둘 이상, E17)
export type ProfileSummary = { key: string; mode: string; events: number; lastDt: number };

// 세션 안에서 시각 at 이전의 마지막 선택 프로필. 첫 선택보다 이르면 첫 선택. 선택이 없으면 ''.
function profileAt(selects: ProfileSelect[], at: number): string {
  let p = '';
  for (const s of selects) {
    if (s.at <= at) p = s.profileId;
    else break;
  }
  return p || (selects[0]?.profileId ?? '');
}

// sessions는 시각순(파일 읽은 순서)이어야 한다. 같은 _id는 처음 것만 남긴다(E13).
export function attributeProfiles(sessions: SessionLog[]): { events: LogEvent[]; profiles: ProfileSummary[]; unattributed: number } {
  const events: LogEvent[] = [];
  const seen = new Set<string>();
  const modes = new Map<string, Set<string>>();
  const summary = new Map<string, ProfileSummary>();
  const touch = (key: string) => {
    let s = summary.get(key);
    if (!s) summary.set(key, (s = { key, mode: '?', events: 0, lastDt: 0 }));
    return s;
  };
  let unattributed = 0;
  for (const session of sessions) {
    const selects = [...session.selects].sort((a, b) => a.at - b.at);
    for (const s of selects) touch(s.profileId);
    for (const h of session.modes) {
      const key = profileAt(selects, h.at);
      if (!key) continue;
      if (!modes.has(key)) modes.set(key, new Set());
      modes.get(key)!.add(h.mode);
    }
    for (const e of session.events) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      const profileKey = profileAt(selects, e.at);
      events.push({ ...e, profileKey });
      if (!profileKey) {
        unattributed++;
        continue;
      }
      const s = touch(profileKey);
      s.events++;
      s.lastDt = Math.max(s.lastDt, e.dt);
    }
  }
  for (const s of summary.values()) {
    const m = modes.get(s.key);
    s.mode = m && m.size === 1 ? [...m][0] : '?';
  }
  const profiles = [...summary.values()].sort((a, b) => b.lastDt - a.lastDt || b.events - a.events);
  return { events, profiles, unattributed };
}

export type LogQuestState = Map<string, QuestKind>;

// dt순, 같으면 들어온(읽은) 순서. Array.prototype.sort는 안정 정렬이다.
function byDt<T extends { dt: number }>(events: T[]): T[] {
  return [...events].sort((a, b) => a.dt - b.dt);
}

// 퀘스트별 마지막 상태. 고른 프로필, since(dt 초) 이후만.
export function foldEvents(events: LogEvent[], opts: { profileKey: string; since?: number }): LogQuestState {
  const out: LogQuestState = new Map();
  for (const e of byDt(events)) {
    if (e.profileKey !== opts.profileKey || !opts.profileKey) continue;
    if (opts.since !== undefined && e.dt < opts.since) continue;
    out.set(e.taskId, e.kind);
  }
  return out;
}

// 와이프 추정(가장 최근). 증거: 우리 그래프 퀘스트를 완료한 뒤 다시 받음(반복 퀘스트는 그래프 밖이라 빠진다).
// 기준 시각 = 그 다시 받음과 같은 게임 버전의 이벤트 중, 그 퀘스트의 이전 완료보다 뒤인 가장 이른 dt.
// 그 기준 뒤에서 다시 증거를 찾아 가장 최근 것을 쓴다. 증거가 없으면 undefined(전체 기록).
export function estimateWipe(events: LogEvent[], profileKey: string, isKnown: (taskId: string) => boolean): number | undefined {
  const evs = byDt(events.filter((e) => e.profileKey === profileKey && profileKey !== '' && isKnown(e.taskId)));
  let since: number | undefined;
  for (;;) {
    const lastCompleted = new Map<string, number>();
    let next: number | undefined;
    for (const e of evs) {
      if (since !== undefined && e.dt < since) continue;
      if (e.kind === 'completed') lastCompleted.set(e.taskId, e.dt);
      else if (e.kind === 'accepted' && lastCompleted.has(e.taskId)) {
        const c = lastCompleted.get(e.taskId)!;
        next = Math.min(...evs.filter((x) => x.version === e.version && x.dt > c).map((x) => x.dt));
        break;
      }
    }
    if (next === undefined) return since;
    since = next;
  }
}
