# SPIKE report: real music file as background track (branch `spike/backing-track`, throwaway, not for merge)

Question: can a real music file be the background while the game's synthetic tones mark card drops (chart-driven), in sync, and does it sound OK together?

**Short answer.** Sync: yes, measured, sample-exact against the audio clock. "Sounds OK together": NOT VERIFIED. I cannot listen. That is the owner's job with the three tone modes.

## 1. Audio analysis (`node tools/spike/analyze-audio.mjs`, spike-audio/brisk.mp3, 161.07 s, 48 kHz stereo)
- BPM: grid fit 123–126 in 0.01 steps gives **124.99** (fit z-score 6.6; only that one value is within 2% of the best score). The real tempo is almost certainly 125.00, since 124.99 vs 125.00 differ by far less than the measurement noise. The chart uses 124.99.
- First downbeat offset: **0.552 s**. Beat phase is 0.072 s. Beat index 1 of 4 is the strongest by low-band onset (2.89 / 4.04 / 3.89 / 3.67; best/second = 1.04x), and a cruder low-passed-energy check agrees (idx 1 again). **The downbeat (which beat is "1") is low confidence.** The beat grid is solid. Bar alignment may be off by 1–3 beats, which would shift the section boundaries but not the card-drop sync.
- Tempo steadiness / drift: the tempo is steady (generated or quantized track). Offset error of the local grid vs the global grid, per 20 s window:

| window (s) | 0-20 | 20-40 | 40-60 | 60-80 | 80-100 | 100-120 | 120-140 | 140-160 |
|---|---|---|---|---|---|---|---|---|
| error (ms) | -4 | 0 | +2 | +2 | -2 | 0 | 0 | 0 |

  Max |drift| is **4 ms** (resolution 2 ms), with peakiness 2.8–4.3, so each window has a clear optimum.
- Key: **D major, r = 0.711, but runner-up A major r = 0.695** (margin 0.016), third F# minor 0.522. Low confidence. D and A major share 6 of 7 notes (differ only G vs G#). The Krumhansl profile on a mean chroma with no tuning estimate cannot separate them. Treat it as "D/A major family". `#tone=key` uses D major.
- Per-bar RMS (84 bars of 1.920 s from the offset): bar 1 = 0.023 (lead-in), bars 2–4 ≈ 0.07–0.08, then 0.12–0.21 for most of the track, dips at bars 43–48 (~0.14), 76–77 and 83–84 (outro, 0.015 / 0). Full list is printed by the tool. The dynamics are fairly flat, so energy-to-section mapping is coarse.

## 2. Chart (`tools/spike/make-chart.mjs` -> `charts/spike-brisk.js`)
84 bars in 17 sections, built from quantile classes of 3-bar-smoothed RMS: break (<p5) / verse / build / drop (>p62) mapped to the existing full.js templates INTRO / VERSE1 / BUILD1 / DROP1 / BREAK / OUTRO (deal patterns copied, no new mechanic). Runs are merged to >=2 bars and split to <=8. `validateChart` passes. `validateChart` accepts optional `audio {id, offset}` (unit test added). The chart also carries `audio.key` (extra field) for key mode.

## 3. Engine (index.html, spike only)
- `startSong` decodes the data URI once (`fetch(dataURI)` on a `data:` URL, then `decodeAudioData`, promise cached), THEN computes `songStart`. A stale start is cancelled via `startToken` if the player leaves during decode.
- File time `offset` plays exactly at `songStart`: `when = songStart - offset` with file position 0. If that is already in the past (offset 0.552 > the 0.35 s lead, as here), `when = now + 0.02` and the file position = the matching later point. Negative offsets delay the start.
- Backing is a GainNode (`BA.CONFIG.backing.gain` = 0.8) wired straight to `destination`. The synthetic master and compressor are unchanged. `stopAll` and `finish` stop it. Pause comes free from `ctx.suspend()`.
- With a backing track active the synthetic drums, pad and riser are not scheduled (they would fight the real drums); lane voices and combo layers are unchanged. The chart still carries `drums` values (validation).
- Tone modes `#tone=orig|blip|key` (default for the spike chart: blip); the menu button label shows the mode. orig = existing voices. blip = unpitched filtered-noise/click per lane (bass: LP 180 Hz thump, lead: BP 2.6 kHz tick, arp: HP 6.5 kHz tick, vox: BP 1.1 kHz puff). key = same voices with notes from the D-major scale (bass roots / chord tones on degrees I V vi IV per bar).
- Menu button "實驗：背景曲 (spike)" starts chart `spike` as a normal match with no rival, and its results screen is trimmed.
- Missing `spike-audio/brisk.js`: the button is disabled with a hint, and `helpers.mjs` / `real-file.mjs` ignore ONLY the "Failed to load resource" console error whose URL ends `/spike-audio/brisk.js`. Verified by running real-file with the file moved away.

