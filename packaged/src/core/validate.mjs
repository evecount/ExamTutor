// Answer validation for the one-button ExamTutor flow.
// Unknown fields are dropped. Notes are capped. Adult + own-notes
// confirmations are required. Exam dumps are refused.

import { CAPS } from './caps.mjs';
import { looksLikeExamDump, normalizeNotes, splitUnits } from './notes.mjs';

export const DISCLAIMER =
  'ExamTutor turns your own notes into a printable quiz-card pack for adult study. '
  + 'It is a study aid, not an official exam, not a grade promise, and not a substitute for teaching.';

export const REFUND_PLACEHOLDER =
  '[OWNER PLACEHOLDER: refund policy wording is not decided. Do not invent a refund policy.]';

function asBool(value) {
  return value === true || value === 'true' || value === 'on' || value === 1 || value === '1';
}

export function validateAnswers(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: ['answers must be an object'] };
  }

  const notes = normalizeNotes(input.notes);
  if (!notes) errors.push('Notes are required.');
  if (notes && notes.length < CAPS.minNotesChars) {
    errors.push(`Notes must be at least ${CAPS.minNotesChars} characters.`);
  }
  if (notes && notes.length > CAPS.maxNotesChars) {
    errors.push(`Notes must be at most ${CAPS.maxNotesChars} characters.`);
  }
  if (notes && looksLikeExamDump(notes)) {
    errors.push('Exam dumps and published exam papers are not accepted. Paste your own notes.');
  }
  if (notes && splitUnits(notes).length < CAPS.minUnits) {
    errors.push(`Notes need at least ${CAPS.minUnits} distinct sentences so a pack can be written without filler.`);
  }

  let title = typeof input.title === 'string' ? input.title.replace(/\s+/g, ' ').trim() : '';
  if (title.length > CAPS.maxTitleChars) errors.push(`Title must be at most ${CAPS.maxTitleChars} characters.`);
  if (!title) title = 'Quiz-card pack';

  const ownNotes = asBool(input.ownNotes);
  const adult = asBool(input.adult);
  if (!ownNotes) errors.push('Confirm these are your own notes.');
  if (!adult) errors.push('Confirm you are an adult.');

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    answers: { notes, title, ownNotes: true, adult: true },
  };
}

export function assessConfirmations(answers) {
  if (!answers?.adult) {
    return {
      status: 'not_eligible',
      reasons: ['adult'],
      message: 'ExamTutor is for adults. Confirm you are 18 or older to continue.',
    };
  }
  if (!answers?.ownNotes) {
    return {
      status: 'not_eligible',
      reasons: ['ownNotes'],
      message: 'Paste or upload your own notes. Exam dumps and other people’s papers are not accepted.',
    };
  }
  return { status: 'ok', reasons: [], message: '' };
}
