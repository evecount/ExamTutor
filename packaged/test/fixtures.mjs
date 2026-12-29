export const SAMPLE_NOTES = `
Photosynthesis is the process plants use to turn light energy into chemical energy.
Chlorophyll is the green pigment that absorbs light inside the chloroplast.
The light-dependent reactions happen in the thylakoid membrane and produce ATP and NADPH.
The Calvin cycle takes place in the stroma and uses carbon dioxide to make glucose.
Stomata are tiny pores on the leaf surface that let carbon dioxide in and oxygen out.
Water travels from the roots to the leaves through xylem vessels in the stem.
Glucose made in photosynthesis can be stored as starch in the leaf or transported as sucrose.
Oxygen is released as a by-product of splitting water during the light-dependent reactions.
A limiting factor is anything that slows photosynthesis when it is in short supply.
Light intensity, carbon dioxide concentration and temperature are the three main limiting factors.
If light intensity increases, the rate of photosynthesis usually rises until another factor becomes limiting.
Enzymes in the Calvin cycle work best inside a narrow temperature range around the plant's normal conditions.
Very high temperatures denature those enzymes and the rate of photosynthesis falls.
Guard cells open and close the stomata to balance gas exchange against water loss.
On a hot dry day stomata often close, which reduces carbon dioxide intake and slows photosynthesis.
The palisade mesophyll layer contains many chloroplasts and is the main site of photosynthesis.
Spongy mesophyll has air spaces that help gases diffuse through the leaf.
The waxy cuticle reduces water loss from the leaf surface.
Mitochondria release energy from glucose during respiration, which partners with photosynthesis in the plant.
Farmers sometimes raise carbon dioxide levels in greenhouses to increase crop growth.
`.trim();

export const SHORT_NOTES = 'Too short to quiz.';

export const EXAM_DUMP = `
Primary 1 English: 2018 Topical Assessment 1
Paper: English Language Test 3
Duration: 45 minutes
Total Score: 20 Marks
1. Jason ate pancakes for breakfast yesterday.
[ ] eats
[x] ate
[ ] eating
2. The children are waiting for their mother at the library.
[ ] was waiting
[x] are waiting
[ ] is waiting
3. Amy has the neatest handwriting in her class.
[ ] neat
[ ] neater
[x] neatest
4. Whose pencil is this asked Mrs Goh.
[ ] Which
[ ] Who's
[x] Whose
5. The chocolate cake is not sweet enough.
[ ] much
[ ] few
[x] little
6. Alex placed the ball into the box.
[x] into
[ ] over
[ ] under
~~ END OF PAPER ~~
`.trim();

export const THIN_NOTES = Array.from({ length: 18 }, () => (
  'Photosynthesis is the process plants use to turn light energy into chemical energy in the leaf.'
)).join('\n');

export function validAnswers(over = {}) {
  return {
    title: 'Plant biology',
    notes: SAMPLE_NOTES,
    ownNotes: true,
    adult: true,
    ...over,
  };
}

