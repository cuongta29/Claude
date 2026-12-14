const STAGE_LABELS = {
  critique: 'Critique / Phản biện',
  rebuttal: 'Rebuttal / Bác bỏ',
  conclusion: 'Conclusion / Kết luận',
  synthesis: 'FINAL RESULT / KẾT QUẢ CUỐI',
};

const ICONS = { Antigravity: '🟦', Codex: '🟩', Claude: '🟧' };

function formatTurn(stage, speaker, text) {
  const icon = ICONS[speaker] || '▪️';
  const header = `${icon} ${speaker.toUpperCase()} · ${STAGE_LABELS[stage] || stage}`;
  const footer =
    stage === 'synthesis'
      ? '\n\n— Claude (chair). Please review. / Mời sếp xem xét.'
      : '';
  return `${header}\n\n${text}${footer}`;
}

module.exports = { formatTurn };
