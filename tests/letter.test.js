// 판정·문답 흐름 단위 테스트. 브라우저(tests/index.html)와 node(tests/run-node.js) 둘 다에서 돈다.
const T = [];
function test(name, fn) { T.push({ name, fn }); }
function eq(a, b, msg) {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error((msg || '') + ' 기대 ' + B + ' / 실제 ' + A);
}
const Q1 = QUESTIONS.find((q) => q.id === 'q01');
const NOW = new Date(2026, 11, 9, 10, 0);

test('판정: 앞부분 A/B 글자', () => {
  eq(Judge.pickChoice('A. 들어가서 기다려. 네 거까지 시켜 놓고.', Q1), 'A');
  eq(Judge.pickChoice('*잠깐 생각하더니* 음… B지. 어디냐고 바로 물어봐.', Q1), 'B');
  eq(Judge.pickChoice('나는 b. 전화부터 해.', Q1), 'B');
});

test('판정: A도 B도 있으면 애매', () => {
  eq(Judge.pickChoice('A도 좋고 B도 좋은데?', Q1), null);
});

test('판정: 글자 없으면 선택지 단어 조각으로', () => {
  eq(Judge.pickChoice('먼저 카페 들어가서 기다릴게. 춥잖아.', Q1), 'A');
  eq(Judge.pickChoice('당연히 전화하지. 어디냐고.', Q1), 'B');
  eq(Judge.pickChoice('글쎄, 그때 가 봐야 알지.', Q1), null);
});

test('판정: 영어 단어 속 a/b는 무시', () => {
  eq(Judge.pickChoice('Baby, 카페에서 기다릴게', Q1), 'A');
});

test('판정: 지문이 길어도 A/B를 찾는다 (v1 실패 사례)', () => {
  const long = '*한참 동안 말없이 창밖을 바라보다가, 손에 든 컵을 내려놓고 천천히 고개를 돌려 너를 본다. 입꼬리가 살짝 올라간다.* ';
  eq(Judge.pickChoice(long + '"A. 들어가서 기다려."', Q1), 'A');
  eq(Judge.pickChoice(long + '"글쎄… 그래도 난 B야. 바로 전화해."', Q1), 'B');
  eq(Judge.pickChoice('(잠시 고민한다) 음, 난 A!', Q1), 'A');
});

test('판정: 실제 제타 답장 (2026-12-09 사용자 제보, v1은 ?로 떴음)', () => {
  const real = '*벽을 보고 누운 채로 미동도 없다. 하솔이 같은 질문을 다시 꺼내자, 어둠 속에서 등이 한 번 크게 오르내린다. 짜증인지 한숨인지 모를 소리가 새어 나온다.*\n\n아까 말했잖아. A라고.\n\n*이불을 턱까지 끌어올리며, 등 너머로 건조하게 덧붙인다.*\n\n근데 왜 같은 걸 또 물어. 여보 나 지금 자려고 눈 감았거든.';
  eq(Judge.pickChoice(real, Q1), 'A');
});

test('판정: 평소 말투 답 (A/B 글자 없음)', () => {
  eq(Judge.pickChoice('*피식 웃는다* "당연히 들어가서 기다리지. 네 거까지 시켜 놓고."', Q1), 'A');
  eq(Judge.pickChoice('"어디냐고 바로 물어봐야지. 걱정되잖아."', Q1), 'B');
});

test('판정: 부정어 — 둘 중 하나를 "안 해"면 나머지 쪽', () => {
  eq(Judge.pickChoice('"전화는 안 해. 귀찮게 굴기 싫어. 그냥 있을게."', Q1), 'A');
  eq(Judge.pickChoice('"전화는 안 해. 카페 들어가 있을게."', Q1), 'A');
});

test('판정: 질문을 되읊고 끝에 답하면 끝쪽', () => {
  eq(Judge.pickChoice('"기다리냐 전화하냐… 그런 걸 왜 고민해. 당연히 기다리지."', Q1), 'A');
});