## 4. Sync measurements (`tests/browser/spike-backing.mjs`, ~165 s real time, Chromium headless, `file://`)
- start() call: when = 0.3133 s, file position 0.2220 s, issued at ctx 0.2933 s (before songStart = 0.6433 s). File time at songStart − offset = **0.000 ms** (limit 1 ms).
- **Actual-output tap** (AudioWorklet on the backing gain, 8192 samples, normalized cross-correlation of the real output vs the decoded file within +-250 ms): position error **0 samples (0.00 ms)**, corr = 1.0000, at 6.1 s (before pause), 19.4 s (after a 1.5 s suspend/resume) and 148.0 s after songStart. So there is no accumulated drift, and the pause did not shift the source against the audio clock.
- Step times: 1339 scheduled steps, all unique, max |t − (songStart + n·STEP)| = **1.7e-12 s** (limit 1e-6). Step 0 of bars 1–8: error 0.
- Suspend: ctx.currentTime moved 0 ms over a 1.5 s wall-clock suspend, 0 steps scheduled, source not ended.
- Source end: ended at songStart + (duration − offset) **+4.7 ms** (limit 50 ms).
- 0 page errors. Spike unit test, `npm test` (36), smoke, real-file, judge, nova: all PASS.
- Decode cost (headless Chromium): base64 data-URI to bytes 62 ms, `decodeAudioData` 220 ms for 161 s of 2.6 MB mp3. The decoded buffer is 161 s x 48 kHz x 2 ch x 4 B = about 62 MB RAM.
- Screenshot: /private/tmp/claude-501/-Users-appgongyong/13c8360f-78a9-4ccc-8a99-58c5cb389377/scratchpad/spike-running.png

## 5. NOT verified
- **How it sounds.** I cannot listen. Whether blip / key / orig tones clash with the track, whether the mix levels are balanced (backing 0.8 vs synthetic master 0.8; blip peaks 0.25–0.55), or whether the quantile sections feel musical: unknown.
- Hardware output latency: it is common to the backing and the synthetic tones (same clock), but real devices (Bluetooth) add latency to the whole mix. The game's own audio/visual calibration is not touched.
- Browsers other than Chromium (Safari decode time and `fetch(data:)` behaviour), mobile, and `--disable-audio-output` vs a real device.
- The downbeat choice (low confidence) and the key (D vs A major ambiguous).

## 6. Known limitations
- Sync is only as good as a steady tempo. This track measured steady (+-4 ms), but a live-played or tempo-varying track would drift against a fixed-BPM chart. A real implementation would need a beat map.
- No ducking. Backing is 0.8 constant.
- Combo-layer synthetic voices and `sfx()` tones (perfect / layerUp / harmony etc.) stay tonal in A minor / C (CHORDS), and are NOT affected by the tone mode, so they can still clash with a D-major track. They are only audible with combo or on hits.
- Chart sections follow energy only, with generic templates. There is no phrase awareness, and the first 2 bars use the INTRO template over a lead-in.
- Pre-roll: the first 0.55 s of the file is skipped relative to songStart only in the sense that it plays before step 0, and anything before `now + 0.02` is cut (here 0.22 s).
- `key` mode picks random lead/arp notes from the scale, with no melody awareness.

## 7. Engineering notes for a real implementation
- Embedding as base64 JS works over `file://`: 2.6 MB mp3 gives a 3.46 MB .js (+33%); `fetch('data:...')` + `decodeAudioData` worked in Chromium on `file://`. A workaround for blob/worklet module loading was needed only in the test (blob: module URLs fail on file:// with a null origin, data: URLs work). The game itself does not use workers.
- Decode ~0.3 s for 161 s, so it is fine as a load step (show a "loading" state; the menu start button waits). Memory ~62 MB decoded stereo float; consider mono or 22/32 kHz decode for mobile, or MediaElementSource streaming (but then sample-accurate scheduling is lost).
- Keep the single-clock design: backing start is scheduled on the AudioContext clock, so suspend/resume, tempo of scheduling and the end time stay aligned for free. Do not use `<audio>` elements for the main path.
- Put timing in the chart data (`audio.offset`, ideally later a beat map) and make the tooling (analyze, make-chart) an authoring step; keep audio files out of git (licensing: the track is user-owned AI-generated).
- Page size: several tracks of base64 JS will bloat `index.html` loads. Load only the selected track's .js on demand (dynamic `<script>` insertion works on file://).

## 8. Recommended next step
Owner listens to the three modes (`index.html#tone=blip`, `#tone=key`, `#tone=orig`) and judges clash, level and "does the track feel like it's playing the cards". If blip or key is acceptable, the next spike/step is: (a) a beat-map-aware chart authoring flow (per-section tempo/offset from the analyzer, manual downbeat override in the chart editor), (b) section mapping from the analyzer with human edit, (c) ducking and a user volume slider for backing vs synth. If all three sound bad, the fallback is a stems-based approach (drums/bass only from the file) or composing key-matched synthetic voices.
