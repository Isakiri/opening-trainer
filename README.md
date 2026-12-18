# Opening Trainer

A chess opening trainer for your own repertoire: Learn, Review (FSRS spaced repetition), Practice, Drill, Time trial, Puzzles, Arena games against Stockfish with live move grades, an Explore board and progress stats. Plain static files, no server, works offline once loaded (installable as an app).

- `index.html` is the app. `opening-trainer-offline.html` is a single-file copy that opens by double-clicking, engine included.
- Progress saves in the browser. Move it between devices with Settings → Transfer code.
- `source/` holds the repertoire data and the build and puzzle-generation scripts.

Third-party code: chessground (GPL-3.0), chess.js (BSD-2), Stockfish 19 via stockfish.js (GPL-3.0). See LICENSES.txt.
