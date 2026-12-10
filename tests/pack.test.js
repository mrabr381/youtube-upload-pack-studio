// Known-answer tests for Upload Pack Studio (node:test, no deps).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../pack.js');

const SAMPLE = fs.readFileSync(path.join(__dirname, '..', 'samples', 'sample-transcript.txt'), 'utf8');
const SAMPLE_INPUT = {
  transcript: SAMPLE,
  topic: 'The Vanished Lord of Blackmere Castle',
  keywords: 'blackmere castle, medieval mystery, vanished lord, castle history, british history'
};

// ---------- timestamp parsing ----------

test('parseTimestamp handles M:SS and MM:SS', () => {
  assert.equal(P.parseTimestamp('0:00'), 0);
  assert.equal(P.parseTimestamp('3:12'), 192);
  assert.equal(P.parseTimestamp('10:15'), 615);
  assert.equal(P.parseTimestamp('00:45'), 45);
});

test('parseTimestamp handles H:MM:SS', () => {
  assert.equal(P.parseTimestamp('1:03:12'), 3792);
  assert.equal(P.parseTimestamp('00:03:12'), 192);
  assert.equal(P.parseTimestamp('2:00:00'), 7200);
});

test('parseTimestamp rejects invalid values', () => {
  assert.equal(P.parseTimestamp('3:75'), null);
  assert.equal(P.parseTimestamp('1:99:00'), null);
  assert.equal(P.parseTimestamp('abc'), null);
  assert.equal(P.parseTimestamp('12'), null);
  assert.equal(P.parseTimestamp(''), null);
});

test('formatTimestamp uses M:SS under an hour, H:MM:SS over', () => {
  assert.equal(P.formatTimestamp(0), '0:00');
  assert.equal(P.formatTimestamp(192), '3:12');
  assert.equal(P.formatTimestamp(615), '10:15');
  assert.equal(P.formatTimestamp(3792), '1:03:12');
  assert.equal(P.formatTimestamp(7200), '2:00:00');
});

// ---------- transcript parsing ----------

test('timestamped transcript parses into sections at the right times', () => {
  const parsed = P.parseTranscript(SAMPLE);
  assert.equal(parsed.mode, 'timestamped');
  assert.equal(parsed.sections.length, 8);
  assert.deepEqual(parsed.sections.map(s => s.seconds), [0, 72, 160, 245, 338, 430, 527, 615]);
});

test('plain paragraphs fall back to estimated sections starting at 0', () => {
  const plain = [
    'The river crossing mattered to every trader in the valley, and the tolls made the castle rich beyond its size.',
    '',
    'By the fourteenth century the family had grown careless, and the accounts show debts piling up in the strong room.',
    '',
    'Then came the night of the disappearance, and nothing in the household was ever the same again for anyone.',
    '',
    'Historians still argue about the locked chamber and the missing key, and the evidence refuses to settle it.'
  ].join('\n');
  const parsed = P.parseTranscript(plain);
  assert.equal(parsed.mode, 'plain');
  assert.ok(parsed.sections.length >= 3);
  assert.equal(parsed.sections[0].seconds, 0);
  assert.equal(parsed.sections[0].estimated, true);
  for (let i = 1; i < parsed.sections.length; i++) {
    assert.ok(parsed.sections[i].seconds > parsed.sections[i - 1].seconds, 'estimated times increase');
  }
});

test('heading-like lines open sections in plain mode', () => {
  const text = [
    'The River Crossing',
    'Traders crossed here for two hundred years and paid their tolls at the gate house every single market day.',
    '',
    'The Locked Chamber',
    'The door was locked from the inside and the key was still in the lock when the servant arrived at dawn.',
    '',
    'The Missing Seal',
    'The strong room held everything except the seal and a casket of silver pennies taken in the night.'
  ].join('\n');
  const parsed = P.parseTranscript(text);
  assert.equal(parsed.mode, 'plain');
  assert.deepEqual(parsed.sections.map(s => s.title), ['The River Crossing', 'The Locked Chamber', 'The Missing Seal']);
});

// ---------- chapter validation ----------

test('valid chapter set passes with no issues', () => {
  const issues = P.validateChapters([
    { seconds: 0, title: 'Intro' },
    { seconds: 72, title: 'The Castle' },
    { seconds: 160, title: 'The Vanishing' }
  ]);
  assert.deepEqual(issues, []);
});

test('first chapter not at 0:00 is flagged', () => {
  const issues = P.validateChapters([
    { seconds: 5, title: 'Intro' },
    { seconds: 60, title: 'Middle' },
    { seconds: 120, title: 'End' }
  ]);
  assert.ok(issues.some(i => i.code === 'first-not-zero' && i.level === 'error'));
});

test('non-monotonic timestamps are flagged', () => {
  const issues = P.validateChapters([
    { seconds: 0, title: 'Intro' },
    { seconds: 160, title: 'Later' },
    { seconds: 72, title: 'Earlier' }
  ]);
  assert.ok(issues.some(i => i.code === 'non-monotonic' && i.level === 'error' && i.index === 2));
});

