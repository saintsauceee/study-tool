# study-tool

A local exam-prep app. Drop in your lecture slides; Claude annotates every slide (explanations,
worked examples, exam tips, common mistakes, practice questions), pinned onto the exact words on the slide.
Select anything on a slide to ask about it.

## Run it

```sh
npm install
npm run dev        # http://localhost:4747
```

## Use it

1. Put PDFs in `library/<course>/`, e.g. `library/COMP512/lecture-15.pdf`. They show up in the sidebar.
2. In Claude Code, in this folder, say **"annotate library/COMP512/lecture-15.pdf"** (or "annotate everything in COMP512").
   Notes appear in the app as Claude writes them.
3. Study: numbered pins on the slide match the note cards on the right. Hover a card to light up its
   highlight on the slide. The Overview tab has the lecture summary, the core slides and every practice question.
4. Ask questions: select text on a slide and click **Explain this** or **Ask about it…**, use the quick prompts
   in the Ask tab, or type a question. Questions are saved per slide.

### Getting answers

- **Without API access (the default):** questions are saved. Tell Claude Code **"answer my study questions"**
  and the answers appear in the app.
- **Live answers in the app:** sign in to the Claude API, then restart `npm run dev`:
  `ant auth login   # or set ANTHROPIC_API_KEY`.
  This is billed to a Claude Console account, separately from a claude.ai plan. Answers use Claude Opus 5.5,
  with the whole deck attached so Claude can see every slide.

Keyboard: `j`/`k` or arrow keys for next/previous slide, `1` `2` `3` to switch tabs, `/` to ask a question.

## Files

- `library/<course>/<deck>.notes.md`: Claude's annotations, plain Markdown you can edit. The format is in `CLAUDE.md`.
- `library/<course>/<deck>.questions.json`: your questions and the answers.
- `library/` is git-ignored except its README, so slides and notes stay on your machine.

Commands Claude uses: `npm run extract`, `npm run validate`, `npm run pending`, `npm run answer`. `npm run check` type-checks.
