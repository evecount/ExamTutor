// Quality and grounding checks for quiz cards.
// A card is kept only when it is complete, unique, cites a notes excerpt,
// and does not give the answer away in the question.

import { CAPS } from './caps.mjs';
import { notesFingerprint } from './notes.mjs';

function clean(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function fold(value) {
  return clean(value).toLowerCase();
}

export function normalizeCardKey(question) {
  return fold(question).replace(/[^a-z0-9]+/g, ' ').trim();
}

export function excerptInNotes(excerpt, notes) {
  const source = fold(excerpt);
  const haystack = notesFingerprint(notes);
  return Boolean(source) && haystack.includes(source);
}

export function questionGivesAwayAnswer(question, answer) {
  const q = fold(question);
  const a = fold(answer);
  if (!q || !a) return false;
  if (a.length >= 4 && q.includes(a)) return true;
  if (a.length < 4) {
    const escaped = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(q)) return true;
  }
  const answerWords = a.split(/[^a-z0-9]+/).filter((w) => w.length >= 5);
  if (answerWords.length >= 4) {
    const hit = answerWords.filter((w) => q.includes(w)).length;
    if (hit / answerWords.length >= 0.8) return true;
  }
  return false;
}

export function looksLikeTemplateCard(card) {
  const q = fold(card?.question);
  const r = fold(card?.rationale);
  if (/what should you remember about/.test(q)) return true;
  if (/which term from your notes matches/.test(q)) return true;
  if (/fill in the blank from your notes/.test(q)) return true;
  if (/^your notes say:/.test(r) && r.includes(fold(card?.source || ''))) return true;
  return false;
}

export function rationaleIsUseful(rationale, source, answer) {
  const r = fold(rationale);
  const s = fold(source);
  const a = fold(answer);
  if (!r) return false;
  if (s && (r === s || r === `your notes say: "${s}"` || r === `your notes say: ${s}`)) return false;
  if (a && r === a) return false;
  return true;
}

export function cardIsGrounded(card, notes) {
  const source = clean(card?.source);
  if (source.length < CAPS.minSourceChars) return false;
  return excerptInNotes(source, notes);
}

export function inspectCard(card, notes) {
  const errors = [];
  if (!card || typeof card !== 'object' || Array.isArray(card)) {
    return { ok: false, errors: ['card must be an object'] };
  }
  const question = clean(card.question);
  const answer = clean(card.answer);
  const rationale = clean(card.rationale);
  const source = clean(card.source);

  if (!question) errors.push('empty question');
  if (!answer) errors.push('empty answer');
  if (!rationale) errors.push('empty rationale');
  if (!source) errors.push('empty source excerpt');
  if (question && (question.length < CAPS.minQuestionChars || question.length > CAPS.maxQuestionChars)) {
    errors.push('malformed question length');
  }
  if (answer && (answer.length < CAPS.minAnswerChars || answer.length > CAPS.maxAnswerChars)) {
    errors.push('malformed answer length');
  }
  if (rationale && (rationale.length < CAPS.minRationaleChars || rationale.length > CAPS.maxRationaleChars)) {
    errors.push('malformed rationale length');
  }
  if (source && (source.length < CAPS.minSourceChars || source.length > CAPS.maxSourceChars)) {
    errors.push('malformed source excerpt length');
  }
  if (/^(todo|tbd|n\/a|none|null|undefined|\.+)$/i.test(question)
    || /^(todo|tbd|n\/a|none|null|undefined|\.+)$/i.test(answer)) {
    errors.push('malformed placeholder card');
  }
  if (question && answer && question.toLowerCase() === answer.toLowerCase()) {
    errors.push('malformed card: question equals answer');
  }
  if (question && answer && questionGivesAwayAnswer(question, answer)) {
    errors.push('question gives away the answer');
  }
  if (looksLikeTemplateCard({ question, answer, rationale, source })) {
    errors.push('template or filler card');
  }
  if (rationale && !rationaleIsUseful(rationale, source, answer)) {
    errors.push('rationale only repeats the notes');
  }
  if (!cardIsGrounded({ question, answer, rationale, source }, notes)) {
    errors.push('card is not grounded in the notes');
  }
  return errors.length ? { ok: false, errors } : {
    ok: true,
    card: { question, answer, rationale, source },
  };
}

export function filterCards(cards, notes) {
  const kept = [];
  const rejected = [];
  const seen = new Set();
  for (const raw of Array.isArray(cards) ? cards : []) {
    const inspected = inspectCard(raw, notes);
    if (!inspected.ok) {
      rejected.push({ card: raw, errors: inspected.errors });
      continue;
    }
    const key = normalizeCardKey(inspected.card.question);
    if (!key || seen.has(key)) {
      rejected.push({ card: raw, errors: ['duplicate question'] });
      continue;
    }
    seen.add(key);
    kept.push(inspected.card);
  }
  return { cards: kept, rejected };
}

export function packPassesQuality(cards, notes, { minCards = CAPS.minCards } = {}) {
  const { cards: kept, rejected } = filterCards(cards, notes);
  const errors = [];
  if (kept.length < minCards) errors.push(`need at least ${minCards} grounded cards`);
  return { ok: errors.length === 0, cards: kept, rejected, errors };
}
