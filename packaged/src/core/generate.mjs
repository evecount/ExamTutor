// Quiz-card generation from the buyer's own notes.
// A paid model writes the cards. There is no template fallback: if the AI
// adapter is missing or returns weak cards, generation fails closed.
// Reuses the old app's notes-to-quiz idea (question + answer + rationale)
// without school-paper imagery, sharing, or exam-dump patterns.

import { CAPS } from './caps.mjs';
import { normalizeNotes, splitUnits } from './notes.mjs';
import { packPassesQuality } from './quality.mjs';

export const COST_ESTIMATE = Object.freeze({
  model: 'gemini-3.5-flash-lite',
  inputUsdPerMillion: 0.30,
  outputUsdPerMillion: 2.50,
  previewUsd: 0.003,
  packUsd: 0.012,
  paidOrderUsd: 0.015,
  note: 'Worst-case Gemini Flash-Lite list prices, capped tokens, one preview plus one paid pack.',
});

function fail(message, { status = 422, code = 'generation_failed' } = {}) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

export function notesHaveEnoughMaterial(notes) {
  const normalized = normalizeNotes(notes);
  return normalized.length >= CAPS.minNotesChars && splitUnits(normalized).length >= CAPS.minUnits;
}

export function buildQuizPrompt(notes, { cardCount }) {
  return `You write adult study quiz cards from the buyer's own notes.

Return JSON only, with this shape:
{"cards":[{"question":"...","answer":"...","rationale":"...","source":"..."}]}

Rules:
- Write exactly ${cardCount} cards if the notes support that many; never invent facts that are not in the notes.
- Each question must be a real study question, not a fill-in-the-blank of the longest word and not "what should you remember about X?".
- The question must not contain the answer.
- The answer should be concise and correct according to the notes. It does not need to copy the notes word for word.
- The rationale must explain why the answer is right, in one or two sentences. Do not merely repeat the source sentence.
- source must be a short excerpt copied from the notes that supports the card.
- Do not write exam-dump items, trick questions, or cards about the instructions.
- Use clear adult language.

Notes:
${notes}`;
}

function parseModelCards(payload) {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.cards)) return payload.cards;
  if (typeof payload === 'string') {
    const trimmed = payload.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return parseModelCards(JSON.parse(trimmed)); } catch { return []; }
  }
  return [];
}

export async function generatePack(answers, {
  preview = false, completeQuiz,
} = {}) {
  if (typeof completeQuiz !== 'function') {
    throw fail('Quiz generation is not configured. No pack has been sold.', {
      status: 503, code: 'ai_not_configured',
    });
  }
  const notes = normalizeNotes(answers?.notes);
  const title = String(answers?.title || 'Quiz-card pack').trim() || 'Quiz-card pack';
  if (!notesHaveEnoughMaterial(notes)) {
    throw fail('These notes do not have enough distinct material for a quiz-card pack.');
  }

  const wanted = preview ? CAPS.previewCards : CAPS.targetCards;
  const minCards = preview ? CAPS.previewCards : CAPS.minCards;
  const raw = await completeQuiz({
    notes,
    cardCount: wanted,
    maxOutputTokens: preview ? CAPS.previewMaxOutputTokens : CAPS.packMaxOutputTokens,
    prompt: buildQuizPrompt(notes, { cardCount: wanted }),
  });
  const quality = packPassesQuality(parseModelCards(raw), notes, { minCards });
  if (!quality.ok) {
    throw fail(quality.errors[0] || 'Could not build a grounded quiz pack from these notes.');
  }
  const cards = quality.cards.slice(0, wanted).map((card, i) => ({
    n: i + 1,
    question: card.question,
    answer: preview ? null : card.answer,
    rationale: preview ? null : card.rationale,
    source: preview ? null : card.source,
  }));
  return {
    title,
    preview,
    cardCount: cards.length,
    totalCards: preview ? CAPS.targetCards : cards.length,
    cards,
  };
}

export async function generatePreview(answers, opts = {}) {
  return generatePack(answers, { ...opts, preview: true });
}

export function packToPrintableHtml(pack) {
  const escape = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const cards = (pack.cards || []).map((card) => `
    <article class="card">
      <h2>Card ${escape(card.n)}</h2>
      <p class="q"><strong>Question.</strong> ${escape(card.question)}</p>
      <p class="a"><strong>Answer.</strong> ${escape(card.answer)}</p>
      <p class="r"><strong>Why.</strong> ${escape(card.rationale)}</p>
      <p class="s"><strong>From your notes.</strong> ${escape(card.source)}</p>
    </article>`).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escape(pack.title)} — ExamTutor quiz cards</title>
<style>
  body{font-family:Georgia,serif;max-width:720px;margin:24px auto;color:#1c1917;background:#fff;line-height:1.45}
  h1{font-size:1.6rem;margin:0 0 8px}
  .meta{color:#57534e;margin-bottom:24px}
  .card{border:1px solid #d6d3d1;border-radius:12px;padding:16px 18px;margin:0 0 14px;break-inside:avoid}
  h2{font-size:1rem;margin:0 0 8px}
  p{margin:6px 0}
  .s{color:#57534e}
  @media print{body{margin:12mm} .card{border-color:#999}}
</style>
</head>
<body>
  <h1>${escape(pack.title)}</h1>
  <p class="meta">ExamTutor quiz-card pack · ${escape(pack.cardCount)} cards · grounded in your notes · print or save as PDF</p>
  ${cards}
</body>
</html>`;
}
