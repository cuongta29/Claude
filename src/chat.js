#!/usr/bin/env node
// Interactive terminal mode: type a problem, see every turn, repeat.
//   npm run chat

const readline = require('node:readline');
const { loadConfig } = require('./config');
const { buildAgents } = require('./agents');
const { runCouncil } = require('./council');
const { formatTurn } = require('./format');

async function main() {
  const agents = buildAgents(loadConfig());
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('🏛️  AI Council / Hội đồng AI. Type a problem and press Enter. Type "exit" to quit.\n');
  const ask = () => new Promise((r) => rl.question('\nVấn đề / Problem > ', r));
  for (;;) {
    const problem = (await ask()).trim();
    if (!problem) continue;
    if (/^(exit|quit|thoát)$/i.test(problem)) break;
    console.log('… Antigravity & Codex are critiquing / đang phản biện');
    await runCouncil(problem, agents, async (stage, speaker, text) => {
      console.log('\n' + '─'.repeat(60) + '\n' + formatTurn(stage, speaker, text));
    });
  }
  rl.close();
}

main();
