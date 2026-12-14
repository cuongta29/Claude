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

test('telegram: group trigger rules', () => {
  const { councilText } = require('../src/telegram');
  const g = (text, extra = {}) => councilText({ text, chatType: 'supergroup', ...extra }, 'MyCouncilBot');
  assert.strictEqual(g('/council Chọn database'), 'Chọn database');
  assert.strictEqual(g('/council@MyCouncilBot Pick X'), 'Pick X');
  assert.strictEqual(g('/council@OtherBot Pick X'), null);
  assert.strictEqual(g('@MyCouncilBot Pick Y'), 'Pick Y');
  assert.strictEqual(g('just chatting'), 'just chatting'); // no prefix needed by default
  assert.strictEqual(councilText({ text: 'just chatting', chatType: 'group' }, 'MyCouncilBot', { requireCommand: true }), null);
  assert.strictEqual(g('follow-up', { replyToBot: true }), 'follow-up');
  assert.strictEqual(g('/status'), '/status');
  assert.strictEqual(g('/council'), '');
  assert.strictEqual(councilText({ text: 'Private problem', chatType: 'private' }, 'MyCouncilBot'), 'Private problem');
});

test('telegram: polls with offset, and each AI can post through its own bot', async () => {
  const { TelegramBot, councilText } = require('../src/telegram');
  const calls = [];
  const queue = [[
    { update_id: 10, message: { message_id: 1, chat: { id: -100, type: 'supergroup' }, from: { id: 7, first_name: 'Cuong' }, text: 'Pick a stack' } },
    { update_id: 11, message: { message_id: 2, chat: { id: -100, type: 'supergroup' }, from: { id: 8, first_name: 'Other' }, text: 'hello all' } },
  ]];
  const fakeFetch = (token) => async (url, opts) => {
    const method = url.split('/').pop();
    const body = JSON.parse(opts.body);
    calls.push({ token, method, body });
    const result = method === 'getMe' ? { id: 99, username: 'MyCouncilBot' } : method === 'getUpdates' ? queue.shift() || [] : true;
    return { json: async () => ({ ok: true, result }) };
  };
  const main = new TelegramBot('MAIN', { fetchImpl: fakeFetch('MAIN') });
  await main.getMe();
  const msgs = await main.getUpdates(0);
  assert.strictEqual(msgs.length, 2);
  await main.getUpdates(0);
  assert.strictEqual(calls.filter((c) => c.method === 'getUpdates')[1].body.offset, 12);

  const speakers = {
    Antigravity: new TelegramBot('AG', { fetchImpl: fakeFetch('AG') }),
    Codex: new TelegramBot('CX', { fetchImpl: fakeFetch('CX') }),
  };
  const agents = { antigravity: makeEchoAgent('Antigravity'), codex: makeEchoAgent('Codex'), claude: makeEchoAgent('Claude') };
  const handle = createHandler({
    bot: main, agents, allowFrom: ['7'], platform: 'Telegram', speakers, log: () => {},
    toText: require('../src/telegram').makeFilter(['7'], 'MyCouncilBot'),
  });
  for (const m of msgs) await handle(m);
  const sends = calls.filter((c) => c.method === 'sendMessage');
  assert.strictEqual(sends.length, 8); // intro + 7 turns; 'hello all' ignored
  assert.deepStrictEqual(sends.map((s) => s.token), ['MAIN', 'AG', 'CX', 'AG', 'CX', 'AG', 'CX', 'MAIN']);
  assert.ok(sends.every((s) => s.body.chat_id === -100));
  assert.match(sends[7].body.text, /CLAUDE · FINAL RESULT/);
});

test('telegram: strangers chatting in the group are ignored silently', () => {
  const { makeFilter } = require('../src/telegram');
  const f = makeFilter(['7'], 'MyCouncilBot');
  assert.strictEqual(f({ fromId: 8, text: 'hello all', chatType: 'group' }), null);
  assert.strictEqual(f({ fromId: 8, text: '/council hi', chatType: 'group' }), 'hi'); // gets the "your id" reply
  assert.strictEqual(f({ fromId: 7, text: 'Pick a DB', chatType: 'group' }), 'Pick a DB');
});

test('agents are told to call the user "sếp" and themselves "em"', async () => {
  const council = require('../src/council');
  const prompts = [];
  const rec = (name) => ({ name, ask: async (p) => { prompts.push(p); return 'x'; } });
  await council.runCouncil('Vấn đề', { antigravity: rec('Antigravity'), codex: rec('Codex'), claude: rec('Claude') });
  assert.strictEqual(prompts.length, 7);
  for (const p of prompts) assert.match(p, /"sếp".*"em"/);
  council.setAddressing('Call the user Anh.');
  assert.match(council.critiquePrompt('Codex', 'x'), /Call the user Anh\./);
  council.setAddressing(undefined);
});
