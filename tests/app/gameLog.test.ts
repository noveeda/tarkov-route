// tests/app/gameLog.test.ts — 게임 로그 해석(순수 함수). 로그 조각은 모두 직접 만든 가짜 값이다.
import {
  attributeProfiles,
  estimateWipe,
  foldEvents,
  parseApplicationLog,
  parseNotificationLog,
  parseSessionName,
  type LogEvent,
  type SessionLog,
} from '../../src/app/gameLog';

const hex = (c: string) => c.repeat(24);
const Q1 = hex('1');
const Q2 = hex('2');
const Q3 = hex('3');
const P_A = hex('a');
const P_B = hex('b');
const NL = '\r\n';

// 머리 줄(현지 시각)과 dt(UTC 초)는 9시간 차이(가짜 PC의 시간대)
const head = (t: string, rest: string, ver = '1.0.0.0.00000', cat = 'push-notifications') => `${t}|${ver}|Info|${cat}|${rest}`;
const dtOf = (t: string) => Date.parse(t.replace(' ', 'T') + 'Z') / 1000 - 9 * 3600;
type Q = { id: string; type: number; task?: string; tpl?: string; t: string; ver?: string; dt?: number };
const questRecord = ({ id, type, task = Q1, tpl, t, ver, dt }: Q) =>
  [
    head(t, 'Got notification | ChatMessageReceived', ver),
    ...JSON.stringify(
      {
        type: 'new_message',
        eventId: hex('e'),
        dialogId: hex('d'),
        message: { _id: id, uid: hex('f'), type, dt: dt ?? dtOf(t), text: '가짜 글', templateId: tpl ?? `${task} description`, hasRewards: false },
      },
      null,
      2,
    ).split('\n'),
  ].join(NL);
const lines = (...recs: string[]) => recs.join(NL) + NL;
const noise = (t: string) => head(t, 'LongPollingWebSocketRequest result');

