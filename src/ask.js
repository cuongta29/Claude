#!/usr/bin/env node
// Run the council in the terminal, without Zalo:
//   npm run ask -- "Should we rewrite the backend in Go?"

const { loadConfig } = require('./config');
const { buildAgents } = require('./agents');
const { runCouncil } = require('./council');
const { formatTurn } = require('./format');

async function main() {
  const problem = process.argv.slice(2).join(' ').trim();
  if (!problem) {
    console.error('Usage: npm run ask -- "your problem"');
    process.exit(1);
  }
  const agents = buildAgents(loadConfig());
  await runCouncil(problem, agents, async (stage, speaker, text) => {
    console.log('\n' + '─'.repeat(60) + '\n' + formatTurn(stage, speaker, text));
  });
}

main();
