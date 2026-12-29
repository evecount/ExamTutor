// Input and output caps. Unpaid visitors can only request a short preview;
// the full pack is generated after payment from notes stored on the server.

export const CAPS = Object.freeze({
  minNotesChars: 600,
  maxNotesChars: 12000,
  minTitleChars: 0,
  maxTitleChars: 80,
  minUnits: 12,
  targetCards: 20,
  minCards: 12,
  previewCards: 2,
  minQuestionChars: 16,
  maxQuestionChars: 280,
  minAnswerChars: 2,
  maxAnswerChars: 220,
  minRationaleChars: 24,
  maxRationaleChars: 360,
  minSourceChars: 24,
  maxSourceChars: 280,
  minUnitChars: 36,
  maxUnitChars: 420,
  previewMaxOutputTokens: 800,
  packMaxOutputTokens: 3500,
});