describe('parseNotificationLog', () => {
  test('여러 줄 JSON의 type 10/11/12를 받음·실패·완료로 읽고 머리 시각·버전·_id를 붙인다', () => {
    const text = lines(
      noise('2026-01-02 12:00:00.000'),
      questRecord({ id: 'm1', type: 10, t: '2026-01-02 12:00:01.000' }),
      questRecord({ id: 'm2', type: 11, task: Q2, tpl: `${Q2} failMessageText`, t: '2026-01-02 12:00:02.000' }),
      questRecord({ id: 'm3', type: 12, task: Q3, tpl: `${Q3} successMessageText`, t: '2026-01-02 12:00:03.000', ver: '1.0.1.0.00000' }),
      noise('2026-01-02 12:00:04.000'),
    );
    const r = parseNotificationLog(text);
    expect(r.events.map((e) => [e.id, e.kind, e.taskId, e.version])).toEqual([
      ['m1', 'accepted', Q1, '1.0.0.0.00000'],
      ['m2', 'failed', Q2, '1.0.0.0.00000'],
      ['m3', 'completed', Q3, '1.0.1.0.00000'],
    ]);
    expect(r.events[0].dt).toBe(dtOf('2026-01-02 12:00:01.000'));
    expect(r.events[0].at).toBe(Date.UTC(2026, 0, 2, 12, 0, 1, 0));
    expect(r.skipped).toBe(0);
    // 몸통 없는 마지막 머리 줄은 다음 읽기로 넘긴다(끝난 파일이면 final로 끝까지)
    expect(r.consumed).toBe(text.length - (noise('2026-01-02 12:00:04.000') + NL).length);
    expect(parseNotificationLog(text, { final: true }).consumed).toBe(text.length);
  });

  test('한 줄 JSON(몸통 한 줄, 머리 줄에 붙은 것)도 읽는다', () => {
    const json = JSON.stringify({ type: 'new_message', message: { _id: 'm1', type: 10, dt: 100, templateId: `${Q1} description` } });
    const json2 = JSON.stringify({ type: 'new_message', message: { _id: 'm2', type: 12, dt: 200, templateId: `${Q2} successMessageText` } });
    const text = lines(head('2026-01-02 12:00:00.000', 'Got notification | ChatMessageReceived'), json, head('2026-01-02 12:00:01.000', `Got notification | ${json2}`), noise('2026-01-02 12:00:02.000'));
    expect(parseNotificationLog(text).events.map((e) => e.id)).toEqual(['m1', 'm2']);
  });

  test('퀘스트가 아닌 알림(다른 type, 다른 message.type)은 무시하고 세지 않는다', () => {
    const other = [head('2026-01-02 12:00:00.000', 'Got notification | RagfairOfferSold'), '{', '  "type": "RagfairOfferSold",', '  "buyerNickname": "가짜"', '}'].join(NL);
    const trader = questRecord({ id: 'm9', type: 4, t: '2026-01-02 12:00:01.000' });
    const r = parseNotificationLog(lines(other, trader, noise('2026-01-02 12:00:02.000')));
    expect(r.events).toEqual([]);
    expect(r.skipped).toBe(0);
    expect(r.badTemplate).toBe(0);
  });

  test('E7: 닫힌 레코드의 깨진 JSON은 건너뛰고 센다', () => {
    const broken = [head('2026-01-02 12:00:00.000', 'Got notification | ChatMessageReceived'), '{', '  "type": "new_message",', '  "message": {'].join(NL);
    const r = parseNotificationLog(lines(broken, questRecord({ id: 'm1', type: 10, t: '2026-01-02 12:00:01.000' }), noise('2026-01-02 12:00:02.000')));
    expect(r.skipped).toBe(1);
    expect(r.events.map((e) => e.id)).toEqual(['m1']);
  });

  test('E8: 덜 써진 마지막 레코드는 읽지 않고 그 시작 위치까지만 읽은 것으로 한다', () => {
    const done = lines(noise('2026-01-02 12:00:00.000'));
    const full = questRecord({ id: 'm1', type: 10, t: '2026-01-02 12:00:01.000' }) + NL;
    const half = full.slice(0, full.length - 12); // JSON이 안 닫힘
    const r = parseNotificationLog(done + half);
    expect(r.events).toEqual([]);
    expect(r.skipped).toBe(0);
    expect(r.consumed).toBe(done.length);
    // 다음 읽기: 기억한 위치부터 이어 붙이면 이벤트가 한 번 나온다
    const r2 = parseNotificationLog(full + lines(noise('2026-01-02 12:00:02.000')));
    expect(r2.events.map((e) => e.id)).toEqual(['m1']);
  });

  test('E8: 줄바꿈 없는 마지막 줄과 몸통이 아직 없는 마지막 퀘스트 머리 줄은 다음 읽기로 넘긴다', () => {
    const a = lines(noise('2026-01-02 12:00:00.000'), questRecord({ id: 'm1', type: 10, t: '2026-01-02 12:00:00.500' }));
    const headOnly = head('2026-01-02 12:00:01.000', 'Got notification | ChatMessageReceived') + NL;
    expect(parseNotificationLog(a + headOnly).consumed).toBe(a.length);
    expect(parseNotificationLog(a + '2026-01-02 12:00:0').consumed).toBe(a.length);
  });

  test('final이면(끝난 파일) 마지막 레코드도 끝까지 읽는다', () => {
    const text = lines(noise('2026-01-02 12:00:00.000'), questRecord({ id: 'm1', type: 10, t: '2026-01-02 12:00:01.000' }));
    expect(parseNotificationLog(text).events.map((e) => e.id)).toEqual(['m1']);
    const tail = lines(noise('2026-01-02 12:00:00.000'), head('2026-01-02 12:00:01.000', 'NotificationManager: new params received url: ws://wsn-pve-1.example/x'));
    expect(parseNotificationLog(tail).modes).toEqual([]);
    expect(parseNotificationLog(tail, { final: true }).modes).toEqual([{ at: Date.UTC(2026, 0, 2, 12, 0, 1), mode: 'pve' }]);
    expect(parseNotificationLog(tail, { final: true }).consumed).toBe(tail.length);
  });

  test('BOM과 LF 줄 끝도 읽는다', () => {
    const text = '﻿' + [questRecord({ id: 'm1', type: 10, t: '2026-01-02 12:00:01.000' }), noise('2026-01-02 12:00:02.000')].join(NL).replace(/\r\n/g, '\n') + '\n';
    const r = parseNotificationLog(text);
    expect(r.events.map((e) => e.id)).toEqual(['m1']);
    expect(parseNotificationLog(text, { final: true }).consumed).toBe(text.length);
  });

  test('E11: templateId 첫 칸이 24자리 hex가 아니면 건너뛰고 센다. 뒤 칸이 여럿이어도 첫 칸이 퀘스트 id', () => {
    const r = parseNotificationLog(
      lines(
        questRecord({ id: 'm1', type: 12, tpl: 'notAQuestId successMessageText', t: '2026-01-02 12:00:01.000' }),
        questRecord({ id: 'm2', type: 12, tpl: `${Q2} ${hex('9')} successMessageText 0`, t: '2026-01-02 12:00:02.000' }),
        noise('2026-01-02 12:00:03.000'),
      ),
    );
    expect(r.badTemplate).toBe(1);
    expect(r.events.map((e) => e.taskId)).toEqual([Q2]);
  });

  test('모드 단서: wsn-<모드> 채널 주소 줄', () => {
    const r = parseNotificationLog(lines(head('2026-01-02 12:00:00.000', 'NotificationManager: new params received url: ws://wsn-pve-3.example/push'), noise('2026-01-02 12:00:01.000')));
    expect(r.modes).toEqual([{ at: Date.UTC(2026, 0, 2, 12), mode: 'pve' }]);
  });
});

