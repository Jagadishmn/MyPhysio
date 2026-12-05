# Progress log

## 2026-12-05 — v0.1, first build

**Decisions (from Jagadish):** laptop browser first, iPhone later. Areas: shoulder/neck, lower back, general mobility. No physio prescription; Claude picked standard low-risk exercises.

**Built:** static web app, no build step. Webcam → MediaPipe Pose (on-device) → one angle per exercise → rep tracker → voice + on-screen cues → session summary and history. Nine exercises in four routines. See README for the file map.

**Verified**
- `npm test`: 39/39 pass (geometry, clean reps, short range, short hold, each form fault, out-of-frame, tempo), all driven by the simulator.
- In the browser with `?sim=1`: full Shoulder & neck session ran to the summary (46/46 reps), fault cue and amber skeleton shown for bridge with `fault=feet`, skip/end/pain flow, no console errors.
- The real pose model loads and runs inference in the browser (~6.6 s first load).

**Added same day: demo figure.** A looping stick figure in the corner of the camera view shows each exercise at real tempo with a caption that follows the phase (start / move / "Hold… 3" / return). It reuses the test simulator (`src/sim.js`), so demo and tests cannot drift apart. "Hide demo" toggle is remembered. Checked in the browser for forward raise, bridge and bird-dog; tests now 40/40.

**Added same day: debrief + quiet mode.** After each exercise a "How did I do?" button shows and speaks a debrief (`src/feedback.js`): verdict, up to three things to work on (worst first, with how often), and what went well. Attempts that fell short of range or hold are now recorded so the debrief can explain uncounted reps. A "Live corrections" header switch (default on, remembered) silences mid-set form cues while still recording them; rep counts, hold/relax, "other side" and "can't see you" stay. The session summary's form notes now use the same debrief text. Checked in the browser with `fault=elbow` and live corrections off: no warning cues during the set, debrief named the elbow fault on 20 of 20 reps. Tests 45/45.

**Open question for Jagadish:** should Live corrections default to off once he has tried both on camera?

**Added same day: installable on iPhone (as a home-screen web app).** Manifest, icons, Apple meta tags, offline service worker (`sw.js`), screen wake lock during sessions, speech unlocked on the first tap (iOS requirement), safe-area and phone layouts (portrait and landscape), an "Add to Home Screen" tip shown only in iOS Safari. Pose library is now copied to `vendor/` and all paths are relative, so `npm run build` gives a `dist/` folder that runs from any HTTPS host and any sub-folder. Checked in the browser at 375x812 and 844x390 from a sub-folder (`/dist/`): manifest and icons load, service worker activates and caches 15 shell files plus the model and wasm on first use, pose model runs, session runs, no horizontal overflow.

**Not done: hosting.** Nothing is published yet. Waiting on Jagadish to choose a host (GitHub Pages suggested; `gh` is signed in). Not verified on a real iPhone: camera permission inside the installed app, model speed on the phone's chip, speech.

**Not verified**
- Live camera with a real person. The in-app preview browser blocks camera access, so nothing has been tested against a human body yet. Expect threshold tuning in `src/exercises.js`, especially for the floor exercises.

**Next**
1. Jagadish runs each routine on camera; note any exercise that miscounts or nags wrongly, then tune rest/peak thresholds.
2. iPhone: the app is already a responsive web page; it needs HTTPS hosting (camera requires a secure origin off-localhost), a web manifest and icons to install from Safari. Decide PWA vs native only after the laptop version is tuned.
3. If the stick demo proves too ambiguous for floor exercises (bird-dog especially), replace those with short video clips or illustrations.
4. Possible: editable programme (sets/reps), per-exercise range trend over sessions.
