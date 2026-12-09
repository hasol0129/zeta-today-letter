// stage.js — 화면 가운데 편지 무대. 진행 단계(pending.stage)에 따라 카드 하나를 그린다.
//   drawn    → 질문 카드 (내 답 고르기)
//   locked   → 기다림 카드 (입력창의 질문을 보내 주세요)
//   asked    → 기다림 카드 (캐릭터 답 기다리는 중 + 직접 적기)
//   answered → 결과 카드 (LED 하트 / 엇갈림 / 애매 + 다이어리에 남기기)
// 실행 위치: zeta-ai.io top 페이지 (Dom.shell 안)
// 하지 않는 것: 저장·통신. 버튼은 전부 actions 콜백으로 top.js에 넘긴다.

const Stage = (() => {
  const { h, svg, ICON, shortDate } = Dom;
  let stageEl, slot, actions = {};
  let room = null;
  let shownKey = '';            // 지금 그려진 카드의 '종류+판정'. 같으면 다시 그리지 않는다 (애니메이션 중복 방지)
  let local = { sel: null, text: '', manualOpen: false, fixOpen: false, manualSel: null };
  let timeoutTimer = null;

  function mount(root, callbacks) {
    actions = callbacks;
    slot = h('div', { class: 'slot' });
    stageEl = h('div', { class: 'stage' }, h('div', { class: 'dim', onclick: () => hide() }), slot);
    root.append(stageEl);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) hide(); });
  }

  const isOpen = () => stageEl.classList.contains('show');
  const pending = () => room && room.pending;
  const charName = () => (room && room.charName) || '캐릭터';
  const nextNo = () => (room ? room.entries.reduce((m, e) => Math.max(m, e.no), 0) + 1 : 1);
  const today = () => shortDate(LetterEngine.dateKey());
  const keyOf = (p) => (p ? [p.qid, p.stage, p.verdict, p.charChoice].join('|') : '');

  // 새 편지: 버튼 자리에서 봉투가 날아와 열린 다음 질문 카드로 바뀐다
  async function openLetter(nextRoom, fromRect) {
    room = nextRoom;
    resetLocal();
    stageEl.classList.add('show');
    const env = envelope();
    slot.replaceChildren(env);
    await Motion.flyIn(env, fromRect);
    await Motion.openEnvelope(env);
    const card = build(pending());
    card.style.opacity = '0';
    slot.append(card);
    shownKey = keyOf(pending());
    card.style.opacity = '';
    await Motion.revealCard(env, card);
    env.remove();
  }

  // 이어서 보기 (비행 없이 카드만)
  function show(nextRoom) {
    room = nextRoom;
    if (!pending()) return;
    stageEl.classList.add('show');
    paint(true);
  }

  // 방 상태가 바뀌면 (답 도착, 판정 바꾸기 등) 열려 있을 때만 다시 그린다
  function update(nextRoom) {
    room = nextRoom;
    if (!isOpen()) return;
    if (!pending()) { hide(); return; }
    if (keyOf(pending()) !== shownKey) paint(false);
  }

  function paint(force) {
    const p = pending();
    const key = keyOf(p);
    if (!force && key === shownKey) return;
    const sameStage = shownKey.split('|')[1] === p.stage;
    if (!sameStage) { local.manualOpen = false; local.fixOpen = false; }
    shownKey = key;
    const card = build(p);
    slot.replaceChildren(card);
    if (!sameStage || force) Motion.enter(card);
    afterPaint(card, p);
  }

  function hide() {
    stageEl.classList.remove('show');
    slot.replaceChildren();
    shownKey = '';
    clearTimeout(timeoutTimer);
    if (actions.onHide) actions.onHide();
  }

  function resetLocal() {
    local = { sel: null, text: '', manualOpen: false, fixOpen: false, manualSel: null };
  }

  function rerender() {
    const card = build(pending());
    slot.replaceChildren(card);
    afterPaint(card, pending(), true);
  }

  // ── 카드 고르기
  function build(p) {
    if (p.stage === STAGE.DRAWN) return questionCard(p);
    if (p.stage === STAGE.ANSWERED) return resultCard(p);
    return waitCard(p);
  }

  // 결과 카드는 그려진 뒤에 모션을 튼다 (요소가 화면에 붙어 있어야 길이·좌표를 잴 수 있다)
  function afterPaint(card, p, quiet) {
    clearTimeout(timeoutTimer);
    if (p.stage === STAGE.ANSWERED && !quiet) {
      const fx = card.querySelector('[data-fx]');
      const label = card.querySelector('.led .label');
      if (p.verdict === VERDICT.SAME && fx) Motion.heart(fx, label);
      if (p.verdict === VERDICT.DIFF && fx) Motion.apart(fx, label, card);
    }
    if (p.stage === STAGE.ANSWERED && quiet) {
      const label = card.querySelector('.led .label');
      if (label) label.classList.add('on');
    }
    // 오래 기다렸는데 답을 못 잡았으면 [직접 적기]를 열어 준다
    if (p.stage === STAGE.ASKED && !local.manualOpen) {
      const left = TIMING.answerTimeoutMs - (Date.now() - (p.askedAt || Date.now()));
      timeoutTimer = setTimeout(() => { local.manualOpen = true; local.timedOut = true; rerender(); }, Math.max(0, left));
    }
  }

  function meta(p, right) {
    const left = (p.daily ? "TODAY'S LETTER" : 'ONE MORE') + ' · NO.' + nextNo() + ' · ' + today();
    return h('div', { class: 'meta' }, h('span', null, left), right);
  }

  // ── ① 질문 카드
  function questionCard(p) {
    const seg = h('div', { class: 'seg' },
      h('span', { class: p.type === 'choice' ? 'on' : '' }, '선택'),
      h('span', { class: p.type === 'free' ? 'on' : '' }, '서술'));
    const ask = h('button', { class: 'btn', disabled: !ready(p), onclick: () => actions.onLock(p.type === 'choice' ? local.sel : local.text) },
      josaTo(charName()) + ' 물어보기');

    let input;
    if (p.type === 'choice') {
      const opt = (k, text) => h('button', {
        class: 'ch' + (local.sel === k ? ' sel' : ''),
        onclick: (e) => {
          local.sel = k;
          e.currentTarget.parentElement.querySelectorAll('.ch').forEach((b) => b.classList.toggle('sel', b === e.currentTarget));
          ask.disabled = false;
        }
      }, h('small', null, k), text, svg(ICON.lock));
      input = h('div', { class: 'grid' }, opt('A', p.a), opt('B', p.b));
    } else {
      const counter = h('div', { class: 'count' }, local.text.length + ' / ' + LETTER.myFreeMax);
      const ta = h('textarea', { class: 'free', maxlength: String(LETTER.myFreeMax), placeholder: '내 답을 적어 주세요' });
      ta.value = local.text;
      ta.addEventListener('input', () => {
        local.text = ta.value;
        counter.textContent = ta.value.length + ' / ' + LETTER.myFreeMax;
        ask.disabled = !ta.value.trim();
      });
      // 왜 막나: 무대 위에서 친 글자가 제타 단축키(Enter 전송 등)로 새지 않게
      ta.addEventListener('keydown', (e) => e.stopPropagation());
      input = h('div', null, ta, counter);
    }

    return h('div', { class: 'card' },
      meta(p, seg),
      h('div', { class: 'hr' }),
      h('div', { class: 'q' }, p.q),
      h('div', { class: 'hint' }, '내 답은 잠겨서 ' + charName() + '에게 보이지 않아요'),
      input,
      ask,
      h('div', { class: 'sub' }, '질문이 입력창에 채워져요 · 보내기는 직접 눌러 주세요'),
      h('div', { class: 'row' },
        h('button', { class: 'link', onclick: () => actions.onSkip() }, '다른 질문으로'),
        h('button', { class: 'link', onclick: () => hide() }, '나중에 할게요')));
  }

  function ready(p) {
    return p.type === 'choice' ? Boolean(local.sel) : Boolean(local.text.trim());
  }

  // ── ② 기다림 카드
  function waitCard(p) {
    const locked = p.stage === STAGE.LOCKED;
    const myLine = p.type === 'choice' ? p.my + ' · ' + (p.my === 'A' ? p.a : p.b) : p.my;
    const status = locked
      ? '입력창에 질문을 넣었어요. 보내기를 누르면 ' + charName() + '의 답을 기다릴게요.'
      : local.timedOut ? '답을 찾지 못했어요. ' + charName() + '의 답을 직접 골라 주세요.' : charName() + '의 답을 기다리는 중';

    return h('div', { class: 'card' },
      meta(p, h('span', { class: 'v' }, locked ? 'READY' : 'WAITING')),
      h('div', { class: 'hr' }),
      h('div', { class: 'q small' }, p.q),
      h('div', { class: 'pair' },
        h('div', null, h('small', null, '나 · 잠금'), myLine),
        h('div', null, h('small', null, charName()), '…')),
      h('div', { class: 'wait' }, h('span', { class: 'bar' }), status),
      local.manualOpen ? manualForm(p) : null,
      h('div', { class: 'row' },
        h('button', { class: 'link', onclick: () => actions.onRefill() }, '입력창에 다시 넣기'),
        local.manualOpen
          ? h('button', { class: 'mini', onclick: () => hide() }, '닫기')
          : h('button', { class: 'mini', disabled: locked, onclick: () => { local.manualOpen = true; rerender(); } }, '직접 적기')));
  }

  // 자동 감지가 안 될 때: 선택형은 A/B 버튼, 서술형은 캐릭터 대사를 붙여 넣는 칸
  function manualForm(p) {
    if (p.type === 'choice') {
      return h('div', { class: 'manual' },
        h('p', null, charName() + '의 선택은?'),
        h('div', { class: 'ab' },
          h('button', { onclick: () => actions.onManual({ choice: 'A' }) }, 'A · ' + p.a),
          h('button', { onclick: () => actions.onManual({ choice: 'B' }) }, 'B · ' + p.b)));
    }
    const ta = h('textarea', { class: 'free', style: 'height:70px;margin-top:0', placeholder: charName() + '의 답을 붙여 넣거나 적어 주세요' });
    ta.addEventListener('keydown', (e) => e.stopPropagation());
    return h('div', { class: 'manual' },
      h('p', null, charName() + '의 답'),
      ta,
      h('div', { class: 'row', style: 'margin-top:8px;justify-content:flex-end' },
        h('button', { class: 'mini solid', onclick: () => { if (ta.value.trim()) actions.onManual({ text: ta.value }); } }, '이 답으로 보기')));
  }

  // ── ③ 결과 카드
  function resultCard(p) {
    const label = {
      [VERDICT.SAME]: h('span', { class: 'v' }, 'MATCH'),
      [VERDICT.DIFF]: h('span', { class: 'v diff' }, 'MISMATCH'),
      [VERDICT.UNSURE]: h('span', { class: 'v diff' }, '?'),
      [VERDICT.FREE]: h('span', { class: 'v' }, 'ANSWER')
    }[p.verdict];

    const pick = (k) => (k ? k + ' · ' + (k === 'A' ? p.a : p.b) : '?');
    const same = p.verdict === VERDICT.SAME;
    const pair = p.type === 'choice'
      ? h('div', { class: 'pair' },
        h('div', { class: same ? 'hit' : '' }, h('small', null, '나'), pick(p.my)),
        h('div', { class: same ? 'hit' : '' }, h('small', null, charName()), pick(p.charChoice)))
      : h('div', { class: 'pair' },
        h('div', null, h('small', null, '나'), p.my),
        h('div', null, h('small', null, charName()), p.charText || '…'));

    const canCommit = p.type === 'free' || Boolean(p.charChoice);
    return h('div', { class: 'card' },
      meta(p, label),
      p.type === 'free' ? h('div', null, h('div', { class: 'hr' }), h('div', { class: 'q small' }, p.q)) : effect(p),
      pair,
      p.type === 'choice' && p.charText ? h('div', { class: 'qt' }, '"' + p.charText + '"') : null,
      local.fixOpen && p.type === 'choice' && p.verdict !== VERDICT.UNSURE ? fixForm(p) : null,
      h('div', { class: 'row' },
        p.type === 'choice' && p.verdict !== VERDICT.UNSURE
          ? h('button', { class: 'link', onclick: () => { local.fixOpen = !local.fixOpen; rerender(); } }, '판정 바꾸기')
          : h('span'),
        h('button', { class: 'mini solid', disabled: !canCommit, onclick: () => actions.onCommit() }, '다이어리에 남기기')));
  }

  // 같은 답 → LED 하트, 다른 답 → 멀어지는 두 점, 애매 → 유저에게 묻기
  function effect(p) {
    if (p.verdict === VERDICT.SAME) {
      return h('div', { class: 'led' },
        svg(`<svg data-fx viewBox="0 0 120 110" width="96" height="88" style="margin-top:10px">
          <defs><filter id="zl-glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.4" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
          <path class="h-fill" d="M60 96 C60 96 14 66 14 35 C14 20 26 10 40 10 C49 10 56 15 60 22 C64 15 71 10 80 10 C94 10 106 20 106 35 C106 66 60 96 60 96 Z" fill="#f3b6c6" opacity="0"/>
          <path class="h-line" d="M60 96 C60 96 14 66 14 35 C14 20 26 10 40 10 C49 10 56 15 60 22 C64 15 71 10 80 10 C94 10 106 20 106 35 C106 66 60 96 60 96 Z" fill="none" stroke="#f3b6c6" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" filter="url(#zl-glow)"/>
          <circle class="h-head" cx="60" cy="96" r="2.6" fill="#fff" filter="url(#zl-glow)"/></svg>`),
        h('span', { class: 'label' }, '같은 답을 골랐어요'));
    }
    if (p.verdict === VERDICT.DIFF) {
      return h('div', { class: 'led' },
        svg(`<svg data-fx viewBox="0 0 120 40" width="120" height="40" style="margin-top:14px">
          <line class="d-line" x1="26" y1="20" x2="94" y2="20" stroke="#6a6a72" stroke-dasharray="2 4" opacity=".6"/>
          <circle class="d-dot" cx="60" cy="20" r="3" fill="#f3b6c6"/><circle class="d-dot" cx="60" cy="20" r="3" fill="#a0a0a8"/></svg>`),
        h('span', { class: 'label grey' }, '다른 답을 골랐어요'));
    }
    // 애매: 판정을 유저에게 맡긴다
    return h('div', { class: 'manual', style: 'border-top:0;margin-top:14px;padding-top:0' },
      h('p', null, charName() + '의 답이 애매해요. 어느 쪽에 가까웠나요?'),
      h('div', { class: 'ab' },
        h('button', { onclick: () => actions.onOverride('A') }, 'A · ' + p.a),
        h('button', { onclick: () => actions.onOverride('B') }, 'B · ' + p.b)));
  }

  function fixForm(p) {
    return h('div', { class: 'manual' },
      h('p', null, charName() + '의 선택을 바로잡아 주세요'),
      h('div', { class: 'ab' },
        h('button', { class: p.charChoice === 'A' ? 'on' : '', onclick: () => actions.onOverride('A') }, 'A · ' + p.a),
        h('button', { class: p.charChoice === 'B' ? 'on' : '', onclick: () => actions.onOverride('B') }, 'B · ' + p.b)));
  }

  // 미니멀 봉투 (덮개·편지지·앞면·봉인)
  function envelope() {
    return h('div', { class: 'env' },
      h('div', { class: 'back' }),
      h('div', { class: 'paper' }, "TODAY'S LETTER", h('span'), h('span')),
      h('div', { class: 'front' }),
      h('div', { class: 'flap' }),
      h('div', { class: 'seal' }));
  }

  // '세이에게' — 에게는 받침과 상관없어서 그대로 붙인다
  const josaTo = (name) => name + '에게';

  return { mount, openLetter, show, update, hide, isOpen, cardEl: () => slot.querySelector('.card') };
})();
