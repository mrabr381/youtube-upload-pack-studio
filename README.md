<p align="center"><img src="assets/hero.svg" alt="Upload Pack Studio — transcript in, preflight-checked upload pack out" width="100%"></p>

# Upload Pack Studio — YouTube Chapters, Description, Tags & Upload Metadata Generator

[![CI](https://github.com/mrabr381/youtube-upload-pack-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/mrabr381/youtube-upload-pack-studio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/mrabr381/youtube-upload-pack-studio?style=social)](https://github.com/mrabr381/youtube-upload-pack-studio/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-orange?logo=buy-me-a-coffee)](https://www.buymeacoffee.com/muhammadabubakar)

You finished editing — then the upload fields are due, and they get rushed: chapters that don't validate, a thin description, tags copied from the last video, a pinned comment that's an afterthought. **Upload Pack Studio** takes your transcript and hands back the whole publish pack, **preflight-checked against YouTube's actual rules**: three title options with length checks, a description with validated chapters, tags inside the 500-character limit, hashtags, a question-led pinned comment, a cards/end-screen plan, a community post draft, and a missing-items checklist that covers the disclosures creators forget.

**▶ Live demo:** https://mrabr381.github.io/youtube-upload-pack-studio/ — the sample is preloaded; one click produces its full pack. Edit any chapter timestamp or title and watch the warnings update live.

![Demo: break a chapter timestamp, see the preflight error, fix it, complete the checklist](assets/demo.gif)

## What you get

Paste a transcript (timestamped lines like `00:03:12 text`, or plain paragraphs), add the topic and target keywords, and generate:

1. **3 title options** — keyword-led, curiosity, plain — each with a character count: over 100 chars is an error, over ~60 warns about truncation.
2. **Chapters** derived from your transcript's section lines, with YouTube's rules enforced: first chapter at `0:00`, at least 3 chapters, each ≥10s apart, timestamps strictly increasing, `M:SS` / `H:MM:SS` format.
3. **Description** with a hook, summary, the chapters block (in order — YouTube only shows chapters it can read here), keyword line and hashtags. Checked against the 5,000-character limit.
4. **Tags** from your keywords plus the transcript's most frequent terms, hard-capped at 500 characters (whole tags dropped and reported, never truncated mid-word).
5. **Hashtags** — 3–5, CamelCase, keywords first.
6. **Pinned comment** — a question that starts a discussion, built from two moments in your video.
7. **Cards & end-screen plan** — cards at ~40% and ~70% pointing to related topics named from your sections; end screen inside the last 20 seconds.
8. **Community post draft** announcing the video.
9. **Preflight checklist** — what the tool verified, plus what only you can confirm: AI-generated content disclosure, paid promotion declaration, made-for-kids, thumbnail, subtitles, pinning, cards placement.

Every field is editable with **live re-validation** (break a chapter's order and the error appears instantly; fix it and it clears), and every field has a copy button, plus **Copy whole pack**.

## Real sample output

The bundled sample (`samples/sample-transcript.txt`, a fictional British castle-mystery video, 747 words, 8 timestamped sections) generates this — chapters taken directly from the transcript's section lines:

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

Titles:

```
[keyword-led, 55 chars] Blackmere Castle: The Vanished Lord of Blackmere Castle
[curiosity, 59 chars]   What Really Happened? The Vanished Lord of Blackmere Castle
[plain, 37 chars]       The Vanished Lord of Blackmere Castle
```

Cards plan (video 10:53): card at **4:21** ("What the Household Accounts Reveal"), card at **7:37** ("A Witness the Court Ignored"), end screen at **10:33**. Tags: **341/500** characters. Preflight: 0 blocking errors, 7 creator-confirm items outstanding.

## Preflight rules explained

| Check | Rule | Why |
|---|---|---|
| Chapters | First at 0:00, ≥3, ≥10s apart, strictly increasing | YouTube silently drops chapters that break these |
| Titles | ≤100 chars (error), >60 (warning) | 100 is the hard limit; ~60 is where many surfaces truncate |
| Tags | ≤500 chars total | YouTube rejects the field beyond this |
| Description | ≤5,000 chars, chapters block present and in order | Chapters are read from the description text |
| Cards | ~40% and ~70% of duration, inside the video | Two exit ramps to related videos while attention is warm |
| End screen | Inside the last 20s | That's the only window YouTube allows |

Plain-text transcripts (no timestamps) get sections from heading-like lines, with times estimated at ~150 words/minute and clearly labelled as estimates.

## Honest limits

- **Titles and tags do not guarantee ranking.** They make an upload complete and checkable, not viral. Anyone promising more is selling something.
- **Chapter quality follows transcript quality.** Vague section lines make vague chapters; estimated (plain-text) times must be checked against your edit.
- **Disclosures are yours to answer.** The checklist reminds you about AI-content, paid-promotion and made-for-kids declarations — the tool never decides them for you.
- The sample video, castle and people are **fictional**, written for this demo.

## Run it / test it

No build step, no dependencies, no network — open `index.html` in a browser, or serve the folder with any static host.

```bash
npm test   # 30 known-answer tests (node:test): timestamp parsing, chapter
           # rules, title/tag limits, description order, cards, full-pack
           # completeness against the sample
```

## Use it as an agent skill

`SKILL.md` teaches an AI assistant the same workflow and preflight rules, so you can ask for an upload pack in conversation and get the identical checks.

## Files

| File | What it is |
|---|---|
| `index.html` + `app.js` | The browser tool (live validation, copy buttons) |
| `pack.js` | Pure logic: transcript parser, chapter builder/validator, title/tag generators, pack assembler — shared by page and tests |
| `samples/sample-transcript.txt` | Fictional castle-mystery transcript (the preloaded demo) |
| `tests/pack.test.js` | 30 known-answer tests |
| `SKILL.md` | Agent skill version of the same workflow |

## License

MIT — free to use, fork and adapt.

---

⭐ If this saves you upload-day stress, **[star the repo](https://github.com/mrabr381/youtube-upload-pack-studio)** — and if it really helps, you can **[buy me a coffee](https://www.buymeacoffee.com/muhammadabubakar)**. Ma Shaa Allah, every bit of support keeps these free tools coming.
