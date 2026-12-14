#!/usr/bin/env node
// Checks that each AI's command-line tool is installed and signed in.

const { loadConfig } = require('./config');
const { buildAgents } = require('./agents');
const { ZaloBot } = require('./zalo');
const { TelegramBot } = require('./telegram');

async function main() {
  const cfg = loadConfig();
  const agents = buildAgents({ ...cfg, timeoutSeconds: 120 });
  let ok = true;
  for (const agent of Object.values(agents)) {
    process.stdout.write(`${agent.name.padEnd(12)} … `);
    try {
      const out = await agent.ask('Reply with the single word OK.');
      console.log(`works (${out.trim().slice(0, 40)})`);
    } catch (err) {
      ok = false;
      console.log(`NOT working: ${err.message}`);
    }
  }
  process.stdout.write('Telegram bot … ');
  const tgToken = process.env.TELEGRAM_BOT_TOKEN || cfg.telegram?.botToken;
  if (!tgToken || /PASTE/.test(tgToken)) {
    console.log('no token in config.json yet');
  } else {
    try {
      const me = await new TelegramBot(tgToken).getMe();
      console.log(`works (@${me.username})`);
    } catch (err) {
      ok = false;
      console.log(`NOT working: ${err.message}`);
    }
  }
  process.stdout.write('Zalo bot     … ');
  if (!cfg.zaloBotToken || /PASTE/.test(cfg.zaloBotToken)) {
    console.log('no token in config.json yet');
  } else {
    try {
      const me = await new ZaloBot(cfg.zaloBotToken).getMe();
      console.log(`works (${me?.account_name || me?.display_name || me?.id})`);
    } catch (err) {
      ok = false;
      console.log(`NOT working: ${err.message}`);
    }
  }
  process.exit(ok ? 0 : 1);
}

main();
