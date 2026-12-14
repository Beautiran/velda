'use strict';
// Velda - the story: opening, the scenes between levels, what the bosses say, the notes and books lying about, and
// the two endings. Text only, so it can be changed without touching the game. Run `node tools/make_story_doc.js`
// afterwards to refresh STORY.md. A blank line inside a text starts a new paragraph.

const STORY = {
    intro: [
        { title: 'Lanternfell', text: 'Every house in Lanternfell keeps a lamp in its window. It is an old custom, and nobody remembers why.\n\nThis winter the lamps began to go out, one each night. Where a lamp went dark, someone inside forgot a name. A neighbour. A child. Their own.' },
        { title: 'The bell-ringer', text: 'Last night Maren, who rings the town bell, came home and lit the lamp. Her husband Tobin looked at her kindly and asked, "Are you lost? Can I help you find your house?"\n\nIn the morning Maren sent for anyone who would go down. Four of you answered.' },
        { title: 'The door under the tower', text: 'At a door beneath the bell tower, Maren shows you a key. "It has been in my family longer than anyone can count. With it, one rule: when the lamps go out, open the way to the Eight Depths. Ask for Velda."\n\n"Who is Velda?"\n\nMaren shakes her head. "That is the trouble. We have all forgotten."' },
        { title: 'The Crypt Cellar', level: 1, text: 'The stair ends among old tombs. The air smells of cold wax. Somewhere ahead, armour scrapes on stone, and a voice repeats an order to nobody.\n\nThe way down is locked. Whoever guards this place carries the key. Read what you find: somebody left it for you.' }
    ],

    // levels[i] belongs to level i + 1. `after` is shown on arriving from the level above.
    levels: [
        {
            boss: {
                name: 'Captain Edric Hesk',
                wake: 'Halt. None go down. Those were her orders... whose orders?',
                fall: 'Hesk. My name was Hesk. Tell Nell I kept the door.'
            },
            after: [],
            readables: [
                { id: '1a', kind: 'note', title: 'Watch log, torn page', text: 'Fourth night. The Lady gave me the first key and made me repeat the rule until I was hoarse: no one goes down, and nothing comes up.\n\nNell brought soup to the upper door. I told my wife I would be home by spring.' },
                { id: '1b', kind: 'book', title: 'The Lanternfell Register', text: 'In the year of the long fever, eight swore to keep the depths shut:\n\nEdric Hesk, captain. Odo Fenn, keeper of waters. Grisha Redhand, general of the hill goblins. Ilse Varga, tracker. Brannoc of the high ice. Rowan Ashdown, healer. Marit Coal, smith. And the Lady Velda, lamp-warden, last of all.\n\nBelow them a ninth line is scraped so hard that the page is torn through.' },
                { id: '1c', kind: 'note', title: 'Scratched on a tomb lid', text: 'IF YOU FORGET WHY, READ THIS:\nThe lamps upstairs are counting us. While one burns for each of us, we remember our own names.\n\nI have started to lose mine.\n\n- E.H.' }
            ]
        },
        {
            boss: {
                name: 'Odo Fenn',
                wake: 'So thirsty. I drank, and drank, and every mouthful had a name in it...',
                fall: 'Clean water... I remember clean water. Do not drink what rises from below.'
            },
            after: [
                { title: 'The first lamp', boss: 'boneWarden', text: 'The Bone Warden falls, and for a moment he is only a tired man in old armour. He presses the key into your hand and says his own name, pleased to find it.\n\nFar above, one window in Lanternfell lights again.' },
                { title: 'The Drowned Sewers', level: 2, text: 'Water runs black along the channels, and it runs the wrong way: upward, toward the town. When it moves you hear whispering, a long list of names.' }
            ],
            readables: [
                { id: '2a', kind: 'note', title: 'A label on a stoppered jar', text: 'Sample from the lowest drain. Do NOT taste.\n\nIt is not poison. It is worse. My assistant drank a spoonful and asked me who she was.' },
                { id: '2b', kind: 'book', title: 'Odo Fenn\'s water book', text: 'The Lady says something sleeps at the bottom and that it is hungry, though not for bread. It leaks. The leak follows the water, and the water goes to our wells.\n\nSomeone has to filter it. A man can filter a great deal if he is willing to drink it.\n\nI am willing. I wrote that twice, in case I forget.' },
                { id: '2c', kind: 'note', title: 'Damp scrap', text: 'At night I hear a boy counting to keep himself awake. The Lady sat on the stair and counted with him. She called him "little lamp".\n\nShe was weeping. I pretended not to see.' }
            ]
        },
        {
            boss: {
                name: 'Grisha Redhand',
                wake: 'Humans! You swore beside us and then you wrote us down as monsters!',
                fall: 'Say my name upstairs. Say that the goblins held this wall too.'
            },
            after: [
                { title: 'The waters clear', boss: 'oozeKing', text: 'What is left of the Ooze King settles, and a thin old man sits up in the shallows. "I held as much as I could," says Odo Fenn, and gives you his key.\n\nAbove, the wells run clear.' },
                { title: 'The Red Keep', level: 3, text: 'Someone built a fortress down here and meant to hold it. Red walls, goblin banners faded to brown, and drums that have been beating the same watch for two hundred years.' }
            ],
            readables: [
                { id: '3a', kind: 'note', title: 'Letter never sent', text: 'My daughter,\n\nThe human Lady asked for help when her own people would not give it. So I brought three hundred. You will hear that goblins fear the dark. Ask them who is standing in it tonight.\n\nMind your grandmother. - G.' },
                { id: '3b', kind: 'book', title: 'The Keep muster roll', text: 'Three hundred names, neatly written. Further on, the writer begins to leave gaps. Further still, the same soldier is listed four times.\n\nThe last page reads: "Count them again. Count them again. If we cannot remember who is ours, we will cut down anyone who comes."' },
                { id: '3c', kind: 'note', title: 'The general\'s notes', text: 'I asked the Lady why she does not simply destroy the thing below.\n\nShe was a long time answering. "Because he is my brother," she said. Then: "Please do not tell the others."\n\nI have told nobody. I only write it because I am starting to forget.' }
            ]
        },
        {
            boss: {
                name: 'Ilse Varga',
                wake: 'Hush, little ones. Strangers. Are they ours? I cannot tell any more.',
                fall: 'They remembered for me... be gentle with them.'
            },
            after: [
                { title: 'The general stands down', boss: 'warlord', text: 'Grisha Redhand lowers her axe. The drums stop. She looks along the empty wall where her three hundred stood, and names as many as she can before the key slips from her fingers.\n\nYou write the names down.' },
                { title: 'The Deep Caverns', level: 4, text: 'The brickwork ends. Here is raw stone, and silk strung from wall to wall with small things knotted into it: a button, a ribbon, a child\'s shoe. Someone has been saving reminders.' }
            ],
            readables: [
                { id: '4a', kind: 'note', title: 'Tag knotted into the silk', text: 'BLUE BUTTON: my sister\'s coat.\nHORN BEAD: the dog. His name was Pudding.\nRED THREAD: the day I swore.\nSHOE: ? ? ?' },
                { id: '4b', kind: 'book', title: 'Tracker\'s field book', text: 'The cave weavers can be taught. Pull a thread twice for danger, three times for supper. Mother thread answers to a tune.\n\nI teach them my life, one knot at a time, so that when I forget they can show it back to me. So far it works. So far.' },
                { id: '4c', kind: 'note', title: 'Pinned to the wall', text: 'The Lady came down to mend the fourth lock. She did not know my face for a moment, and it frightened us both.\n\nThe forgetting climbs. It does not stop at monsters like the thing she guards. It takes the guards.' }
            ]
        },
        {
            boss: {
                name: 'Brannoc of the High Ice',
                wake: 'COLD KEEPS. COLD HOLDS. NOTHING MOVES. NOTHING LEAVES.',
                fall: 'Small ones... is it spring? I would like to see spring.'
            },
            after: [
                { title: 'The threads go slack', boss: 'broodmother', text: 'The Broodmother curls around her knots, and it is a woman who opens her hand. In it are the fourth key and a blue button.\n\nThe small weavers do not attack. One by one they slip back into the dark.' },
                { title: 'The Frozen Halls', level: 5, text: 'Frost covers everything. Figures stand mid-step inside the ice, and the way back is rimed shut behind you. Somebody tried to stop time here, and very nearly did.' }
            ],
            readables: [
                { id: '5a', kind: 'note', title: 'Letters as tall as your hand', text: 'I AM BRANNOC.\nI LIKE PLUMS.\nI FROZE THE WAY UP SO HE CANNOT CLIMB IT.\nI AM BRANNOC.\nI AM BRAN\nI AM' },
                { id: '5b', kind: 'book', title: 'A book frozen half open', text: 'On memory and cold, by the Lady Velda.\n\nWhat is frozen does not fade. This will slow him, but it cannot feed him, and it is hunger that drives him up.\n\nA thing that has forgotten what it is will try to fill the hole with anything: names, faces, songs. It will never be full. None of those are his.' },
                { id: '5c', kind: 'note', title: 'Written in the frost, again and again', text: 'She told me his name once so I would know it if I heard it. She asked me never to shout it, because he would wake.\n\nI only kept the beginning:\n\nAU' }
            ]
        },
        {
            boss: {
                name: 'Rowan Ashdown',
                wake: 'Breathe in. My garden has a cure for grief. Nobody who breathes it remembers anything sad.',
                fall: 'It was not a cure. I am so sorry. Forgetting is not healing.'
            },
            after: [
                { title: 'Thaw', boss: 'frostGiant', text: 'The giant sits down heavily as the ice runs off his beard. He asks what month it is. He thanks you for telling him, lays the fifth key on the floor, and closes his eyes with a small smile.' },
                { title: 'The Fungal Grotto', level: 6, text: 'Warm, violet and very quiet. The mushrooms lean toward you. The spores smell of baking bread, and for a few breaths you cannot think why you came.\n\nA ring of letters cut into the rock says: REMEMBER MAREN.' }
            ],
            readables: [
                { id: '6a', kind: 'note', title: 'Planting label', text: 'Bed 7: pale caps. Eases fever. Good.\nBed 8: violet caps. Eases sorrow. Very good?\nBed 9: violet caps, second harvest. Eases everything.\n\nMove bed 9 away from where I sleep.' },
                { id: '6b', kind: 'book', title: 'Rowan\'s healing journal', text: 'The boy died of the fever in my care. I did all that can be done. His sister would not accept it, and I, who have accepted so many, could not tell her she must.\n\nShe brought him back. What returned was breathing and frightened and did not know its own name. I swore with the others because I owed them both.' },
                { id: '6c', kind: 'note', title: 'Last clear page', text: 'He is not wicked. He is hungry because he is empty.\n\nIf someone who knows his own true name can say it to him, I believe he would remember long enough to choose. She cannot do it. She has tried to say it for two hundred years, and it has gone from her.' }
            ]
        },
        {
            boss: {
                name: 'Marit Coal',
                wake: 'Every lock I ever made. You will NOT open the last one.',
                fall: 'Liss... I was making you a ring. Is it still on the anvil?'
            },
            after: [
                { title: 'The garden sleeps', boss: 'sporeLord', text: 'Rowan Ashdown brushes the caps from his hair. "Take the key. Do not breathe too deeply, and do not let anyone make this garden pretty again."\n\nThe violet light goes out bed by bed.' },
                { title: 'The Forge of Ash', level: 7, text: 'Iron, ember and the ringing of a hammer. Racks of keys cover one wall, hundreds of them, each a little wrong: someone has been trying to remember the shape of the right one.' }
            ],
            readables: [
                { id: '7a', kind: 'note', title: 'Note under a small ring', text: 'For Liss, my wife. Silver, with a groove inside so it will not turn when you work.\n\nI will bring it up at midwinter.\n\nThe ring is still here.' },
                { id: '7b', kind: 'book', title: 'The lock book', text: 'Eight locks, eight keys, eight keepers. Iron is only the shape of it. What holds each lock is a keeper remembering why they keep it.\n\nWhen we forget, the lock forgets too. That is the flaw. I told the Lady. She said then we must be remembered from above: a lamp in every window.\n\nHave they kept the lamps?' },
                { id: '7c', kind: 'note', title: 'Engraved inside the first key mould', text: 'FOR A., WHO WAS LOVED.\nSLEEP, LITTLE LAMP.' }
            ]
        },
        {
            boss: {
                name: 'The Lich King',
                wake: 'WHO AM I? You have names. So many names. Give me one. Give me ALL of them.',
                fall: '...oh. It is so quiet. Was someone looking for me?'
            },
            after: [
                { title: 'The smith rests', boss: 'forgeTyrant', text: 'The hammer drops. Marit Coal tries the little ring on one finger and turns it to the lamplight. "If any of Liss\'s family are left," she says, "it is theirs."\n\nShe gives you the seventh key.' },
                { title: 'The Velda Sanctum', level: 8, text: 'The last depth is a house: a kitchen table, two chairs, a child\'s drawing on the wall, all waiting in the dark, as if someone had only just left. In the window stands one lamp, still burning, very low.\n\nSomething deeper in the house is asking who it is.' }
            ],
            readables: [
                { id: '8a', kind: 'note', title: 'A child\'s drawing', text: 'Two stick people holding one lantern. The tall one has long hair.\n\nUnderneath, in careful letters: ME AND VEL.\n\nThe other name has faded to nothing.' },
                { id: '8b', kind: 'book', title: 'Velda\'s journal', text: 'He was nine. I had raised him since our mother died, and I would not let him go. I called him back with every lamp in the house burning.\n\nHe came back hollow. I built eight depths so that my mistake could not reach the people who trusted me, and I asked seven good friends to help me carry it. I should have told them everything.' },
                { id: '8c', kind: 'note', title: 'The last page, weighted by the lamp', text: 'I am forgetting him. So I write it large, for whoever comes after:\n\nHIS NAME IS AUREL.\n\nSay it to him gently. Tell him Vel is here. Tell him he may sleep.' }
            ]
        }
    ],

    // Chosen by whether the party has read Velda's last page.
    endingNamed: [
        { title: 'Aurel', boss: 'lichKing', text: '"Aurel," you say. "Vel is here. You may sleep."\n\nThe crown is suddenly far too big. A boy of nine looks up from under it and repeats the word, trying it out. "Aurel. That\'s me."' },
        { title: 'The eighth lamp', text: 'The lamp in the window flares. A woman sits beside him on the floor, as if she had been waiting all along, and takes his hand.\n\n"Thank you," says Velda. "I could not remember how to say it." Then there is only the lamp, and it goes out quietly, because it may.' },
        { title: 'Morning in Lanternfell', text: 'You climb into a bright morning with seven keys, one small ring and a long list of names to read aloud in the square: the keepers, and three hundred goblins.\n\nMaren is at the bell tower. Tobin runs past you, calling his wife by name.' }
    ],
    endingNameless: [
        { title: 'The hunger ends', boss: 'lichKing', text: 'The Lich King falls, and the thousand names he swallowed rush up past you like birds.\n\nOne small thing stays behind, asking who it is. You do not know what to answer. In time it stops asking.' },
        { title: 'Morning in Lanternfell', text: 'You climb into a bright morning. Maren is at the bell tower, and Tobin runs past you calling his wife by name.\n\nThe town is saved. Yet on winter nights some people hear a child ask a question, and they keep a lamp burning, just in case.\n\n(Somewhere below, a page you did not read holds the answer.)' }
    ]
};

