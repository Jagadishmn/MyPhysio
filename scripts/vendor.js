// Copies the pose library out of node_modules into vendor/, so the app is a
// plain folder of static files that can be hosted anywhere (and installed on a phone).
import { cp, mkdir, rm } from 'node:fs/promises';

const from = new URL('../node_modules/@mediapipe/tasks-vision/', import.meta.url);
const to = new URL('../vendor/tasks-vision/', import.meta.url);
await rm(to, { recursive: true, force: true });
await mkdir(to, { recursive: true });
await cp(new URL('vision_bundle.mjs', from), new URL('vision_bundle.mjs', to));
await cp(new URL('wasm/', from), new URL('wasm/', to), { recursive: true });
console.log('Copied pose library to vendor/tasks-vision.');
