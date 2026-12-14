// The debate flow. Claude moderates and has the final word.
//
//   1. Antigravity and Codex each critique the problem (in parallel).
//   2. One rebuttal each: Antigravity rebuts Codex, Codex rebuts Antigravity.
//      No further back-and-forth.
//   3. Each gives its own conclusion.
//   4. Claude synthesizes both sides into one result for the user to review.

// How the agents speak to the user. Override with "addressing" in config.json.
const DEFAULT_ADDRESSING =
  'The user is your boss. In Vietnamese, always address the user as "sếp" and refer to yourself as "em" ' +
  '(for example "Thưa sếp, em thấy..."); never call the user "bạn" and never call yourself "tôi" or "mình". ' +
  'In English, address the user as "boss".';
let ADDRESSING = DEFAULT_ADDRESSING;
function setAddressing(text) {
  ADDRESSING = text == null ? DEFAULT_ADDRESSING : String(text);
}

const LANGUAGE_RULE =
  'Reply in the same language the problem is written in (Vietnamese or English). ' +
  'Plain text only, no Markdown tables. Keep it under 250 words.';

function critiquePrompt(name, problem) {
  return [
    `You are ${name}, one of two critics on an AI council. Claude moderates.`,
    'Give your critique of the problem below: the key issues, risks, weak assumptions,',
    'and what a good answer must get right. Be specific and direct.',
    LANGUAGE_RULE,
    ADDRESSING,
    '',
    'PROBLEM:',
    problem,
  ].join('\n');
}

function rebuttalPrompt(name, otherName, problem, own, other) {
  return [
    `You are ${name} on an AI council. This is your ONLY rebuttal turn; there is no further debate.`,
    `Rebut ${otherName}'s critique: say where it is wrong, weak or missing something,`,
    'and concede any point it gets right. Do not repeat your own critique.',
    LANGUAGE_RULE,
    ADDRESSING,
    '',
    'PROBLEM:',
    problem,
    '',
    `YOUR CRITIQUE:`,
    own,
    '',
    `${otherName.toUpperCase()}'S CRITIQUE:`,
    other,
  ].join('\n');
}

function conclusionPrompt(name, otherName, problem, t) {
  return [
    `You are ${name} on an AI council. The debate is over. Give your own final conclusion`,
    'on the problem: your recommended answer and the reasons, taking the rebuttals into account.',
    LANGUAGE_RULE,
    ADDRESSING,
    '',
    'PROBLEM:',
    problem,
    '',
    `YOUR CRITIQUE:\n${t.ownCritique}`,
    '',
    `${otherName.toUpperCase()}'S CRITIQUE:\n${t.otherCritique}`,
    '',
    `YOUR REBUTTAL OF ${otherName.toUpperCase()}:\n${t.ownRebuttal}`,
    '',
    `${otherName.toUpperCase()}'S REBUTTAL OF YOU:\n${t.otherRebuttal}`,
  ].join('\n');
}

function synthesisPrompt(problem, r) {
  return [
    'You are Claude, the chair of an AI council with final authority.',
    'Antigravity and Codex have critiqued the problem, rebutted each other once, and concluded.',
    'Synthesize their work into one result for the user to review:',
    '- where they agree,',
    '- where they disagree, and your ruling on each point with the reason,',
    '- the final recommendation,',
    '- open questions the user should decide.',
    'You may overrule either of them. Reply in the same language as the problem.',
    ADDRESSING,
    'Plain text only, no Markdown tables. Keep it under 400 words.',
    '',
    'PROBLEM:',
    problem,
    '',
    `ANTIGRAVITY CRITIQUE:\n${r.antigravity.critique}`,
    '',
    `CODEX CRITIQUE:\n${r.codex.critique}`,
    '',
    `ANTIGRAVITY REBUTTAL OF CODEX:\n${r.antigravity.rebuttal}`,
    '',
    `CODEX REBUTTAL OF ANTIGRAVITY:\n${r.codex.rebuttal}`,
    '',
    `ANTIGRAVITY CONCLUSION:\n${r.antigravity.conclusion}`,
    '',
    `CODEX CONCLUSION:\n${r.codex.conclusion}`,
  ].join('\n');
}

// Calls an agent and turns a failure into a visible note instead of
// aborting the whole council.
async function ask(agent, prompt) {
  try {
    const text = (await agent.ask(prompt)).trim();
    return text || `(${agent.name} returned an empty answer)`;
  } catch (err) {
    return `(${agent.name} failed: ${err.message})`;
  }
}

/**
 * Runs one council session.
 * @param {string} problem
 * @param {{antigravity, codex, claude}} agents  each { name, ask(prompt) => Promise<string> }
 * @param {(stage: string, speaker: string, text: string) => Promise<void>} onTurn
 */
async function runCouncil(problem, agents, onTurn = async () => {}) {
  const { antigravity: A, codex: C, claude: L } = agents;
  const r = { antigravity: {}, codex: {}, claude: {} };

  // 1. Critiques
  [r.antigravity.critique, r.codex.critique] = await Promise.all([
    ask(A, critiquePrompt(A.name, problem)),
    ask(C, critiquePrompt(C.name, problem)),
  ]);
  await onTurn('critique', A.name, r.antigravity.critique);
  await onTurn('critique', C.name, r.codex.critique);

  // 2. One rebuttal each
  [r.antigravity.rebuttal, r.codex.rebuttal] = await Promise.all([
    ask(A, rebuttalPrompt(A.name, C.name, problem, r.antigravity.critique, r.codex.critique)),
    ask(C, rebuttalPrompt(C.name, A.name, problem, r.codex.critique, r.antigravity.critique)),
  ]);
  await onTurn('rebuttal', A.name, r.antigravity.rebuttal);
  await onTurn('rebuttal', C.name, r.codex.rebuttal);

  // 3. Conclusions
  [r.antigravity.conclusion, r.codex.conclusion] = await Promise.all([
    ask(A, conclusionPrompt(A.name, C.name, problem, {
      ownCritique: r.antigravity.critique, otherCritique: r.codex.critique,
      ownRebuttal: r.antigravity.rebuttal, otherRebuttal: r.codex.rebuttal,
    })),
    ask(C, conclusionPrompt(C.name, A.name, problem, {
      ownCritique: r.codex.critique, otherCritique: r.antigravity.critique,
      ownRebuttal: r.codex.rebuttal, otherRebuttal: r.antigravity.rebuttal,
    })),
  ]);
  await onTurn('conclusion', A.name, r.antigravity.conclusion);
  await onTurn('conclusion', C.name, r.codex.conclusion);

  // 4. Claude's synthesis
  r.claude.synthesis = await ask(L, synthesisPrompt(problem, r));
  await onTurn('synthesis', L.name, r.claude.synthesis);

  return r;
}

module.exports = { runCouncil, setAddressing, DEFAULT_ADDRESSING, critiquePrompt, rebuttalPrompt, conclusionPrompt, synthesisPrompt };
