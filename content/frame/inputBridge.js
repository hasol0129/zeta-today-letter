// inputBridge — 제타 입력창(textarea)에 글을 채운다. (v0.5 코드 재사용)
// 전송은 항상 유저가 직접 한다. 여기서는 채우기만.
// 실행 위치: frame.pingpong.ai iframe (content script)
// 하지 않는 것: 전송, 클립보드 (클립보드는 top 패널이 유저 클릭 안에서 처리 — V3.2 변경 2)

const InputBridge = {
  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  },

  // 결과: { ok: true, method: 'native' | 'execCommand' } 또는 { ok: false, error }
  async fill(text, root = document) {
    const el = root.querySelector(SELECTORS.textarea);
    if (!el) return { ok: false, error: ERR.NO_TEXTAREA };

    // ① 네이티브 setter + input 이벤트 (PoC에서 이 방법으로 실제 전송까지 확인됨)
    this.fillNative(el, text);
    if (await this.valueStays(el, text)) return { ok: true, method: 'native' };

    // ② 예비: execCommand. 실제 타이핑과 비슷한 이벤트가 나서 ①이 막힐 때 대안이 된다.
    this.fillNative(el, '');
    this.fillExecCommand(el, text);
    if (await this.valueStays(el, text)) return { ok: true, method: 'execCommand' };

    return { ok: false, error: ERR.FILL_FAILED };
  },

  // 왜 value를 바로 넣지 않고 setter를 꺼내 쓰나:
  // React는 value 속성을 가로채서 '자기가 넣은 값'을 기억한다. el.value = x 로 넣으면 React가 변화를 못 알아채고
  // 다음 렌더에서 원래 값으로 되돌린다. 원형(prototype)의 setter로 넣고 input 이벤트를 쏘면 유저가 친 것처럼 인식한다.
  fillNative(el, text) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  },

  fillExecCommand(el, text) {
    el.focus();
    el.select();
    document.execCommand('insertText', false, text);
  },

  // 성공 기준 = 값 일치 (150ms 뒤 재확인). React가 값을 되돌리지 않았는지 본다.
  // 왜 전송 버튼 활성화는 안 보나: PoC 실측상 빈 입력에도 버튼이 켜져 있어 판별이 안 된다.
  async valueStays(el, text) {
    if (el.value !== text) return false;
    await this.sleep(TIMING.fillCheckMs);
    return el.value === text;
  },
};