describe('parseApplicationLog', () => {
  test('프로필 선택 줄 두 형식에서 프로필 id와 머리 시각만 꺼낸다', () => {
    const text = lines(
      head('2026-01-02 11:59:00.000', 'something else', undefined, 'application'),
      head('2026-01-02 11:59:01.000', `PrepareSelectedProfileLocally ProfileId:${P_A} AccountId:1234567`, undefined, 'application'),
      head('2026-01-02 11:59:02.000', `CompleteSelectedProfile ProfileId:${P_A} AccountId:1234567`, undefined, 'application'),
    );
    const r = parseApplicationLog(text);
    expect(r.selects).toEqual([
      { at: Date.UTC(2026, 0, 2, 11, 59, 1), profileId: P_A },
      { at: Date.UTC(2026, 0, 2, 11, 59, 2), profileId: P_A },
    ]);
    expect(r.consumed).toBe(text.length);
  });

  test('줄바꿈 없는 마지막 줄은 다음 읽기로 넘긴다', () => {
    const a = lines(head('2026-01-02 11:59:01.000', `CompleteSelectedProfile ProfileId:${P_A} AccountId:1`, undefined, 'application'));
    const r = parseApplicationLog(a + head('2026-01-02 11:59:02.000', 'CompleteSelectedProf', undefined, 'application'));
    expect(r.selects).toHaveLength(1);
    expect(r.consumed).toBe(a.length);
  });
});

describe('parseSessionName', () => {
  test('시(H)는 0을 채우지 않는다. 시각으로 정렬하면 이름순과 다르다', () => {
    const early = parseSessionName('log_2026.01.02_9-05-00_1.0.0.0.00000');
    const late = parseSessionName('log_2026.01.02_10-00-00_1.0.0.0.00000');
    expect(early).toEqual({ start: Date.UTC(2026, 0, 2, 9, 5, 0), version: '1.0.0.0.00000' });
    expect(late!.start).toBeGreaterThan(early!.start);
    expect(['log_2026.01.02_9-05-00_1.0.0.0.00000', 'log_2026.01.02_10-00-00_1.0.0.0.00000'].sort()[0]).toContain('_10-');
  });

  test('E4: 형식이 다른 폴더는 null', () => {
    expect(parseSessionName('arena_logs')).toBeNull();
    expect(parseSessionName('log_bad')).toBeNull();
  });
});

