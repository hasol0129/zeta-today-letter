// domReader — 채팅 iframe 안에서 '지금 화면에 불러온 메시지'를 읽는다.
// 실행 위치: frame.pingpong.ai iframe (content script). 테스트 페이지에서도 그대로 쓴다.
// 하지 않는 것: 저장, 통신, DOM 수정. 읽기만 한다.
// 결과: { turns: [{ index, key, role, name, text }], loadedCount, gaps, characterName }

const DomReader = {
  // root를 받는 이유: 실제로는 document, 테스트에서는 fixture를 넣은 div를 넘긴다.
  read(root = document, maxTurns = 0) {
    const items = this.collectMessages(root);
    const characterName = this.readCharacterName(root);

    let turns = items.map((el) => {
      const role = this.detectRole(el);
      return {
        index: Number(el.getAttribute('data-index')),
        // key: 소설 '이번 화'가 지난 화 이후 대화만 쓰도록 마지막 메시지 위치를 기억하는 데 쓴다
        key: el.getAttribute('data-key'),
        role,
        name: this.nameOf(role, characterName),
        text: this.extractText(el),
      };
    });
    // 왜 빈 텍스트 제거: 이미지·로딩 표시만 있는 항목은 요약 재료가 아니다.
    turns = turns.filter((t) => t.text.length > 0);

    // maxTurns 0 = 전부. 기억 살리기처럼 '최근 N개'만 필요할 때 뒤에서 자른다.
    if (maxTurns > 0) turns = turns.slice(-maxTurns);

    return {
      turns,
      loadedCount: turns.length,
      gaps: this.countGaps(root),
      characterName,
    };
  },

  // 메시지 항목만 골라 index 순 정렬 + 중복 제거
  collectMessages(root) {
    const nodes = [...root.querySelectorAll(SELECTORS.messageItem)];
    // 왜 중복 제거: 가상 리스트는 스크롤 중에 같은 항목을 잠깐 두 번 그릴 수 있다. data-key가 고유 id다.
    const byKey = new Map();
    nodes.forEach((el) => {
      const key = el.getAttribute('data-key');
      if (!byKey.has(key)) byKey.set(key, el);
    });
    // 왜 정렬: DOM 순서가 화면 순서와 다를 수 있다(가상 리스트는 absolute 배치). data-index가 진짜 순서다.
    return [...byKey.values()].sort(
      (a, b) => Number(a.getAttribute('data-index')) - Number(b.getAttribute('data-index'))
    );
  },

  // 화자 판정: 아바타 버튼이 본문 앞이면 캐릭터, 뒤면 유저, 아바타가 없으면 캐릭터
  // 왜 클래스명·정렬 스타일이 아니라 '순서': Tailwind 클래스는 빌드마다 바뀌지만 DOM 순서는 화면 배치 그 자체다.
  // 왜 '아바타 없음 = 캐릭터': 실제 제타 13개 메시지 방 실측(2026-12-03)에서 유저 메시지 6개는 전부 아바타가 있었고,
  //   아바타 없는 6개는 전부 캐릭터의 긴 답장이었다(C U ? U ? … 로 번갈아 나옴). 제타는 캐릭터 아바타를 첫 메시지에만 그린다.
  detectRole(el) {
    const img = el.querySelector(SELECTORS.avatarImg);
    if (!img) return ROLE.CHARACTER;
    const avatar = img.closest('button');
    const firstText = this.firstTextNode(el, avatar);
    if (!firstText) return ROLE.UNKNOWN;

    // DOCUMENT_POSITION_FOLLOWING: 본문이 아바타 '뒤'에 있다 = 아바타가 앞 = 캐릭터
    const textAfterAvatar = Boolean(
      avatar.compareDocumentPosition(firstText) & Node.DOCUMENT_POSITION_FOLLOWING
    );
    const byOrder = textAfterAvatar ? ROLE.CHARACTER : ROLE.USER;

    // 한 번 더 확인: 화면 x좌표. 둘이 어긋나면 틀리게 확정하느니 unknown으로 넘긴다.
    const byPosition = this.roleByPosition(avatar, firstText);
    if (byPosition && byPosition !== byOrder) {
      console.warn('[zeta-ext] 화자 판정 불일치 (순서 vs 위치)', el.getAttribute('data-key'));
      return ROLE.UNKNOWN;
    }
    return byOrder;
  },

  // 아바타가 본문보다 왼쪽이면 캐릭터. 화면 밖이라 크기가 0이면 판단하지 않는다(null).
  roleByPosition(avatar, textNode) {
    const range = document.createRange();
    range.selectNodeContents(textNode);
    const textRect = range.getBoundingClientRect();
    const avatarRect = avatar.getBoundingClientRect();
    if (!avatarRect.width || !textRect.width) return null;
    return avatarRect.left < textRect.left ? ROLE.CHARACTER : ROLE.USER;
  },

  // 아바타 버튼 밖에 있는 첫 번째 '글자 있는' 텍스트 노드
  firstTextNode(el, avatar) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (node.textContent.trim() && !(avatar && avatar.contains(node))) return node;
      node = walker.nextNode();
    }
    return null;
  },

  // 왜 innerText: 줄바꿈(문단·지문 구분)을 화면 그대로 살린다. textContent는 줄바꿈이 사라진다.
  // 아바타 버튼에 이름 글자가 있으면 본문에 섞이므로 그 글자만 앞뒤에서 떼어 낸다.
  extractText(el) {
    let text = (el.innerText || '').trim();
    const img = el.querySelector(SELECTORS.avatarImg);
    const avatarText = img ? (img.closest('button').innerText || '').trim() : '';
    if (avatarText) {
      if (text.startsWith(avatarText)) text = text.slice(avatarText.length);
      if (text.endsWith(avatarText)) text = text.slice(0, -avatarText.length);
    }
    return text.replace(/\n{3,}/g, '\n\n').trim();
  },

  readCharacterName(root) {
    const header = root.querySelector(SELECTORS.headerProfile);
    if (!header) return '';
    // 헤더에 부가 정보가 붙어 있을 수 있어 첫 줄만 쓴다.
    return (header.innerText || '').split('\n')[0].trim();
  },

  // 왜 유저 이름을 안 쓰나: 페르소나 이름은 개인정보에 가까워 기본으로 가린다(settings.maskUserName).
  nameOf(role, characterName) {
    if (role === ROLE.CHARACTER) return characterName || '캐릭터';
    if (role === ROLE.USER) return '유저';
    return '';
  },

  // 끊긴 구간 수: 가상 리스트가 화면 밖 항목을 빼면 data-index가 건너뛴다.
  // 왜 메시지가 아니라 [data-index] 전체로 보나: 인트로·안내 항목도 번호를 차지해서, 메시지만 보면 가짜 끊김이 생긴다.
  countGaps(root) {
    const indices = [...new Set(
      [...root.querySelectorAll(SELECTORS.listItem)]
        .map((el) => Number(el.getAttribute('data-index')))
        .filter((n) => !Number.isNaN(n))
    )].sort((a, b) => a - b);
    let gaps = 0;
    for (let i = 1; i < indices.length; i += 1) {
      if (indices[i] - indices[i - 1] > 1) gaps += 1;
    }
    return gaps;
  },
};
