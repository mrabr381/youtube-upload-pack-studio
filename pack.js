// Upload Pack Studio — pure logic (no DOM, no network).
// Transcript -> preflight-checked YouTube upload pack:
// titles, description with chapters, tags, hashtags, pinned comment,
// cards/end-screen plan, community post, preflight checklist.
// Works in the browser (window.UploadPack) and in Node (module.exports).
(function (global) {
  'use strict';

  var TITLE_MAX = 100;        // YouTube title hard limit
  var TITLE_WARN = 60;        // above this, titles truncate in many surfaces
  var TAGS_MAX = 500;         // YouTube tags field hard limit (characters)
  var DESC_MAX = 5000;        // YouTube description hard limit
  var CHAPTER_MIN_GAP = 10;   // YouTube requires chapters >= 10s apart
  var CHAPTER_MIN_COUNT = 3;  // YouTube requires at least 3 chapters
  var WORDS_PER_SECOND = 2.5; // ~150 wpm narration, for plain-text estimates

  var STOPWORDS = {};
  ('the a an and or but if then else of at by for with about into through after over between out against during without before under around among to from in on is are was were be been being have has had do does did will would shall should can could may might must it its this that these those i you he she we they them his her their our your my me him us as so than too very just not no yes when where which who whom what why how all any both each few more most other some such only own same s t don now out up down here there once again further').split(' ').forEach(function (w) { STOPWORDS[w] = true; });

  // ---------- timestamps ----------

  // Parse "M:SS", "MM:SS" or "H:MM:SS" -> seconds, or null.
  function parseTimestamp(str) {
    if (typeof str !== 'string') return null;
    var m = str.trim().match(/^(?:(\d{1,3}):)?(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    var h = m[1] ? parseInt(m[1], 10) : 0;
    var min = parseInt(m[2], 10);
    var sec = parseInt(m[3], 10);
    if (sec > 59 || min > 59) return null;
    return h * 3600 + min * 60 + sec;
  }

  // Seconds -> "M:SS" under an hour, "H:MM:SS" at/over an hour.
  function formatTimestamp(totalSeconds) {
    var s = Math.max(0, Math.round(totalSeconds));
    var h = Math.floor(s / 3600);
    var min = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    if (h > 0) return h + ':' + pad(min) + ':' + pad(sec);
    return min + ':' + pad(sec);
  }

  // ---------- transcript parsing ----------

  var TS_LINE = /^\s*\[?(\d{1,3}:\d{2}(?::\d{2})?)\]?\s*[-–—:.]?\s*(.*)$/;

  function isHeadingLike(line) {
    var t = line.trim();
    if (!t || t.length > 70) return false;
    if (/^#{1,6}\s+/.test(t)) return true;
    if (/[.!?]$/.test(t)) return false;
    var words = t.split(/\s+/);
    if (words.length > 9) return false;
    var letters = t.replace(/[^A-Za-z]/g, '');
    if (!letters) return false;
    if (letters === letters.toUpperCase() && letters.length > 3) return true; // ALL CAPS
    var capped = words.filter(function (w) { return /^[A-Z]/.test(w); }).length;
    return capped >= Math.ceil(words.length * 0.6); // Title Case-ish
  }

  function cleanHeading(text) {
    var t = String(text || '').replace(/^#{1,6}\s+/, '').replace(/\s+/g, ' ').trim();
    t = t.replace(/^(chapter|part|section)\s+\d+\s*[-–—:.]?\s*/i, '');
    if (t.length > 60) t = t.slice(0, 60).replace(/\s+\S*$/, '').trim();
    return t;
  }

  // Chapter title from a section: heading text if short/heading-like,
  // otherwise the first clause of the spoken text (5-7 words).
  function deriveTitle(rawHeading, bodyText) {
    var h = cleanHeading(rawHeading);
    if (h && (isHeadingLike(h) || h.length <= 45)) return h;
    var src = (bodyText || h || '').replace(/\s+/g, ' ').trim();
    if (!src) return 'Section';
    var clause = src.split(/[,;:—–-]/)[0].trim();
    var words = clause.split(/\s+/);
    if (words.length > 7) clause = words.slice(0, 7).join(' ');
    clause = clause.replace(/[.!?]+$/, '');
    return cleanHeading(clause.charAt(0).toUpperCase() + clause.slice(1)) || 'Section';
  }

  function countWords(text) {
    var m = String(text || '').match(/[A-Za-z0-9']+/g);
    return m ? m.length : 0;
  }

  // Parse a transcript into sections.
  // Timestamped mode (>=2 timestamped lines): each timestamped line opens a
  // section; following lines are its body.
  // Plain mode: heading-like lines open sections; without headings,
  // paragraphs are grouped into sections. Timestamps are estimated from
  // word count at ~150 wpm and flagged estimated:true.
  function parseTranscript(text) {
    var lines = String(text || '').split(/\r?\n/);
    var tsCount = 0;
    lines.forEach(function (l) { if (TS_LINE.test(l) && parseTimestamp(l.match(TS_LINE)[1]) !== null) tsCount++; });

    var sections = [];
    var mode;
    if (tsCount >= 2) {
      mode = 'timestamped';
      var cur = null;
      lines.forEach(function (line) {
        var m = line.match(TS_LINE);
        var secs = m ? parseTimestamp(m[1]) : null;
        if (secs !== null) {
          cur = { seconds: secs, heading: (m[2] || '').trim(), text: '' };
          sections.push(cur);
        } else if (cur) {
          cur.text += (cur.text ? ' ' : '') + line.trim();
        } else if (line.trim()) {
          cur = { seconds: 0, heading: '', text: line.trim() };
          sections.push(cur);
        }
      });
      sections.forEach(function (s) { s.title = deriveTitle(s.heading, s.text); });
    } else {
      mode = 'plain';
      var paras = [];
      var buf = [];
      lines.forEach(function (line) {
        if (line.trim() === '') { if (buf.length) { paras.push(buf.join(' ')); buf = []; } }
        else buf.push(line.trim());
      });
      if (buf.length) paras.push(buf.join(' '));

      // Heading-like LINES open sections (even without a blank line after
      // them); other lines accumulate into the current section's text.
      var headed = [];
      var curP = null;
      lines.forEach(function (line) {
        var t = line.trim();
        if (!t) return;
        if (isHeadingLike(t)) { curP = { heading: t, text: '' }; headed.push(curP); }
        else if (curP) { curP.text += (curP.text ? ' ' : '') + t; }
        else { curP = { heading: '', text: t }; headed.push(curP); }
      });
      if (headed.length < 3) {
        // No usable headings: group paragraphs into ~5 even sections.
        var groupCount = Math.min(5, Math.max(1, paras.length));
        headed = [];
        for (var g = 0; g < groupCount; g++) {
          var slice = paras.filter(function (_, i) { return Math.floor(i * groupCount / Math.max(1, paras.length)) === g; });
          headed.push({ heading: '', text: slice.join(' ') });
        }
      }
      var elapsed = 0;
      headed.forEach(function (s) {
        s.seconds = Math.round(elapsed / 5) * 5;
        s.estimated = true;
        s.title = deriveTitle(s.heading, s.text);
        elapsed += countWords(s.text) / WORDS_PER_SECOND;
      });
      sections = headed;
    }

    var wordCount = countWords(text);
    var last = sections[sections.length - 1];
    var duration = last
      ? last.seconds + Math.max(30, Math.round(countWords(last.text) / WORDS_PER_SECOND))
      : Math.round(wordCount / WORDS_PER_SECOND);
    return { mode: mode, sections: sections, wordCount: wordCount, durationSeconds: duration };
  }

  // ---------- chapters ----------

  // Build a rule-valid chapter list from sections: first chapter forced to
  // 0:00, chapters closer than 10s to the previous one are merged away
  // (counted in notes). Validation is separate (validateChapters) so the
  // UI can flag user edits that break the rules.
  function buildChapters(sections) {
    var notes = [];
    var chapters = (sections || []).map(function (s) {
      return { seconds: s.seconds, title: s.title || 'Section' };
    });
    if (chapters.length && chapters[0].seconds !== 0) {
      notes.push('First chapter moved to 0:00 (YouTube requires the first chapter at 00:00).');
      chapters[0].seconds = 0;
    }
    var kept = [];
    var merged = 0;
    chapters.forEach(function (c) {
      if (kept.length && c.seconds - kept[kept.length - 1].seconds < CHAPTER_MIN_GAP) { merged++; return; }
      kept.push(c);
    });
    if (merged) notes.push(merged + ' section(s) merged: chapters must be at least 10 seconds apart.');
    return { chapters: kept, notes: notes };
  }

  function validateChapters(chapters) {
    var issues = [];
    var list = chapters || [];
    if (list.length < CHAPTER_MIN_COUNT) {
      issues.push({ level: 'error', code: 'too-few', message: 'Only ' + list.length + ' chapter(s) — YouTube needs at least 3 chapters to show them.' });
    }
    list.forEach(function (c, i) {
      if (typeof c.seconds !== 'number' || isNaN(c.seconds) || c.seconds < 0) {
        issues.push({ level: 'error', code: 'bad-time', index: i, message: 'Chapter ' + (i + 1) + ' has an invalid timestamp.' });
        return;
      }
      if (!String(c.title || '').trim()) {
        issues.push({ level: 'warn', code: 'empty-title', index: i, message: 'Chapter ' + (i + 1) + ' (' + formatTimestamp(c.seconds) + ') has no title.' });
      }
      if (i === 0 && c.seconds !== 0) {
        issues.push({ level: 'error', code: 'first-not-zero', index: 0, message: 'First chapter must start at 0:00 (it starts at ' + formatTimestamp(c.seconds) + ').' });
      }
      if (i > 0 && typeof list[i - 1].seconds === 'number') {
        if (c.seconds <= list[i - 1].seconds) {
          issues.push({ level: 'error', code: 'non-monotonic', index: i, message: 'Chapter ' + (i + 1) + ' (' + formatTimestamp(c.seconds) + ') does not come after chapter ' + i + ' (' + formatTimestamp(list[i - 1].seconds) + ') — timestamps must strictly increase.' });
        } else if (c.seconds - list[i - 1].seconds < CHAPTER_MIN_GAP) {
          issues.push({ level: 'error', code: 'gap-too-small', index: i, message: 'Chapter ' + (i + 1) + ' is only ' + (c.seconds - list[i - 1].seconds) + 's after the previous chapter — chapters must be at least 10s apart.' });
        }
      }
    });
    return issues;
  }

  function chaptersBlock(chapters) {
    return (chapters || []).map(function (c) { return formatTimestamp(c.seconds) + ' ' + c.title; }).join('\n');
  }

  // ---------- titles ----------

  function checkTitle(title) {
    var t = String(title || '');
    var issues = [];
    if (!t.trim()) issues.push({ level: 'error', code: 'empty', message: 'Title is empty.' });
    if (t.length > TITLE_MAX) issues.push({ level: 'error', code: 'too-long', message: 'Title is ' + t.length + ' characters — over YouTube\'s 100-character limit.' });
    else if (t.length > TITLE_WARN) issues.push({ level: 'warn', code: 'truncation-risk', message: 'Title is ' + t.length + ' characters — over ~60 it truncates on many surfaces. Front-load the key words.' });
    return { chars: t.length, issues: issues };
  }

  var SMALL_WORDS = { of: 1, the: 1, a: 1, an: 1, and: 1, in: 1, on: 1, at: 1, to: 1, for: 1, with: 1 };

  function titleCase(s) {
    return String(s || '').replace(/\s+/g, ' ').trim().split(' ').map(function (w, i) {
      if (!w) return w;
      if (w === w.toUpperCase() && w.length > 1) return w;
      if (i > 0 && SMALL_WORDS[w.toLowerCase()]) return w.toLowerCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }

  function trimTo(str, max) {
    if (str.length <= max) return str;
    return str.slice(0, max).replace(/\s+\S*$/, '').trim();
  }

  // Three deterministic title options: keyword-led, curiosity, plain.
  function generateTitles(topic, keywords) {
    var t = String(topic || '').trim() || 'Untitled Video';
    var kw = (keywords && keywords[0]) ? String(keywords[0]).trim() : '';
    var kwTitle = kw ? titleCase(kw) : '';
    var plain = trimTo(titleCase(t), TITLE_MAX);
    var keywordLed = kwTitle ? trimTo(kwTitle + ': ' + plain, TITLE_MAX) : plain;
    var curiosity = trimTo('The Mystery of ' + plain + ' — What the Records Hide', TITLE_MAX);
    if (/mystery|secret|vanish|disappear|hidden|lost/i.test(t)) {
      curiosity = trimTo('What Really Happened? ' + plain, TITLE_MAX);
    }
    return [
      { style: 'keyword-led', title: keywordLed },
      { style: 'curiosity', title: curiosity },
      { style: 'plain', title: plain }
    ].map(function (o) {
      var c = checkTitle(o.title);
      o.chars = c.chars; o.issues = c.issues;
      return o;
    });
  }

  // ---------- terms, tags, hashtags ----------

  function extractTerms(text, limit) {
    var counts = {};
    var words = String(text || '').toLowerCase().match(/[a-z][a-z'-]{2,}/g) || [];
    words.forEach(function (w) {
      w = w.replace(/^'+|'+$/g, '');
      if (STOPWORDS[w] || w.length < 3) return;
      counts[w] = (counts[w] || 0) + 1;
    });
    var bigrams = {};
    for (var i = 0; i + 1 < words.length; i++) {
      var a = words[i].replace(/^'+|'+$/g, ''), b = words[i + 1].replace(/^'+|'+$/g, '');
      if (STOPWORDS[a] || STOPWORDS[b] || a.length < 3 || b.length < 3) continue;
      var key = a + ' ' + b;
      bigrams[key] = (bigrams[key] || 0) + 1;
    }
    var unis = Object.keys(counts).sort(function (x, y) { return counts[y] - counts[x] || (x < y ? -1 : 1); });
    var bis = Object.keys(bigrams).filter(function (k) { return bigrams[k] >= 2; })
      .sort(function (x, y) { return bigrams[y] - bigrams[x] || (x < y ? -1 : 1); });
    var out = [];
    bis.slice(0, 8).forEach(function (k) { out.push(k); });
    unis.forEach(function (w) { if (out.indexOf(w) === -1) out.push(w); });
    return out.slice(0, limit || 25);
  }

  function parseKeywords(str) {
    return String(str || '').split(/[,\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  // Tags: user keywords first, then transcript terms. The joined string is
  // hard-capped at 500 characters; anything that does not fit is dropped
  // and reported (never silently truncated mid-tag).
  function buildTags(keywords, transcriptText) {
    var seen = {};
    var candidates = [];
    (keywords || []).concat(extractTerms(transcriptText, 30)).forEach(function (k) {
      var tag = String(k || '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (!tag || seen[tag]) return;
      seen[tag] = true;
      candidates.push(tag);
    });
    var tags = [];
    var joined = '';
    candidates.forEach(function (tag) {
      var next = joined ? joined + ', ' + tag : tag;
      if (next.length <= TAGS_MAX) { tags.push(tag); joined = next; }
    });
    var dropped = candidates.length - tags.length;
    return {
      tags: tags,
      joined: joined,
      chars: joined.length,
      dropped: dropped,
      trimmed: dropped > 0,
      note: dropped > 0
        ? dropped + ' tag(s) dropped to stay within YouTube\'s 500-character tags limit.'
        : 'All ' + tags.length + ' tags fit within the 500-character limit.'
    };
  }

  function checkTags(joined) {
    var s = String(joined || '');
    var issues = [];
    if (s.length > TAGS_MAX) issues.push({ level: 'error', code: 'tags-too-long', message: 'Tags are ' + s.length + ' characters — over YouTube\'s 500-character limit. Remove ' + (s.length - TAGS_MAX) + '+ characters.' });
    if (!s.trim()) issues.push({ level: 'warn', code: 'tags-empty', message: 'No tags yet.' });
    return { chars: s.length, issues: issues };
  }

  function toHashtag(phrase) {
    var words = String(phrase || '').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return '';
    return '#' + words.map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }).join('');
  }

  function buildHashtags(keywords, topic, transcriptText) {
    var seen = {};
    var out = [];
    (keywords || []).concat([topic]).concat(extractTerms(transcriptText, 10)).forEach(function (k) {
      if (out.length >= 5) return;
      var h = toHashtag(k);
      if (!h || h.length < 3 || seen[h.toLowerCase()]) return;
      seen[h.toLowerCase()] = true;
      out.push(h);
    });
    return out;
  }

  // ---------- description ----------

  function firstSentences(text, n) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    var parts = clean.match(/[^.!?]+[.!?]+/g) || [clean];
    return parts.slice(0, n).join(' ').trim();
  }

  function buildDescription(input) {
    var topic = String(input.topic || '').trim();
    var keywords = input.keywords || [];
    var chapters = input.chapters || [];
    var hashtags = input.hashtags || [];
    var bodyText = (input.sections || []).map(function (s) { return s.text; }).join(' ');
    var hook = firstSentences(bodyText, 1) || (topic ? topic + ' — the full story, step by step.' : '');
    // Summary = the next sentences after the hook (never a repeat of it).
    var allSentences = String(bodyText || '').replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+/g) || [];
    var summary = allSentences.slice(1, 4).join(' ').trim();
    var lines = [];
    if (hook) lines.push(hook);
    if (summary && summary !== hook) { lines.push(''); lines.push(summary); }
    lines.push('');
    lines.push('Chapters:');
    lines.push(chaptersBlock(chapters));
    if (keywords.length) {
      lines.push('');
      lines.push('In this video: ' + keywords.join(', ') + '.');
    }
    if (hashtags.length) {
      lines.push('');
      lines.push(hashtags.join(' '));
    }
    return lines.join('\n');
  }

  function validateDescription(desc, chapters) {
    var issues = [];
    var d = String(desc || '');
    if (!d.trim()) issues.push({ level: 'error', code: 'desc-empty', message: 'Description is empty.' });
    if (d.length > DESC_MAX) issues.push({ level: 'error', code: 'desc-too-long', message: 'Description is ' + d.length + ' characters — over YouTube\'s 5,000-character limit.' });
    var block = chaptersBlock(chapters || []);
    if (block && d.indexOf(block) === -1) {
      // Maybe chapters exist but out of order / edited: check line by line.
      var missing = (chapters || []).filter(function (c) { return d.indexOf(formatTimestamp(c.seconds) + ' ' + c.title) === -1; });
      issues.push({ level: 'error', code: 'chapters-missing', message: 'Description is missing the chapters block (' + missing.length + ' of ' + (chapters || []).length + ' chapter lines not found, or out of order). YouTube only shows chapters it can read from the description.' });
    }
    return { chars: d.length, issues: issues };
  }

  // ---------- pinned comment, cards, community post ----------

  function buildPinnedComment(topic, chapters) {
    var t = String(topic || '').trim() || 'this story';
    var mids = (chapters || []).slice(1, -1);
    var a = mids.length ? mids[0].title : '';
    var b = mids.length > 1 ? mids[mids.length - 1].title : '';
    var q;
    if (a && b && a !== b) {
      q = 'Which part surprised you most — “' + a + '” or “' + b + '”?';
    } else {
      q = 'What do you think really happened in ' + t + '?';
    }
    return q + ' I read every comment — tell me your theory below, and the best questions get a reply. New videos every week; subscribe so you don\'t miss the next one.';
  }

  function nearestChapter(chapters, targetSeconds) {
    var best = null;
    (chapters || []).forEach(function (c) {
      if (best === null || Math.abs(c.seconds - targetSeconds) < Math.abs(best.seconds - targetSeconds)) best = c;
    });
    return best;
  }

  // Cards at ~40% and ~70% of the video, end screen in the last 20s.
  function buildCardsPlan(chapters, durationSeconds) {
    var dur = Math.max(60, Math.round(durationSeconds || 0));
    var c1 = Math.round(dur * 0.4);
    var c2 = Math.round(dur * 0.7);
    var endStart = Math.max(c2 + 5, dur - 20);
    var ch1 = nearestChapter(chapters, c1);
    var ch2 = nearestChapter(chapters, c2);
    var plan = [
      { kind: 'card', seconds: c1, label: 'Card 1 — link a related video' + (ch1 ? ' about “' + ch1.title + '”' : '') + ' (viewers are warmed up; a related deep-dive holds them).' },
      { kind: 'card', seconds: c2, label: 'Card 2 — link a related video' + (ch2 ? ' about “' + ch2.title + '”' : '') + ' (second exit ramp before the finale).' },
      { kind: 'end-screen', seconds: endStart, label: 'End screen (last 20s) — subscribe button + “best for viewer” video. Keep the final shot clean of text so elements don\'t cover it.' }
    ];
    return { durationSeconds: dur, items: plan };
  }

  function validateCardsPlan(plan) {
    var issues = [];
    var dur = plan.durationSeconds;
    var items = plan.items || [];
    items.forEach(function (it, i) {
      if (it.seconds < 0 || it.seconds > dur) {
        issues.push({ level: 'error', code: 'card-out-of-range', index: i, message: 'Item ' + (i + 1) + ' at ' + formatTimestamp(it.seconds) + ' is outside the video duration (' + formatTimestamp(dur) + ').' });
      }
      if (i > 0 && it.seconds <= items[i - 1].seconds) {
        issues.push({ level: 'error', code: 'card-non-monotonic', index: i, message: 'Item ' + (i + 1) + ' (' + formatTimestamp(it.seconds) + ') must come after item ' + i + ' (' + formatTimestamp(items[i - 1].seconds) + ').' });
      }
    });
    var end = items.filter(function (i) { return i.kind === 'end-screen'; })[0];
    if (end && dur - end.seconds > 20) {
      issues.push({ level: 'warn', code: 'end-screen-early', message: 'End screen starts ' + (dur - end.seconds) + 's before the end — YouTube end screens live in the last 20s.' });
    }
    return issues;
  }

  function buildCommunityPost(topic, hashtags) {
    var t = String(topic || '').trim() || 'a new video';
    var tags = (hashtags || []).slice(0, 3).join(' ');
    return 'New video is live: ' + t + '.\n\nOne detail in this story still doesn\'t add up — watch to the end and tell me what you think really happened. The most interesting theory gets pinned.\n\n' + tags;
  }

  // ---------- preflight checklist ----------

  // status: 'ok' (verified by the tool), 'error' (tool found a problem),
  // 'manual' (creator must confirm — disclosures, thumbnail, subtitles).
  function buildChecklist(state) {
    var items = [];
    function push(id, label, status, detail) { items.push({ id: id, label: label, status: status, detail: detail || '' }); }

    var titleErr = (state.titles || []).some(function (t) { return t.issues.some(function (i) { return i.level === 'error'; }); });
    push('titles', 'Title options within 100 characters', titleErr ? 'error' : 'ok',
      titleErr ? 'At least one title breaks the 100-character limit.' : 'All 3 options pass the length check (watch the >60 truncation warnings).');

    var chErr = (state.chapterIssues || []).some(function (i) { return i.level === 'error'; });
    push('chapters', 'Chapters valid (first 0:00, 3+, 10s+ apart, increasing)', chErr ? 'error' : 'ok',
      chErr ? 'Chapter rules are broken — see warnings.' : 'Chapter list passes every YouTube rule.');

    var tagErr = (state.tagIssues || []).some(function (i) { return i.level === 'error'; });
    push('tags', 'Tags within 500 characters', tagErr ? 'error' : 'ok',
      state.tags ? state.tags.chars + ' / 500 characters used.' : '');

    var descErr = (state.descIssues || []).some(function (i) { return i.level === 'error'; });
    push('description', 'Description contains the chapters block, in order', descErr ? 'error' : 'ok',
      descErr ? 'The chapters block is missing or out of order.' : 'Chapters block found in the description.');

    push('ai-disclosure', 'AI-generated content disclosure answered in Studio', 'manual',
      'If the video uses AI-generated or altered content (voice, visuals, likenesses), tick the disclosure in YouTube Studio. This tool cannot decide for you.');
    push('paid-promo', 'Paid promotion / sponsorship declared', 'manual',
      'If a brand paid, gifted, or sponsored any part of this video, declare it in Studio and in the video itself.');
    push('made-for-kids', 'Made-for-kids audience declaration set', 'manual',
      'Set the audience declaration honestly in Studio — it changes comments, ads and features.');
    push('thumbnail', 'Custom thumbnail uploaded', 'manual',
      'Upload a custom thumbnail; auto-generated frames rarely earn the click.');
    push('subtitles', 'Subtitles / captions added or checked', 'manual',
      'Upload subtitles or review the auto-captions for names and numbers before publishing.');
    push('pinned', 'Pinned comment posted after publish', 'manual',
      'Post the pinned comment as soon as the video is live, then pin it.');
    push('cards', 'Cards + end screen placed in Studio', 'manual',
      'Add the two cards and the end screen at the planned timestamps.');
    return items;
  }

  // ---------- assemble + validate the whole pack ----------

  function assemblePack(input) {
    var transcript = String((input && input.transcript) || '');
    var topic = String((input && input.topic) || '').trim();
    var keywords = parseKeywords((input && input.keywords) || '');
    var parsed = parseTranscript(transcript);
    var built = buildChapters(parsed.sections);
    var chapters = built.chapters;
    var duration = (input && input.durationSeconds) ? Math.round(input.durationSeconds) : parsed.durationSeconds;
    var titles = generateTitles(topic, keywords);
    var tags = buildTags(keywords, transcript);
    var hashtags = buildHashtags(keywords, topic, transcript);
    var description = buildDescription({ topic: topic, keywords: keywords, chapters: chapters, hashtags: hashtags, sections: parsed.sections });
    var pinnedComment = buildPinnedComment(topic, chapters);
    var cardsPlan = buildCardsPlan(chapters, duration);
    var communityPost = buildCommunityPost(topic, hashtags);

    var pack = {
      topic: topic,
      keywords: keywords,
      mode: parsed.mode,
      wordCount: parsed.wordCount,
      durationSeconds: duration,
      sections: parsed.sections,
      chapters: chapters,
      chapterNotes: built.notes,
      titles: titles,
      description: description,
      tags: tags,
      hashtags: hashtags,
      pinnedComment: pinnedComment,
      cardsPlan: cardsPlan,
      communityPost: communityPost
    };
    pack.validation = validatePack(pack);
    pack.checklist = buildChecklist({
      titles: titles,
      chapterIssues: pack.validation.chapterIssues,
      tagIssues: pack.validation.tagIssues,
      descIssues: pack.validation.descIssues,
      tags: tags
    });
    return pack;
  }

  function validatePack(pack) {
    var chapterIssues = validateChapters(pack.chapters);
    var titleIssues = [];
    (pack.titles || []).forEach(function (t, i) {
      checkTitle(t.title).issues.forEach(function (iss) { titleIssues.push(Object.assign({ titleIndex: i }, iss)); });
    });
    var tagCheck = checkTags(pack.tags ? pack.tags.joined : '');
    var descCheck = validateDescription(pack.description, pack.chapters);
    var cardIssues = validateCardsPlan(pack.cardsPlan);
    var all = chapterIssues.concat(titleIssues, tagCheck.issues, descCheck.issues, cardIssues);
    return {
      chapterIssues: chapterIssues,
      titleIssues: titleIssues,
      tagIssues: tagCheck.issues,
      descIssues: descCheck.issues,
      cardIssues: cardIssues,
      errors: all.filter(function (i) { return i.level === 'error'; }).length,
      warnings: all.filter(function (i) { return i.level === 'warn'; }).length,
      ready: all.every(function (i) { return i.level !== 'error'; })
    };
  }

  // Plain-text rendering of the whole pack (for "copy whole pack").
  function packToText(pack) {
    var out = [];
    out.push('=== UPLOAD PACK: ' + (pack.topic || 'Untitled') + ' ===');
    out.push('');
    out.push('--- TITLES (pick one) ---');
    pack.titles.forEach(function (t) { out.push('[' + t.style + ', ' + t.chars + ' chars] ' + t.title); });
    out.push('');
    out.push('--- DESCRIPTION ---');
    out.push(pack.description);
    out.push('');
    out.push('--- TAGS (' + pack.tags.chars + '/500 chars) ---');
    out.push(pack.tags.joined);
    out.push('');
    out.push('--- HASHTAGS ---');
    out.push(pack.hashtags.join(' '));
    out.push('');
    out.push('--- PINNED COMMENT ---');
    out.push(pack.pinnedComment);
    out.push('');
    out.push('--- CARDS & END SCREEN (video ' + formatTimestamp(pack.durationSeconds) + ') ---');
    pack.cardsPlan.items.forEach(function (it) { out.push(formatTimestamp(it.seconds) + ' — ' + it.label); });
    out.push('');
    out.push('--- COMMUNITY POST ---');
    out.push(pack.communityPost);
    out.push('');
    out.push('--- PREFLIGHT CHECKLIST ---');
    pack.checklist.forEach(function (c) {
      var mark = c.status === 'ok' ? '[x]' : c.status === 'error' ? '[!]' : '[ ]';
      out.push(mark + ' ' + c.label + (c.detail ? ' — ' + c.detail : ''));
    });
    return out.join('\n');
  }

  var api = {
    TITLE_MAX: TITLE_MAX, TITLE_WARN: TITLE_WARN, TAGS_MAX: TAGS_MAX, DESC_MAX: DESC_MAX,
    CHAPTER_MIN_GAP: CHAPTER_MIN_GAP, CHAPTER_MIN_COUNT: CHAPTER_MIN_COUNT,
    parseTimestamp: parseTimestamp, formatTimestamp: formatTimestamp,
    isHeadingLike: isHeadingLike, parseTranscript: parseTranscript,
    buildChapters: buildChapters, validateChapters: validateChapters, chaptersBlock: chaptersBlock,
    checkTitle: checkTitle, generateTitles: generateTitles,
    extractTerms: extractTerms, parseKeywords: parseKeywords,
    buildTags: buildTags, checkTags: checkTags, buildHashtags: buildHashtags,
    buildDescription: buildDescription, validateDescription: validateDescription,
    buildPinnedComment: buildPinnedComment, buildCardsPlan: buildCardsPlan, validateCardsPlan: validateCardsPlan,
    buildCommunityPost: buildCommunityPost, buildChecklist: buildChecklist,
    assemblePack: assemblePack, validatePack: validatePack, packToText: packToText
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.UploadPack = api;
})(typeof window !== 'undefined' ? window : this);
