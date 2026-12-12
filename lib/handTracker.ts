"use client";

import type { HandLandmarker } from "@mediapipe/tasks-vision";
import type { Hand } from "./features";

let landmarker: Promise<HandLandmarker> | null = null;

/** MediaPipe hand tracker. Model and WASM are served from /public, so nothing leaves the device. */
export function getLandmarker(): Promise<HandLandmarker> {
  if (!landmarker) {
    landmarker = (async () => {
      const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
      const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      const make = (delegate: "GPU" | "CPU") =>
        HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: "/models/hand_landmarker.task", delegate },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      try {
        return await make("GPU");
      } catch {
        return await make("CPU");
      }
    })();
    landmarker.catch(() => {
      landmarker = null;
    });
  }
  return landmarker;
}

export function toHands(result: { landmarks: { x: number; y: number; z: number }[][] }): Hand[] {
  return result.landmarks.slice(0, 2).map((h) => h.map((p) => [p.x, p.y, p.z] as [number, number, number]));
}

/** Marks a failure to load the hand tracker, so it isn't reported as a camera problem. */
export class TrackerLoadError extends Error {
  name = "TrackerLoadError";
}

export function cameraErrorMessage(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (name === "TrackerLoadError") {
    return "The hand tracker didn't load. Check your connection, then try again.";
  }
  if (!navigator.mediaDevices?.getUserMedia || name === "NotSupportedError") {
    return window.isSecureContext
      ? "This browser can't use the camera. Open Ishaara in Chrome, Edge, Firefox or Safari."
      : "The camera only works on a secure (https) page. Open Ishaara over https, then try again.";
  }
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Camera access is blocked. Allow the camera for this site in your browser settings, then try again.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No camera found. Connect a camera, then try again.";
  }
  if (name === "NotReadableError") {
    return "Another app is using your camera. Close it, then try again.";
  }
  return "The camera couldn't start. Reload the page and try again.";
}
