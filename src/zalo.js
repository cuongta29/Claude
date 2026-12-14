// Minimal client for the official Zalo Bot API (bot.zaloplatforms.com).
// Uses long polling, so your PC needs no public address or webhook.

const MAX_TEXT = 2000; // Zalo's limit per message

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

class ZaloBot {
  constructor(token, { baseUrl = 'https://bot-api.zaloplatforms.com', fetchImpl = fetch } = {}) {
    if (!token) throw new Error('Missing Zalo bot token');
    this.url = `${baseUrl}/bot${token}`;
    this.fetch = fetchImpl;
  }

  async call(method, body = {}) {
    const res = await this.fetch(`${this.url}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) {
      throw new Error(`Zalo ${method} failed: ${data.description || data.error_code || res.status}`);
    }
    return data.result;
  }

  getMe() {
    return this.call('getMe');
  }

  deleteWebhook() {
    return this.call('deleteWebhook');
  }

  // Returns a list of incoming text messages: { chatId, fromId, fromName, text, messageId }
  async getUpdates(timeout = 30) {
    const result = await this.call('getUpdates', { timeout: String(timeout) });
    const items = Array.isArray(result) ? result : result ? [result] : [];
    return items
      .map((u) => u.message)
      .filter((m) => m && typeof m.text === 'string')
      .map((m) => ({
        chatId: m.chat?.id,
        fromId: m.from?.id,
        fromName: m.from?.display_name,
        isBot: !!m.from?.is_bot,
        text: m.text,
        messageId: m.message_id,
      }));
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

module.exports = { ZaloBot, splitText, MAX_TEXT };
