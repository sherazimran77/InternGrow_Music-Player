# Grove — Audio Deck

A self-contained HTML/CSS/JS music player with a real-time canvas
audio visualizer.

## Features
- Play / pause / next / previous, shuffle and repeat (off → all → one)
- Volume control with mute toggle
- Click-and-drag seek bar synced to playback
- Track metadata (title / artist parsed from filename, format, index)
- Custom playlist: add your own audio files via the **Add tracks**
  button or by dragging files onto the queue panel
- Real-time radial frequency visualizer built with the Web Audio API
  (`AnalyserNode` + `<canvas>`), wrapped around a spinning vinyl disc

## Run it
Just open `index.html` in a modern browser (Chrome, Edge, Firefox,
Safari). No build step, no server, no dependencies beyond two Google
Fonts loaded over CDN.

Then click **Add tracks** (or drag files onto the queue panel on the
right) and pick any MP3 / WAV / OGG / M4A / FLAC files from your own
computer — nothing is uploaded anywhere, everything happens locally
in the browser via `URL.createObjectURL`.

## Notes
- Browsers require a user gesture before audio can play — that's why
  the audio graph is created on first click of the play button.
- Metadata is derived from the filename: `Artist - Title.mp3` will
  split into artist and title automatically; anything else falls back
  to the filename as the title.
- Keyboard shortcuts: `Space` = play/pause, `←/→` = previous/next.

## Files
- `index.html` — structure
- `style.css`  — design tokens + layout
- `script.js`  — playback logic, playlist management, visualizer
