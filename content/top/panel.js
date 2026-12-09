// panel.js — 우하단 편지 버튼, 진행 중 알약, 사이드 패널(오늘의 편지 / 보관함), 토스트.
// 실행 위치: zeta-ai.io top 페이지 (Dom.shell 안)
// 하지 않는 것: 저장·통신. 버튼은 전부 actions 콜백으로 top.js에 넘긴다.

const Panel = (() => {
  const { h, svg, ICON, shortDate, josa } = Dom;
  let fab, pill, panel, body, notice, toastEl, toastTimer, rootEl;
  let actions = {};
  let room = null;
  let tab = 'today';

  function mount(root, callbacks) {
    actions = callbacks;
    rootEl = root;
    fab = h('button', { class: 'fab', title: '오늘의 편지', onclick: () => setOpen(!panel.classList.contains('open')) },
      svg(ICON.envelope('#e4e4e8')), h('span', { class: 'dot' }));
    pill = h('button', { class: 'pill', onclick: () => actions.onResume() });
    body = h('div', { class: 'pbody' });
    notice = h('div', { class: 'notice' });
    panel = h('aside', { class: 'panel' },
      h('div', { class: 'ph' }, h('h2', null, '오늘의 편지'), h('button', { class: 'x', title: '닫기', onclick: () => setOpen(false) }, '×')),
      h('div', { class: 'tabs' },
        h('button', { 'data-tab': 'today', onclick: () => switchTab('today') }, '오늘의 편지'),
        h('button', { 'data-tab': 'box', onclick: () => switchTab('box') }, '보관함')),
      body, notice);
    toastEl = h('div', { class: 'toast' });
    root.append(fab, pill, panel, toastEl);
    switchTab('today');
  }

  function setOpen(open) {
    panel.classList.toggle('open', open);
    if (open) { setNotice(''); render(); }
  }
  const isOpen = () => panel.classList.contains('open');

  function setVisible(visible) {
    fab.classList.toggle('show', visible);
    if (!visible) { panel.classList.remove('open'); pill.classList.remove('show'); }
  }

  function switchTab(next) {
    tab = next;
    panel.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.getAttribute('data-tab') === tab));
    render();
  }

  function setRoom(next) {
    room = next;
    render();
  }

  const charName = () => (room && room.charName) || '캐릭터';

  function render() {
    if (!body) return;
    const stats = room ? LetterEngine.stats(room) : { total: 0, same: 0, streak: 0, doneToday: false };
    fab.classList.toggle('has-letter', Boolean(room) && !stats.doneToday);
    renderPill();
    body.replaceChildren(...(tab === 'today' ? todayView(stats) : boxView(stats)));
  }

  // 질문을 채워 놓고 무대를 닫았을 때, 지금 뭘 기다리는지 버튼 옆에 알려 준다
  function renderPill() {
    const p = room && room.pending;
    const show = Boolean(p) && (p.stage === STAGE.LOCKED || p.stage === STAGE.ASKED) && fab.classList.contains('show');
    pill.classList.toggle('show', show);
    if (!show) return;
    pill.replaceChildren(h('i'), p.stage === STAGE.LOCKED ? '입력창의 질문을 보내 주세요' : charName() + '의 답을 기다리는 중');
  }

  function statsRow(stats) {
    return h('div', { class: 'stats' },
      h('div', null, '함께 쓴 장', h('b', null, String(stats.total))),
      h('div', null, '같은 답', h('b', { class: 'pk' }, String(stats.same))),
      h('div', null, '연속', h('b', null, stats.streak + '일')));
  }

  function todayView(stats) {
    const p = room && room.pending;
    let card;
    if (p) {
      const status = {
        [STAGE.DRAWN]: '아직 내 답을 고르지 않았어요',
        [STAGE.LOCKED]: '질문이 입력창에 있어요. 보내기를 눌러 주세요',
        [STAGE.ASKED]: charName() + '의 답을 기다리고 있어요',
        [STAGE.ANSWERED]: charName() + '의 답이 도착했어요'
      }[p.stage];
      card = h('div', { class: 'today' },
        h('div', { class: 'k' }, h('b'), p.daily ? "TODAY'S LETTER" : 'ONE MORE'),
        h('h3', null, p.q), h('p', null, status),
        h('button', { class: 'btn', onclick: () => actions.onResume() }, p.stage === STAGE.ANSWERED ? '결과 보기' : '이어서 하기'),
        h('div', { class: 'sub' }, h('button', { class: 'link', onclick: () => actions.onAnother() }, '다른 질문 받기')));
    } else if (!stats.doneToday) {
      card = h('div', { class: 'today' },
        h('div', { class: 'k' }, h('b'), "TODAY'S LETTER"),
        h('h3', null, '오늘의 편지가 도착했어요'),
        h('p', null, '같은 질문에 ' + josa(charName(), '와', '과') + ' 서로 몰래 답해요. 답이 같으면 마음이 통한 거예요.'),
        h('button', { class: 'btn', onclick: () => actions.onOpenLetter(true) }, '편지 열기'));
    } else {
      card = h('div', { class: 'today' },
        h('div', { class: 'k' }, 'DONE'),
        h('h3', null, '오늘의 편지를 나눴어요'),
        h('p', null, '내일 새 편지가 도착해요' + (stats.streak ? ' · ' + stats.streak + '일 연속' : '')),
        h('button', { class: 'btn2', onclick: () => actions.onOpenLetter(false) }, '질문 하나 더 받기'));
    }
    const recent = room ? room.entries.slice(0, 2) : [];
    return [
      card,
      statsRow(stats),
      recent.length ? h('div', { class: 'et', style: 'margin-top:14px' }, '최근 기록') : null,
      ...recent.map(entryView)
    ].filter(Boolean);
  }

  function boxView(stats) {
    if (!room || !room.entries.length) {
      return [
        statsRow(stats),
        h('div', { class: 'empty' }, '아직 쌓인 장이 없어요.', h('br'), '오늘의 편지를 열면 여기에 한 장씩 남아요.'),
        h('div', { class: 'sub' }, h('button', { class: 'link', onclick: () => actions.onSample() }, '예시 다이어리 불러오기'))
      ];
    }
    return [statsRow(stats), ...room.entries.map(entryView)];
  }

  function entryView(e) {
    const tag = {
      [VERDICT.SAME]: ['t-same', '같은 답'],
      [VERDICT.DIFF]: ['t-diff', '다른 답'],
      [VERDICT.FREE]: ['t-free', '서술']
    }[e.verdict] || ['t-free', ''];
    const quote = e.charText ? '"' + e.charText + '"' : '';
    let answer;
    if (e.type === 'choice') {
      const head = e.verdict === VERDICT.SAME ? '둘 다 ' + e.my : '나 ' + e.my + ' · ' + charName() + ' ' + e.charChoice;
      answer = h('div', { class: 'ea' }, h('em', null, head), quote ? ' — ' + quote : '');
    } else {
      answer = h('div', { class: 'ea' }, '나 — ' + e.my, h('br'), charName() + ' — ' + (quote || '(답 없음)'));
    }
    return h('div', { class: 'ent' },
      h('div', { class: 'et' }, h('span', null, 'NO.' + e.no + ' · ' + shortDate(e.date)),
        h('span', { class: 'tag ' + tag[0] }, h('i'), tag[1])),
      h('div', { class: 'eq' }, e.q),
      answer);
  }

  function setNotice(text) { if (notice) notice.textContent = text || ''; }

  function toast(text, strong) {
    toastEl.replaceChildren(text, strong ? h('b', null, ' ' + strong) : '');
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2600);
  }

  // 확인 팝업. 왜 브라우저 confirm()을 안 쓰나: 페이지 전체가 멈추고, 디자인 톤도 못 맞춘다.
  // buttons: [{ label, primary, onClick }]  바깥(어두운 곳)을 누르면 아무것도 안 하고 닫힌다.
  function dialog({ title, quote, sub, buttons }) {
    const close = () => wrap.remove();
    const box = h('div', { class: 'dlg' },
      h('h4', null, title),
      quote ? h('blockquote', null, quote) : null,
      sub ? h('p', null, sub) : null,
      h('div', { class: 'dlg-row' }, ...buttons.map((b) =>
        h('button', { class: b.primary ? 'btn' : 'btn2', onclick: () => { close(); if (b.onClick) b.onClick(); } }, b.label))));
    const wrap = h('div', { class: 'dlg-wrap' }, h('div', { class: 'dim', onclick: close }), box);
    rootEl.append(wrap);
  }

  return {
    mount, setRoom, setVisible, setOpen, isOpen, setNotice, toast, dialog,
    fabEl: () => fab,
    fabRect: () => fab.getBoundingClientRect()
  };
})();
