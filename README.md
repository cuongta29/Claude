# AI Council / Hội đồng AI (Telegram, Zalo, local chat page)

Send a problem to your Zalo bot. Two AI critics debate it and Claude, as chair, gives you the final result to review.

1. **Antigravity** (Google) and **Codex** (OpenAI) each write a critique.
2. Exactly **one rebuttal each**: Antigravity rebuts Codex, Codex rebuts Antigravity. No further debate.
3. Each gives its own **conclusion**.
4. **Claude** synthesizes both, rules on any disagreement, and posts the final result.

Every turn appears in the Zalo chat, labeled 🟦 Antigravity, 🟩 Codex and 🟧 Claude.

The script runs on your PC and drives each AI through its own command-line tool (`agy`, `codex`, `claude`), so it uses the subscriptions you are already signed in with. No API keys are needed. It talks to Zalo through the **official Zalo Bot API** with long polling, so it needs no public server and carries no account-ban risk.

> Zalo's bot platform does not reliably let bots join groups or read each other's messages, so one bot speaks for the whole council. If your bot can be added to a group, the council works there too.

## Telegram group / Nhóm Telegram

1. **Token:** open `config.json` in `C:\New folder\ai-council` (copy it from `config.example.json` if it doesn't exist) and put your bot token in `"telegram": { "botToken": "..." }`. Never share the token in chat.
2. **Start the bot:** double-click **`AI Council Telegram.cmd`** (or run `npm run telegram`). It prints `Connected as Telegram bot @YourBot`.
3. **Add the bot to your group:** in Telegram open the group → group name → **Add members** → search `@YourBot` → **Add**.
4. **Allow yourself:** in the group send `/council hello`. The bot replies with your Telegram id. Put it in `"telegram": { "allowFrom": ["123456789"] }`, close the bot window and start it again.
5. **Use it:** in the group send `/council <your problem>` (or `@YourBot <problem>`, or reply to one of the bot's messages). All seven turns are posted in the group. In a private chat with the bot, any message works.

This works with Telegram's default privacy mode, so you don't need to change anything in BotFather.

**Optional, one bot per AI:** to make Antigravity, Codex and Claude post under their own names, create three more bots with @BotFather (`/newbot`), put their tokens in `"speakerTokens"`, and add those bots to the group too. The main bot still listens for `/council`.

---

## Dùng ngay, không cần Zalo / Use it now, no Zalo bot needed

Double-click **`AI Council.cmd`** (or run `npm run web`). A chat page opens at <http://localhost:3939>, only on your PC. Type your problem and every turn appears, ending with Claude's final result. You only need steps 1 and 2 below.

Prefer the terminal? Run `npm run chat`.

---

## Cài đặt trên Windows / Setup on Windows

**1. Node.js 18+** — <https://nodejs.org> (check: `node -v`).

**2. The three AI tools, each signed in once / Cài và đăng nhập 3 công cụ AI:**

| AI | Install | Sign in once |
|---|---|---|
| Claude | already installed (Claude Code) | `claude` |
| Codex | `npm install -g @openai/codex` | `codex login` |
| Antigravity | install the Antigravity CLI from <https://antigravity.google> | run `agy` once and sign in with Google |

**3. Create the Zalo bot / Tạo bot Zalo:** go to <https://bot.zaloplatforms.com>, sign in with Zalo, create a bot, and copy its token (looks like `12345:abcdef…`).

**4. Configure / Cấu hình:**

```bat
git clone https://github.com/cuongta29/Claude.git ai-council
cd ai-council
copy config.example.json config.json
notepad config.json
```

Paste the token into `zaloBotToken`. `config.json` is git-ignored, so the token never gets committed.

**5. Check everything / Kiểm tra:**

```bat
npm run doctor
```

Each line should say `works`.

**6. Start the bot / Chạy bot:**

```bat
npm start
```

Message the bot on Zalo. The first time, it replies with your Zalo id. Put that id in `allowFrom` in `config.json` (for example `"allowFrom": ["6ede9afa66b88fe6d6a9"]`), restart with `npm start`, and send your problem. Only ids in `allowFrom` can use the council.

Commands in Zalo: `/help`, `/status`.

## Other commands / Lệnh khác

```bat
npm run web       :: local chat page
npm run telegram  :: Telegram bot
npm run chat   :: interactive terminal
npm run ask -- "Should we move our app from Firebase to Supabase?"
npm run demo   :: runs the flow with stand-in agents, no AI calls
npm test
```

## Customizing / Tùy chỉnh

In `config.json` you can change each tool's `command` and `args` (`{prompt}` is replaced with the prompt; `"stdin": true` sends it on standard input instead), add `--model` flags, or raise `timeoutSeconds`. The debate prompts are in `src/council.js`.

Codex runs with its default read-only sandbox and every AI runs in an empty temporary folder, so none of them can change your files.
