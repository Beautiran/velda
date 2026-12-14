// Writes STORY.md (the whole script, to read without playing) from js/story.js.   node tools/make_story_doc.js
const fs = require('fs');
const path = require('path');
const { STORY } = require('../js/story.js');
const { LEVELS, ENEMIES } = require('../js/data.js');

const out = ['# Velda: The Eight Depths - the script', '', 'Spoilers from the first line to the last. Generated from `js/story.js`.', ''];
const pages = (list) => {
    for (const p of list) out.push(`### ${p.level ? `Level ${p.level}: ` : ''}${p.title}`, '', p.text, '');
};
out.push('## Opening', '');
pages(STORY.intro);
STORY.levels.forEach((l, i) => {
    out.push(`## Level ${i + 1}: ${LEVELS[i].name}`, '');
    if (l.after.length) { out.push('_Between the levels:_', ''); pages(l.after); }
    out.push(`**The boss: ${l.boss.name}** (${ENEMIES[LEVELS[i].boss].name})`, '', `- Wakes: "${l.boss.wake}"`, `- Falls: "${l.boss.fall}"`, '');
    for (const r of l.readables) out.push(`### ${r.kind === 'book' ? 'Book' : 'Note'}: ${r.title}`, '', r.text.split('\n').map((t) => `> ${t}`).join('\n'), '');
});
out.push('## Ending: you read Velda\'s last page', '');
pages(STORY.endingNamed);
out.push('## Ending: you did not', '');
pages(STORY.endingNameless);
fs.writeFileSync(path.join(__dirname, '..', 'STORY.md'), out.join('\n'), 'utf8');
console.log('STORY.md written');
