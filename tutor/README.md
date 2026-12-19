# Chess Tutor

A personal AI chess tutor, separate from the Opening Trainer in this repo. Plain static files: open `index.html` from any web server (or GitHub Pages at `/tutor/`), or the single-file `chess-tutor-offline.html` build.

## What it does

- **Your games**: imports your last games from Lichess or Chess.com (or pasted PGN) and analyses every move with Stockfish 19 in the browser.
- **Player report**: strengths and focus areas, each compared with the opponents in those same games (players rated like you): blunders, seeing threats, finding tactics, converting winning positions, punishing mistakes, defending, opening/middlegame/endgame accuracy, clock. Plus *why* your mistakes happen and how your openings go.
- **Weekly plan**: a few minutes a day built around your main focus, with a day-by-day tracker.
- **Coach**: ask about any move in plain words. Stockfish finds the moves; Claude explains them, calling tools (`position_briefing`, `evaluate_moves`, `play_line`, `detect_tactics`, `draw_on_board`, `show_line_on_board`, `suggest_followups`, `get_game_context`, `get_student_profile`). Moves in its answers are clickable and show on the board. Styles: Coach, Trainer (Socratic), Beginner, or your own prompt.
- **Game review**: eval graph, mistake-by-mistake navigation, "find a better move" retries with a hint ladder, and three takeaways at the end.
- **Training**: puzzles from your own mistakes, punish-the-blunder puzzles, ghost puzzles (board two moves behind), Tactic or not?, and Kit, a human-like sparring partner (rating, style, trades, opening, or a position from your games) with an optional blunder check.

## AI connection

- Inside Claude (the published artifact) the coach uses Claude directly, nothing to set up.
- On the website, paste an Anthropic API key in Settings → AI coach (kept in the browser only; uses the official `@anthropic-ai/sdk`).
- Without either, the *engine coach* still explains positions and mistakes from Stockfish plus rules.

## Research behind it

UnicornFork (unicornfork.com) was the reference for the feature set: report from your own games compared with similar players, weekly plan, coach with board tools, puzzles from real games, ghost puzzles, tactic-or-not, and a human-like opponent with style settings. This app implements those ideas in its own code and design.

What good human coaches do, and where it shows up here:

| Principle (sources below) | In the app |
|---|---|
| Diagnose from the student's own games before teaching anything | Report and puzzles are built from your games first |
| Teach the thinking error, not just the better move | Every mistake gets a likely cause (missed threat, missed tactic, didn't punish, let it slip, time trouble) with the habit that fixes it; the coach prompt requires it |
| Raise the floor: most club games are lost to blunders, not openings | Blunders and threats weigh heavily; the sparring blunder check stops you before a blunder and asks you to check their reply |
| Make the student think first; Socratic questioning; hints in steps | Trainer style; retries and puzzles use a theme → piece → answer hint ladder |
| Learn from every failed attempt: refute your own wrong move | Wrong puzzle moves show the opponent's punishing reply |
| One or two ideas at a time, concrete short lines over vague principles | Coach prompt limits length and asks for 2–4 move lines checked by the engine |
| Slow down when winning; convert | "Turning winning positions into wins" area and convert-from-your-games sparring |
| Short regular practice, spaced review, practice under game-like conditions | Daily plan, puzzles come back for review, Tactic or not? mimics real games, sparring games |
| Turn analysis into action | Game review ends with three takeaways |
| Honest, specific encouragement | Coach prompt; report shows strengths first |

Sources: [Noel Studer, A guide to successful 1:1 chess training](https://lichess.org/@/NoelStuder/blog/a-guide-to-successful-11-chess-training/pUiBG86F) · [The most common mistake chess coaches make](https://chesschatter.substack.com/p/most-common-mistake-chess-coaches-make) · [Studying chess with AI: use it like a coach, not like an engine](https://www.chess.com/blog/IACBI/studying-chess-with-ai-use-it-like-a-coach-not-like-an-engine) · [GM Mykhaylo Oleksiyenko, "Slow down when you are winning!"](https://www.chess.com/article/view/coach-of-the-month-gm-mykhaylo-oleksiyenko)

## Building

`node build.js <outDir>` regenerates `sw.js` and writes `chess-tutor-offline.html` (engine embedded) and `claude/` (the artifact variant, libraries from jsDelivr).

Third-party: chessground (GPL-3.0), chess.js (BSD-2), Stockfish 19 lite via stockfish.js (GPL-3.0), cburnett pieces. The app as a whole is GPL-3.0.
