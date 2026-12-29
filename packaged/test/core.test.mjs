import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAnswers, assessConfirmations, generatePack, generatePreview,
  packToPrintableHtml, filterCards, inspectCard, looksLikeExamDump,
  DISCLAIMER, REFUND_PLACEHOLDER, CAPS,
} from '../src/core/index.mjs';
import { SAMPLE_NOTES, SHORT_NOTES, EXAM_DUMP, validAnswers } from './fixtures.mjs';

test('validateAnswers accepts own adult notes and drops unknown fields', () => {
  const v = validateAnswers({ ...validAnswers(), hacker: 'x', email: 'buyer@example.test' });
  assert.equal(v.ok, true);
  assert.equal(v.answers.hacker, undefined);
  assert.equal(v.answers.email, undefined);
  assert.equal(v.answers.adult, true);
  assert.equal(v.answers.ownNotes, true);
  assert.ok(v.answers.notes.includes('Photosynthesis'));
});

test('caps reject short notes, oversized notes, and missing confirmations', () => {
  assert.equal(validateAnswers(validAnswers({ notes: SHORT_NOTES })).ok, false);
  assert.equal(validateAnswers(validAnswers({ notes: `${SAMPLE_NOTES}\n${'word '.repeat(4000)}` })).ok, false);
  assert.equal(validateAnswers(validAnswers({ ownNotes: false })).ok, false);
  assert.equal(validateAnswers(validAnswers({ adult: false })).ok, false);
  assert.equal(validateAnswers(validAnswers({ title: 'x'.repeat(81) })).ok, false);
  assert.equal(validateAnswers(null).ok, false);
  const tooLong = validateAnswers(validAnswers({ notes: 'A'.repeat(CAPS.maxNotesChars + 1) }));
  assert.equal(tooLong.ok, false);
});

test('exam dumps and published papers are refused', () => {
  assert.equal(looksLikeExamDump(EXAM_DUMP), true);
  const v = validateAnswers(validAnswers({ notes: EXAM_DUMP }));
  assert.equal(v.ok, false);
  assert.match(v.errors.join(' '), /exam dump/i);
  assert.match(validateAnswers(validAnswers({ notes: SHORT_NOTES })).errors.join(' '), /at least 600 characters/);
  assert.equal(looksLikeExamDump(SAMPLE_NOTES), false);
});

test('confirmations gate adults and own notes', () => {
  assert.equal(assessConfirmations(validAnswers()).status, 'ok');
  assert.equal(assessConfirmations(validAnswers({ adult: false })).status, 'not_eligible');
  assert.equal(assessConfirmations(validAnswers({ ownNotes: false })).status, 'not_eligible');
  assert.match(DISCLAIMER, /study aid/);
  assert.match(REFUND_PLACEHOLDER, /OWNER PLACEHOLDER/);
});

test('full pack has about 20 grounded cards with answer and rationale', () => {
  const pack = generatePack(validAnswers());
  assert.equal(pack.preview, false);
  assert.ok(pack.cardCount >= CAPS.minCards);
  assert.ok(pack.cardCount <= CAPS.targetCards);
  assert.equal(pack.cards.length, pack.cardCount);
  const questions = new Set();
  for (const card of pack.cards) {
    assert.ok(card.question && card.answer && card.rationale);
    assert.ok(SAMPLE_NOTES.toLowerCase().includes(card.answer.toLowerCase()), card.answer);
    assert.match(card.rationale, /Your notes say/);
    questions.add(card.question.toLowerCase());
  }
  assert.equal(questions.size, pack.cards.length);
});

test('preview shows two questions and withholds answers', () => {
  const preview = generatePreview(validAnswers());
  assert.equal(preview.preview, true);
  assert.equal(preview.cards.length, CAPS.previewCards);
  assert.ok(preview.totalCards >= CAPS.minCards);
  for (const card of preview.cards) {
    assert.ok(card.question);
    assert.equal(card.answer, null);
    assert.equal(card.rationale, null);
  }
});

test('generation is deterministic for the same notes', () => {
  assert.deepEqual(generatePack(validAnswers()), generatePack(validAnswers()));
});

test('quality check rejects empty, duplicate and malformed cards', () => {
  const notes = SAMPLE_NOTES;
  const good = {
    question: 'What is chlorophyll, according to your notes?',
    answer: 'the green pigment that absorbs light inside the chloroplast',
    rationale: 'Your notes say: "Chlorophyll is the green pigment that absorbs light inside the chloroplast."',
    source: 'Chlorophyll is the green pigment that absorbs light inside the chloroplast.',
  };
  assert.equal(inspectCard(good, notes).ok, true);
  assert.equal(inspectCard({ ...good, question: '' }, notes).ok, false);
  assert.equal(inspectCard({ ...good, answer: '' }, notes).ok, false);
  assert.equal(inspectCard({ ...good, rationale: '' }, notes).ok, false);
  assert.equal(inspectCard({ ...good, question: 'TODO' }, notes).ok, false);
  assert.equal(inspectCard({ ...good, answer: 'not in the notes at all' }, notes).ok, false);

  const { cards, rejected } = filterCards([
    good,
    { ...good },
    { question: '', answer: '', rationale: '' },
    { question: 'Hi', answer: 'x', rationale: 'no' },
  ], notes);
  assert.equal(cards.length, 1);
  assert.ok(rejected.length >= 3);
  assert.ok(rejected.some((r) => r.errors.includes('duplicate question')));
});

test('printable HTML escapes cards and includes answers', () => {
  const pack = generatePack(validAnswers({ title: 'Plant <biology>' }));
  const html = packToPrintableHtml(pack);
  assert.match(html, /Plant &lt;biology&gt;/);
  assert.match(html, /Answer\./);
  assert.match(html, /print or save as PDF/);
  assert.doesNotMatch(html, /<biology>/);
});
