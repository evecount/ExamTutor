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

export function validAnswers(over = {}) {
  return {
    title: 'Plant biology',
    notes: SAMPLE_NOTES,
    ownNotes: true,
    adult: true,
    ...over,
  };
}
