# MyPhysio

A home exercise coach that watches you through the laptop camera, counts each good repetition, times holds, and calls out form faults by voice. Pose tracking runs in the browser on your machine; no video is uploaded.

It is an exercise coach, not a clinician. It cannot assess or diagnose.

## Run

```bash
npm run setup   # once: installs the pose library into vendor/ and downloads the 9 MB model
npm start       # then open http://localhost:5173 in Chrome or Safari and allow the camera
npm test
```

`http://localhost:5173/?sim=1` runs the whole app against a scripted stick figure instead of the camera (add `&speed=3` to fast-forward, `&fault=elbow` etc. to make it misbehave).

## Install on an iPhone

The app is a web app that installs from Safari; there is no App Store step. iOS only allows the camera on an HTTPS address, so it must be hosted first.

```bash
npm run build   # writes dist/: the whole app as static files (about 38 MB, mostly the pose model)
```

Upload `dist/` to any static HTTPS host (GitHub Pages, Netlify, Cloudflare Pages). Then on the phone: open the address in Safari, tap Share, then Add to Home Screen. After the first session the app also works offline.

On the phone, stand it upright for standing exercises and on its side for floor exercises, and turn the volume up: you will be too far away to read the screen.

## How it works

| File | Role |
| --- | --- |
| `src/exercises.js` | The nine exercises. Each reduces a pose to one angle, with rest/peak thresholds, hold time and form checks. Add or tune exercises here. |
| `src/tracker.js` | Rep state machine: counts full-range reps, enforces holds, raises form faults, notices when you leave the frame. Pure logic. |
| `src/geometry.js` | Joint-angle maths. |
| `src/sources.js` | Camera + MediaPipe Pose Landmarker, or the simulator. |
| `src/feedback.js` | End-of-exercise debrief: verdict, what to work on, what went well. |
| `src/sim.js` | Stick-figure patient used by the tests and `?sim=1`. |
| `sw.js`, `manifest.webmanifest`, `icons/` | What makes it installable and usable offline. |
| `src/app.js` | Session flow, skeleton overlay, voice, summary, history (localStorage). |

## Known limits

- Thresholds in `exercises.js` are sensible starting values, not clinically calibrated, and have not yet been tuned against a real person on camera.
- A single camera sees 2D. Each exercise states the view (front or side-on) it needs; movements towards the camera, spinal curvature and shoulder shrugging are not measured.
- Floor exercises need the camera low and side-on, and pose tracking is less reliable lying down than standing.
