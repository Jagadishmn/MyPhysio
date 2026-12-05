// Produces dist/: the complete app as static files, ready for any HTTPS host.
import { cp, mkdir, readFile, rm, writeFile, stat } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
for (const need of ['vendor/tasks-vision/vision_bundle.mjs', 'models/pose_landmarker_full.task']) {
  try { await stat(new URL(need, root)); } catch { throw new Error(`Missing ${need}. Run "npm run setup" first.`); }
}
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
for (const item of ['index.html', 'styles.css', 'manifest.webmanifest', 'src', 'icons', 'vendor', 'models']) {
  await cp(new URL(item, root), new URL(item, dist), { recursive: true });
}
// Stamp the service worker so every deploy refreshes the cached app shell.
const build = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
const sw = await readFile(new URL('sw.js', root), 'utf8');
await writeFile(new URL('sw.js', dist), sw.replace("'dev'", `'${build}'`));
await writeFile(new URL('.nojekyll', dist), '');
console.log(`Built dist/ (build ${build}).`);
