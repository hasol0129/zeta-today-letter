// background.js — 저장소 주인 + 프레임 중계. (기억 엔진 구조 그대로)
// 왜 저장을 background 한 곳에서만: 패널(top)과 채팅(iframe)이 동시에 같은 방을 고치면 덮어쓰기가 난다.
//   읽기 → 엔진 함수 → 저장 → 양쪽에 알림 을 한 곳에서 하면 상태가 하나로 유지된다.
// 왜 프레임끼리 직접 안 하고 여기를 거치나: top(zeta-ai.io)과 채팅(frame.pingpong.ai)은 출처가 달라 서로 못 만진다.
//   window.postMessage는 제타 페이지 스크립트도 엿볼 수 있어서, 익스텐션 내부 채널(runtime/tabs 메시지)만 쓴다.

importScripts('../shared/config.js', '../shared/questions.js', '../shared/judge.js', '../shared/letterEngine.js');

// 저장소 접근을 익스텐션 내부(background·popup)로 제한. content script는 여기를 거쳐야만 읽고 쓴다.
function restrictStorage() {
  try { chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }); } catch (e) { /* 구형 크롬 */ }
}
chrome.runtime.onInstalled.addListener(restrictStorage);
restrictStorage();

// ── 탭별 등록부: tabId → { roomId, frameId, charName }
// 왜 storage.session: 서비스 워커는 30초쯤 놀면 꺼져서 변수가 날아간다. session은 메모리 전용이라 디스크에 안 남는다.
async function getReg() {
  const res = await chrome.storage.session.get(STORE.registry);
  return res[STORE.registry] || {};
}
async function patchReg(tabId, patch) {
  const reg = await getReg();
  reg[tabId] = { ...(reg[tabId] || {}), ...patch };
  await chrome.storage.session.set({ [STORE.registry]: reg });
  return reg[tabId];
}
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const reg = await getReg();
  delete reg[tabId];
  await chrome.storage.session.set({ [STORE.registry]: reg });
});

// ── 방 상태
const roomKey = (roomId) => STORE.roomPrefix + roomId;
async function loadRoom(roomId) {
  const res = await chrome.storage.local.get(roomKey(roomId));
  return { ...LetterEngine.emptyRoom(), ...(res[roomKey(roomId)] || {}) };
}
async function saveRoom(roomId, room) {
  await chrome.storage.local.set({ [roomKey(roomId)]: room, [STORE.lastRoom]: roomId });
}

// ── 측정: 이벤트 이름별 횟수만 센다 (대화 원문·질문 내용 없음)
async function count(...names) {
  const res = await chrome.storage.local.get(STORE.metrics);
  const m = res[STORE.metrics] || {};
  names.forEach((n) => { m[n] = (m[n] || 0) + 1; });
  await chrome.storage.local.set({ [STORE.metrics]: m });
}

function sendTo(tabId, frameId, msg) {
  if (frameId === undefined || frameId === null) return Promise.resolve(null);
  return chrome.tabs.sendMessage(tabId, msg, { frameId }).catch(() => null);
}
// 같은 탭의 패널(frameId 0)과 채팅 iframe 둘 다에 새 상태를 보낸다
async function broadcast(tabId, entry, room, event) {
  const msg = { type: MSG.ROOM_CHANGED, room, event: event || null };
  await Promise.all([sendTo(tabId, 0, msg), sendTo(tabId, entry.frameId, msg)]);
}

// 방을 바꾸는 요청의 공통 흐름: 읽기 → 엔진 함수 → (성공하면) 저장 → 알림
async function mutate(tabId, entry, fn, event) {
  const room = await loadRoom(entry.roomId);
  const result = fn(room);
  if (result.ok === false) return result;
  await saveRoom(entry.roomId, result.room);
  await broadcast(tabId, entry, result.room, event);
  return { ok: true, ...result };
}

// 진행 중 질문을 채팅 입력창에 채운다 (전송은 유저가 직접)
async function fillQuestion(tabId, entry, pending) {
  if (entry.frameId === undefined) return { ok: false, error: ERR.NO_FRAME };
  const res = await sendTo(tabId, entry.frameId, { type: MSG.FILL_TEXT, text: LetterEngine.askText(pending) });
  return res || { ok: false, error: ERR.NO_FRAME };
}