test('판정: 뒤쪽에 나온 고르는 말투', () => {
  eq(Judge.pickChoice('그런 걸 왜 물어. 귀찮게. 뭐, 굳이 하나 고르라면 너 기다리는 쪽이니까 A로 할게.', Q1), 'A');
  eq(Judge.pickChoice('ＢＢ…아니 Ｂ.', Q1), 'B');
});

test('대사 뽑기: 따옴표 대사 우선, 지문 제거, 선택지 표시 떼기', () => {
  eq(Judge.quote('*고개를 돌린다* "들어가서 기다려." *잠시 뒤* "네 거까지 시켜 놓고."'), '들어가서 기다려. 네 거까지 시켜 놓고.');
  eq(Judge.quote('*웃는다* A. 들어가서 기다려.'), '들어가서 기다려.');
  eq(Judge.quote('가'.repeat(200)).length, LETTER.quoteMax + 1);
});

test('흐름: 뽑기 → 잠금 → 전송 → 답 → 같은 답 → 기록', () => {
  let r = LetterEngine.emptyRoom();
  const d = LetterEngine.draw(r, true, NOW);
  r = d.room;
  eq(d.pending.qid, 'q01'); eq(d.pending.daily, true); eq(r.pending.stage, STAGE.DRAWN);
  r = LetterEngine.lock(r, 'A').room;
  eq(r.pending.stage, STAGE.LOCKED);
  const ask = LetterEngine.askText(r.pending);
  eq(ask.includes('30분') && !ask.includes('A.') && !ask.includes('('), true, '평소 말투(머리말·A/B 표시 없음)');
  r = LetterEngine.markAsked(r, NOW).room;
  r = LetterEngine.answer(r, 'A. 들어가서 기다려.').room;
  eq(r.pending.verdict, VERDICT.SAME);
  const c = LetterEngine.commit(r, NOW);
  eq(c.ok, true); eq(c.entry.no, 1); eq(c.room.pending, null); eq(c.room.lastDaily, '2026-12-09');
  eq(LetterEngine.stats(c.room, NOW), { total: 1, same: 1, streak: 1, doneToday: true });
});

test('흐름: 진행 중이면 새로 안 뽑음 (질문 골라 바꾸기 방지)', () => {
  let r = LetterEngine.draw(LetterEngine.emptyRoom(), true, NOW).room;
  const again = LetterEngine.draw(r, false, NOW);
  eq(again.resumed, true); eq(again.pending.qid, 'q01');
});

test('흐름: 오늘 편지를 이미 남겼으면 다음 뽑기는 하나 더(daily=false)', () => {
  let r = { ...LetterEngine.emptyRoom(), lastDaily: '2026-12-09' };
  eq(LetterEngine.draw(r, true, NOW).pending.daily, false);
});

test('흐름: 전송 전에는 답을 못 받고, 잠금 전에는 전송 표시 안 됨', () => {
  let r = LetterEngine.draw(LetterEngine.emptyRoom(), true, NOW).room;
  eq(LetterEngine.markAsked(r).ok, false);
  r = LetterEngine.lock(r, 'A').room;
  eq(LetterEngine.answer(r, 'A').ok, false);
});

test('흐름: 애매하면 못 남기고, 판정 바꾸기 뒤엔 남길 수 있음', () => {
  let r = LetterEngine.draw(LetterEngine.emptyRoom(), true, NOW).room;
  r = LetterEngine.markAsked(LetterEngine.lock(r, 'B').room).room;
  r = LetterEngine.answer(r, '음… 둘 다 별로인데.').room;
  eq(r.pending.verdict, VERDICT.UNSURE);
  eq(LetterEngine.commit(r, NOW).ok, false);
  r = LetterEngine.override(r, 'A').room;
  eq(r.pending.verdict, VERDICT.DIFF); eq(r.pending.overridden, true);
  eq(LetterEngine.commit(r, NOW).ok, true);
});

