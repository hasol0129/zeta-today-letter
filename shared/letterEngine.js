// letterEngine.js — 문답 한 판의 흐름(뽑기 → 잠금 → 질문 → 답 → 판정 → 기록)을 계산하는 순수 함수 모음.
// 실행 위치: background(상태 주인), tests. DOM·저장·통신은 하지 않는다. 받은 방 상태를 바꾼 '새 방 상태'를 돌려준다.
// 왜 순수 함수: 흐름이 단계마다 갈라지는데(애매/직접 적기/판정 바꾸기) 이걸 화면과 섞으면 테스트가 안 된다.
//
// 방 상태 room = {
//   charName,                 캐릭터 이름 (채팅 헤더에서 읽음)
//   entries: [장...],         다이어리. 한 장 = 문답 하나
//   pending: null | {...},    진행 중인 문답 (한 방에 하나)
//   used: [qid...],           이미 뽑은 질문 (다 쓰면 처음부터)
//   lastDaily: 'YYYY-MM-DD'   오늘의 편지를 마지막으로 남긴 날
// }
// pending.stage 흐름: drawn(뽑음) → locked(내 답 잠금, 입력창에 질문 채움) → asked(전송됨) → answered(답 도착)

const LetterEngine = {
  emptyRoom() {
    return { charName: '', entries: [], pending: null, used: [], lastDaily: '' };
  },

  // 왜 toISOString이 아니라 직접: ISO는 UTC라 한국 시간 새벽 0~9시에 '어제'로 찍힌다.
  dateKey(date = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return date.getFullYear() + '-' + p(date.getMonth() + 1) + '-' + p(date.getDate());
  },
  shiftDay(key, days) {
    const [y, m, d] = key.split('-').map(Number);
    return this.dateKey(new Date(y, m - 1, d + days));
  },

  findQuestion(qid) {
    return QUESTIONS.find((q) => q.id === qid) || null;
  },

  // 안 뽑은 질문 중 첫 번째. 다 썼으면 처음부터 다시.
  nextQuestion(used) {
    const left = QUESTIONS.filter((q) => !used.includes(q.id));
    return left.length ? { q: left[0], used } : { q: QUESTIONS[0], used: [] };
  },

  // 결과: { room, pending, resumed }  진행 중이 있으면 새로 안 뽑고 그걸 돌려준다 (질문 골라 바꾸기 방지)
  draw(room, daily, now = new Date()) {
    if (room.pending) return { room, pending: room.pending, resumed: true };
    const today = this.dateKey(now);
    const isDaily = Boolean(daily) && room.lastDaily !== today;
    const { q, used } = this.nextQuestion(room.used);
    const pending = {
      qid: q.id, type: q.type, q: q.q, ask: q.ask || q.q,
      a: q.a ? q.a.text : null, b: q.b ? q.b.text : null,
      daily: isDaily, stage: STAGE.DRAWN, drawnAt: now.getTime(),
      my: null, charText: '', charChoice: null, autoChoice: null, verdict: null, overridden: false
    };
    return { room: { ...room, used: [...used, q.id], pending }, pending, resumed: false };
  },

  // 내 답 잠금. 보내기 전(locked)까지는 다시 골라도 된다.
  lock(room, my) {
    const p = room.pending;
    if (!p) return { ok: false, error: ERR.NO_PENDING, room };
    if (p.stage !== STAGE.DRAWN && p.stage !== STAGE.LOCKED) return { ok: false, error: ERR.BAD_STAGE, room };
    const value = p.type === 'choice'
      ? (my === 'A' || my === 'B' ? my : null)
      : String(my || '').trim().slice(0, LETTER.myFreeMax);
    if (!value) return { ok: false, error: ERR.BAD_INPUT, room };
    return { ok: true, room: { ...room, pending: { ...p, my: value, stage: STAGE.LOCKED } } };
  },

  // 입력창에 넣을 글 = 평소 말투 질문(ask). 머리말·A/B 표시·'하나만 골라줘'는 넣지 않는다.
  // 왜: 설문체로 물었더니 캐릭터가 "왜 같은 걸 물어"라며 튕겼다(실측). 문답 형식은 유저 화면(편지 카드)에만 둔다.
  askText(p) {
    return p.ask || p.q;
  },

  markAsked(room, now = new Date()) {
    const p = room.pending;
    if (!p || p.stage !== STAGE.LOCKED) return { ok: false, room };
    return { ok: true, room: { ...room, pending: { ...p, stage: STAGE.ASKED, askedAt: now.getTime() } } };
  },

  // 자동 감지된 캐릭터 답장
  answer(room, text) {
    const p = room.pending;
    if (!p || p.stage !== STAGE.ASKED) return { ok: false, error: ERR.BAD_STAGE, room };
    const q = this.findQuestion(p.qid);
    const choice = Judge.pickChoice(text, q);
    return { ok: true, room: { ...room, pending: this.withAnswer(p, text, choice, choice) } };
  },

  // 유저가 직접 적은 캐릭터 답 (자동 감지가 안 됐을 때). 보낸 뒤라면 언제든 가능.
  manual(room, { choice, text }) {
    const p = room.pending;
    if (!p || p.stage === STAGE.DRAWN) return { ok: false, error: ERR.BAD_STAGE, room };
    const c = choice === 'A' || choice === 'B' ? choice : null;
    if (p.type === 'choice' && !c) return { ok: false, error: ERR.BAD_INPUT, room };
    if (p.type === 'free' && !String(text || '').trim()) return { ok: false, error: ERR.BAD_INPUT, room };
    return { ok: true, room: { ...room, pending: this.withAnswer(p, text || '', c, null) } };
  },

  withAnswer(p, text, choice, autoChoice) {
    return {
      ...p,
      stage: STAGE.ANSWERED,
      charText: Judge.quote(text),
      charChoice: p.type === 'choice' ? choice : null,
      autoChoice,
      verdict: p.type === 'choice' ? Judge.verdict(p.my, choice) : VERDICT.FREE,
      overridden: false
    };
  },

  // [판정 바꾸기] 캐릭터가 고른 쪽을 유저가 바로잡는다
  override(room, choice) {
    const p = room.pending;
    if (!p || p.stage !== STAGE.ANSWERED || p.type !== 'choice') return { ok: false, error: ERR.BAD_STAGE, room };
    if (choice !== 'A' && choice !== 'B') return { ok: false, error: ERR.BAD_INPUT, room };
    const next = { ...p, charChoice: choice, verdict: Judge.verdict(p.my, choice), overridden: true };
    return { ok: true, room: { ...room, pending: next } };
  },

  // 다이어리에 한 장 남기기. 원문 전체가 아니라 대사 한 줄(charText)만 남긴다.
  commit(room, now = new Date()) {
    const p = room.pending;
    if (!p || p.stage !== STAGE.ANSWERED) return { ok: false, error: ERR.BAD_STAGE, room };
    if (p.type === 'choice' && !p.charChoice) return { ok: false, error: ERR.BAD_INPUT, room }; // 애매한 채로는 못 남김
    const today = this.dateKey(now);
    const no = room.entries.reduce((max, e) => Math.max(max, e.no), 0) + 1;
    const entry = {
      id: 'e' + now.getTime().toString(36), no, date: today, daily: p.daily,
      qid: p.qid, type: p.type, q: p.q, a: p.a, b: p.b,
      my: p.my, charChoice: p.charChoice, charText: p.charText, verdict: p.verdict, at: now.getTime()
    };
    const entries = [entry, ...room.entries].slice(0, LETTER.maxEntries);
    return {
      ok: true, entry,
      room: { ...room, entries, pending: null, lastDaily: p.daily ? today : room.lastDaily }
    };
  },

  // 진행 중 문답 접기. 뽑았던 질문은 다음에 다시 나오게 돌려놓는다.
  cancel(room) {
    if (!room.pending) return { ok: false, room };
    const qid = room.pending.qid;
    return { ok: true, room: { ...room, pending: null, used: room.used.filter((id) => id !== qid) } };
  },

  // 질문 넘기기. cancel과 달리 used에 그대로 남겨서, 바로 다음 뽑기에 같은 질문이 또 나오지 않게 한다.
  // 이미 보낸 질문(asked/answered)은 대화에 남아 있어서 넘기면 다이어리와 대화가 어긋난다 → 막는다.
  skip(room) {
    const p = room.pending;
    if (!p) return { ok: false, error: ERR.NO_PENDING, room };
    if (p.stage !== STAGE.DRAWN && p.stage !== STAGE.LOCKED) return { ok: false, error: ERR.BAD_STAGE, room };
    return { ok: true, room: { ...room, pending: null }, wasLocked: p.stage === STAGE.LOCKED };
  },

  // 화면에 보여 줄 숫자. 저장하지 않고 매번 기록에서 계산한다 (숫자와 기록이 어긋날 일이 없다).
  stats(room, now = new Date()) {
    const today = this.dateKey(now);
    const days = new Set(room.entries.filter((e) => e.daily).map((e) => e.date));
    let cursor = days.has(today) ? today : this.shiftDay(today, -1);
    let streak = 0;
    while (days.has(cursor)) { streak += 1; cursor = this.shiftDay(cursor, -1); }
    return {
      total: room.entries.length,
      same: room.entries.filter((e) => e.verdict === VERDICT.SAME).length,
      streak,
      doneToday: room.lastDaily === today
    };
  },

  // 시연용 예시 다이어리 (어제까지 4일 연속). 기본값은 빈 방이고 버튼을 눌렀을 때만 들어간다.
  sampleRoom(room, now = new Date()) {
    const today = this.dateKey(now);
    const day = (n) => this.shiftDay(today, -n);
    const mk = (no, n, qid, my, charChoice, charText, verdict) => {
      const q = this.findQuestion(qid);
      return { id: 'sample' + no, no, date: day(n), daily: true, qid, type: q.type, q: q.q,
        a: q.a ? q.a.text : null, b: q.b ? q.b.text : null, my, charChoice, charText, verdict, at: now.getTime() - n * 864e5 };
    };
    const entries = [
      mk(4, 1, 'q04', 'B', 'B', '우산 하나면 충분하잖아. 어깨 젖는 건 내가 할게.', VERDICT.SAME),
      mk(3, 2, 'q03', 'A', 'B', '티 안 내. 대신 네 옆에 더 붙어 있지.', VERDICT.DIFF),
      mk(2, 3, 'q02', '무뚝뚝한데 눈은 다정했어', null, '시끄러운 녀석이라고 생각했어. …근데 안 싫었어.', VERDICT.FREE),
      mk(1, 4, 'q01', 'A', 'A', '들어가서 기다려. 네 거까지 시켜 놓고.', VERDICT.SAME)
    ];
    return { ...room, entries, pending: null, used: ['q01', 'q02', 'q03', 'q04'], lastDaily: day(1) };
  }
};
