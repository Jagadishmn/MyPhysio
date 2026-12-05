// Downloads the pose-estimation model once so the app runs fully on-device afterwards.
import { mkdir, writeFile, stat } from 'node:fs/promises';

const URL_ = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';
const OUT = new URL('../models/pose_landmarker_full.task', import.meta.url);

try {
  const s = await stat(OUT);
  console.log(`Model already present (${(s.size / 1e6).toFixed(1)} MB).`);
} catch {
  await mkdir(new URL('../models/', import.meta.url), { recursive: true });
  const res = await fetch(URL_);
  if (!res.ok) throw new Error(`Model download failed: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(OUT, buf);
  console.log(`Downloaded pose model (${(buf.length / 1e6).toFixed(1)} MB).`);
}