// ── 메시지 라우터
async function handle(msg, sender) {
  const tabId = sender.tab ? sender.tab.id : null;

  // 팝업(탭 없음) 요청
  if (msg.type === MSG.GET_STATS) {
    const all = await chrome.storage.local.get(null);
    const rooms = Object.keys(all).filter((k) => k.startsWith(STORE.roomPrefix)).map((k) => all[k]);
    return {
      ok: true,
      metrics: all[STORE.metrics] || {},
      roomCount: rooms.length,
      entryCount: rooms.reduce((s, r) => s + (r.entries || []).length, 0)
    };
  }
  if (msg.type === MSG.RESET_TODAY) {
    const { [STORE.lastRoom]: roomId } = await chrome.storage.local.get(STORE.lastRoom);
    if (!roomId) return { ok: false, error: ERR.NO_ROOM };
    const room = await loadRoom(roomId);
    await chrome.storage.local.set({ [roomKey(roomId)]: { ...room, lastDaily: '' } });
    return { ok: true };
  }
  if (msg.type === MSG.CLEAR_ALL) {
    await chrome.storage.local.clear();
    return { ok: true };
  }

  if (tabId === null) return { ok: false, error: ERR.BAD_INPUT };

  if (msg.type === MSG.TOP_READY) {
    const entry = await patchReg(tabId, { roomId: msg.roomId || null });
    if (!entry.roomId) return { ok: false, error: ERR.NO_ROOM };
    const room = await loadRoom(entry.roomId);
    await sendTo(tabId, entry.frameId, { type: MSG.ROOM_CHANGED, room });
    return { ok: true, room };
  }
  if (msg.type === MSG.FRAME_READY) {
    const entry = await patchReg(tabId, { frameId: sender.frameId });
    if (!entry.roomId) return { ok: false, error: ERR.NO_ROOM };
    // 캐릭터 이름은 채팅 헤더에서만 읽을 수 있다 → 방 상태에 붙여 두면 패널 문구에 쓴다
    if (msg.charName) {
      return mutate(tabId, entry, (room) => ({ room: { ...room, charName: msg.charName } }));
    }
    return { ok: true, room: await loadRoom(entry.roomId) };
  }

  const entry = (await getReg())[tabId] || {};
  if (!entry.roomId) return { ok: false, error: ERR.NO_ROOM };

  switch (msg.type) {
    case MSG.GET_ROOM:
      return { ok: true, room: await loadRoom(entry.roomId) };

    case MSG.DRAW: {
      const r = await mutate(tabId, entry, (room) => LetterEngine.draw(room, msg.daily));
      if (!r.resumed) await count(METRIC.OPEN);
      return { ok: true, pending: r.pending, room: r.room };
    }

    case MSG.LOCK_ASK: {
      const r = await mutate(tabId, entry, (room) => LetterEngine.lock(room, msg.my));
      if (!r.ok) return r;
      const fill = await fillQuestion(tabId, entry, r.room.pending);
      return { ok: true, filled: fill.ok, error: fill.ok ? null : fill.error };
    }

    case MSG.REFILL: {
      const room = await loadRoom(entry.roomId);
      const p = room.pending;
      if (!p || (p.stage !== STAGE.LOCKED && p.stage !== STAGE.ASKED)) return { ok: false, error: ERR.BAD_STAGE };
      // 이미 보낸 상태에서 다시 넣으면, 다음 전송을 새 질문으로 다시 기다린다
      if (p.stage === STAGE.ASKED) {
        await mutate(tabId, entry, (rm) => ({ room: { ...rm, pending: { ...rm.pending, stage: STAGE.LOCKED } } }));
      }
      return fillQuestion(tabId, entry, p);
    }

    case MSG.ASKED: {
      const r = await mutate(tabId, entry, (room) => LetterEngine.markAsked(room), { kind: 'asked' });
      if (r.ok) await count(METRIC.ASKED);
      return { ok: r.ok };
    }

    case MSG.ANSWER: {
      const r = await mutate(tabId, entry, (room) => LetterEngine.answer(room, msg.text), { kind: 'answered' });
      if (r.ok) {
        const p = r.room.pending;
        const names = [METRIC.AUTO_ANSWER];
        if (p.type === 'choice') names.push(p.autoChoice ? METRIC.JUDGED : METRIC.UNSURE);
        await count(...names);
      }
      return { ok: r.ok };
    }

    case MSG.MANUAL: {
      const r = await mutate(tabId, entry, (room) => LetterEngine.manual(room, msg), { kind: 'answered' });
      if (r.ok) await count(METRIC.MANUAL_ANSWER);
      return { ok: r.ok, error: r.error };
    }

    case MSG.OVERRIDE: {
      const before = (await loadRoom(entry.roomId)).pending;
      const r = await mutate(tabId, entry, (room) => LetterEngine.override(room, msg.choice));
      // 자동 판정이 A/B로 나왔는데 유저가 다른 쪽으로 바꿨을 때만 '오판정'으로 센다
      if (r.ok && before && before.autoChoice && before.autoChoice !== msg.choice && !before.overridden) {
        await count(METRIC.OVERRIDE);
      }
      return { ok: r.ok };
    }

    case MSG.COMMIT: {
      const r = await mutate(tabId, entry, (room) => LetterEngine.commit(room), { kind: 'committed' });
      if (r.ok) await count(...(r.entry.verdict === VERDICT.SAME ? [METRIC.COMMIT, METRIC.SAME] : [METRIC.COMMIT]));
      return { ok: r.ok, error: r.error, entry: r.entry };
    }

    case MSG.CANCEL:
      return mutate(tabId, entry, (room) => LetterEngine.cancel(room), { kind: 'cancelled' });

    case MSG.SKIP: {
      const r = await mutate(tabId, entry, (room) => LetterEngine.skip(room), { kind: 'cancelled' });
      // 잠근 상태면 입력창에 질문이 들어가 있다 → 비워서 옛 질문이 실수로 전송되지 않게
      if (r.ok && r.wasLocked && entry.frameId !== undefined) {
        await sendTo(tabId, entry.frameId, { type: MSG.FILL_TEXT, text: '' });
      }
      return { ok: r.ok, error: r.error };
    }

    case MSG.LOAD_SAMPLE:
      return mutate(tabId, entry, (room) => ({ room: LetterEngine.sampleRoom(room) }));

    default:
      return { ok: false, error: ERR.BAD_INPUT };
  }
}

// 왜 한 줄로 세우나: 답장 감지와 버튼 클릭이 동시에 오면 둘 다 '옛 상태'를 읽고 써서 하나가 사라진다.
let queue = Promise.resolve();
function serial(fn) {
  const p = queue.then(fn);
  queue = p.catch(() => {});
  return p;
}

// 왜 return true: 응답을 비동기로 보내려면 채널을 열어 둬야 한다
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  serial(() => handle(msg, sender)).then(sendResponse, (e) => sendResponse({ ok: false, error: String(e && e.message) }));
  return true;
});
