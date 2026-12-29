// Quality and grounding checks for quiz cards.
// A card is kept only when it is complete, unique, and tied to the buyer's notes.

import { CAPS } from './caps.mjs';
import { notesFingerprint } from './notes.mjs';

function clean(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function normalizeCardKey(question) {
  return clean(question).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function cardIsGrounded(card, notes) {
  const haystack = notesFingerprint(notes);
  if (!haystack) return false;
  const answer = clean(card?.answer).toLowerCase();
  const source = clean(card?.source).toLowerCase();
  if (answer.length < CAPS.minAnswerChars) return false;
  if (!haystack.includes(answer)) return false;
  if (source && !haystack.includes(source)) return false;
  const rationale = clean(card?.rationale).toLowerCase();
  if (source && !rationale.includes(source.slice(0, Math.min(source.length, 48)))) {
    // Rationale must quote or clearly rest on the source sentence.
    if (!rationale.includes(answer)) return false;
  }
  return true;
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
  if (question && (question.length < CAPS.minQuestionChars || question.length > CAPS.maxQuestionChars)) {
    errors.push('malformed question length');
  }
  if (answer && (answer.length < CAPS.minAnswerChars || answer.length > CAPS.maxAnswerChars)) {
    errors.push('malformed answer length');
  }
  if (rationale && (rationale.length < CAPS.minRationaleChars || rationale.length > CAPS.maxRationaleChars)) {
    errors.push('malformed rationale length');
  }
  if (/^(todo|tbd|n\/a|none|null|undefined|\.+)$/i.test(question)
    || /^(todo|tbd|n\/a|none|null|undefined|\.+)$/i.test(answer)) {
    errors.push('malformed placeholder card');
  }
  if (question && answer && question.toLowerCase() === answer.toLowerCase()) {
    errors.push('malformed card: question equals answer');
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
  if (rejected.some((r) => r.errors.includes('empty question') || r.errors.includes('empty answer'))) {
    // Empty cards are dropped; the pack fails only if too few remain.
  }
  return { ok: errors.length === 0, cards: kept, rejected, errors };
}
