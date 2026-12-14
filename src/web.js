#!/usr/bin/env node
// Local chat page for the council, no Zalo needed:
//   npm run web   then open http://localhost:3939
// Only reachable from this PC (listens on 127.0.0.1).

const http = require('node:http');
const { loadConfig } = require('./config');
const { buildAgents } = require('./agents');
const { runCouncil } = require('./council');

const PAGE = `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AI Council / Hội đồng AI</title>
<style>
  :root { color-scheme: light dark; --bg:#f6f5f2; --card:#fff; --ink:#1d1d1f; --muted:#6b6b70; --line:#e3e1dc; }
  @media (prefers-color-scheme: dark) { :root { --bg:#17171a; --card:#222226; --ink:#ececef; --muted:#9a9aa2; --line:#333338; } }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.55 system-ui, "Segoe UI", sans-serif; background:var(--bg); color:var(--ink); }
  main { max-width: 820px; margin: 0 auto; padding: 24px 16px 140px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .sub { color: var(--muted); margin: 0 0 20px; }
  .msg { background: var(--card); border:1px solid var(--line); border-left: 4px solid var(--c, #888);
         border-radius: 10px; padding: 12px 14px; margin: 12px 0; white-space: pre-wrap; }
  .msg .who { font-weight: 600; font-size: 13px; color: var(--c); margin-bottom: 6px; }
  .you { --c: #8a8a8f; }
  .Antigravity { --c: #2f6fdf; } .Codex { --c: #1f9d63; } .Claude { --c: #d9772b; }
  .synthesis { border-width: 2px 2px 2px 6px; }
  .status { color: var(--muted); font-style: italic; margin: 8px 2px; }
  form { position: fixed; left:0; right:0; bottom:0; background: var(--bg); border-top:1px solid var(--line); padding: 12px 16px; }
  .row { max-width: 820px; margin: 0 auto; display:flex; gap: 8px; }
  textarea { flex:1; min-height: 64px; max-height: 200px; resize: vertical; font: inherit; padding: 10px;
             border-radius: 8px; border:1px solid var(--line); background: var(--card); color: var(--ink); }
  button { padding: 0 18px; border:0; border-radius: 8px; background:#d9772b; color:#fff; font-weight:600; cursor:pointer; }
  button:disabled { opacity: .5; cursor: default; }
</style></head>
<body><main>
  <h1>🏛️ AI Council / Hội đồng AI</h1>
  <p class="sub">Antigravity và Codex phản biện, bác bỏ nhau một lượt, kết luận; Claude (chủ tọa) tổng hợp kết quả cuối.<br>
  Antigravity and Codex critique, rebut each other once and conclude; Claude (chair) gives the final result.</p>
  <div id="log"></div>
</main>
<form id="f"><div class="row">
  <textarea id="q" placeholder="Nhập vấn đề của bạn… / Describe your problem… (Ctrl+Enter to send)" required></textarea>
  <button id="b">Gửi / Send</button>
</div></form>
<script>
const LABEL = { critique:'Phản biện / Critique', rebuttal:'Bác bỏ / Rebuttal', conclusion:'Kết luận / Conclusion', synthesis:'KẾT QUẢ CUỐI / FINAL RESULT' };
const NEXT = { critique:'Antigravity và Codex đang bác bỏ nhau… / rebutting…', rebuttal:'Đang đưa ra kết luận… / concluding…', conclusion:'Claude đang tổng hợp… / Claude is synthesizing…' };
const log = document.getElementById('log'), q = document.getElementById('q'), b = document.getElementById('b');
let status = null, count = 0;
function add(cls, who, text) {
  const d = document.createElement('div'); d.className = 'msg ' + cls;
  const w = document.createElement('div'); w.className = 'who'; w.textContent = who;
  d.append(w, document.createTextNode(text)); log.append(d); d.scrollIntoView({behavior:'smooth', block:'end'});
}
function setStatus(t) {
  if (!status) { status = document.createElement('div'); status.className = 'status'; }
  status.textContent = t; log.append(status);
  if (!t) status.remove();
}
q.addEventListener('keydown', e => { if (e.key === 'Enter' && e.ctrlKey) document.getElementById('f').requestSubmit(); });
document.getElementById('f').onsubmit = e => {
  e.preventDefault();
  const problem = q.value.trim(); if (!problem) return;
  add('you', 'Bạn / You', problem); q.value = ''; b.disabled = true; count = 0;
  setStatus('Antigravity và Codex đang phản biện… / critiquing…');
  const es = new EventSource('/council?problem=' + encodeURIComponent(problem));
  es.addEventListener('turn', ev => {
    const t = JSON.parse(ev.data); count++;
    add(t.speaker + (t.stage === 'synthesis' ? ' synthesis' : ''), t.speaker + ' · ' + (LABEL[t.stage] || t.stage), t.text);
    setStatus(count % 2 === 0 || t.stage === 'synthesis' ? (NEXT[t.stage] || '') : status.textContent);
  });
  const end = () => { es.close(); setStatus(''); b.disabled = false; q.focus(); };
  es.addEventListener('done', end);
  es.addEventListener('failed', ev => { add('you', 'Lỗi / Error', JSON.parse(ev.data).message); end(); });
  es.onerror = end;
};
</script></body></html>`;

function createServer(agents) {
  let busy = false;
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(PAGE);
    }
    if (url.pathname === '/council') {
      const problem = (url.searchParams.get('problem') || '').trim();
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      if (!problem || busy) {
        send('failed', { message: busy ? 'Hội đồng đang bận, vui lòng chờ. / The council is busy.' : 'Empty problem' });
        return res.end();
      }
      busy = true;
      const ping = setInterval(() => res.write(': ping\n\n'), 15000);
      try {
        await runCouncil(problem, agents, async (stage, speaker, text) => send('turn', { stage, speaker, text }));
        send('done', {});
      } catch (err) {
        send('failed', { message: err.message });
      } finally {
        clearInterval(ping);
        busy = false;
        res.end();
      }
      return;
    }
    res.writeHead(404);
    res.end();
  });
}

if (require.main === module) {
  const cfg = loadConfig();
  const port = Number(process.env.PORT || cfg.webPort || 3939);
  createServer(buildAgents(cfg)).listen(port, '127.0.0.1', () => {
    console.log(`AI Council is open at http://localhost:${port}  (Ctrl+C to stop)`);
    if (process.platform === 'win32' && !process.env.COUNCIL_NO_BROWSER) {
      require('node:child_process').exec(`start "" http://localhost:${port}`);
    }
  });
}

module.exports = { createServer };
