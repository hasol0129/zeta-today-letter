# zeta 오늘의 편지

> 매일 도착하는 편지 속 질문에 캐릭터와 함께 답하고, 마음이 통한 순간을 다이어리에 모아요.

제타(zeta-ai.io) 채팅 위에 얹는 크롬 익스텐션(Manifest V3). **AI·서버·제타 API 0**. 화면에 보이는 글자만 읽고, 입력창에 글을 채우기만 합니다. 전송은 항상 유저가 직접.

## 왜 만들었나
제타 공식 플러그인(일기·꿈·제타그램·웹툰 등)은 대부분 AI가 만든 걸 **구경**하는 형태입니다.
"오늘의 편지"는 유저와 캐릭터가 **같은 질문에 함께 답하는** 커플 문답(썸원 방식)입니다.
평소엔 버튼 하나만 떠 있고, 원할 때만 열어 씁니다. 매 턴 관리해야 하는 숙제는 없습니다.

## 한 판의 흐름
1. **편지 도착** — 우하단 편지 버튼에 분홍 점. 패널에서 [편지 열기] → 봉투가 버튼 자리에서 포물선으로 날아와 열림
2. **내 답 잠금** — 선택형(A/B) 또는 서술형. 내 답은 캐릭터에게 안 보임
3. **질문 보내기** — 화면엔 문답 카드로 보이지만, 입력창엔 **평소 말투 질문**이 채워짐 (예: "있잖아, 내가 30분 늦으면 넌 카페 들어가서 기다릴 거야, 아니면 바로 전화해서 물어볼 거야?"). 보내기는 유저가 직접
4. **답 감지** — 클릭·Enter가 아니라 **넣은 질문 문장이 새 말풍선으로 뜨면** '보냈다'로 보고, 그 뒤에 새로 생긴 답장 글자가 1.5초 멈추면(스트리밍 끝) 확정
5. **판정** — `*지문*`·`(지문)`을 걷어낸 뒤 ① 앞 60자에서 따로 쓰인 A/B → ② 전체에서 고르는 말투("A야", "B로 할게") → ③ 보기 단어 조각 점수(바로 뒤에 "안 해" 같은 부정어가 붙으면 반대로, 동점이면 끝쪽에 말한 쪽) → ④ 다 아니면 "애매"(유저가 고름). [판정 바꾸기]로 언제든 수정
6. **연출** — 같은 답: 얇은 LED 선이 하트를 그리고 한 번 두근 + 빛가루 / 다른 답: 두 점이 멀어지며 살짝 흔들림
7. **다이어리 한 장** — 카드가 편지 버튼으로 빨려 들어가며 저장. 보관함에서 방(캐릭터)별로 모아 봄

하루 한 통은 "오늘의 편지"(연속 일수에 들어감), 그 뒤로는 [질문 하나 더 받기]로 무제한.

![같은 답을 골랐을 때](screenshot.png)

## 아키텍처
![아키텍처](docs/architecture.png)

세 곳이 나뉘어 일합니다.
- **TOP (zeta-ai.io)** — 편지 버튼·패널·연출. closed Shadow DOM 안에서만 그림
- **IFRAME (frame.pingpong.ai)** — 채팅 말풍선 읽기, 입력창 채우기, 보냈는지·답장 감지
- **BACKGROUND (service worker)** — 저장소 주인 + 중계. 요청을 한 줄로 세워 처리하고 결과를 양쪽에 알림

top과 iframe은 직접 말하지 않고 항상 background를 거칩니다 (`DRAW`, `LOCK_ASK`, `FILL_TEXT`, `ASKED`, `ANSWER`, `COMMIT` …).

## 파이프라인
![파이프라인](docs/pipeline.png)

| 단계 | 메시지 | stage | 누가 |
|---|---|---|---|
| 편지 열기 | `DRAW` | drawn | 유저 |
| 내 답 잠금 | `LOCK_ASK` | locked | 유저 |
| 질문 채우기 | `FILL_TEXT` | | 익스텐션 |
| 전송 | (제타 원래 버튼) | | 유저 |
| 보냈는지 판단 | `ASKED` | asked | 익스텐션 |
| 답장 감지·판정 | `ANSWER` | answered | 익스텐션 |
| 연출·기록 | `COMMIT` | 다이어리 저장 | 익스텐션 |

답장을 못 잡으면 직접 적기(`MANUAL`), 판정이 틀리면 [판정 바꾸기](`OVERRIDE`), 안 보낸 질문은 넘기기(`SKIP`)·접기(`CANCEL`)로 막히지 않게 했습니다.

