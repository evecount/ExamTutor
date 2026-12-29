// ExamTutor packaged core. Node 24 ESM, zero dependencies.
//
// Contract:
//   validateAnswers(input)     -> { ok:true, answers } | { ok:false, errors }
//   assessConfirmations(answers) -> { status:'ok'|'not_eligible', reasons, message }
//   generatePreview(answers, { completeQuiz }) -> 2 sample cards, answers withheld
//   generatePack(answers, { completeQuiz })    -> about 20 grounded cards
//   packToPrintableHtml(pack)  -> printable HTML download
//
// The server MUST refuse checkout unless confirmations are ok and the notes
// have enough material. Generation requires an injected AI adapter. There is
// no template-card fallback.

export { CAPS } from './caps.mjs';
export { validateAnswers, assessConfirmations, DISCLAIMER, REFUND_PLACEHOLDER } from './validate.mjs';
export {
  generatePack, generatePreview, packToPrintableHtml, notesHaveEnoughMaterial,
  buildQuizPrompt, COST_ESTIMATE,
} from './generate.mjs';
export {
  filterCards, inspectCard, packPassesQuality, questionGivesAwayAnswer, excerptInNotes,
} from './quality.mjs';
export { normalizeNotes, looksLikeExamDump, splitUnits } from './notes.mjs';
