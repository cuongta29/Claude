#!/usr/bin/env node
// Telegram bot for the AI council. Works in a group or a private chat.
//
// In a group, any message from someone in allowFrom starts a debate. For the
// bot to see plain group messages, turn privacy mode off in @BotFather
// (/setprivacy, Disable) or make the bot a group admin. These always work,
// even with privacy mode on:
//   /council <problem>
//   @YourBot <problem>
//   a reply to one of the bot's messages
// Set "requireCommand": true under "telegram" to only react to those.
//
// Optional: give each AI its own bot (speakerTokens in config.json) and add
// those bots to the group too, so Antigravity, Codex and Claude each post
// under their own name.

const { loadConfig } = require('./config');
const { buildAgents } = require('./agents');
const { createHandler } = require('./bot');

const MAX_TEXT = 4096; // Telegram's limit per message

function splitText(text, max = MAX_TEXT) {
  const parts = [];
  let rest = text;
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max);
    if (cut < max * 0.5) cut = rest.lastIndexOf(' ', max);
    if (cut < max * 0.5) cut = max;
    parts.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}

class TelegramBot {
  constructor(token, { baseUrl = 'https://api.telegram.org', fetchImpl = fetch } = {}) {
    if (!token) throw new Error('Missing Telegram bot token');
    this.url = `${baseUrl}/bot${token}`;
    this.fetch = fetchImpl;
    this.offset = 0;
    this.me = null;
  }

  async call(method, body = {}) {
    const res = await this.fetch(`${this.url}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) throw new Error(`Telegram ${method} failed: ${data.description || res.status}`);
    return data.result;
  }

  async getMe() {
    this.me = await this.call('getMe');
    return this.me;
  }

  async getUpdates(timeout = 30) {
    const updates = await this.call('getUpdates', {
      offset: this.offset,
      timeout,
      allowed_updates: ['message'],
    });
    const out = [];
    for (const u of updates) {
      this.offset = Math.max(this.offset, u.update_id + 1);
      const m = u.message;
      if (!m || typeof m.text !== 'string') continue;
      out.push({
        chatId: m.chat.id,
        chatType: m.chat.type, // private, group, supergroup
        fromId: m.from?.id,
        fromName: [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' '),
        isBot: !!m.from?.is_bot,
        text: m.text,
        messageId: `${m.chat.id}:${m.message_id}`,
        replyToBot: m.reply_to_message?.from?.id === this.me?.id,
      });
    }
    return out;
  }

  async sendMessage(chatId, text) {
    for (const part of splitText(text)) {
      await this.call('sendMessage', { chat_id: chatId, text: part });
    }
  }

  typing(chatId) {
    return this.call('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
  }
}

// Returns the text meant for the council, or null if the message isn't for it.
// With requireCommand false (the default), any plain message in the group
// starts a debate; the handler still ignores people not in allowFrom.
function councilText(msg, botUsername, { requireCommand = false } = {}) {
  const text = msg.text.trim();
  const name = (botUsername || '').toLowerCase();
  // /council, /help, /status, also in the /command@BotName form
  const cmd = text.match(/^\/(\w+)(?:@(\w+))?(?:\s+([\s\S]*))?$/);
  if (cmd) {
    if (cmd[2] && cmd[2].toLowerCase() !== name) return null; // for another bot
    const command = cmd[1].toLowerCase();
    if (command === 'council' || command === 'hoidong') return cmd[3] || '';
    if (['start', 'help', 'status'].includes(command)) return `/${command}`;
    return null;
  }
  if (msg.chatType === 'private') return text;
  if (name) {
    const mention = new RegExp(`@${name}\\b`, 'i');
    if (mention.test(text)) return text.replace(mention, '').trim();
  }
  if (msg.replyToBot) return text;
  if (!requireCommand) return text;
  return null;
}

// Plain group messages from people not in allowFrom are ignored silently,
// so the bot doesn't answer everyone's chatter with "this council is private".
function isAddressed(msg, botUsername) {
  return msg.chatType === 'private' || msg.replyToBot || /^\//.test(msg.text.trim()) ||
    (!!botUsername && new RegExp(`@${botUsername}\\b`, 'i').test(msg.text));
}

function makeFilter(allowFrom, botUsername, opts) {
  return (m) => {
    if (!allowFrom.includes(String(m.fromId)) && !isAddressed(m, botUsername)) return null;
    return councilText(m, botUsername, opts);
  };
}

const HELP = [
  'AI Council / Hội đồng AI',
  '',
  'Just send your problem as a message. / Sếp chỉ cần gửi vấn đề cho em.',
  '(/council <problem> also works / cũng được.)',
  '',
  'Antigravity and Codex each critique it, rebut each other once, and conclude.',
  'Claude (chair) then synthesizes the final result for you to review.',
  'Antigravity và Codex phản biện, bác bỏ nhau đúng một lượt, rồi kết luận.',
  'Claude (chủ tọa) tổng hợp kết quả cuối cùng để sếp xem xét.',
  '',
  'Commands: /council, /status, /help',
].join('\n');

async function main() {
  const cfg = loadConfig();
  const tg = cfg.telegram || {};
  const token = process.env.TELEGRAM_BOT_TOKEN || tg.botToken;
  if (!token || /PASTE/.test(token)) {
    console.error('No Telegram bot token. Put it in "telegram": { "botToken": ... } in config.json.');
    process.exit(1);
  }
  const bot = new TelegramBot(token);
  const me = await bot.getMe();
  console.log(`Connected as Telegram bot @${me.username}`);
  await bot.call('deleteWebhook').catch(() => {});
  await bot.call('setMyCommands', {
    commands: [
      { command: 'council', description: 'Debate a problem / Tranh luận một vấn đề' },
      { command: 'status', description: 'Is the council busy? / Trạng thái' },
      { command: 'help', description: 'How it works / Hướng dẫn' },
    ],
  }).catch(() => {});

  // Optional separate bots so each AI speaks under its own name.
  const speakers = {};
  const names = { antigravity: 'Antigravity', codex: 'Codex', claude: 'Claude' };
  for (const [key, speakerToken] of Object.entries(tg.speakerTokens || {})) {
    if (!speakerToken || /PASTE/.test(speakerToken) || !names[key]) continue;
    const sb = new TelegramBot(speakerToken);
    const sme = await sb.getMe();
    speakers[names[key]] = sb;
    console.log(`  ${names[key]} speaks as @${sme.username}`);
  }

  const allowFrom = (tg.allowFrom?.length ? tg.allowFrom : cfg.allowFrom || []).map(String);
  if (!allowFrom.length) {
    console.log('allowFrom is empty: send /council to the bot once, then copy your id from its reply into config.json.');
  }
  const handle = createHandler({
    bot,
    agents: buildAgents(cfg),
    allowFrom,
    platform: 'Telegram',
    help: HELP,
    speakers,
    toText: makeFilter(allowFrom, me.username, { requireCommand: !!tg.requireCommand }),
  });

  console.log('Waiting for messages. Press Ctrl+C to stop.');
  for (;;) {
    try {
      const msgs = await bot.getUpdates(30);
      for (const m of msgs) handle(m).catch((e) => console.error(e));
    } catch (err) {
      console.error(err.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

if (require.main === module) main();

module.exports = { TelegramBot, councilText, isAddressed, makeFilter, splitText };
