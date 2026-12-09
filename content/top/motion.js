// motion.js — 편지 비행·봉투 열림·LED 하트·엇갈림·다이어리로 날아가기 모션.
// 실행 위치: zeta-ai.io top 페이지 (Shadow DOM 안 요소에만 적용)
// 왜 Web Animations API(el.animate): CSS 클래스 토글로는 '버튼 위치에서 출발'처럼 그때그때 계산한 좌표를 못 쓴다.
//   animate()는 좌표를 JS로 넣을 수 있고, .finished(Promise)로 '날아온 다음 → 열기'를 순서대로 이을 수 있다.
// 숫자(시간·높이)는 각 함수 맨 위에 모아 뒀다. 손맛을 바꾸려면 거기만 고치면 된다.

const Motion = (() => {
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ms = (n) => (reduced() ? 1 : n);
  const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

  // ① 편지가 버튼 자리에서 포물선을 그리며 날아와 살짝 기운 채 착지
  async function flyIn(envEl, fromRect) {
    const DURATION = 820, ARC = 120, SPIN = -18;
    const to = center(envEl.getBoundingClientRect());
    const from = center(fromRect);
    const dx = from.x - to.x;
    const dy = from.y - to.y;
    // 포물선: 직선으로 줄어드는 거리 + 위로 솟는 높이(sin). 점 5개로 곡선을 근사한다.
    const at = (t, scale, rot) => ({
      transform: `translate(${dx * (1 - t)}px, ${dy * (1 - t) - ARC * Math.sin(Math.PI * t)}px) scale(${scale}) rotate(${rot}deg)`,
      opacity: t === 0 ? 0 : 1
    });
    await envEl.animate([
      at(0, 0.16, SPIN),
      { ...at(0.35, 0.55, SPIN * 0.4), offset: 0.3 },
      { ...at(0.75, 0.92, 6), offset: 0.7 },
      { transform: 'translate(0,0) scale(1.03) rotate(-2deg)', opacity: 1, offset: 0.88 },
      { transform: 'translate(0,0) scale(1) rotate(-1deg)', opacity: 1 }
    ], { duration: ms(DURATION), easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' }).finished;
  }

  // ② 봉투 덮개가 뒤로 젖혀지고, 편지지가 쑥 올라온다
  async function openEnvelope(envEl) {
    const FLAP = 420, PAPER = 460;
    const flap = envEl.querySelector('.flap');
    const paper = envEl.querySelector('.paper');
    const seal = envEl.querySelector('.seal');
    if (seal) seal.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms(160), fill: 'forwards' });
    // 왜 zIndex를 중간에 바꾸나: 덮개가 반쯤 넘어간 순간부터는 편지지 '뒤'에 있어야 편지지가 앞으로 올라오는 게 보인다.
    await flap.animate([
      { transform: 'rotateX(0deg)', zIndex: 3 },
      { transform: 'rotateX(90deg)', zIndex: 3, offset: 0.5 },
      { transform: 'rotateX(90deg)', zIndex: 0, offset: 0.51 },
      { transform: 'rotateX(180deg)', zIndex: 0 }
    ], { duration: ms(FLAP), easing: 'ease-in-out', fill: 'forwards' }).finished;
    await paper.animate([
      { transform: 'translateY(0)' },
      { transform: 'translateY(-64px)' }
    ], { duration: ms(PAPER), easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' }).finished;
  }

  // ③ 봉투는 위로 사라지고, 질문 카드가 그 자리에서 펼쳐진다
  async function revealCard(envEl, cardEl) {
    envEl.animate([{ opacity: 1, transform: 'translateY(0) scale(1)' }, { opacity: 0, transform: 'translateY(-24px) scale(1.08)' }],
      { duration: ms(260), easing: 'ease-out', fill: 'forwards' });
    await enter(cardEl, 60);
  }

  function enter(cardEl, delay = 0) {
    return cardEl.animate([
      { opacity: 0, transform: 'translateY(14px) scale(.97)' },
      { opacity: 1, transform: 'none' }
    ], { duration: ms(360), delay: ms(delay), easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }).finished;
  }

  // ④ 같은 답: 얇은 선이 하트를 따라 차오르고(빛나는 머리가 앞장선다) → 한 번 두근 → 빛가루
  function heart(svg, label) {
    const DRAW = 1400, BEAT = 520;
    const path = svg.querySelector('.h-line');
    const fill = svg.querySelector('.h-fill');
    const head = svg.querySelector('.h-head');
    const len = path.getTotalLength();
    path.style.strokeDasharray = String(len);
    path.style.strokeDashoffset = String(len);

    const draw = path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }],
      { duration: ms(DRAW), easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' });

    // 빛나는 머리 점: 선이 그려지는 끝을 따라간다 (선 진행률 = 애니메이션 진행률)
    const follow = () => {
      const t = draw.effect.getComputedTiming().progress;
      if (t === null) return;
      const p = path.getPointAtLength(len * t);
      head.setAttribute('cx', p.x);
      head.setAttribute('cy', p.y);
      if (t < 1) requestAnimationFrame(follow);
    };
    requestAnimationFrame(follow);

    return draw.finished.then(() => {
      head.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms(500), fill: 'forwards' });
      fill.animate([{ opacity: 0 }, { opacity: 0.14 }], { duration: ms(600), fill: 'forwards' });
      svg.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: 0.35 }, { transform: 'scale(1)' }],
        { duration: ms(BEAT), easing: 'ease-out' });
      sparkle(svg);
      label.classList.add('on');
    });
  }

  // 하트 주변으로 작은 빛가루 8개가 퍼졌다 사라진다
  function sparkle(svg) {
    const NS = 'http://www.w3.org/2000/svg';
    for (let i = 0; i < 8; i += 1) {
      const c = document.createElementNS(NS, 'circle');
      const a = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
      const r = 42 + Math.random() * 22;
      c.setAttribute('cx', 60); c.setAttribute('cy', 52); c.setAttribute('r', 1.2 + Math.random());
      c.setAttribute('fill', i % 3 ? '#f3b6c6' : '#ffffff');
      svg.appendChild(c);
      c.animate([
        { transform: 'translate(0,0)', opacity: 0 },
        { opacity: 1, offset: 0.2 },
        { transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px)`, opacity: 0 }
      ], { duration: ms(900 + Math.random() * 400), easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' })
        .finished.then(() => c.remove());
    }
  }

  // ⑤ 다른 답: 가운데서 만난 두 점이 양쪽으로 멀어지고 카드가 살짝 흔들린다
  function apart(svg, label, cardEl) {
    const dots = svg.querySelectorAll('.d-dot');
    const line = svg.querySelector('.d-line');
    dots[0].animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-34px)' }], { duration: ms(700), easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
    dots[1].animate([{ transform: 'translateX(0)' }, { transform: 'translateX(34px)' }], { duration: ms(700), easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
    line.animate([{ opacity: 0.6 }, { opacity: 0.15 }], { duration: ms(700), fill: 'forwards' });
    if (cardEl) {
      cardEl.animate([0, -5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: ms(380), delay: ms(260), easing: 'ease-in-out' });
    }
    setTimeout(() => label.classList.add('on'), ms(500));
  }

  // ⑥ 다이어리에 남기면 카드가 작아지며 편지 버튼 쪽으로 빨려 들어간다
  function flyTo(cardEl, toRect) {
    const from = center(cardEl.getBoundingClientRect());
    const to = center(toRect);
    return cardEl.animate([
      { transform: 'none', opacity: 1 },
      { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(.08) rotate(6deg)`, opacity: 0 }
    ], { duration: ms(560), easing: 'cubic-bezier(.55,0,.75,.3)', fill: 'forwards' }).finished;
  }

  // 버튼이 '받았다'고 한 번 튄다
  function bump(el) {
    el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: ms(360), easing: 'ease-out' });
  }

  return { flyIn, openEnvelope, revealCard, enter, heart, apart, flyTo, bump };
})();
