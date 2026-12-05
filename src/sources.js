// Where poses come from. Both sources expose:
//   aspect()            width / height of the frame
//   read(exerciseId, t) normalised landmarks [{x,y,v}], [] if nobody is seen, or null if no new frame
//   stop()

import { simPose, SIM_ASPECT } from './sim.js';

// Resolved relative to this file, so the app works from any folder on any host.
const ROOT = new URL('../', import.meta.url).href;
const VISION = `${ROOT}vendor/tasks-vision`;
const MODEL = `${ROOT}models/pose_landmarker_full.task`;

export async function loadPoseModel(runningMode = 'VIDEO') {
  const { PoseLandmarker, FilesetResolver } = await import(`${VISION}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode,
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await PoseLandmarker.createFromOptions(fileset, options('GPU'));
  } catch {
    return PoseLandmarker.createFromOptions(fileset, options('CPU'));
  }
}

/** Live webcam, analysed on this device. No frame ever leaves the browser. */
export async function createCameraSource(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot open a camera.');
  const [landmarker, stream] = await Promise.all([
    loadPoseModel(),
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }),
  ]);
  video.srcObject = stream;
  await video.play();
  let lastTime = -1;
  return {
    kind: 'camera',
    aspect: () => (video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9),
    read() {
      if (video.readyState < 2 || video.currentTime === lastTime) return null;
      lastTime = video.currentTime;
      const result = landmarker.detectForVideo(video, performance.now());
      const lm = result.landmarks?.[0];
      return lm ? lm.map((l) => ({ x: l.x, y: l.y, v: l.visibility ?? 0 })) : [];
    },
    stop() {
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      landmarker.close();
    },
  };
}

/** A scripted stick figure (see sim.js). Opened with ?sim=1. */
export function createSimSource({ fault } = {}) {
  return {
    kind: 'sim',
    aspect: () => SIM_ASPECT,
    read(exerciseId, t) {
      if (!exerciseId) return [];
      return simPose(exerciseId, t, { fault }).map((p) => ({ x: p.x / SIM_ASPECT, y: p.y, v: p.v }));
    },
    stop() {},
  };
}
