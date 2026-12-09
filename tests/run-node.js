// node tests/run-node.js — 크롬 없이 판정·흐름 테스트 (전역 스크립트를 한 컨텍스트에 순서대로 불러온다)
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = vm.createContext({ console });
['shared/config.js', 'shared/questions.js', 'shared/judge.js', 'shared/letterEngine.js', 'tests/letter.test.js'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
});
const ok = vm.runInContext('runTests(console.log)', ctx);
process.exit(ok ? 0 : 1);
