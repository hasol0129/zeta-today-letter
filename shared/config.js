// config.js — 바뀔 수 있는 값을 전부 모은 파일.
// 제타 화면이 바뀌면 SELECTORS만, 문답 규칙·문구를 바꾸려면 LETTER만, 속도를 바꾸려면 TIMING만 고친다.
// 실행 위치: top / iframe content script, background(importScripts), popup, tests 공통

// 왜 클래스명이 아니라 data-testid / data-key: 제타는 Tailwind 유틸 클래스라 빌드마다 바뀐다. (2026-12-03 실측)
const SELECTORS = {
  textarea: '[data-testid="composer-input-box"] textarea',
  composer: '[data-testid="composer-input-box"]',
  sendButton: '[data-testid="chat-send-button"]',
  headerProfile: '[data-testid="chat-header-profile"]',
  listItem: '[data-index]',
  messageItem: '[data-index][data-key^="message-"], [data-index][data-key^="local-reply-"]',
  avatarImg: 'button img'
};

// 채팅 iframe 판별 (frame.pingpong.ai에는 채팅이 아닌 보조 프레임도 뜰 수 있다)
const CHAT_FRAME = { namePrefix: 'zeta-scene-', pathSuffix: '/index.html' };

const ROLE = { USER: 'user', CHARACTER: 'character', UNKNOWN: 'unknown' };

const ERR = {
  NO_TEXTAREA: 'NO_TEXTAREA',
  FILL_FAILED: 'FILL_FAILED',
  NO_ROOM: 'NO_ROOM',       // 대화방 화면이 아님
  NO_FRAME: 'NO_FRAME',     // 채팅 iframe이 아직 등록 안 됨
  NO_PENDING: 'NO_PENDING', // 진행 중인 문답이 없음
  BAD_STAGE: 'BAD_STAGE',   // 지금 단계에서 할 수 없는 요청
  BAD_INPUT: 'BAD_INPUT'
};

const TIMING = {
  fillCheckMs: 150,       // 입력창 채운 뒤 React가 값을 되돌리지 않았는지 재확인
  watchTickMs: 400,       // 답장 감지 주기
  stableMs: 1500,         // 답장 글자가 이 시간 동안 안 바뀌면 '다 썼다'로 본다 (스트리밍 끝)
  answerTimeoutMs: 120000 // 이 시간이 지나도 답이 없으면 [직접 적기]를 권한다
};

// 문답 규칙 — 면접 라이브 수정 포인트
const LETTER = {
  askMatchLen: 24,                      // 보낸 말풍선 찾기: 넣은 질문의 앞 N글자가 새 말풍선에 있으면 '보냈다'
  negWindow: 6,                         // '전화는 안 해'처럼 단어 조각 바로 뒤 N글자 안에 부정어가 있으면 반대로 센다
  judgeHead: 60,                        // A/B 글자는 답장 앞부분(이 글자 수)에서만 찾는다
  quoteMax: 90,                         // 다이어리에 남길 캐릭터 대사 길이
  myFreeMax: 200,                       // 서술형 내 답 최대 글자 수
  maxEntries: 500                       // 방 하나에 쌓을 최대 장 수
};

const VERDICT = { SAME: 'same', DIFF: 'diff', UNSURE: 'unsure', FREE: 'free' };
const STAGE = { DRAWN: 'drawn', LOCKED: 'locked', ASKED: 'asked', ANSWERED: 'answered' };

// 프레임·background·팝업 사이 메시지 타입
const MSG = {
  TOP_READY: 'TOP_READY',         // top → bg  { roomId }
  FRAME_READY: 'FRAME_READY',     // iframe → bg  { charName }
  GET_ROOM: 'GET_ROOM',
  DRAW: 'DRAW',                   // top → bg  { daily }  새 질문 뽑기 (진행 중이 있으면 그걸 돌려줌)
  LOCK_ASK: 'LOCK_ASK',           // top → bg  { my }  내 답 잠그고 입력창에 질문 채우기
  REFILL: 'REFILL',               // top → bg  질문을 입력창에 다시 넣기
  FILL_TEXT: 'FILL_TEXT',         // bg → iframe  { text }
  ASKED: 'ASKED',                 // iframe → bg  질문이 실제로 전송됨
  ANSWER: 'ANSWER',               // iframe → bg  { text }  캐릭터 답장 감지
  MANUAL: 'MANUAL',               // top → bg  { choice?, text? }  유저가 직접 적은 캐릭터 답
  OVERRIDE: 'OVERRIDE',           // top → bg  { choice }  판정 바꾸기
  COMMIT: 'COMMIT',               // top → bg  다이어리에 한 장 남기기
  CANCEL: 'CANCEL',               // top → bg  진행 중 문답 접기
  SKIP: 'SKIP',                   // top → bg  안 보낸 질문 넘기기 (다시 안 나오게)
  LOAD_SAMPLE: 'LOAD_SAMPLE',
  ROOM_CHANGED: 'ROOM_CHANGED',   // bg → top/iframe  { room, event }
  GET_STATS: 'GET_STATS',         // popup → bg
  RESET_TODAY: 'RESET_TODAY',     // popup → bg  시연용: 오늘 편지 다시 받기
  CLEAR_ALL: 'CLEAR_ALL'          // popup → bg
};

const STORE = {
  roomPrefix: 'letter:',          // local  letter:{roomId}
  metrics: 'metrics',             // local  { 이벤트이름: 횟수 } (대화 원문 없음)
  registry: 'registry',           // session  tabId → { roomId, frameId, charName }
  lastRoom: 'lastRoom'            // local  팝업 시연 버튼이 어느 방을 고칠지
};

// 측정 이벤트 — 횟수만 센다. 자동 판정이 얼마나 맞는지(판정 수정률)가 핵심 지표.
const METRIC = {
  OPEN: 'letter_open',            // 편지를 열었다
  ASKED: 'asked',                 // 질문이 전송됐다
  AUTO_ANSWER: 'auto_answer',     // 답장을 자동으로 잡았다
  MANUAL_ANSWER: 'manual_answer', // 유저가 직접 적었다 (자동 감지 실패)
  JUDGED: 'judged',               // 선택형 자동 판정 결과가 A/B로 나왔다
  UNSURE: 'unsure',               // 자동 판정이 '애매'
  OVERRIDE: 'override',           // 유저가 판정을 바꿨다 (= 자동 판정이 틀렸다)
  COMMIT: 'commit',
  SAME: 'same'
};
