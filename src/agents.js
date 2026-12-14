// Runs each AI through its own command-line tool, so it uses the
// subscription you are already signed in with (no API keys needed).
//
//   Antigravity: agy -p "<prompt>"              (Google Antigravity CLI, headless mode)
//   Codex:       codex exec --skip-git-repo-check -   (prompt on stdin, read-only sandbox)
//   Claude:      claude -p                       (Claude Code, prompt on stdin)
//
// Every command is configurable in config.json.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DEFAULT_AGENTS = {
  antigravity: {
    name: 'Antigravity',
    command: 'agy',
    args: ['-p', '{prompt}'],
    stdin: false,
  },
  codex: {
    name: 'Codex',
    command: 'codex',
    args: ['exec', '--skip-git-repo-check', '--color', 'never', '-'],
    stdin: true,
  },
  claude: {
    name: 'Claude',
    command: 'claude',
    args: ['-p'],
    stdin: true,
  },
};

const isWindows = process.platform === 'win32';

// When the prompt has to go on the command line (not stdin), make it safe for
// cmd.exe, which Windows uses to start .cmd shims: one line, no double quotes,
// no characters cmd treats specially.
function toCommandLineArg(text) {
  let s = text.replace(/\r?\n+/g, ' / ').replace(/"/g, "'");
  if (isWindows) s = s.replace(/[%^]/g, ' ');
  return s;
}

function quoteForShell(arg) {
  if (isWindows) return `"${arg}"`;
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

function makeCliAgent(cfg, { timeoutMs = 5 * 60 * 1000, workdir } = {}) {
  const cwd = workdir || fs.mkdtempSync(path.join(os.tmpdir(), 'ai-council-'));
  return {
    name: cfg.name,
    ask(prompt) {
      return new Promise((resolve, reject) => {
        // Windows caps a command line at about 8,000 characters. A longer
        // prompt is saved to a file in the agent's working folder and the
        // agent is told to read it.
        let argPrompt = toCommandLineArg(prompt);
        if (!cfg.stdin && argPrompt.length > (cfg.maxArgLength || 6000)) {
          fs.writeFileSync(path.join(cwd, 'council-prompt.txt'), prompt, 'utf8');
          argPrompt =
            'Read the file council-prompt.txt in the current folder and answer exactly as it asks. ' +
            'Do not create or change any files. Reply with your answer only.';
        }
        const args = cfg.args.map((a) => (a === '{prompt}' ? argPrompt : a));
        // A shell is needed on Windows to start npm .cmd shims (codex.cmd,
        // claude.cmd); arguments are quoted to stay intact.
        const line = [cfg.command, ...args.map(quoteForShell)].join(' ');
        const child = spawn(line, {
          cwd,
          shell: true,
          windowsHide: true,
          env: { ...process.env, NO_COLOR: '1' },
        });
        let out = '';
        let err = '';
        const timer = setTimeout(() => {
          // On Windows the shell's children must be stopped as a tree.
          if (isWindows) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
          else child.kill();
          reject(new Error(`timed out after ${Math.round(timeoutMs / 1000)}s`));
        }, timeoutMs);
        child.stdout.on('data', (d) => (out += d));
        child.stderr.on('data', (d) => (err += d));
        child.on('error', (e) => {
          clearTimeout(timer);
          reject(e);
        });
        child.on('close', (code) => {
          clearTimeout(timer);
          if (code === 0) resolve(out);
          else reject(new Error(`exit ${code}: ${(err || out).trim().slice(-300)}`));
        });
        if (cfg.stdin) child.stdin.end(prompt);
        else child.stdin.end();
      });
    },
  };
}

// Stand-in agents for testing the flow without calling any AI.
function makeEchoAgent(name) {
  return {
    name,
    async ask(prompt) {
      const kind = /ONLY rebuttal/.test(prompt)
        ? 'rebuttal'
        : /debate is over/.test(prompt)
          ? 'conclusion'
          : /chair of an AI council/.test(prompt)
            ? 'synthesis'
            : 'critique';
      const problem = prompt.split('PROBLEM:\n')[1].split('\n')[0];
      return `[${name} ${kind}] about: ${problem}`;
    },
  };
}

function buildAgents(config = {}) {
  if (config.mock) {
    return {
      antigravity: makeEchoAgent('Antigravity'),
      codex: makeEchoAgent('Codex'),
      claude: makeEchoAgent('Claude'),
    };
  }
  const opts = {
    timeoutMs: (config.timeoutSeconds || 300) * 1000,
    workdir: config.workdir,
  };
  const out = {};
  for (const key of Object.keys(DEFAULT_AGENTS)) {
    out[key] = makeCliAgent({ ...DEFAULT_AGENTS[key], ...(config.agents?.[key] || {}) }, opts);
  }
  return out;
}

module.exports = { buildAgents, makeCliAgent, makeEchoAgent, toCommandLineArg, DEFAULT_AGENTS };