// Read aloud: assets/voice/<voice>.mp3 for scene pages, boss<level>_wake/fall and note_<id> (tools/make_voice.py).
STORY.intro.forEach((p, i) => (p.voice = `intro${i + 1}`));
// The painting on each scene page: assets/story/<art>.jpg (made by tools/make_jobs_story.py and process_story.py).
STORY.intro.forEach((p, i) => (p.art = ['intro1', 'intro2', 'intro3', 'arrive1'][i]));
STORY.levels.forEach((l, i) => l.after.forEach((p, k) => (p.art = k === 0 ? `release${i}` : `arrive${i + 1}`)));
STORY.endingNamed.forEach((p, i) => (p.art = `end${i + 1}`));
STORY.endingNameless.forEach((p, i) => (p.art = `nameless${i + 1}`));
// every later scene page is voiced too, under the same name as its painting
[...STORY.levels.flatMap((l) => l.after), ...STORY.endingNamed, ...STORY.endingNameless].forEach((p) => (p.voice = p.art));

// the first page after a boss shows that keeper set free, giving up the key: it is played where they fall
STORY.levels.forEach((l, i) => { if (l.after.length) l.after[0].freed = i; });

const READABLES = STORY.levels.flatMap((l, i) => l.readables.map((r) => Object.assign({ level: i + 1 }, r)));
const readableById = (id) => READABLES.find((r) => r.id === id);