const ev = (id: string, kind: LogEvent['kind'], taskId: string, dt: number, extra: Partial<LogEvent> = {}): LogEvent => ({
  id, kind, taskId, dt, at: dt * 1000, version: 'v1', profileKey: P_A, ...extra,
});

describe('attributeProfiles', () => {
  const at = (h: number, m = 0) => Date.UTC(2026, 0, 2, h, m);
  const raw = (id: string, a: number, taskId = Q1) => ({ id, kind: 'accepted' as const, taskId, dt: a / 1000, at: a, version: 'v1' });

  test('E16: 한 세션에서 프로필이 바뀌면 이벤트 시각 이전의 마지막 선택 프로필로 나눈다. 첫 선택 이전은 첫 선택', () => {
    const s: SessionLog = {
      name: 's1',
      selects: [{ at: at(10), profileId: P_A }, { at: at(12), profileId: P_B }],
      events: [raw('e0', at(9)), raw('e1', at(11)), raw('e2', at(13))],
      modes: [{ at: at(10, 1), mode: 'pve' }, { at: at(12, 1), mode: 'pvp' }],
    };
    const r = attributeProfiles([s]);
    expect(r.events.map((e) => [e.id, e.profileKey])).toEqual([['e0', P_A], ['e1', P_A], ['e2', P_B]]);
    expect(r.unattributed).toBe(0);
    const byKey = Object.fromEntries(r.profiles.map((p) => [p.key, p]));
    expect(byKey[P_A]).toMatchObject({ mode: 'pve', events: 2 });
    expect(byKey[P_B]).toMatchObject({ mode: 'pvp', events: 1, lastDt: at(13) / 1000 });
    // 가장 최근 이벤트가 있는 프로필이 앞
    expect(r.profiles[0].key).toBe(P_B);
  });

  test('E6: 프로필 선택 줄이 없는 세션의 이벤트는 판정 불가로 센다', () => {
    const r = attributeProfiles([{ name: 's1', selects: [], events: [raw('e1', at(11))], modes: [] }]);
    expect(r.events[0].profileKey).toBe('');
    expect(r.unattributed).toBe(1);
    expect(r.profiles).toEqual([]);
  });

  test('E17: 모드 단서가 없거나 둘 다면 ?', () => {
    const none = attributeProfiles([{ name: 's1', selects: [{ at: at(10), profileId: P_A }], events: [raw('e1', at(11))], modes: [] }]);
    expect(none.profiles[0].mode).toBe('?');
    const both = attributeProfiles([
      { name: 's1', selects: [{ at: at(10), profileId: P_A }], events: [], modes: [{ at: at(10, 1), mode: 'pve' }] },
      { name: 's2', selects: [{ at: at(14), profileId: P_A }], events: [], modes: [{ at: at(14, 1), mode: 'pvp' }] },
    ]);
    expect(both.profiles[0]).toMatchObject({ key: P_A, mode: '?', events: 0 });
  });

  test('E13: 같은 _id는 하나만 남긴다(다시 읽기·세션 사이)', () => {
    const r = attributeProfiles([
      { name: 's1', selects: [{ at: at(10), profileId: P_A }], events: [raw('e1', at(11)), raw('e1', at(11))], modes: [] },
      { name: 's2', selects: [{ at: at(14), profileId: P_A }], events: [raw('e1', at(15))], modes: [] },
    ]);
    expect(r.events.map((e) => e.id)).toEqual(['e1']);
  });
});

