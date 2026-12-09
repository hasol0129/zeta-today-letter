// dom.js — 화면 조각을 만드는 작은 도구 + closed Shadow DOM 껍데기.
// 왜 closed Shadow DOM: 제타 top 페이지엔 세션 녹화 도구(Clarity·Sentry Replay)가 있다(실측).
//   일반 DOM에 그리면 내 답·캐릭터 대사가 녹화에 섞일 수 있어서, 페이지 스크립트가 못 들어오게 닫아 둔다.
// 왜 글자는 textContent로만: 캐릭터 대사는 대화에서 읽어 온 글이라 <script> 같은 게 섞여도 실행되면 안 된다.

const Dom = (() => {
  function h(tag, attrs, ...children) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'disabled') e.disabled = Boolean(v);
      else e.setAttribute(k, v);
    });
    children.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) e.append(c); });
    return e;
  }

  // 아이콘·장식 SVG 전용. 고정된 그림만 넣는다 (대화 글자는 절대 여기로 넣지 않는다).
  function svg(markup) {
    const t = document.createElement('template');
    t.innerHTML = markup.trim();
    return t.content.firstChild;
  }

  const ICON = {
    envelope: (color, w = 18) => `<svg width="${w}" height="${Math.round(w * 0.72)}" viewBox="0 0 22 16"><rect x=".5" y=".5" width="21" height="15" rx="2.5" fill="none" stroke="${color}"/><path d="M1 1.5l10 7 10-7" fill="none" stroke="${color}"/></svg>`,
    lock: '<svg width="10" height="12" viewBox="0 0 10 12"><rect x=".5" y="5" width="9" height="6.5" rx="1.5" fill="none" stroke="#f3b6c6"/><path d="M2.5 5V3.5a2.5 2.5 0 015 0V5" fill="none" stroke="#f3b6c6"/></svg>'
  };

  // 페이지에 하나뿐인 껍데기. 패널·무대·토스트가 전부 이 안에 그려진다.
  function shell() {
    const host = document.createElement('div');
    host.id = 'zeta-letter-root';
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = LETTER_CSS;
    const root = h('div', { class: 'root' });
    shadow.append(style, root);
    document.documentElement.appendChild(host);
    return root;
  }

  // 12월 9일 → '12.09'
  const shortDate = (key) => (key ? key.slice(5).replace('-', '.') : '');

  // 받침 있으면 b, 없으면 a: josa('세이', '와', '과') → '세이와', josa('민준', '와', '과') → '민준과'
  function josa(name, a, b) {
    const code = name.charCodeAt(name.length - 1) - 0xac00;
    if (code < 0 || code > 11171) return name + a;
    return name + (code % 28 ? b : a);
  }

  return { h, svg, ICON, shell, shortDate, josa };
})();
