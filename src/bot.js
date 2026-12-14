#!/usr/bin/env node
// Zalo bot: send it a problem, and the AI council debates it in the chat.

const { loadConfig } = require('./config');
const { buildAgents } = require('./agents');
const { runCouncil } = require('./council');
const { ZaloBot } = require('./zalo');
const { formatTurn } = require('./format');

const HELP = [
  'AI Council / Hội đồng AI',
  '',
  'Send me a problem. Antigravity and Codex each critique it, rebut each other once,',
  'and give their conclusions. Claude (chair) then synthesizes the final result for you.',
  '',
  'Gửi cho tôi một vấn đề. Antigravity và Codex sẽ phản biện, bác bỏ nhau đúng một lượt,',
  'rồi đưa ra kết luận. Claude (chủ tọa) tổng hợp kết quả cuối cùng để bạn xem xét.',
  '',
  'Commands: /help, /status',
].join('\n');

function createHandler({ bot, agents, allowFrom, log = console.log }) {
  let busy = null; // the problem being debated, if any
  const seen = new Set();

  return async function handle(msg) {
    if (msg.messageId && seen.has(msg.messageId)) return;
    if (msg.messageId) seen.add(msg.messageId);
    if (msg.isBot) return;

    const text = msg.text.trim();
    if (!allowFrom.includes(String(msg.fromId))) {
      log(`Ignored message from ${msg.fromName} (id ${msg.fromId}).`);
      await bot.sendMessage(
        msg.chatId,
        `This council is private. Your Zalo id is ${msg.fromId}. ` +
          'The owner can add it to "allowFrom" in config.json.\n' +
          `Hội đồng này là riêng tư. Zalo id của bạn là ${msg.fromId}.`,
      );
      return;
    }

    if (/^\/(start|help)\b/i.test(text)) return bot.sendMessage(msg.chatId, HELP);
    if (/^\/status\b/i.test(text)) {
      return bot.sendMessage(
        msg.chatId,
        busy ? `Debating: ${busy.slice(0, 200)}` : 'Idle. Send a problem. / Đang rảnh.',
      );
    }
    if (busy) {
      return bot.sendMessage(
        msg.chatId,
        'The council is still debating the previous problem. Please wait. / Hội đồng đang bàn vấn đề trước, vui lòng chờ.',
      );
    }

    busy = text;
    log(`Council started for ${msg.fromName}: ${text.slice(0, 80)}`);
    await bot.sendMessage(
      msg.chatId,
      '🏛️ Council in session. Antigravity and Codex are writing their critiques…\n' +
        'Hội đồng bắt đầu. Antigravity và Codex đang phản biện…',
    );
    const keepTyping = setInterval(() => bot.typing(msg.chatId), 8000);
    try {
      await runCouncil(text, agents, async (stage, speaker, turnText) => {
        log(`  ${stage} from ${speaker}`);
        await bot.sendMessage(msg.chatId, formatTurn(stage, speaker, turnText));
      });
    } catch (err) {
      await bot.sendMessage(msg.chatId, `Council error: ${err.message}`);
    } finally {
      clearInterval(keepTyping);
      busy = null;
      log('Council finished.');
    }
  };
}

async function main() {
  const cfg = loadConfig();
  if (!cfg.zaloBotToken) {
    console.error('No Zalo bot token. Put "zaloBotToken" in config.json (see config.example.json).');
    process.exit(1);
  }
  const bot = new ZaloBot(cfg.zaloBotToken);
  const me = await bot.getMe();
  console.log(`Connected as Zalo bot: ${me?.account_name || me?.display_name || me?.id || 'ok'}`);
  await bot.deleteWebhook().catch(() => {});
  if (!cfg.allowFrom.length) {
    console.log('allowFrom is empty: message the bot once, then copy your id from its reply into config.json.');
  }

  const handle = createHandler({ bot, agents: buildAgents(cfg), allowFrom: cfg.allowFrom });
  console.log('Waiting for messages. Press Ctrl+C to stop.');
  for (;;) {
    try {
      const msgs = await bot.getUpdates(30);
      // Debates run in the background so polling continues and /status works.
      for (const m of msgs) handle(m).catch((e) => console.error(e));
    } catch (err) {
      if (!/timeout|408/i.test(err.message)) console.error(err.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

if (require.main === module) main();

module.exports = { createHandler };
