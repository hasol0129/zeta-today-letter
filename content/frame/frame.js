// frame.js — 채팅 iframe 진입점. 질문 채우기, 질문 전송·답장 감지(answerWatcher)를 background에 알린다.
// 실행 위치: frame.pingpong.ai 채팅 iframe (all_frames)
// 하지 않는 것: 저장소 접근(background만), 자동 전송, 제타 요청·응답 가로채기.
//   제타에서 읽는 건 화면에 보이는 글자, 하는 일은 입력창에 글 채우기뿐이다.

(() => {
  // 채팅 iframe에서만 동작 (top 페이지나 보조 프레임 제외)
  const isChat = window !== window.top &&
    (window.name.startsWith(CHAT_FRAME.namePrefix) || location.pathname.endsWith(CHAT_FRAME.pathSuffix));
  if (!isChat) return;

  let room = null;
  let watching = { id: '', stage: '' };   // 지금 지켜보는 질문·단계 (같은 질문을 두 번 지켜보지 않게)
  const send = (msg) => chrome.runtime.sendMessage(msg).catch(() => ({ ok: false }));
  const textarea = () => document.querySelector(SELECTORS.textarea);
  const pending = () => (room && room.pending) || null;

  // 진행 단계에 맞춰 지켜보기를 켜고 끈다
  //   locked: 지금 화면을 기준으로 삼고, 새 질문 말풍선(넣은 문장) → 새 답장 순서로 기다린다
  //   asked(새로고침 등으로 다시 시작): 기준을 비운다 → 화면에 남은 질문 말풍선과 그 뒤 답장을 다시 찾는다
  function sync() {
    const p = pending();
    const active = p && (p.stage === STAGE.LOCKED || p.stage === STAGE.ASKED);
    if (!active) { AnswerWatcher.stop(); watching = { id: '', stage: '' }; return; }
    const id = p.qid + ':' + p.drawnAt;
    // [입력창에 다시 넣기]로 asked → locked 로 돌아온 경우만 기준을 새로 잡는다
    const prev = watching;
    watching = { id, stage: p.stage };
    const refilled = prev.stage === STAGE.ASKED && p.stage === STAGE.LOCKED;
    if (prev.id === id && AnswerWatcher.isRunning() && !refilled) return;
    const known = p.stage === STAGE.LOCKED ? AnswerWatcher.currentKeys() : new Set();
    AnswerWatcher.start(known, p.ask || p.q, {
      onSent: () => { if (pending() && pending().stage === STAGE.LOCKED) send({ type: MSG.ASKED }); },
      onDone: async (text) => {
        // 질문이 나간 걸 background가 아직 모르면(아주 빠른 답장) 먼저 알린 뒤 답을 보낸다
        if (pending() && pending().stage === STAGE.LOCKED) await send({ type: MSG.ASKED });
        send({ type: MSG.ANSWER, text });
      }
    });
  }

  // ── background → iframe
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === MSG.ROOM_CHANGED) {
      room = msg.room;
      sync();
      return false;
    }
    if (msg.type === MSG.FILL_TEXT) {
      InputBridge.fill(msg.text).then((res) => {
        const ta = textarea();
        // 왜 포커스를 안 주나: 편지 모션 위로 입력창 커서가 깜빡여서 어색했다. 전송은 유저가 버튼을 누르니 포커스가 필요 없다.
        // (예비 경로 execCommand는 포커스를 줘야 동작해서, 끝나면 풀어 준다)
        if (ta && document.activeElement === ta) ta.blur();
        sendResponse(res);
      });
      return true;
    }
    return false;
  });

  // 캐릭터 이름은 헤더가 늦게 그려질 수 있어 한 번 더 읽어 본다
  async function ready() {
    const res = await send({ type: MSG.FRAME_READY, charName: DomReader.readCharacterName(document) });
    if (res && res.ok && res.room) { room = res.room; sync(); }
  }
  ready();
  setTimeout(() => { if (!room || !room.charName) ready(); }, 2000);
})();
