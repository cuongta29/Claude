const test = require('node:test');
const assert = require('node:assert');
const { runCouncil } = require('../src/council');
const { makeEchoAgent, toCommandLineArg } = require('../src/agents');
const { splitText } = require('../src/zalo');
const { createHandler } = require('../src/bot');

function recordingAgent(name, calls) {
  const echo = makeEchoAgent(name);
  return { name, ask: async (p) => { calls.push({ name, p }); return echo.ask(p); } };
}

test('runs critique, one rebuttal each, conclusions, then Claude synthesis', async () => {
  const calls = [];
  const turns = [];
  const agents = {
    antigravity: recordingAgent('Antigravity', calls),
    codex: recordingAgent('Codex', calls),
    claude: recordingAgent('Claude', calls),
  };
  const r = await runCouncil('Pick a database', agents, async (s, who) => turns.push(`${s}:${who}`));
  assert.deepStrictEqual(turns, [
    'critique:Antigravity', 'critique:Codex',
    'rebuttal:Antigravity', 'rebuttal:Codex',
    'conclusion:Antigravity', 'conclusion:Codex',
    'synthesis:Claude',
  ]);
  // 3 calls each for the critics, exactly 1 for Claude
  assert.strictEqual(calls.filter((c) => c.name === 'Antigravity').length, 3);
  assert.strictEqual(calls.filter((c) => c.name === 'Codex').length, 3);
  assert.strictEqual(calls.filter((c) => c.name === 'Claude').length, 1);
  // Antigravity's rebuttal sees Codex's critique, and vice versa
  const agRebut = calls.find((c) => c.name === 'Antigravity' && /ONLY rebuttal/.test(c.p)).p;
  assert.match(agRebut, /CODEX'S CRITIQUE:\n\[Codex critique\]/);
  const cxRebut = calls.find((c) => c.name === 'Codex' && /ONLY rebuttal/.test(c.p)).p;
  assert.match(cxRebut, /ANTIGRAVITY'S CRITIQUE:\n\[Antigravity critique\]/);
  // Claude sees all six turns
  const synth = calls.find((c) => c.name === 'Claude').p;
  for (const h of ['ANTIGRAVITY CRITIQUE', 'CODEX CRITIQUE', 'ANTIGRAVITY REBUTTAL', 'CODEX REBUTTAL', 'ANTIGRAVITY CONCLUSION', 'CODEX CONCLUSION']) {
    assert.ok(synth.includes(h), h);
  }
  assert.match(r.claude.synthesis, /Claude synthesis/);
});

test('a failing agent does not stop the council', async () => {
  const agents = {
    antigravity: { name: 'Antigravity', ask: async () => { throw new Error('not signed in'); } },
    codex: makeEchoAgent('Codex'),
    claude: makeEchoAgent('Claude'),
  };
  const r = await runCouncil('x', agents);
  assert.match(r.antigravity.critique, /Antigravity failed: not signed in/);
  assert.ok(r.claude.synthesis);
});

test('splitText keeps every chunk within Zalo limit', () => {
  const text = ('word '.repeat(300) + '\n').repeat(5);
  const parts = splitText(text, 2000);
  assert.ok(parts.length > 1);
  for (const p of parts) assert.ok(p.length <= 2000);
  assert.strictEqual(parts.join(' ').replace(/\s+/g, ' ').trim(), text.replace(/\s+/g, ' ').trim());
});

test('command-line prompt is one line without double quotes', () => {
  const s = toCommandLineArg('line 1\nsay "hi"\r\nline 3');
  assert.ok(!/[\n"]/.test(s));
});

test('bot ignores strangers and runs the council for the owner', async () => {
  const sent = [];
  const bot = { sendMessage: async (chat, text) => sent.push(text), typing: async () => {} };
  const agents = { antigravity: makeEchoAgent('Antigravity'), codex: makeEchoAgent('Codex'), claude: makeEchoAgent('Claude') };
  const handle = createHandler({ bot, agents, allowFrom: ['me'], log: () => {} });
  await handle({ chatId: 'c', fromId: 'stranger', text: 'hi', messageId: '1' });
  assert.match(sent.pop(), /private/);
  await handle({ chatId: 'c', fromId: 'me', text: 'Choose a stack', messageId: '2' });
  assert.strictEqual(sent.length, 8); // intro + 7 turns
  assert.match(sent[7], /CLAUDE · FINAL RESULT/);
  await handle({ chatId: 'c', fromId: 'me', text: 'Choose a stack', messageId: '2' });
  assert.strictEqual(sent.length, 8); // duplicate update ignored
});

test('local chat page streams all seven turns', async () => {
  const { createServer } = require('../src/web');
  const agents = { antigravity: makeEchoAgent('Antigravity'), codex: makeEchoAgent('Codex'), claude: makeEchoAgent('Claude') };
  const server = createServer(agents).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.match(await (await fetch(base + '/')).text(), /Hội đồng AI/);
    const body = await (await fetch(base + '/council?problem=' + encodeURIComponent('Chọn cơ sở dữ liệu'))).text();
    const turns = [...body.matchAll(/event: turn\ndata: (.*)/g)].map((m) => JSON.parse(m[1]));
    assert.deepStrictEqual(turns.map((t) => `${t.stage}:${t.speaker}`), [
      'critique:Antigravity', 'critique:Codex', 'rebuttal:Antigravity', 'rebuttal:Codex',
      'conclusion:Antigravity', 'conclusion:Codex', 'synthesis:Claude',
    ]);
    assert.match(turns[6].text, /Chọn cơ sở dữ liệu/);
    assert.match(body, /event: done/);
  } finally {
    server.close();
  }
});