export function stubQuizCards(notes, count = 20) {
  const units = String(notes).split(/\n+/).map((line) => line.trim()).filter((line) => line.length >= 24);
  const prompts = [
    ['Which pigment lets a plant capture light for photosynthesis?', 'Chlorophyll, the green pigment in the chloroplast.', 'The notes identify chlorophyll as the pigment that absorbs light, so the plant can start photosynthesis.'],
    ['Where do the light-dependent reactions of photosynthesis take place?', 'In the thylakoid membrane.', 'The notes place those reactions in the thylakoid membrane, where ATP and NADPH are produced.'],
    ['What does the Calvin cycle use carbon dioxide to make?', 'Glucose.', 'The notes say the Calvin cycle occurs in the stroma and uses carbon dioxide to make glucose.'],
    ['How do gases enter and leave a leaf?', 'Through stomata, the tiny pores on the leaf surface.', 'The notes describe stomata as the pores that let carbon dioxide in and oxygen out.'],
    ['Which tissue carries water from roots to leaves?', 'Xylem vessels.', 'The notes state that water travels through xylem vessels in the stem.'],
    ['In what stored form can a plant keep glucose made in photosynthesis?', 'As starch.', 'The notes say glucose can be stored as starch or moved as sucrose.'],
    ['What gas is released when water is split in the light-dependent reactions?', 'Oxygen.', 'The notes name oxygen as the by-product of splitting water.'],
    ['What is a limiting factor in photosynthesis?', 'Anything that slows the process when it is in short supply.', 'The notes define a limiting factor as whatever holds the rate down when scarce.'],
    ['Name the three main limiting factors for photosynthesis.', 'Light intensity, carbon dioxide concentration, and temperature.', 'The notes list those three as the main limits on the rate.'],
    ['What usually happens to the rate of photosynthesis if light intensity rises?', 'It increases until another factor becomes limiting.', 'The notes say the rate usually rises with light until something else runs short.'],
    ['Why do very high temperatures slow photosynthesis?', 'They denature enzymes used in the Calvin cycle.', 'The notes say those enzymes work in a narrow range and denature when it is too hot.'],
    ['What do guard cells control?', 'The opening and closing of stomata.', 'The notes say guard cells balance gas exchange against water loss by moving the stomata.'],
    ['Why can a hot dry day slow photosynthesis?', 'Stomata often close, so less carbon dioxide enters the leaf.', 'The notes link closed stomata on hot dry days to lower carbon dioxide intake.'],
    ['Which leaf layer is the main site of photosynthesis?', 'The palisade mesophyll.', 'The notes say that layer holds many chloroplasts and does most of the photosynthesis.'],
    ['How does spongy mesophyll help photosynthesis?', 'Its air spaces help gases diffuse through the leaf.', 'The notes describe those air spaces as the path for gas movement.'],
    ['What is the role of the waxy cuticle?', 'It reduces water loss from the leaf surface.', 'The notes assign the cuticle the job of limiting water loss.'],
    ['How is respiration related to photosynthesis in a plant?', 'Mitochondria release energy from glucose, partnering with photosynthesis.', 'The notes describe respiration as the partner process that releases energy from glucose.'],
    ['Why might a farmer raise carbon dioxide in a greenhouse?', 'To increase crop growth.', 'The notes say higher carbon dioxide is sometimes used to increase crop growth.'],
    ['What two energy carriers are produced in the light-dependent reactions?', 'ATP and NADPH.', 'The notes say those reactions produce ATP and NADPH for later sugar building.'],
    ['Where does the Calvin cycle take place?', 'In the stroma of the chloroplast.', 'The notes place the Calvin cycle in the stroma, where carbon dioxide is used to make glucose.'],
  ];
  const sources = [
    'Chlorophyll is the green pigment that absorbs light inside the chloroplast.',
    'The light-dependent reactions happen in the thylakoid membrane and produce ATP and NADPH.',
    'The Calvin cycle takes place in the stroma and uses carbon dioxide to make glucose.',
    'Stomata are tiny pores on the leaf surface that let carbon dioxide in and oxygen out.',
    'Water travels from the roots to the leaves through xylem vessels in the stem.',
    'Glucose made in photosynthesis can be stored as starch in the leaf or transported as sucrose.',
    'Oxygen is released as a by-product of splitting water during the light-dependent reactions.',
    'A limiting factor is anything that slows photosynthesis when it is in short supply.',
    'Light intensity, carbon dioxide concentration and temperature are the three main limiting factors.',
    'If light intensity increases, the rate of photosynthesis usually rises until another factor becomes limiting.',
    'Very high temperatures denature those enzymes and the rate of photosynthesis falls.',
    'Guard cells open and close the stomata to balance gas exchange against water loss.',
    'On a hot dry day stomata often close, which reduces carbon dioxide intake and slows photosynthesis.',
    'The palisade mesophyll layer contains many chloroplasts and is the main site of photosynthesis.',
    'Spongy mesophyll has air spaces that help gases diffuse through the leaf.',
    'The waxy cuticle reduces water loss from the leaf surface.',
    'Mitochondria release energy from glucose during respiration, which partners with photosynthesis in the plant.',
    'Farmers sometimes raise carbon dioxide levels in greenhouses to increase crop growth.',
    'The light-dependent reactions happen in the thylakoid membrane and produce ATP and NADPH.',
    'The Calvin cycle takes place in the stroma and uses carbon dioxide to make glucose.',
  ];
  return prompts.slice(0, count).map((row, i) => ({
    question: row[0],
    answer: row[1],
    rationale: row[2],
    source: sources[i] || units[i] || units[0],
  }));
}

export async function stubCompleteQuiz({ notes, cardCount }) {
  return { cards: stubQuizCards(notes, cardCount) };
}
