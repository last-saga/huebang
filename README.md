# Huebang

One tap. Colours chain and mix. A colour chain-reaction puzzle: 150 levels in 7 worlds, a daily puzzle and an endless mode per world.

- `www/` – the game as bundled in the iOS / Android app (Capacitor 8)
- `www/music.js`, `www/audio/` – the "Rock band" and "Orchestra" music styles (sampler, arrangements, CC0 recordings)
- `www/trial.js` – the Prism Vault: nine very hard still-board puzzles and the IMPOSSIBLE board (opens after all 300 levels and 600 stars; `#kasa` opens it for a try-out without saving)
- `docs/` – the web version, privacy policy and support page (served by GitHub Pages)
- `ios/` – the Xcode project (CocoaPods), built on Codemagic
- `codemagic.yaml` – `ios-release` builds the IPA and sends it to TestFlight

Keep `www/` and `docs/` in sync when the game changes (`docs/` also holds `privacy.html` and `support.html`).
