// Deterministic quiz-card generation from the buyer's own notes.
// No AI model is required. Every card is grounded in a sentence from the notes.
// Reuses the old app's idea of a question + answer + short rationale, without
// school-paper imagery, sharing, or exam-dump patterns.

import { CAPS } from './caps.mjs';
import { normalizeNotes, splitUnits } from './notes.mjs';
import { filterCards, packPassesQuality } from './quality.mjs';

const STOP = new Set(`
a an the and or but if then so than that this these those of to in on for from by with as at
is are was were be been being it its they them their we you your i me my our us he she his her
not no yes do does did done can could should would will just also only very more most such
into over under about after before between through during without within each other some any
there here when where which who whom whose what why how than too own same both few many much
`.trim().split(/\s+/));

function clip(text, max) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return (sp > 24 ? cut.slice(0, sp) : cut).trim();
}

// Answers must stay exact substrings of the notes so the grounding check holds.
function groundedSlice(text, max) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return clip(s, max);
}

function contentWords(text) {
  return String(text)
    .replace(/[^A-Za-z0-9' -]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4 && !STOP.has(w.toLowerCase()));
}

function pickKeyTerm(unit) {
  const quoted = /[“"]([^”"]{3,60})[”"]/.exec(unit);
  if (quoted) return quoted[1].trim();

  const definition = /^(.{2,70}?)\s+(?:is|are|means|refers to)\s+/i.exec(unit);
  if (definition) {
    const term = definition[1].replace(/^(the|a|an)\s+/i, '').trim();
    if (term.length >= 3 && term.length <= 70) return term;
  }

  const words = contentWords(unit);
  if (!words.length) return '';
  words.sort((a, b) => b.length - a.length || a.localeCompare(b));
  return words[0];
}

function definitionParts(unit) {
  const m = /^(.{2,70}?)\s+(is|are|means|refers to)\s+(.{8,200})$/i.exec(unit.replace(/[.?!]$/, ''));
  if (!m) return null;
  const term = m[1].replace(/^(the|a|an)\s+/i, '').trim();
  const def = m[3].trim();
  if (term.length < 3 || def.length < 8) return null;
  return { term, def };
}

function cloze(unit, term) {
  const idx = unit.toLowerCase().indexOf(term.toLowerCase());
  if (idx === -1) return '';
  return `${unit.slice(0, idx)}______${unit.slice(idx + term.length)}`;
}

function rationaleFor(unit) {
  return clip(`Your notes say: "${unit}"`, CAPS.maxRationaleChars);
}

function cardFromUnit(unit, index) {
  const source = unit;
  const defined = definitionParts(unit);
  if (defined && index % 3 === 0) {
    return {
      question: clip(`What is ${defined.term}, according to your notes?`, CAPS.maxQuestionChars),
      answer: groundedSlice(defined.def, CAPS.maxAnswerChars),
      rationale: rationaleFor(unit),
      source,
    };
  }

  const term = pickKeyTerm(unit);
  if (term && unit.toLowerCase().includes(term.toLowerCase()) && index % 2 === 0) {
    const blanked = cloze(unit, term);
    if (blanked.includes('______')) {
      return {
        question: clip(`Fill in the blank from your notes: ${blanked}`, CAPS.maxQuestionChars),
        answer: groundedSlice(term, CAPS.maxAnswerChars),
        rationale: rationaleFor(unit),
        source,
      };
    }
  }

  const topic = term || clip(unit, 42);
  return {
    question: clip(`According to your notes, what should you remember about ${topic}?`, CAPS.maxQuestionChars),
    answer: groundedSlice(unit.replace(/[.?!]$/, ''), CAPS.maxAnswerChars),
    rationale: rationaleFor(unit),
    source,
  };
}

function extraCards(units) {
  const extras = [];
  for (let i = 0; i < units.length; i += 1) {
    const unit = units[i];
    const term = pickKeyTerm(unit);
    if (!term) continue;
    extras.push({
      question: clip(`Which term from your notes matches this idea: ${clip(unit, 140)}`, CAPS.maxQuestionChars),
      answer: groundedSlice(term, CAPS.maxAnswerChars),
      rationale: rationaleFor(unit),
      source: unit,
    });
  }
  return extras;
}

export function generateCards(notes, { limit = CAPS.targetCards } = {}) {
  const normalized = normalizeNotes(notes);
  const units = splitUnits(normalized);
  const raw = [];
  units.forEach((unit, i) => raw.push(cardFromUnit(unit, i)));
  raw.push(...extraCards(units));
  const { cards } = filterCards(raw, normalized);
  return cards.slice(0, limit);
}

export function generatePack(answers, { preview = false } = {}) {
  const notes = normalizeNotes(answers?.notes);
  const title = String(answers?.title || 'Quiz-card pack').trim() || 'Quiz-card pack';
  const wanted = preview ? CAPS.previewCards : CAPS.targetCards;
  const minCards = preview ? 1 : CAPS.minCards;
  const generated = generateCards(notes, { limit: Math.max(wanted, CAPS.targetCards) });
  const quality = packPassesQuality(generated, notes, { minCards });
  if (!quality.ok) {
    const err = new Error(quality.errors[0] || 'Could not build a grounded quiz pack from these notes.');
    err.status = 422;
    err.code = 'generation_failed';
    throw err;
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
    totalCards: preview ? Math.min(quality.cards.length, CAPS.targetCards) : cards.length,
    cards,
  };
}

export function generatePreview(answers) {
  const full = generatePack(answers, { preview: false });
  const preview = generatePack(answers, { preview: true });
  return { ...preview, totalCards: full.cardCount };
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
