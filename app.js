// Upload Pack Studio — UI wiring. All logic lives in pack.js (window.UploadPack).
(function () {
  'use strict';
  var P = window.UploadPack;

  var els = {
    topic: document.getElementById('topic'),
    keywords: document.getElementById('keywords'),
    duration: document.getElementById('duration'),
    transcript: document.getElementById('transcript'),
    errorBox: document.getElementById('errorBox'),
    statusBox: document.getElementById('statusBox'),
    statRow: document.getElementById('statRow'),
    packOut: document.getElementById('packOut'),
    copyAllBtn: document.getElementById('copyAllBtn'),
    copyAllNote: document.getElementById('copyAllNote')
  };

  var state = { pack: null, manualDone: {} };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function copyText(text, noteEl) {
    function done() { if (noteEl) { noteEl.textContent = 'Copied ✓'; setTimeout(function () { noteEl.textContent = ''; }, 2000); } }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* leave note blank */ }
      document.body.removeChild(ta);
    }
  }

  function parseDurationInput(v) {
    v = String(v || '').trim();
    if (!v) return null;
    var ts = P.parseTimestamp(v);
    if (ts !== null) return ts;
    var mins = parseFloat(v);
    if (!isNaN(mins) && mins > 0) return Math.round(mins * 60);
    return null;
  }

  function showError(msg) {
    if (!msg) { els.errorBox.style.display = 'none'; els.errorBox.textContent = ''; return; }
    els.errorBox.style.display = 'block';
    els.errorBox.textContent = msg;
  }

  function issuesHtml(issues) {
    if (!issues.length) return '<p class="ok-note">✓ All checks pass.</p>';
    return '<ul class="issues">' + issues.map(function (i) {
      return '<li class="' + i.level + '">' + (i.level === 'error' ? '⛔ ' : '⚠ ') + esc(i.message) + '</li>';
    }).join('') + '</ul>';
  }

  function secHead(num, title, copyId) {
    return '<div class="sec-head"><h3>' + num + ' · ' + esc(title) + '</h3><span class="spacer"></span>' +
      '<button type="button" class="btn-copy" data-copy="' + copyId + '">Copy</button>' +
      '<span class="copied" id="note-' + copyId + '"></span></div>';
  }

  // Full render after Generate. Live edits update only validation regions
  // (see refreshValidation) so inputs never lose focus mid-typing.
  function render() {
    var pack = state.pack;
    if (!pack) return;
    var html = '';

    // Titles
    html += secHead(1, 'Title options — pick one', 'titles');
    pack.titles.forEach(function (t, i) {
      html += '<div class="title-row"><span class="tstyle">' + esc(t.style) + '</span>' +
        '<input type="text" class="title-input" data-i="' + i + '" value="' + esc(t.title) + '" aria-label="' + esc(t.style) + ' title">' +
        '<span class="charcount" id="title-count-' + i + '"></span>' +
        '<div id="title-issues-' + i + '"></div></div>';
    });

    // Chapters (editable) + description
    html += secHead(2, 'Chapters — edit times/titles, checks re-run live', 'chapters');
    html += '<div id="chapterRows">';
    pack.chapters.forEach(function (c, i) {
      html += '<div class="ch-row" id="ch-row-' + i + '">' +
        '<input type="text" class="ch-time" data-i="' + i + '" value="' + P.formatTimestamp(c.seconds) + '" aria-label="Chapter ' + (i + 1) + ' time">' +
        '<input type="text" class="ch-title" data-i="' + i + '" value="' + esc(c.title) + '" aria-label="Chapter ' + (i + 1) + ' title"></div>';
    });
    html += '</div><div id="chapterIssues"></div>';
    if (pack.chapterNotes.length) {
      html += '<p class="hint">' + pack.chapterNotes.map(esc).join('<br>') + '</p>';
    }
    if (pack.mode === 'plain') {
      html += '<p class="hint">Plain transcript: chapter times are estimates from word count (~150 wpm). Check them against your edit before publishing.</p>';
    }

    html += secHead(3, 'Description (includes the chapters block)', 'description');
    html += '<textarea id="descInput" rows="14" aria-label="Description">' + esc(pack.description) + '</textarea>';
    html += '<span class="charcount" id="descCount"></span><div id="descIssues"></div>';

    // Tags + hashtags
    html += secHead(4, 'Tags', 'tags');
    html += '<textarea id="tagsInput" rows="4" aria-label="Tags">' + esc(pack.tags.joined) + '</textarea>';
    html += '<span class="charcount" id="tagsCount"></span><p class="hint">' + esc(pack.tags.note) + '</p><div id="tagsIssues"></div>';

    html += secHead(5, 'Hashtags', 'hashtags');
    html += '<input type="text" id="hashtagsInput" value="' + esc(pack.hashtags.join(' ')) + '" aria-label="Hashtags">';

    // Pinned comment
    html += secHead(6, 'Pinned comment', 'pinned');
    html += '<textarea id="pinnedInput" rows="3" aria-label="Pinned comment">' + esc(pack.pinnedComment) + '</textarea>';

    // Cards plan
    html += secHead(7, 'Cards &amp; end-screen plan', 'cards');
    html += '<div id="cardsPlan"></div><div id="cardsIssues"></div>';

    // Community post
    html += secHead(8, 'Community post draft', 'community');
    html += '<textarea id="communityInput" rows="5" aria-label="Community post">' + esc(pack.communityPost) + '</textarea>';

    // Checklist
    html += '<div class="sec-head"><h3>9 · Preflight checklist — missing items</h3></div><div id="checklist"></div>';

    els.packOut.innerHTML = html;
    wireInputs();
    refreshValidation();
  }

  function renderCards() {
    var pack = state.pack;
    var el = document.getElementById('cardsPlan');
    if (!el) return;
    el.innerHTML = pack.cardsPlan.items.map(function (it) {
      return '<div class="plan-row"><span class="pt">' + P.formatTimestamp(it.seconds) + '</span><span>' + esc(it.label) + '</span></div>';
    }).join('') + '<p class="hint">Video duration used: ' + P.formatTimestamp(pack.durationSeconds) + '. Change it on the left and regenerate to re-plan.</p>';
  }

  function renderChecklist() {
    var pack = state.pack;
    var el = document.getElementById('checklist');
    if (!el) return;
    el.innerHTML = pack.checklist.map(function (c) {
      var badge, box = '';
      if (c.status === 'ok') badge = '<span class="badge ok">✓ verified</span>';
      else if (c.status === 'error') badge = '<span class="badge error">⛔ fix</span>';
      else if (state.manualDone[c.id]) badge = '<span class="badge done">✓ done</span>';
      else badge = '<span class="badge manual">you confirm</span>';
      if (c.status === 'manual') {
        box = '<input type="checkbox" data-check="' + c.id + '"' + (state.manualDone[c.id] ? ' checked' : '') + ' aria-label="Mark done: ' + esc(c.label) + '">';
      }
      return '<div class="check-item">' + box + '<span><span class="cl">' + esc(c.label) + '</span> ' + badge +
        (c.detail ? '<br><span class="cd">' + esc(c.detail) + '</span>' : '') + '</span></div>';
    }).join('');
    el.querySelectorAll('input[data-check]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        state.manualDone[cb.getAttribute('data-check')] = cb.checked;
        renderChecklist();
        refreshStatus();
      });
    });
  }

  function refreshStatus() {
    var pack = state.pack;
    var v = pack.validation;
    var manualLeft = pack.checklist.filter(function (c) { return c.status === 'manual' && !state.manualDone[c.id]; }).length;
    var cls, msg;
    if (v.errors > 0) {
      cls = 'blocked';
      msg = '⛔ Not ready: ' + v.errors + ' blocking error(s)' + (v.warnings ? ' and ' + v.warnings + ' warning(s)' : '') + '. Fix the red items below — warnings update as you type.';
    } else if (manualLeft > 0) {
      cls = 'warnonly';
      msg = '⚠ Pack checks pass' + (v.warnings ? ' (' + v.warnings + ' warning(s) to review)' : '') + '. ' + manualLeft + ' checklist item(s) still need your confirmation (disclosures, thumbnail, subtitles…) before you publish.';
    } else {
      cls = 'ready';
      msg = '✓ Ready to upload: every check passes and the checklist is complete.';
    }
    els.statusBox.className = 'status ' + cls;
    els.statusBox.textContent = msg;
    els.statRow.innerHTML =
      '<div class="stat"><div class="n">' + pack.chapters.length + '</div><div class="l">chapters</div></div>' +
      '<div class="stat"><div class="n">' + pack.wordCount + '</div><div class="l">transcript words</div></div>' +
      '<div class="stat"><div class="n">' + P.formatTimestamp(pack.durationSeconds) + '</div><div class="l">video duration</div></div>' +
      '<div class="stat"><div class="n">' + pack.tags.chars + '/500</div><div class="l">tag characters</div></div>' +
      '<div class="stat"><div class="n">' + v.errors + '</div><div class="l">blocking errors</div></div>';
  }

  // Re-run every check against the current (possibly edited) state and
  // repaint only the validation regions.
  function refreshValidation() {
    var pack = state.pack;
    if (!pack) return;
    pack.validation = P.validatePack(pack);
    pack.checklist = P.buildChecklist({
      titles: pack.titles.map(function (t) { return { issues: P.checkTitle(t.title).issues }; }),
      chapterIssues: pack.validation.chapterIssues,
      tagIssues: pack.validation.tagIssues,
      descIssues: pack.validation.descIssues,
      tags: pack.tags
    });

    // Titles
    pack.titles.forEach(function (t, i) {
      var c = P.checkTitle(t.title);
      t.chars = c.chars; t.issues = c.issues;
      var countEl = document.getElementById('title-count-' + i);
      var issEl = document.getElementById('title-issues-' + i);
      if (countEl) {
        countEl.textContent = ' ' + c.chars + ' / 100 chars';
        countEl.className = 'charcount' + (c.chars > 100 ? ' over' : '');
      }
      if (issEl) issEl.innerHTML = issuesHtml(c.issues);
    });

    // Chapters
    var badRows = {};
    pack.validation.chapterIssues.forEach(function (i) { if (typeof i.index === 'number') badRows[i.index] = true; });
    pack.chapters.forEach(function (_, i) {
      var row = document.getElementById('ch-row-' + i);
      if (row) row.className = 'ch-row' + (badRows[i] ? ' bad' : '');
    });
    var chIss = document.getElementById('chapterIssues');
    if (chIss) chIss.innerHTML = issuesHtml(pack.validation.chapterIssues);

    // Description
    var descCount = document.getElementById('descCount');
    var descIss = document.getElementById('descIssues');
    if (descCount) {
      descCount.textContent = ' ' + pack.description.length + ' / 5,000 chars';
      descCount.className = 'charcount' + (pack.description.length > 5000 ? ' over' : '');
    }
    if (descIss) descIss.innerHTML = issuesHtml(pack.validation.descIssues);

    // Tags
    var tagsCount = document.getElementById('tagsCount');
    var tagsIss = document.getElementById('tagsIssues');
    var tc = P.checkTags(pack.tags.joined);
    pack.tags.chars = tc.chars;
    if (tagsCount) {
      tagsCount.textContent = ' ' + tc.chars + ' / 500 chars';
      tagsCount.className = 'charcount' + (tc.chars > 500 ? ' over' : '');
    }
    if (tagsIss) tagsIss.innerHTML = issuesHtml(tc.issues);

    renderCards();
    var cardsIss = document.getElementById('cardsIssues');
    if (cardsIss) cardsIss.innerHTML = issuesHtml(pack.validation.cardIssues);

    renderChecklist();
    refreshStatus();
  }

  function syncDescriptionChapters(oldBlock) {
    var pack = state.pack;
    var descEl = document.getElementById('descInput');
    if (!descEl) return;
    var newBlock = P.chaptersBlock(pack.chapters);
    if (oldBlock && pack.description.indexOf(oldBlock) !== -1) {
      pack.description = pack.description.replace(oldBlock, newBlock);
      descEl.value = pack.description;
    }
  }

  function wireInputs() {
    var pack = state.pack;
    els.packOut.querySelectorAll('.title-input').forEach(function (input) {
      input.addEventListener('input', function () {
        pack.titles[Number(input.getAttribute('data-i'))].title = input.value;
        refreshValidation();
      });
    });
    els.packOut.querySelectorAll('.ch-time').forEach(function (input) {
      input.addEventListener('input', function () {
        var i = Number(input.getAttribute('data-i'));
        var oldBlock = P.chaptersBlock(pack.chapters);
        var secs = P.parseTimestamp(input.value.trim());
        pack.chapters[i].seconds = (secs === null ? NaN : secs);
        if (secs !== null) syncDescriptionChapters(oldBlock);
        refreshValidation();
      });
      input.addEventListener('change', function () {
        var i = Number(input.getAttribute('data-i'));
        if (typeof pack.chapters[i].seconds === 'number' && !isNaN(pack.chapters[i].seconds)) {
          input.value = P.formatTimestamp(pack.chapters[i].seconds);
        }
      });
    });
    els.packOut.querySelectorAll('.ch-title').forEach(function (input) {
      input.addEventListener('input', function () {
        var oldBlock = P.chaptersBlock(pack.chapters);
        pack.chapters[Number(input.getAttribute('data-i'))].title = input.value;
        syncDescriptionChapters(oldBlock);
        refreshValidation();
      });
    });
    var descEl = document.getElementById('descInput');
    if (descEl) descEl.addEventListener('input', function () { pack.description = descEl.value; refreshValidation(); });
    var tagsEl = document.getElementById('tagsInput');
    if (tagsEl) tagsEl.addEventListener('input', function () {
      pack.tags.joined = tagsEl.value;
      pack.tags.tags = tagsEl.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      refreshValidation();
    });
    var hashEl = document.getElementById('hashtagsInput');
    if (hashEl) hashEl.addEventListener('input', function () {
      pack.hashtags = hashEl.value.split(/\s+/).filter(Boolean);
    });
    var pinnedEl = document.getElementById('pinnedInput');
    if (pinnedEl) pinnedEl.addEventListener('input', function () { pack.pinnedComment = pinnedEl.value; });
    var commEl = document.getElementById('communityInput');
    if (commEl) commEl.addEventListener('input', function () { pack.communityPost = commEl.value; });

    els.packOut.querySelectorAll('[data-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-copy');
        var text = '';
        if (id === 'titles') text = pack.titles.map(function (t) { return t.title; }).join('\n');
        else if (id === 'chapters') text = P.chaptersBlock(pack.chapters);
        else if (id === 'description') text = pack.description;
        else if (id === 'tags') text = pack.tags.joined;
        else if (id === 'hashtags') text = pack.hashtags.join(' ');
        else if (id === 'pinned') text = pack.pinnedComment;
        else if (id === 'cards') text = pack.cardsPlan.items.map(function (it) { return P.formatTimestamp(it.seconds) + ' — ' + it.label; }).join('\n');
        else if (id === 'community') text = pack.communityPost;
        copyText(text, document.getElementById('note-' + id));
      });
    });
  }

  function generate() {
    var transcript = els.transcript.value;
    if (!transcript.trim()) {
      showError('Paste a transcript first (or reload the sample). A transcript with timestamped section lines gives the most accurate chapters.');
      return;
    }
    showError('');
    state.manualDone = {};
    state.pack = P.assemblePack({
      transcript: transcript,
      topic: els.topic.value,
      keywords: els.keywords.value,
      durationSeconds: parseDurationInput(els.duration.value)
    });
    render();
  }

  function loadSample() {
    var s = window.SAMPLE_INPUT;
    if (!s) return;
    els.topic.value = s.topic;
    els.keywords.value = s.keywords;
    els.duration.value = '';
    els.transcript.value = s.transcript;
    generate();
  }

  document.getElementById('generateBtn').addEventListener('click', generate);
  document.getElementById('sampleBtn').addEventListener('click', loadSample);
  els.copyAllBtn.addEventListener('click', function () {
    if (!state.pack) { showError('Generate a pack first.'); return; }
    copyText(P.packToText(state.pack), els.copyAllNote);
  });

  loadSample(); // sample preloaded: one click (or zero) produces the full pack
})();