describe('foldEvents', () => {
  test('같은 퀘스트는 dt 마지막 이벤트가 이긴다(읽은 순서와 달라도)', () => {
    const s = foldEvents([ev('2', 'completed', Q1, 200), ev('1', 'accepted', Q1, 100)], { profileKey: P_A });
    expect(s.get(Q1)).toBe('completed');
  });

  test('E14: 같은 dt면 읽은 순서', () => {
    expect(foldEvents([ev('1', 'accepted', Q1, 100), ev('2', 'completed', Q1, 100)], { profileKey: P_A }).get(Q1)).toBe('completed');
    expect(foldEvents([ev('2', 'completed', Q1, 100), ev('1', 'accepted', Q1, 100)], { profileKey: P_A }).get(Q1)).toBe('accepted');
  });

  test('재시작(받음→실패→받음)은 진행 중', () => {
    const s = foldEvents([ev('1', 'accepted', Q1, 100), ev('2', 'failed', Q1, 200), ev('3', 'accepted', Q1, 300)], { profileKey: P_A });
    expect(s.get(Q1)).toBe('accepted');
  });

  test('E16: 고른 프로필만, 판정 불가(빈 키)는 넣지 않는다', () => {
    const s = foldEvents([ev('1', 'accepted', Q1, 100), ev('2', 'completed', Q2, 100, { profileKey: P_B }), ev('3', 'completed', Q3, 100, { profileKey: '' })], { profileKey: P_A });
    expect([...s]).toEqual([[Q1, 'accepted']]);
  });

  test('E15: since 이전 이벤트는 무시한다', () => {
    const s = foldEvents([ev('1', 'completed', Q1, 100), ev('2', 'accepted', Q2, 100), ev('3', 'accepted', Q1, 300)], { profileKey: P_A, since: 200 });
    expect([...s]).toEqual([[Q1, 'accepted']]);
  });
});

describe('estimateWipe', () => {
  const known = (id: string) => id !== Q3;
  test('완료한 퀘스트를 다시 받은 게임 버전의 첫 이벤트(그 완료보다 뒤)가 기준 시각', () => {
    const evs = [
      ev('1', 'accepted', Q1, 100, { version: 'v1' }),
      ev('2', 'completed', Q1, 200, { version: 'v1' }),
      ev('3', 'accepted', Q2, 300, { version: 'v1' }),
      ev('4', 'accepted', Q2, 500, { version: 'v2' }), // 같은 버전의 첫 이벤트
      ev('5', 'accepted', Q1, 600, { version: 'v2' }), // 다시 받음 = 와이프 증거
    ];
    expect(estimateWipe(evs, P_A, known)).toBe(500);
  });

  test('증거가 없으면 undefined, 우리 그래프 밖(반복 퀘스트)의 완료→받음은 증거가 아니다', () => {
    expect(estimateWipe([ev('1', 'accepted', Q1, 100), ev('2', 'failed', Q1, 200), ev('3', 'accepted', Q1, 300)], P_A, known)).toBeUndefined();
    expect(estimateWipe([ev('1', 'completed', Q3, 100), ev('2', 'accepted', Q3, 300, { version: 'v2' })], P_A, known)).toBeUndefined();
  });

  test('와이프가 두 번이면 가장 최근 것', () => {
    const evs = [
      ev('1', 'completed', Q1, 100, { version: 'v1' }),
      ev('2', 'accepted', Q1, 300, { version: 'v2' }),
      ev('3', 'completed', Q1, 400, { version: 'v2' }),
      ev('4', 'completed', Q2, 410, { version: 'v2' }),
      ev('5', 'accepted', Q2, 700, { version: 'v3' }),
    ];
    expect(estimateWipe(evs, P_A, known)).toBe(700);
  });

  test('다른 프로필의 이벤트는 보지 않는다', () => {
    const evs = [ev('1', 'completed', Q1, 100, { profileKey: P_B }), ev('2', 'accepted', Q1, 300, { version: 'v2' })];
    expect(estimateWipe(evs, P_A, known)).toBeUndefined();
  });
});