test('chapters less than 10s apart are flagged', () => {
  const issues = P.validateChapters([
    { seconds: 0, title: 'Intro' },
    { seconds: 8, title: 'Too Soon' },
    { seconds: 120, title: 'End' }
  ]);
  assert.ok(issues.some(i => i.code === 'gap-too-small' && i.level === 'error'));
});

test('fewer than 3 chapters is flagged', () => {
  const issues = P.validateChapters([
    { seconds: 0, title: 'Intro' },
    { seconds: 60, title: 'Only Two' }
  ]);
  assert.ok(issues.some(i => i.code === 'too-few' && i.level === 'error'));
});

test('buildChapters forces first chapter to 0:00 and merges <10s sections', () => {
  const built = P.buildChapters([
    { seconds: 3, title: 'Late Start' },
    { seconds: 8, title: 'Too Close' },
    { seconds: 90, title: 'Main' },
    { seconds: 200, title: 'Finale' }
  ]);
  assert.equal(built.chapters[0].seconds, 0);
  assert.equal(built.chapters.length, 3);
  assert.ok(built.notes.length >= 1);
  assert.deepEqual(P.validateChapters(built.chapters), []);
});

// ---------- titles ----------

test('title over 100 chars is an error', () => {
  const c = P.checkTitle('x'.repeat(101));
  assert.equal(c.chars, 101);
  assert.ok(c.issues.some(i => i.code === 'too-long' && i.level === 'error'));
});

test('title over 60 chars (but under 100) warns about truncation', () => {
  const c = P.checkTitle('x'.repeat(61));
  assert.ok(c.issues.some(i => i.code === 'truncation-risk' && i.level === 'warn'));
  assert.ok(!c.issues.some(i => i.level === 'error'));
});

test('short title passes clean', () => {
  const c = P.checkTitle('The Vanished Lord of Blackmere Castle');
  assert.deepEqual(c.issues, []);
});

test('generateTitles returns keyword-led, curiosity and plain options, all <=100', () => {
  const titles = P.generateTitles('The Vanished Lord of Blackmere Castle', ['blackmere castle', 'medieval mystery']);
  assert.equal(titles.length, 3);
  assert.deepEqual(titles.map(t => t.style), ['keyword-led', 'curiosity', 'plain']);
  assert.ok(titles[0].title.startsWith('Blackmere Castle:'));
  titles.forEach(t => assert.ok(t.chars <= 100, t.title));
});

// ---------- tags ----------

test('tags stay within 500 chars and long lists are trimmed with a note', () => {
  const manyKeywords = Array.from({ length: 60 }, (_, i) => 'keyword phrase number ' + i + ' with extra words');
  const tags = P.buildTags(manyKeywords, SAMPLE);
  assert.ok(tags.chars <= 500, 'joined length ' + tags.chars);
  assert.equal(tags.joined.length, tags.chars);
  assert.equal(tags.trimmed, true);
  assert.ok(tags.dropped > 0);
  assert.match(tags.note, /500-character/);
  // No tag is cut in half: every tag appears whole in the joined string.
  tags.tags.forEach(t => assert.ok(tags.joined.includes(t)));
});

test('keywords come first in the tag list', () => {
  const tags = P.buildTags(['blackmere castle', 'medieval mystery'], SAMPLE);
  assert.equal(tags.tags[0], 'blackmere castle');
  assert.equal(tags.tags[1], 'medieval mystery');
});

test('checkTags flags an over-long tag string', () => {
  const c = P.checkTags('x'.repeat(501));
  assert.ok(c.issues.some(i => i.code === 'tags-too-long' && i.level === 'error'));
});