## 구조
```
manifest.json
shared/        어디서나 쓰는 순수 코드 (DOM·통신 없음 → node로 테스트)
  config.js        바뀔 수 있는 값 전부: 셀렉터·문구·시간·메시지 타입
  questions.js     기본 질문 30개 (선택형 20, 서술형 10)
  judge.js         A/B 판정, 다이어리용 대사 한 줄 뽑기
  letterEngine.js  한 판의 흐름 (drawn → locked → asked → answered → 기록), 통계 계산
background/
  background.js    저장소 주인 + top↔iframe 중계. 요청을 한 줄로 세워 처리
content/frame/   채팅 iframe (frame.pingpong.ai) 안
  domReader.js     말풍선 읽기
  inputBridge.js   입력창 채우기
  answerWatcher.js 질문 뒤 새 답장 감지 + 스트리밍 끝 판단
  frame.js         진입점: 질문 전송 감지, 답장 전달
content/top/     제타 top 페이지 (closed Shadow DOM)
  roomWatcher.js   방 id 감지
  styles.js        CSS (무채색 다크 + 포인트 #f3b6c6)
  dom.js           요소 만들기 도구 + Shadow DOM 껍데기
  motion.js        편지 비행·봉투 열림·LED 하트·엇갈림 모션 (Web Animations API)
  panel.js         편지 버튼·알약·패널(오늘의 편지/보관함)·토스트
  stage.js         가운데 편지 무대 (질문/기다림/결과 카드)
  top.js           진입점: 버튼 → background 요청
popup/           측정 숫자 + 시연 도구
tests/           판정·흐름 단위 테스트
```

**왜 이렇게 나눴나**
- 채팅은 다른 출처 iframe(frame.pingpong.ai) 안이라 top에서 못 읽음(실측) → content script 2종, background 경유 통신
- 저장은 background 한 곳에서만 → 패널과 채팅이 동시에 고쳐도 덮어쓰기 없음
- top 페이지엔 세션 녹화 도구가 있음(실측) → 패널은 closed Shadow DOM, 대화 글자는 textContent로만
- 저장소는 `TRUSTED_CONTEXTS`로 잠금 → 제타 페이지 쪽 스크립트가 다이어리를 못 읽음
- 다이어리엔 답장 원문이 아니라 **대사 한 줄(최대 90자)** 만 남김

## 측정 (팝업)
대화 원문 없이 이벤트 **횟수만** 셉니다.
- **답 자동 감지율** = 자동으로 잡은 답 / (자동 + 직접 적기) → answerWatcher가 제타 화면을 얼마나 잘 읽나
- **판정 정확도** = 1 − 유저가 바꾼 판정 / 자동 판정 수 → judge 규칙이 얼마나 맞나
- 그 외: 편지 열기, 질문 전송, 애매 판정, 남긴 장, 같은 답

## 설치·실행
빌드 과정 없음 (순수 HTML/CSS/JS).
1. 내려받기: `git clone https://github.com/hasol0129/zeta-today-letter.git` (또는 Code → Download ZIP 후 압축 풀기)
2. 크롬 주소창에 `chrome://extensions` → 오른쪽 위 **개발자 모드** 켜기
3. **압축해제된 확장 프로그램 로드** → 내려받은 `zeta-today-letter` 폴더 선택
4. [zeta-ai.io](https://zeta-ai.io) 로그인 → 대화방(`/ko/rooms/...`) 들어가기 → 오른쪽 아래 편지 버튼
5. 시연용: 보관함 → [예시 다이어리 불러오기], 확장 프로그램 팝업 → [오늘 편지 다시 받기]

코드를 고친 뒤에는 `chrome://extensions`에서 카드의 새로고침(↻) → 제타 탭 새로고침.

## 테스트
- `node tests/run-node.js` (또는 브라우저로 `tests/index.html` 열기) — 판정·지문 제거·부정어·대사 뽑기·흐름·연속 일수·날짜 **24개**
- 실제 제타에서 볼 것: 답장 스트리밍 끝 판단(1.5초)이 맞는지, 평소 말투 답을 단어 조각으로 얼마나 맞히는지(→ 팝업 지표)

## 고치기 쉬운 곳 (라이브 수정 포인트)
| 바꾸고 싶은 것 | 파일 |
|---|---|
| 질문 추가·수정 | `shared/questions.js` |
| 캐릭터에게 보내는 말투 | `shared/questions.js` → 각 질문의 `ask` |
| 판정 범위, 부정어 범위, 대사 길이 | `shared/config.js` → `LETTER` |
| 답장 기다리는 시간 | `shared/config.js` → `TIMING.stableMs`, `answerTimeoutMs` |
| 색 | `content/top/styles.js` 맨 위 변수 |
| 모션 속도·높이 | `content/top/motion.js` 각 함수 맨 위 숫자 |
