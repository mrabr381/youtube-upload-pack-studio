---
name: youtube-upload-pack-studio
description: Turn a finished video's transcript into a preflight-checked YouTube upload pack — 3 title options with length checks, a description with rule-validated chapters (first 0:00, 3+, 10s+ apart, strictly increasing), tags capped at 500 characters, 3-5 hashtags, a question-led pinned comment, a cards/end-screen plan (cards ~40% and ~70%, end screen in the last 20s), a community post draft, and a missing-items checklist covering AI-content disclosure, paid promotion, made-for-kids, thumbnail and subtitles. Use when a creator has a transcript or script and is about to upload, asks for chapters/description/tags, or wants an upload preflight. Deterministic rules; no ranking guarantees.
license: MIT
---

# Upload Pack Studio — Transcript to Publish Pack

Creators finish editing, then rush the upload fields: chapters are wrong,
the description is thin, tags are copied from the last video, and the
pinned comment is an afterthought. This skill builds the whole pack from
the transcript and **checks it against YouTube's actual rules before
handing it over**. The browser tool in this repo (`index.html` + `pack.js`)
runs the identical logic; this skill teaches an AI assistant to run it in
conversation.

## Workflow

1. **Gather the inputs** (ask only for what's missing; never invent a
   transcript):
   - The transcript — timestamped lines (`00:03:12 text` or `3:12 text`)
     are best; plain paragraphs work with estimated times.
   - The video topic / title draft.
   - Target keywords (comma-separated).
   - The video duration, if known (improves the cards plan).
2. **Parse the transcript into sections.** Each timestamped line opens a
   section. In plain text, heading-like lines (short, Title Case, no
   terminal full stop) open sections; otherwise group paragraphs and
   estimate times at ~150 words/minute — and say the times are estimates.
3. **Build and validate chapters.** First chapter at 0:00, at least 3
   chapters, each at least 10 seconds after the previous, timestamps
   strictly increasing, format `M:SS` (or `H:MM:SS` past an hour).
   Chapter titles come from the section headings, or the first clause of
   the spoken text when there is no heading.
4. **Write 3 title options** — keyword-led (top keyword first), curiosity
   (an honest open loop, never a lie about the content), and plain. Check
   each: over 100 characters is an error; over ~60 risks truncation, so
   front-load the key words.
5. **Write the description**: hook line from the opening, a 2–3 sentence
   summary, the chapters block (every chapter line, in order — YouTube
   only shows chapters it can read here), a keyword sentence, and the
   hashtags. Keep it under 5,000 characters.
6. **Build tags**: user keywords first, then the transcript's most
   frequent meaningful terms (stopwords removed, repeated bigrams
   included). Hard-cap the joined list at 500 characters; drop whole tags
   that don't fit and report how many were dropped — never truncate a tag
   mid-word.
7. **Hashtags**: 3–5, CamelCase, from the keywords first.
8. **Pinned comment**: question-led, ideally a choice between two moments
   in the video ("Which part surprised you most — X or Y?"), inviting
   replies. It starts a discussion; it does not beg for likes.
9. **Cards/end-screen plan**: card at ~40% and ~70% of the duration,
   each pointing to a related topic named from the nearest transcript
   section; end screen inside the last 20 seconds (subscribe + best-for-
   viewer). Verify every timestamp is inside the duration and increasing.
10. **Community post**: announce the video, pose the open question, 2–3
    hashtags.
11. **Preflight checklist** (see below) and report: what passed, what
    warns, what only the creator can confirm.

## Hard rules

- **No ranking guarantees.** Titles, tags and chapters make an upload
  complete and checkable; they do not promise views, ranking or revenue.
  Never claim otherwise.
- **Chapter rules are not optional.** If the transcript yields fewer than
  3 valid chapters, say so and suggest where to add section breaks —
  do not fabricate timestamps.
- **Disclosures belong to the creator.** Remind them to answer the
  AI-generated-content disclosure, paid-promotion declaration and
  made-for-kids declaration in Studio. Never decide these for them, and
  never write copy that hides a sponsorship or AI content.
- **Honesty about sources.** Chapter quality follows transcript quality.
  Estimated (plain-text) timestamps must be labelled estimates. Curiosity
  titles must be true to the video — no invented claims, numbers or
  outcomes the transcript does not support.
- **Copy-paste ready.** Deliver each field separately labelled so the
  creator can paste it straight into Studio.

## Preflight checklist (always include)

Verified by the rules above:

- [ ] Titles ≤100 characters (warn >60: truncation risk)
- [ ] Chapters: first 0:00, ≥3, ≥10s apart, strictly increasing
- [ ] Tags ≤500 characters total
- [ ] Description contains the full chapters block, in order, ≤5,000 chars
- [ ] Cards/end-screen timestamps inside the duration, increasing

Only the creator can confirm:

- [ ] AI-generated content disclosure answered in Studio
- [ ] Paid promotion / sponsorship declared (if any)
- [ ] Made-for-kids audience declaration set honestly
- [ ] Custom thumbnail uploaded
- [ ] Subtitles added, or auto-captions reviewed for names/numbers
- [ ] Pinned comment posted and pinned after publish
- [ ] Cards + end screen placed in Studio

## Output shape

```
TITLES (pick one)
[keyword-led, N chars] …
[curiosity, N chars] …
[plain, N chars] …

DESCRIPTION
… (with chapters block)

TAGS (N/500 chars)
…

HASHTAGS
…

PINNED COMMENT
…

CARDS & END SCREEN (video M:SS)
M:SS — Card 1 …
M:SS — Card 2 …
M:SS — End screen …

COMMUNITY POST
…

PREFLIGHT CHECKLIST
[x] verified items · [ ] creator-confirm items · [!] anything broken
```

## Worked example (bundled sample)

`samples/sample-transcript.txt` is a fictional British castle-mystery
transcript (8 timestamped sections, 747 words). Its chapters, derived
directly from the section lines:

```
0:00 The Night the Tower Went Dark
1:12 A Castle Built to Guard the River
2:40 The Lord Who Vanished at Michaelmas
4:05 What the Household Accounts Reveal
5:38 The Locked Chamber and the Missing Key
7:10 A Witness the Court Ignored
8:47 The Verdict Nobody Expected
10:15 What Still Lies Beneath the Ruins
```

All eight pass the chapter rules (first 0:00, gaps ≥72s, increasing), so
the sample pack is preflight-ready apart from the creator-confirm items.
