// ExamTutor packaged core. Node 24 ESM, zero dependencies, no I/O, deterministic.
//
// Contract:
//   validateAnswers(input)     -> { ok:true, answers } | { ok:false, errors }
//   assessConfirmations(answers) -> { status:'ok'|'not_eligible', reasons, message }
//   generatePreview(answers)   -> 2 sample cards, answers withheld
//   generatePack(answers)      -> about 20 grounded cards with answer + rationale
//   packToPrintableHtml(pack)  -> printable HTML download
//
// The server MUST refuse checkout unless confirmations are ok.
// Generation does not call a paid API. Cost per order is $0 for the model.

export { CAPS } from './caps.mjs';
export { validateAnswers, assessConfirmations, DISCLAIMER, REFUND_PLACEHOLDER } from './validate.mjs';
export { generatePack, generatePreview, generateCards, packToPrintableHtml } from './generate.mjs';
export { filterCards, inspectCard, packPassesQuality } from './quality.mjs';
export { normalizeNotes, looksLikeExamDump, splitUnits } from './notes.mjs';
