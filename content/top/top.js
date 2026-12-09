// top.js — top 페이지 진입점. 방 id를 background에 알리고, 패널·무대 버튼을 background 요청으로 잇는다.
// 실행 위치: zeta-ai.io top 페이지
// 하지 않는 것: 대화 읽기(채팅은 다른 출처 iframe 안이라 여기서는 못 읽는다 — 실측), 저장소 직접 접근.

(() => {
  const send = (msg) => chrome.runtime.sendMessage(msg).catch(() => ({ ok: false }));
  let room = null;
  const charName = () => (room && room.charName) || '캐릭터';

  // 실패 이유를 유저 말로
  const REASON = {
    [ERR.NO_FRAME]: '채팅 화면이 아직 준비 안 됐어요. 잠시 뒤 [입력창에 다시 넣기]를 눌러 주세요',
    [ERR.NO_ROOM]: '대화방 화면에서 쓸 수 있어요',
    [ERR.FILL_FAILED]: '입력창에 넣지 못했어요. [입력창에 다시 넣기]를 눌러 주세요',
    [ERR.NO_TEXTAREA]: '입력창을 찾지 못했어요'
  };
  const reason = (res) => REASON[res && res.error] || '처리하지 못했어요';

  const root = Dom.shell();

  Panel.mount(root, {
    onOpenLetter: (daily) => openLetter(daily),
    onResume: () => { Panel.setOpen(false); if (room && room.pending) Stage.show(room); },
    onAnother: () => askAnother(),
    onSample: () => send({ type: MSG.LOAD_SAMPLE })
  });

  Stage.mount(root, {
    onLock: async (my) => {
      const res = await send({ type: MSG.LOCK_ASK, my });
      if (!res.ok) { Panel.toast(reason(res)); return; }
      if (res.filled) {
        // 왜 무대를 닫나: 무대가 화면을 덮고 있으면 유저가 제타 보내기 버튼을 못 누른다
        Stage.hide();
        Panel.toast('입력창에 질문을 넣었어요.', '보내기를 눌러 주세요');
      } else {
        Panel.toast(reason(res));
      }
    },
    onRefill: async () => {
      const res = await send({ type: MSG.REFILL });
      if (res.ok) { Stage.hide(); Panel.toast('입력창에 질문을 다시 넣었어요'); } else Panel.toast(reason(res));
    },
    onManual: (answer) => send({ type: MSG.MANUAL, ...answer }),
    onOverride: (choice) => send({ type: MSG.OVERRIDE, choice }),
    onCommit: async () => {
      const res = await send({ type: MSG.COMMIT });
      if (!res.ok) { Panel.toast('애매한 판정은 먼저 골라 주세요'); return; }
      const card = Stage.cardEl();
      if (card) await Motion.flyTo(card, Panel.fabRect());
      Stage.hide();
      Motion.bump(Panel.fabEl());
      Panel.toast('다이어리에 한 장 남겼어요', 'No.' + res.entry.no);
    },
    onSkip: async () => {
      Stage.hide();
      skipAndDraw();
    }
  });

  // 넘긴 질문은 used에 남아서 다음 뽑기에 다시 안 나온다 (예전엔 CANCEL이 되돌려 놔서 같은 질문이 또 왔다)
  async function skipAndDraw() {
    const daily = room && room.pending ? room.pending.daily : false;
    const res = await send({ type: MSG.SKIP });
    if (!res.ok) { Panel.toast(reason(res)); return; }
    openLetter(daily);
  }

  // [다른 질문 받기]: 진행 단계에 따라 팝업으로 물어본다
  function askAnother() {
    const p = room && room.pending;
    if (!p) { openLetter(false); return; }
    const resume = () => { Panel.setOpen(false); Stage.show(room); };
    if (p.stage === STAGE.DRAWN || p.stage === STAGE.LOCKED) {
      Panel.dialog({
        title: '아직 답하지 않은 질문이 있어요',
        quote: p.q,
        sub: '새 질문을 받으면 이 질문은 넘어가요',
        buttons: [{ label: '이어서 하기', onClick: resume }, { label: '새 질문 받기', primary: true, onClick: skipAndDraw }]
      });
    } else if (p.stage === STAGE.ASKED) {
      // 왜 막나: 이미 대화에 보낸 질문을 버리면 다이어리와 대화가 어긋난다
      Panel.dialog({
        title: charName() + '의 답장을 기다리고 있어요',
        sub: '답이 오면 바로 판정해 드릴게요. 답이 안 오면 직접 적을 수 있어요',
        buttons: [{ label: '직접 적기', onClick: resume }, { label: '확인', primary: true }]
      });
    } else {
      Panel.dialog({
        title: charName() + '의 답이 도착했어요',
        sub: '결과를 먼저 확인하고 다이어리에 남겨 주세요',
        buttons: [{ label: '나중에' }, { label: '결과 보기', primary: true, onClick: resume }]
      });
    }
  }

  async function openLetter(daily) {
    Panel.setOpen(false);
    const res = await send({ type: MSG.DRAW, daily });
    if (!res.ok) { Panel.toast(reason(res)); return; }
    room = res.room;
    if (res.pending.stage !== STAGE.DRAWN) { Stage.show(room); return; } // 진행 중이던 문답 이어서
    await Stage.openLetter(room, Panel.fabRect());
  }

  function setRoom(next, event) {
    room = next;
    Panel.setRoom(room);
    Stage.update(room);
    // 답이 도착하면 무대를 열어 결과를 바로 보여 준다 (패널은 접는다)
    if (event && event.kind === 'answered' && room && room.pending && !Stage.isOpen()) {
      Panel.setOpen(false);
      Stage.show(room);
    }
  }

  async function announce(roomId) {
    Panel.setVisible(Boolean(roomId));
    if (Stage.isOpen()) Stage.hide();
    const res = await send({ type: MSG.TOP_READY, roomId });
    setRoom(res && res.ok ? res.room : null);
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === MSG.ROOM_CHANGED) setRoom(msg.room, msg.event);
    return false;
  });

  announce(RoomWatcher.watch(announce));
})();
