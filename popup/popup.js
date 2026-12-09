// popup.js — 측정 숫자 보기 + 시연 도구.
// 핵심 지표 두 개:
//   답 자동 감지율 = 자동으로 잡은 답 / (자동 + 직접 적기)   → answerWatcher가 제타 화면을 얼마나 잘 읽나
//   판정 정확도    = 1 - 유저가 바꾼 판정 / 자동 판정한 수     → judge 규칙이 얼마나 맞나
const $ = (id) => document.getElementById(id);
const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '-');

async function load() {
  const res = await chrome.runtime.sendMessage({ type: MSG.GET_STATS });
  if (!res || !res.ok) return;
  const m = res.metrics;
  const n = (k) => m[k] || 0;
  $('entries').textContent = n(METRIC.COMMIT);
  $('same').textContent = n(METRIC.SAME);
  $('auto').textContent = pct(n(METRIC.AUTO_ANSWER), n(METRIC.AUTO_ANSWER) + n(METRIC.MANUAL_ANSWER));
  $('acc').textContent = pct(n(METRIC.JUDGED) - n(METRIC.OVERRIDE), n(METRIC.JUDGED));
  $('detail').textContent = '편지 ' + n(METRIC.OPEN) + ' · 질문 전송 ' + n(METRIC.ASKED) +
    ' · 자동 판정 ' + n(METRIC.JUDGED) + ' · 애매 ' + n(METRIC.UNSURE) + ' · 판정 수정 ' + n(METRIC.OVERRIDE);
}

$('reset').addEventListener('click', async () => {
  const res = await chrome.runtime.sendMessage({ type: MSG.RESET_TODAY });
  $('msg').textContent = res.ok ? '대화방을 새로고침하면 오늘의 편지가 다시 와요' : '대화방을 먼저 열어 주세요';
});
$('clear').addEventListener('click', async () => {
  if (!confirm('모든 방의 다이어리와 측정 숫자를 지울까요?')) return;
  await chrome.runtime.sendMessage({ type: MSG.CLEAR_ALL });
  $('msg').textContent = '지웠어요';
  load();
});
load();