// Where this level's notes and books lie: one near the stairs, one in the middle, one far off. Fixed by the level
// seed, and drawn from its own random stream, so the rest of the level is not changed by it.
function placeReadables(gen, seed, level) {
    const r = mulberry32((seed ^ 0x900d) >>> 0);
    const taken = new Set([`1,1`, `${gen.boss.x},${gen.boss.y}`, `${gen.exit.cx},${gen.exit.cy}`, ...gen.chests.map((c) => `${c.x},${c.y}`)]);
    const free = [];
    for (let y = 1; y < gen.n - 1; y++) for (let x = 1; x < gen.n - 1; x++) {
        if (gen.dist[y][x] >= 0 && !taken.has(`${x},${y}`)) free.push({ x, y, d: gen.dist[y][x] });
    }
    const bands = [[2, 6], [gen.maxD * 0.3, gen.maxD * 0.6], [gen.maxD * 0.65, gen.maxD]];
    return STORY.levels[level - 1].readables.map((note, k) => {
        let pool = free.filter((c) => c.d >= bands[k][0] && c.d <= bands[k][1] && !taken.has(`${c.x},${c.y}`));
        if (!pool.length) pool = free.filter((c) => !taken.has(`${c.x},${c.y}`));
        const cell = pool[Math.floor(r() * pool.length)];
        taken.add(`${cell.x},${cell.y}`);
        return { id: note.id, kind: note.kind, x: cell.x, y: cell.y };
    });
}

if (typeof module !== 'undefined') module.exports = { STORY, READABLES, placeReadables };
