import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAnswers, assessConfirmations, generatePack, generatePreview,
  packToPrintableHtml, filterCards, inspectCard, looksLikeExamDump,
  questionGivesAwayAnswer, DISCLAIMER, REFUND_PLACEHOLDER, CAPS, COST_ESTIMATE,
} from '../src/core/index.mjs';
import {
  SAMPLE_NOTES, SHORT_NOTES, EXAM_DUMP, THIN_NOTES, validAnswers, stubCompleteQuiz, stubQuizCards,
} from './fixtures.mjs';

test('validateAnswers accepts own adult notes and drops unknown fields', () => {
  const v = validateAnswers({ ...validAnswers(), hacker: 'x', email: 'buyer@example.test' });
  assert.equal(v.ok, true);
  assert.equal(v.answers.hacker, undefined);
  assert.equal(v.answers.email, undefined);
  assert.equal(v.answers.adult, true);
  assert.equal(v.answers.ownNotes, true);
  assert.ok(v.answers.notes.includes('Photosynthesis'));
});

test('caps reject short notes, oversized notes, thin notes, and missing confirmations', () => {
  assert.equal(validateAnswers(validAnswers({ notes: SHORT_NOTES })).ok, false);
  assert.equal(validateAnswers(validAnswers({ notes: `${SAMPLE_NOTES}\n${'word '.repeat(4000)}` })).ok, false);
  assert.equal(validateAnswers(validAnswers({ notes: THIN_NOTES })).ok, false);
  assert.match(validateAnswers(validAnswers({ notes: THIN_NOTES })).errors.join(' '), /enough|distinct|filler/i);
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

test('full pack uses the stubbed model and keeps grounded study cards', async () => {
  const pack = await generatePack(validAnswers(), { completeQuiz: stubCompleteQuiz });
  assert.equal(pack.preview, false);
  assert.ok(pack.cardCount >= CAPS.minCards);
  assert.ok(pack.cardCount <= CAPS.targetCards);
  assert.equal(pack.cards.length, pack.cardCount);
  const questions = new Set();
  for (const card of pack.cards) {
    assert.ok(card.question && card.answer && card.rationale && card.source);
    assert.ok(SAMPLE_NOTES.toLowerCase().includes(card.source.toLowerCase()), card.source);
    assert.equal(questionGivesAwayAnswer(card.question, card.answer), false);
    assert.doesNotMatch(card.question, /what should you remember about|which term from your notes matches|fill in the blank/i);
    assert.doesNotMatch(card.rationale, /^Your notes say:/);
    questions.add(card.question.toLowerCase());
  }
  assert.equal(questions.size, pack.cards.length);
});

test('preview shows two questions and withholds answers', async () => {
  const preview = await generatePreview(validAnswers(), { completeQuiz: stubCompleteQuiz });
  assert.equal(preview.preview, true);
  assert.equal(preview.cards.length, CAPS.previewCards);
  for (const card of preview.cards) {
    assert.ok(card.question);
    assert.equal(card.answer, null);
    assert.equal(card.rationale, null);
  }
});

test('generation fails closed without an AI adapter and does not emit template cards', async () => {
  await assert.rejects(() => generatePack(validAnswers()), /not configured/);
});

test('quality check rejects empty, duplicate, leaking, template and ungrounded cards', () => {
  const notes = SAMPLE_NOTES;
  const good = stubQuizCards(notes, 1)[0];
  assert.equal(inspectCard(good, notes).ok, true);
  assert.equal(inspectCard({ ...good, question: '' }, notes).ok, false);
  assert.equal(inspectCard({ ...good, answer: '' }, notes).ok, false);
  assert.equal(inspectCard({ ...good, rationale: '' }, notes).ok, false);
  assert.equal(inspectCard({ ...good, question: 'TODO' }, notes).ok, false);
  assert.equal(inspectCard({ ...good, source: 'this excerpt is not in the notes at all' }, notes).ok, false);
  assert.equal(inspectCard({
    ...good,
    question: 'The answer is chlorophyll, the green pigment in the chloroplast. What is it?',
    answer: 'Chlorophyll, the green pigment in the chloroplast.',
  }, notes).ok, false);
  assert.equal(inspectCard({
    question: 'According to your notes, what should you remember about Chlorophyll?',
    answer: 'Chlorophyll is the green pigment that absorbs light inside the chloroplast.',
    rationale: 'Your notes say: "Chlorophyll is the green pigment that absorbs light inside the chloroplast."',
    source: 'Chlorophyll is the green pigment that absorbs light inside the chloroplast.',
  }, notes).ok, false);
  assert.equal(inspectCard({
    ...good,
    rationale: good.source,
  }, notes).ok, false);

  const { cards, rejected } = filterCards([
    good,
    { ...good },
    { question: '', answer: '', rationale: '', source: '' },
    { question: 'Hi', answer: 'x', rationale: 'no', source: 'no' },
  ], notes);
  assert.equal(cards.length, 1);
  assert.ok(rejected.length >= 3);
  assert.ok(rejected.some((r) => r.errors.includes('duplicate question')));
});

test('answers need not be exact note substrings if the excerpt is cited', () => {
  const card = {
    question: 'Which pigment lets a plant capture light for photosynthesis?',
    answer: 'The green light-absorbing pigment inside chloroplasts.',
    rationale: 'Without that pigment the leaf cannot capture the light energy named in the notes.',
    source: 'Chlorophyll is the green pigment that absorbs light inside the chloroplast.',
  };
  assert.equal(SAMPLE_NOTES.includes(card.answer), false);
  assert.equal(inspectCard(card, SAMPLE_NOTES).ok, true);
});

test('printable HTML escapes cards and includes answers and excerpts', async () => {
  const pack = await generatePack(validAnswers({ title: 'Plant <biology>' }), { completeQuiz: stubCompleteQuiz });
  const html = packToPrintableHtml(pack);
  assert.match(html, /Plant &lt;biology&gt;/);
  assert.match(html, /Answer\./);
  assert.match(html, /From your notes/);
  assert.match(html, /print or save as PDF/);
  assert.doesNotMatch(html, /<biology>/);
});

test('documented per-order model cost stays well below the US$5 price', () => {
  assert.ok(COST_ESTIMATE.paidOrderUsd < 0.05);
  assert.equal(COST_ESTIMATE.model, 'gemini-3.5-flash-lite');
});
