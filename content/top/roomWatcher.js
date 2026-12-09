// roomWatcher.js — 주소에서 대화방 id를 뽑고, 방을 옮기면 알려준다.
// 실행 위치: zeta-ai.io top 페이지. 실측 주소: /ko/rooms/{uuid}
// 왜 0.5초마다 주소를 비교하나: 제타는 Next.js라 방을 옮겨도 페이지가 새로 안 뜬다(주소만 바뀜).
//   Navigation API가 있으면 바로 잡고, 없는 경우를 대비해 가벼운 비교를 같이 둔다.

const RoomWatcher = {
  extract(pathname) {
    const m = String(pathname || '').match(/\/rooms\/([^/?#]+)/);
    return m ? m[1] : null;
  },

  watch(onChange) {
    let last = this.extract(location.pathname);
    const check = () => {
      const next = this.extract(location.pathname);
      if (next !== last) { last = next; onChange(next); }
    };
    if (window.navigation && navigation.addEventListener) navigation.addEventListener('navigatesuccess', check);
    window.addEventListener('popstate', check);
    setInterval(check, 500);
    return last;
  }
};
