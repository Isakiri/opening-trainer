# Line Lab

A chess opening trainer for two courses: **The Italian Game** (you play White) and **The Modern Defense** (you play Black).

- **Learn**: the coach walks you through each line move by move, then you play it once from memory.
- **Training depth**: Essentials, Advanced or Full Mastery. Progress on every line is kept when you switch.
- **Practice** (FSRS spaced repetition), **Drill**, **Time**, **Puzzles** (engine-verified "punish the mistake" positions from your lines) and **Arena** (a full game against Stockfish with every move graded; mistakes become practice cards).
- Every repertoire move was checked with Stockfish 17.1, and the evaluation bar shows deep Stockfish 17.1 evaluations for every book position.

Plain static files, no server. It works offline once loaded and installs as an app.

- `index.html` is the app. `line-lab-offline.html` is a single-file copy that opens by double-clicking, engine included.
- Progress saves in the browser. Move it between devices with Settings → Copy transfer code.
- `source/` holds the repertoire files and the scripts that check the lines and build the data.

Third-party parts: chessground (GPL-3.0), chess.js (BSD-2), Stockfish 19 via stockfish.js (GPL-3.0), piece sets from lichess.org. See LICENSES.txt.
