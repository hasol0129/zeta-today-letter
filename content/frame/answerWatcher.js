// answerWatcher — 질문을 채운 뒤 '질문이 나갔는지'와 '캐릭터 답장이 다 써졌는지'를 채팅 화면만 보고 판단한다.
// 실행 위치: frame.pingpong.ai 채팅 iframe
// 하지 않는 것: 제타 요청·응답 가로채기, 클릭·키 이벤트에 기대기. 화면에 그려진 글자만 읽는다.
//
// 왜 클릭/Enter가 아니라 화면으로: 제타가 보내기를 어떤 이벤트에서 처리하는지(누르는 순간 입력창을 비우는지 등) 우리가 정할 수 없다.
//   클릭 순간을 잡았더니 실제 제타에서 놓쳤다(BUGLOG). '우리가 넣은 질문 문장'이 새 말풍선으로 떴다 = 보냈다 로 보면 방식과 상관없다.
// 왜 '잠그던 순간의 메시지 목록'을 기억하나: 그 뒤에 새로 생긴 항목만 보면 예전 대화를 답으로 착각할 일이 없다.
// 왜 글자가 멈춘 시간(1.5초)으로 끝을 보나: 답장은 흘러나오듯 그려지고, 끝났다는 표시가 DOM에 따로 없다.

const AnswerWatcher = (() => {
  let timer = null;

  function currentKeys(root = document) {
    return new Set(DomReader.collectMessages(root).map((el) => el.getAttribute('data-key')));
  }

  // 글자(한글·영문·숫자)가 하나도 없는 항목은 '입력 중…' 표시라 답이 아니다
  const hasWords = (text) => /[가-힣A-Za-z0-9]/.test(text);

  // 공백·줄바꿈 차이는 무시하고 비교한다 (제타가 줄바꿈을 바꿔 그릴 수 있다)
  const squash = (text) => String(text || '').replace(/\s+/g, '');

  // 화면 한 번 훑기 → { sent, reply }
  //   askText: 입력창에 넣었던 질문 문장
  //   sent:  질문이 나갔나 (질문 문장 앞부분이 든 새 말풍선이 보이거나, 입력창의 질문이 사라지고 새 항목이 생김)
  //   reply: 질문 뒤에 새로 생긴 답장 글 (여러 칸이면 이어 붙임)
  // 왜 화자(아바타)로 거르지 않나: 방금 생긴 말풍선은 아바타 규칙이 확실하지 않다(실측: local-reply는 아바타 없음).
  //   대신 '질문 말풍선보다 뒤 + 질문 머리말 없음'으로 고른다.
  function scan(known, askText, root = document) {
    const probe = squash(askText).slice(0, LETTER.askMatchLen);
    const isAsk = (text) => Boolean(probe) && squash(text).includes(probe);
    const fresh = DomReader.read(root).turns.filter((t) => !known.has(t.key));
    const asked = fresh.filter((t) => isAsk(t.text));
    const lastAsk = asked.length ? asked[asked.length - 1] : null;
    const ta = root.querySelector(SELECTORS.textarea);
    const inputCleared = !ta || !isAsk(ta.value);

    const after = fresh.filter((t) => !isAsk(t.text) && (!lastAsk || t.index > lastAsk.index));
    const sent = Boolean(lastAsk) || (inputCleared && after.length > 0);
    const reply = sent ? after.map((t) => t.text).filter(hasWords).join('\n').trim() : '';
    return { sent, reply };
  }

  // known: 기준 목록. askText: 넣은 질문. onSent: 질문이 나간 걸 처음 본 순간. onDone(text): 답장이 다 써진 순간.
  function start(known, askText, { onSent, onDone }, root = document) {
    stop();
    let sentReported = false;
    let lastText = '';
    let lastChange = Date.now();
    timer = setInterval(() => {
      const { sent, reply } = scan(known, askText, root);
      if (sent && !sentReported) { sentReported = true; onSent(); }
      if (!reply) return;
      if (reply !== lastText) { lastText = reply; lastChange = Date.now(); return; }
      if (Date.now() - lastChange >= TIMING.stableMs) { stop(); onDone(reply); }
    }, TIMING.watchTickMs);
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return { start, stop, scan, currentKeys, isRunning: () => timer !== null };
})();
