// styles.js — 패널·편지 무대 CSS. closed Shadow DOM 안에만 들어가서 제타 화면 CSS와 섞이지 않는다.
// 톤: 무채색 다크 + 포인트 연핑크(--pink) 하나 + 얇은 선. 색을 바꾸려면 :host 변수만 고치면 된다.

const LETTER_CSS = `
:host { all: initial; }
* { box-sizing: border-box; margin: 0; padding: 0; }
.root {
  --bg: #121214; --card: #17171a; --chip: #1f1f24; --line: rgba(255,255,255,.11); --line2: rgba(255,255,255,.07);
  --text: #f2f2f5; --sub: #a0a0a8; --muted: #6a6a72; --pink: #f3b6c6; --pink-a: rgba(243,182,198,.08); --pink-b: rgba(243,182,198,.65);
  font-family: Pretendard, 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif;
  color: var(--text); font-size: 13px; line-height: 1.5; -webkit-font-smoothing: antialiased;
}
button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
button:disabled { cursor: default; opacity: .4; }
textarea { font: inherit; color: var(--text); }

/* ── 우하단 편지 버튼 + 진행 중 알약 */
.fab { position: fixed; right: 20px; bottom: 112px; z-index: 2147483000; width: 44px; height: 44px; border-radius: 50%;
  background: var(--card); border: 1px solid rgba(255,255,255,.14); display: none; align-items: center; justify-content: center;
  box-shadow: 0 8px 24px rgba(0,0,0,.45); transition: transform .2s ease, border-color .2s ease; }
.fab:hover { transform: translateY(-2px); border-color: rgba(255,255,255,.28); }
.fab.show { display: flex; }
.fab .dot { position: absolute; top: 9px; right: 9px; width: 6px; height: 6px; border-radius: 50%; background: var(--pink);
  box-shadow: 0 0 8px var(--pink); display: none; animation: blink 2.4s ease-in-out infinite; }
.fab.has-letter .dot { display: block; }
@keyframes blink { 50% { opacity: .35; } }
.pill { position: fixed; right: 74px; bottom: 118px; z-index: 2147483000; height: 32px; padding: 0 14px; border-radius: 16px;
  background: var(--card); border: 1px solid var(--line); font-size: 12px; color: var(--sub); display: none; align-items: center; gap: 8px;
  box-shadow: 0 8px 24px rgba(0,0,0,.4); }
.pill.show { display: flex; }
.pill i { width: 5px; height: 5px; border-radius: 50%; background: var(--pink); animation: blink 1.2s infinite; }

/* ── 사이드 패널 */
.panel { position: fixed; top: 0; right: 0; bottom: 0; width: 360px; z-index: 2147483001; background: var(--bg);
  border-left: 1px solid var(--line2); padding: 20px 18px; display: flex; flex-direction: column;
  transform: translateX(100%); transition: transform .32s cubic-bezier(.22,1,.36,1); box-shadow: -24px 0 60px rgba(0,0,0,.4); }
.panel.open { transform: translateX(0); }
.ph { display: flex; justify-content: space-between; align-items: center; }
.ph h2 { font-size: 16px; font-weight: 500; }
.x { width: 28px; height: 28px; border-radius: 50%; color: var(--muted); font-size: 16px; }
.x:hover { color: var(--text); background: var(--line2); }
.tabs { display: flex; gap: 18px; margin-top: 18px; border-bottom: 1px solid var(--line2); }
.tabs button { padding-bottom: 10px; color: var(--muted); font-size: 12.5px; border-bottom: 1px solid transparent; margin-bottom: -1px; }
.tabs button.on { color: var(--text); border-bottom-color: var(--pink); }
.pbody { flex: 1; overflow-y: auto; margin: 0 -18px; padding: 0 18px 20px; scrollbar-width: thin; scrollbar-color: #2a2a30 transparent; }
.today { margin-top: 18px; border: 1px solid var(--line); border-radius: 14px; padding: 20px; background: var(--card); }
.today .k { font-size: 10.5px; letter-spacing: 1.5px; color: var(--muted); display: flex; align-items: center; gap: 8px; }
.today .k b { width: 6px; height: 6px; border-radius: 50%; background: var(--pink); box-shadow: 0 0 6px var(--pink); }
.today h3 { font-size: 16px; font-weight: 500; margin: 10px 0 4px; }
.today p { color: var(--muted); font-size: 12px; }
.btn { width: 100%; height: 42px; border-radius: 21px; background: var(--text); color: #121214; font-size: 13px; margin-top: 16px;
  transition: transform .15s ease, opacity .15s ease; }
.btn:hover:not(:disabled) { transform: translateY(-1px); }
.btn2 { width: 100%; height: 38px; border-radius: 19px; border: 1px solid rgba(255,255,255,.14); font-size: 12.5px; margin-top: 10px; color: var(--text); }
.btn2:hover { border-color: rgba(255,255,255,.3); }
.link { font-size: 11.5px; color: var(--muted); text-decoration: underline; text-underline-offset: 3px; }
.link:hover { color: var(--sub); }
.stats { display: flex; margin: 18px 0 6px; }
.stats div { flex: 1; font-size: 10.5px; color: var(--muted); letter-spacing: .5px; }
.stats b { display: block; font-size: 22px; font-weight: 400; color: var(--text); margin-top: 4px; letter-spacing: 0; }
.stats b.pk { color: var(--pink); }
.ent { padding: 15px 0; border-bottom: 1px solid var(--line2); }
.ent:last-child { border-bottom: 0; }
.et { display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; color: var(--muted); letter-spacing: .5px; }
.tag { display: flex; align-items: center; gap: 6px; }
.tag i { width: 6px; height: 6px; border-radius: 50%; }
.tag.t-same i { background: var(--pink); box-shadow: 0 0 6px var(--pink); }
.tag.t-diff i { background: #5a5a62; }
.tag.t-free i { border: 1px solid #8a8a92; }
.eq { font-size: 13.5px; margin: 7px 0 5px; color: #ececf0; }
.ea { font-size: 11.5px; color: #8a8a92; line-height: 1.6; word-break: keep-all; }
.ea em { font-style: normal; color: var(--sub); }
.empty { text-align: center; color: var(--muted); font-size: 12px; padding: 48px 0 8px; }
.notice { font-size: 11.5px; color: var(--pink); margin-top: 10px; min-height: 1em; }

/* ── 편지 무대 (화면 전체) */
.stage { position: fixed; inset: 0; z-index: 2147483002; display: none; align-items: center; justify-content: center; }
.stage.show { display: flex; }
.dim { position: absolute; inset: 0; background: rgba(6,6,8,.55); backdrop-filter: blur(2px); opacity: 0; transition: opacity .3s ease; }
.stage.show .dim { opacity: 1; }
/* 왜 감싸는 상자를 따로: 가운데 정렬은 flex가 하고, 애니메이션 transform은 안쪽 요소만 건드린다.
   (한 요소에 translate(-50%)로 정렬하고 animate로 transform을 덮으면 위치가 튄다) */
.slot { position: relative; width: min(400px, calc(100vw - 40px)); }

.env { position: absolute; left: 50%; top: 50%; width: 220px; height: 140px; margin: -70px 0 0 -110px; perspective: 700px; }
.env .back, .env .front { position: absolute; inset: 0; border-radius: 10px; }
.env .back { z-index: 0; background: #1b1b1f; border: 1px solid var(--line); }
.env .paper { z-index: 1; position: absolute; left: 14px; right: 14px; top: 12px; height: 110px; border-radius: 6px; background: var(--card);
  border: 1px solid var(--line); padding: 14px; font-size: 10px; letter-spacing: 1.5px; color: var(--muted); }
.env .paper span { display: block; width: 60%; height: 1px; background: var(--line); margin-top: 12px; }
.env .paper span + span { width: 40%; }
.env .front { z-index: 2; background: linear-gradient(180deg, #1d1d22, #19191d); border: 1px solid var(--line);
  clip-path: polygon(0 34%, 50% 70%, 100% 34%, 100% 100%, 0 100%); }
.env .flap { z-index: 3; position: absolute; left: 0; right: 0; top: 0; height: 72%; transform-origin: top center;
  background: #202026; clip-path: polygon(0 0, 100% 0, 50% 100%); border-radius: 10px 10px 0 0; }
.env .flap::after { content: ''; position: absolute; inset: 0; clip-path: polygon(0 0, 100% 0, 50% 100%);
  background: linear-gradient(180deg, transparent 60%, rgba(243,182,198,.12)); }
.env .seal { z-index: 4; position: absolute; left: 50%; top: 62%; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%;
  border: 1px solid var(--pink-b); box-shadow: 0 0 10px rgba(243,182,198,.35); }

.card { position: relative; background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 20px;
  box-shadow: 0 24px 60px rgba(0,0,0,.55); }
.meta { display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; letter-spacing: 1.5px; color: var(--muted); }
.meta .v { color: var(--pink); }
.meta .v.diff { color: #9a9aa3; }
.seg { display: inline-flex; border: 1px solid rgba(255,255,255,.09); border-radius: 8px; overflow: hidden; font-size: 10.5px; letter-spacing: 0; }
.seg span { padding: 4px 9px; color: var(--muted); }
.seg span.on { background: rgba(255,255,255,.07); color: #e4e4e8; }
.hr { height: 1px; background: var(--line2); margin: 14px 0; }
.q { font-size: 16px; line-height: 1.55; word-break: keep-all; }
.q.small { font-size: 13px; color: var(--sub); }
.hint { font-size: 11.5px; color: var(--muted); margin-top: 6px; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 16px; }
.ch { position: relative; text-align: left; background: var(--chip); border: 1px solid rgba(255,255,255,.09); border-radius: 10px;
  padding: 12px; font-size: 12.5px; line-height: 1.5; color: #e4e4e8; min-height: 78px; word-break: keep-all;
  transition: border-color .18s ease, background .18s ease, transform .18s ease; }
.ch:hover { border-color: rgba(255,255,255,.2); }
.ch small { display: block; font-size: 10px; letter-spacing: 1px; color: var(--muted); margin-bottom: 6px; }
.ch.sel { border-color: var(--pink-b); background: var(--pink-a); }
.ch.sel small { color: var(--pink); }
.ch svg { position: absolute; right: 10px; top: 10px; opacity: 0; transition: opacity .2s ease; }
.ch.sel svg { opacity: 1; }
.free { width: 100%; height: 92px; margin-top: 16px; resize: none; background: var(--chip); border: 1px solid rgba(255,255,255,.09);
  border-radius: 10px; padding: 12px; font-size: 12.5px; outline: none; }
.free:focus { border-color: var(--pink-b); }
.count { text-align: right; font-size: 10.5px; color: var(--muted); margin-top: 4px; }
.sub { text-align: center; font-size: 11px; color: var(--muted); margin-top: 10px; }
.row { display: flex; justify-content: space-between; align-items: center; margin-top: 14px; }
.mini { height: 32px; padding: 0 14px; border-radius: 16px; border: 1px solid rgba(255,255,255,.14); font-size: 12px; }
.mini.solid { background: var(--text); color: #121214; border-color: transparent; }
.mini:hover:not(:disabled) { border-color: rgba(255,255,255,.3); }

.wait { display: flex; align-items: center; gap: 10px; margin-top: 16px; padding: 12px; border-radius: 10px; background: var(--chip);
  font-size: 12px; color: var(--sub); }
.wait .bar { position: relative; flex: 0 0 28px; height: 1px; background: var(--line); overflow: hidden; }
.wait .bar::after { content: ''; position: absolute; top: 0; left: -40%; width: 40%; height: 1px; background: var(--pink);
  box-shadow: 0 0 6px var(--pink); animation: run 1.3s ease-in-out infinite; }
@keyframes run { to { left: 100%; } }
.manual { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line2); }
.manual p { font-size: 11.5px; color: var(--muted); margin-bottom: 8px; }
.ab { display: flex; gap: 8px; }
.ab button { flex: 1; height: 34px; border-radius: 9px; border: 1px solid rgba(255,255,255,.1); background: var(--chip); font-size: 12px; }
.ab button.on, .ab button:hover { border-color: var(--pink-b); color: var(--pink); }

.led { display: flex; flex-direction: column; align-items: center; gap: 8px; margin: 6px 0 2px; }
.led svg { overflow: visible; transform-origin: center; }
.led .label { font-size: 12px; color: rgba(243,182,198,.9); opacity: 0; transform: translateY(4px); transition: opacity .4s ease, transform .4s ease; }
.led .label.on { opacity: 1; transform: none; }
.led .label.grey { color: var(--sub); }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; background: var(--line2); border: 1px solid var(--line2);
  border-radius: 10px; overflow: hidden; margin-top: 14px; }
.pair div { background: var(--card); padding: 11px; font-size: 12px; line-height: 1.5; color: #dcdce0; word-break: keep-all; }
.pair small { display: block; font-size: 10px; letter-spacing: 1px; color: var(--muted); margin-bottom: 4px; }
.pair div.hit { background: linear-gradient(180deg, rgba(243,182,198,.06), transparent); }
.qt { font-size: 12px; color: var(--sub); line-height: 1.6; margin-top: 12px; padding-left: 10px; border-left: 1px solid rgba(243,182,198,.5); word-break: keep-all; }

.toast { position: fixed; left: 50%; bottom: 120px; z-index: 2147483003; transform: translate(-50%, 8px); opacity: 0; pointer-events: none;
  background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 9px 16px; font-size: 12px; color: var(--text);
  transition: opacity .25s ease, transform .25s ease; box-shadow: 0 8px 24px rgba(0,0,0,.45); }
.toast.on { opacity: 1; transform: translate(-50%, 0); }
.toast b { color: var(--pink); font-weight: 400; }

/* ── 확인 팝업 */
.dlg-wrap { position: fixed; inset: 0; z-index: 2147483003; display: flex; align-items: center; justify-content: center; }
.dlg-wrap .dim { opacity: 1; }
.dlg { position: relative; width: 300px; padding: 22px 20px 18px; border-radius: 16px; background: var(--card);
  border: 1px solid var(--line); box-shadow: 0 20px 60px rgba(0,0,0,.5); animation: dlgIn .22s ease-out; }
.dlg h4 { margin: 0; font-size: 14.5px; font-weight: 600; color: var(--text); }
.dlg blockquote { margin: 12px 0 0; padding-left: 10px; border-left: 1px solid var(--pink-b); font-size: 12.5px; color: var(--sub); line-height: 1.55; }
.dlg p { margin: 8px 0 0; font-size: 12px; color: var(--muted); line-height: 1.5; }
.dlg-row { display: flex; gap: 8px; margin-top: 18px; }
.dlg-row .btn, .dlg-row .btn2 { margin-top: 0; height: 38px; font-size: 12.5px; }
@keyframes dlgIn { from { opacity: 0; transform: translateY(6px) scale(.98); } }

@media (prefers-reduced-motion: reduce) { * { animation-duration: .01ms !important; transition-duration: .01ms !important; } }
`;