test('hashtags: 3-5, CamelCase, from keywords first', () => {
  const tags = P.buildHashtags(['blackmere castle', 'medieval mystery', 'british history'], 'The Vanished Lord', SAMPLE);
  assert.ok(tags.length >= 3 && tags.length <= 5);
  assert.equal(tags[0], '#BlackmereCastle');
  tags.forEach(h => assert.match(h, /^#[A-Za-z0-9]+$/));
});

// ---------- description ----------

test('description contains the chapters block in order', () => {
  const pack = P.assemblePack(SAMPLE_INPUT);
  const block = P.chaptersBlock(pack.chapters);
  assert.ok(pack.description.includes(block));
  const lines = block.split('\n');
  let pos = -1;
  lines.forEach(line => {
    const at = pack.description.indexOf(line);
    assert.ok(at > pos, 'chapter line in order: ' + line);
    pos = at;
  });
  assert.ok(pack.description.includes('0:00 The Night the Tower Went Dark'));
  assert.ok(pack.description.includes('10:15 What Still Lies Beneath the Ruins'));
});

test('validateDescription flags a missing chapters block', () => {
  const chapters = [
    { seconds: 0, title: 'Intro' },
    { seconds: 60, title: 'Middle' },
    { seconds: 120, title: 'End' }
  ];
  const v = P.validateDescription('A description with no chapter lines at all.', chapters);
  assert.ok(v.issues.some(i => i.code === 'chapters-missing' && i.level === 'error'));
});

// ---------- cards / end screen ----------

test('cards plan: timestamps within duration and strictly increasing', () => {
  const pack = P.assemblePack(SAMPLE_INPUT);
  const items = pack.cardsPlan.items;
  assert.equal(items.length, 3);
  items.forEach(it => {
    assert.ok(it.seconds >= 0 && it.seconds <= pack.durationSeconds, it.kind + ' at ' + it.seconds);
  });
  assert.ok(items[0].seconds < items[1].seconds && items[1].seconds < items[2].seconds);
  assert.equal(items[0].seconds, Math.round(pack.durationSeconds * 0.4));
  assert.equal(items[1].seconds, Math.round(pack.durationSeconds * 0.7));
  assert.equal(pack.durationSeconds - items[2].seconds, 20, 'end screen in last 20s');
  assert.deepEqual(P.validateCardsPlan(pack.cardsPlan), []);
});

test('validateCardsPlan flags out-of-range and non-increasing items', () => {
  const issues = P.validateCardsPlan({
    durationSeconds: 300,
    items: [
      { kind: 'card', seconds: 200, label: 'a' },
      { kind: 'card', seconds: 150, label: 'b' },
      { kind: 'end-screen', seconds: 400, label: 'c' }
    ]
  });
  assert.ok(issues.some(i => i.code === 'card-non-monotonic'));
  assert.ok(issues.some(i => i.code === 'card-out-of-range'));
});

// ---------- whole pack ----------

test('sample pack is complete: all 8 sections non-empty and preflight-ready', () => {
  const pack = P.assemblePack(SAMPLE_INPUT);
  assert.equal(pack.titles.length, 3);
  pack.titles.forEach(t => assert.ok(t.title.trim().length > 0));
  assert.ok(pack.description.trim().length > 0);
  assert.ok(pack.chapters.length >= 3);
  assert.ok(pack.tags.tags.length > 0 && pack.tags.chars <= 500);
  assert.ok(pack.hashtags.length >= 3 && pack.hashtags.length <= 5);
  assert.ok(pack.pinnedComment.trim().length > 0);
  assert.ok(pack.pinnedComment.includes('?'), 'pinned comment is question-led');
  assert.equal(pack.cardsPlan.items.length, 3);
  assert.ok(pack.communityPost.trim().length > 0);
  assert.ok(pack.checklist.length >= 8);
  assert.equal(pack.validation.ready, true, JSON.stringify(pack.validation));
  assert.equal(pack.validation.errors, 0);
});

test('sample chapters match the transcript section lines (hand-checked)', () => {
  const pack = P.assemblePack(SAMPLE_INPUT);
  assert.deepEqual(pack.chapters.map(c => P.formatTimestamp(c.seconds) + ' ' + c.title), [
    '0:00 The Night the Tower Went Dark',
    '1:12 A Castle Built to Guard the River',
    '2:40 The Lord Who Vanished at Michaelmas',
    '4:05 What the Household Accounts Reveal',
    '5:38 The Locked Chamber and the Missing Key',
    '7:10 A Witness the Court Ignored',
    '8:47 The Verdict Nobody Expected',
    '10:15 What Still Lies Beneath the Ruins'
  ]);
});

test('checklist includes disclosure reminders as manual items', () => {
  const pack = P.assemblePack(SAMPLE_INPUT);
  const byId = {};
  pack.checklist.forEach(c => { byId[c.id] = c; });
  assert.equal(byId['ai-disclosure'].status, 'manual');
  assert.equal(byId['paid-promo'].status, 'manual');
  assert.equal(byId['made-for-kids'].status, 'manual');
  assert.equal(byId['thumbnail'].status, 'manual');
  assert.equal(byId['subtitles'].status, 'manual');
  assert.equal(byId['chapters'].status, 'ok');
  assert.equal(byId['tags'].status, 'ok');
});

test('breaking a chapter timestamp flips validation to not-ready', () => {
  const pack = P.assemblePack(SAMPLE_INPUT);
  assert.equal(pack.validation.ready, true);
  pack.chapters[3].seconds = 100; // 1:40 — before chapter 3 (2:40)
  const v = P.validatePack(pack);
  assert.equal(v.ready, false);
  assert.ok(v.chapterIssues.some(i => i.code === 'non-monotonic'));
  pack.chapters[3].seconds = 245; // restore 4:05
  assert.equal(P.validatePack(pack).ready, true);
});

test('packToText contains every section', () => {
  const pack = P.assemblePack(SAMPLE_INPUT);
  const text = P.packToText(pack);
  ['TITLES', 'DESCRIPTION', 'TAGS', 'HASHTAGS', 'PINNED COMMENT', 'CARDS & END SCREEN', 'COMMUNITY POST', 'PREFLIGHT CHECKLIST']
    .forEach(h => assert.ok(text.includes(h), h));
  assert.ok(text.includes('0:00 The Night the Tower Went Dark'));
});