test('흐름: 서술형 직접 적기 → FREE 판정', () => {
  let r = { ...LetterEngine.emptyRoom(), used: ['q01'] };
  r = LetterEngine.draw(r, true, NOW).room;
  eq(r.pending.type, 'free');
  eq(LetterEngine.lock(r, '   ').ok, false);
  r = LetterEngine.lock(r, '무뚝뚝한데 다정했어').room;
  r = LetterEngine.manual(r, { text: '"시끄러운 녀석. …근데 안 싫었어."' }).room;
  eq(r.pending.verdict, VERDICT.FREE); eq(r.pending.charText, '시끄러운 녀석. …근데 안 싫었어.');
});

test('흐름: 접으면 그 질문이 다시 나온다', () => {
  let r = LetterEngine.draw(LetterEngine.emptyRoom(), true, NOW).room;
  r = LetterEngine.cancel(r).room;
  eq(r.pending, null); eq(LetterEngine.draw(r, true, NOW).pending.qid, 'q01');
});

test('흐름: 다른 질문으로 넘기면 같은 질문이 다시 안 나온다 (2026-12-09 사용자 제보)', () => {
  let r = LetterEngine.draw(LetterEngine.emptyRoom(), true, NOW).room;
  const first = r.pending.qid;
  r = LetterEngine.lock(r, 'A').room;
  const s = LetterEngine.skip(r);
  eq(s.ok, true); eq(s.wasLocked, true); eq(s.room.pending, null);
  const next = LetterEngine.draw(s.room, true, NOW).pending;
  eq(next.qid !== first, true);
  eq(next.daily, true);
});

test('흐름: 이미 보낸 질문은 넘길 수 없다', () => {
  let r = LetterEngine.draw(LetterEngine.emptyRoom(), true, NOW).room;
  r = LetterEngine.markAsked(LetterEngine.lock(r, 'A').room).room;
  eq(LetterEngine.skip(r).ok, false);
  eq(LetterEngine.skip(LetterEngine.emptyRoom()).ok, false);
});

test('질문을 다 쓰면 처음부터', () => {
  const r = { ...LetterEngine.emptyRoom(), used: QUESTIONS.map((q) => q.id) };
  const d = LetterEngine.draw(r, false, NOW);
  eq(d.pending.qid, 'q01'); eq(d.room.used, ['q01']);
});

test('연속 일수: 오늘 안 했어도 어제까지 이어졌으면 유지, 하루 비면 끊김', () => {
  const e = (date) => ({ date, daily: true, verdict: VERDICT.SAME, no: 1 });
  const room = { ...LetterEngine.emptyRoom(), entries: [e('2026-12-08'), e('2026-12-07'), e('2026-12-05')] };
  eq(LetterEngine.stats(room, NOW).streak, 2);
  eq(LetterEngine.stats(room, new Date(2026, 11, 11)).streak, 0);
});

test('날짜: 한국 새벽에도 오늘 날짜 (UTC 아님)', () => {
  eq(LetterEngine.dateKey(new Date(2026, 11, 9, 1, 0)), '2026-12-09');
  eq(LetterEngine.shiftDay('2026-12-01', -1), '2026-11-30');
});

test('질문 데이터: id 중복 없음, 선택형은 A/B와 단어 조각이 있음', () => {
  eq(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
  QUESTIONS.filter((q) => q.type === 'choice').forEach((q) => {
    if (!q.a.text || !q.b.text || !q.a.kw.length || !q.b.kw.length) throw new Error(q.id + ' 선택지 빠짐');
  });
});

function runTests(log) {
  let pass = 0;
  T.forEach((t) => {
    try { t.fn(); pass += 1; log('PASS ' + t.name); } catch (e) { log('FAIL ' + t.name + ' — ' + e.message); }
  });
  log(pass + ' / ' + T.length + ' 통과');
  return pass === T.length;
}
