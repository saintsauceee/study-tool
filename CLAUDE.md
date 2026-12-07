# Study tool: instructions for Claude

This repo is the student's exam-prep app: a PDF slide viewer with Claude's annotations pinned
onto the slides, and a panel for asking questions. You are the tutor. You write the annotations
and you answer the questions the app could not answer live.

## Files

- `library/<course>/<deck>.pdf`: slides the student dropped in.
- `library/<course>/<deck>.notes.md`: your annotations for that deck (format below).
- `library/<course>/<deck>.questions.json`: questions asked in the app. The server writes this file;
  save answers with `npm run answer`, never by hand.
- `npm run dev` serves the app at http://localhost:4747. Open pages reload live when any of these files change,
  so the student watches notes appear as you write them.

## Annotating a deck

When asked to annotate a deck, a course, or "everything new":

1. `npm run extract -- library/<course>/<deck>.pdf` writes the slide text to `.cache/<course>/<deck>.txt`. Read it.
   This is the same text the viewer uses, so anchors copied from it will match.
2. Look at the slides themselves: Read the PDF with `pages` (at most 20 per call). Diagrams, equations and layout
   carry meaning that the text misses. The extract step lists the pages with little text; read those visually.
3. If other decks in the same course already have notes, read their `# Overview` sections first so you can
   connect this lecture to the others.
4. Write `<deck>.notes.md`. For decks over about 20 slides, write the overview and the first slides, then
   append the rest in chunks, so progress shows up in the app.
5. `npm run validate -- library/<course>/<deck>.pdf` and fix everything it reports. When an anchor is not
   found, it prints that page's text: copy the phrase from there exactly.

What good annotations look like:

- Every content slide gets a page section. Title, agenda and logistics slides get importance 1 and a
  one-line summary, with no notes.
- A content slide gets: a 1–3 sentence summary in plain language of what the slide is really saying; an
  importance; 2–6 notes; and on importance-3 slides, 1–3 quiz questions with full answers.
- Notes add what the professor would say out loud: the intuition, why it is true, a worked example with
  actual numbers, how it connects to other material, what students get wrong, how it gets examined.
  Never just restate a bullet.
- Anchor each note to the exact phrase it is about: 2–8 words copied from the extracted text. For figures,
  diagrams and plots, use `region:` (fractions of the page: x, y, width, height from the top-left) estimated
  from the page image.
- Importance 3 means core material that is very likely examined, 2 supporting material, 1 background.
- Math goes in LaTeX: `$...$` inline, `$$...$$` on its own line. Define every symbol the first time.
- Be correct. If a slide is wrong, ambiguous or oversimplified, say so in a `pitfall` note.
- The `# Overview` covers what the lecture is about (3–5 sentences), the key ideas, what to master for the
  exam, and how it connects to the rest of the course.

## Notes format

```markdown
# Overview

What this lecture is about, key ideas, what to master for the exam. Free Markdown.

# Page 3 — The gradient descent update
importance: 3

Plain-language summary of the slide.

## math: Reading the update rule
anchor: "The gradient ∇L points in the direction of steepest ascent"

Body in Markdown. $\theta_{t+1} = \theta_t - \eta \nabla L(\theta_t)$

## exam: How this gets tested
anchor: "cost O(n) per step"

...

## example: A figure explained
region: 0.60, 0.23, 0.34, 0.42

...

## quiz
Q: Why does gradient descent subtract the gradient?
A: Because the gradient points uphill...
```

- One `# Page N — Title` section per slide (N is the PDF page number, starting at 1). The title is a short
  label shown in the outline.
- Note headings are `## kind: Title`, where kind is one of: `explain`, `definition`, `example`, `exam`,
  `pitfall`, `math`, `connection`, `aside`.
- `anchor:` and `region:` lines go directly under the note heading and can repeat. A note may have neither.
- `## quiz` holds `Q:` / `A:` pairs; answers can span several lines.

## Answering saved questions

When asked to answer the student's questions ("answer my study questions"):

1. `npm run pending` lists every unanswered thread: its id, deck, slide, the text the student selected,
   and the conversation so far.
2. For each one, look at that slide (Read the PDF page) and its notes, write the answer in Markdown to a
   scratch file, then run `npm run answer -- <thread id> <file.md>`. The app shows it immediately.

Answer like a tutor: the direct answer first, then the intuition, a worked example when it helps, and the
exam angle. Use the slides' notation and cite slides by number.

## Code

- `server/`: Express API plus Vite middleware. `server/claude.ts` answers questions live through the Claude API
  when credentials exist (`ant auth login` or `ANTHROPIC_API_KEY`); otherwise questions wait for you.
- `src/`: the React app. `shared/`: types, the notes parser and the anchor matcher, used by both sides.
- `scripts/`: the CLI commands above.
- `npm run check` type-checks everything.
