// judge.js — 캐릭터 답장에서 A/B를 읽고, 다이어리에 남길 대사 한 줄을 뽑는다.
// 순수 함수만 있다 (DOM·저장·통신 없음) → node 테스트로 바로 검증된다.
// 왜 AI 없이 규칙으로: 익스텐션은 모델 속을 볼 수 없다. 대신 판정 근거를 유저가 볼 수 있게 단순하게 두고,
//   틀리면 [판정 바꾸기]로 1초 만에 고치게 한다. 고친 횟수는 판정 정확도 지표가 된다.

const Judge = {
  // 결과: 'A' | 'B' | null(애매)
  pickChoice(text, question) {
    if (!question || question.type !== 'choice') return null;
    const clean = this.normalize(text);
    if (!clean) return null;
    // 왜 지문을 먼저 걷나: 제타 답장은 '*한참 고민하더니 창밖을 본다*' 같은 지문으로 시작하는 일이 많다.
    //   지문이 길면 앞 60자 안에 A/B가 안 들어온다(v1 실측 실패 원인 후보). 말한 부분만 남기고 찾는다.
    const spoken = this.stripNarration(clean);

    // ① 앞부분에 A/B 글자가 '따로' 있으면 그걸로 (예: "A. 들어가서 기다려", "음… B지.")
    // 왜 앞부분만: 긴 답장 뒤쪽엔 영어 단어나 이니셜이 섞일 수 있다. 질문에 답하는 말은 보통 맨 앞에 온다.
    const head = this.letters(spoken.slice(0, LETTER.judgeHead));
    if (head.size === 1) return [...head][0];
    if (head.size === 2) return null; // "A도 좋고 B도…" → 애매

    // ② 앞에 없으면 전체에서 '고르는 말투'만 (예: "…그러니까 난 A야", "B로 할게")
    const said = this.letters(spoken, /(^|[^A-Za-z])([AB])(?=\s*(?:[.!,)~]|야|지|요|로|를|가|번|쪽|다|$))/g);
    if (said.size === 1) return [...said][0];
    if (said.size === 2) return null;

    // ③ 글자가 없으면 선택지 단어 조각으로 (예: "카페 들어가서 기다릴게" → A)
    //   평소 말투로 묻기 때문에 대부분의 답은 여기서 정해진다.
    const a = this.score(spoken, question.a);
    const b = this.score(spoken, question.b);
    if (a.score > b.score) return 'A';
    if (b.score > a.score) return 'B';
    // 동점이면 '나중에 말한 쪽' — "기다리냐 전화하냐… 당연히 기다리지"처럼 질문을 되읊고 끝에 답하는 경우가 많다.
    //   단, 마지막 언급이 답장 뒤쪽 절반에 있을 때만. 아니면 애매로 두고 유저가 고른다.
    if (a.score > 0 && a.last !== b.last) {
      const later = a.last > b.last ? a : b;
      if (later.last >= spoken.length / 2) return later === a ? 'A' : 'B';
    }
    return null;
  },

  // 따로 떨어진 A/B 글자 모으기. 기본 규칙은 '앞뒤가 영문자가 아닌 A/B' (Baby의 B는 제외)
  letters(text, re = /(^|[^A-Za-z])([AaBb])(?![A-Za-z])/g) {
    const found = new Set();
    let m;
    while ((m = re.exec(text)) !== null) found.add(m[2].toUpperCase());
    return found;
  },

  // *지문*, (지문) 을 걷어낸다. 다 걷었더니 비면 원문을 쓴다.
  stripNarration(text) {
    const out = text.replace(/\*[^*]*\*/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    return out || text;
  },

  // 선택지 문장이 통째로 들어 있으면 +2, 단어 조각 하나당 +1, 바로 뒤에 부정어가 붙으면 -1
  //   ("전화는 안 해" → 전화 쪽 -1). last = 마지막으로 '긍정으로' 언급된 위치 (동점 처리용)
  score(text, option) {
    if (!option) return { score: 0, last: -1 };
    let score = text.includes(option.text) ? 2 : 0;
    let last = -1;
    (option.kw || []).forEach((k) => {
      let from = 0;
      let i;
      let counted = false;
      while ((i = text.indexOf(k, from)) !== -1) {
        const after = text.slice(i + k.length, i + k.length + LETTER.negWindow);
        const negative = /안\s|않|말고|싫|별로|못\s/.test(after);
        if (negative) score -= 1;
        else { if (!counted) { score += 1; counted = true; } last = Math.max(last, i); }
        from = i + k.length;
      }
    });
    return { score, last };
  },

  verdict(my, charChoice) {
    if (!charChoice) return VERDICT.UNSURE;
    return my === charChoice ? VERDICT.SAME : VERDICT.DIFF;
  },

  // 다이어리용 대사 한 줄.
  // 왜 따옴표 대사를 먼저: 제타 답장은 *지문*과 "대사"가 섞여 있다. 기록에 남길 건 캐릭터가 '한 말'이다.
  quote(text) {
    const clean = this.normalize(text);
    if (!clean) return '';
    const said = clean.match(/[“"「]([^”"」]{2,})[”"」]/g);
    let line = said
      ? said.map((s) => s.slice(1, -1).trim()).join(' ')
      : clean.replace(/\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim() || clean;
    // 맨 앞의 선택지 표시(A. / B)) 는 결과 카드에 따로 보여 주므로 뗀다
    line = line.replace(/^[AaBb][.)\s:]+/, '').trim();
    return this.cut(line, LETTER.quoteMax);
  },

  // 문장 끝(. ! ? …)에서 자르고, 없으면 글자 수로 자른다
  cut(text, max) {
    if (text.length <= max) return text;
    const part = text.slice(0, max);
    const end = Math.max(part.lastIndexOf('. '), part.lastIndexOf('! '), part.lastIndexOf('? '), part.lastIndexOf('… '));
    return end > max * 0.5 ? part.slice(0, end + 1) : part.trimEnd() + '…';
  },

  // 공백 정리 + 전각 문자 맞추기
  normalize(text) {
    return String(text || '')
      .replace(/[Ａａ]/g, 'A').replace(/[Ｂｂ]/g, 'B')   // 전각 Ａ/Ｂ
      .replace(/[ \t]+/g, ' ').trim();
  }
};
