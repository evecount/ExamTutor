// Input and output caps. Unpaid visitors can only request a short preview;
// the full pack is generated after payment from notes stored on the server.

export const CAPS = Object.freeze({
  minNotesChars: 600,
  maxNotesChars: 12000,
  minTitleChars: 0,
  maxTitleChars: 80,
  targetCards: 20,
  minCards: 12,
  previewCards: 2,
  minQuestionChars: 12,
  maxQuestionChars: 280,
  minAnswerChars: 2,
  maxAnswerChars: 180,
  minRationaleChars: 16,
  maxRationaleChars: 360,
  minUnitChars: 36,
  maxUnitChars: 420,
});
