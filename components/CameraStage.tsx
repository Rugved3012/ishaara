"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PALM, type Hand } from "@/lib/features";
import { FINGER_STYLES } from "@/lib/fingers";
import { cameraErrorMessage, getLandmarker, toHands, TrackerLoadError } from "@/lib/handTracker";

type Status = "idle" | "starting" | "running" | "error";

type Props = {
  onFrame?: (hands: Hand[], aspect: number) => void;
  /** Called when the person presses the start button, so other downloads can begin in parallel. */
  onStart?: () => void;
  children?: ReactNode;
  startLabel?: string;
  className?: string;
};

/** Mirrored webcam view with hand landmarks drawn on top. Video never leaves the browser. */
export default function CameraStage({ onFrame, onStart, children, startLabel = "Turn on camera", className = "" }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const onFrameRef = useRef(onFrame);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // Set while the component is on the page, so a camera that opens after you've left is shut straight away.
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stop();
    };
  }, [stop]);

  const start = useCallback(async () => {
    onStart?.();
    setStatus("starting");
    setError("");
    let camera: Promise<MediaStream> | null = null;
    try {
      camera = navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, audio: false });
      const [stream, landmarker] = await Promise.all([
        camera,
        getLandmarker().catch(() => {
          throw new TrackerLoadError();
        }),
      ]);
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      if (!mountedRef.current) {
        stop();
        return;
      }
      setStatus("running");

      let lastTs = -1;
      const loop = () => {
        rafRef.current = requestAnimationFrame(loop);
        if (video.readyState < 2 || video.videoWidth === 0) return;
        const ts = performance.now();
        if (ts <= lastTs) return;
        lastTs = ts;
        const result = landmarker.detectForVideo(video, ts);
        const hands = toHands(result);
        const aspect = video.videoWidth / video.videoHeight;
        draw(canvasRef.current, video.videoWidth, video.videoHeight, hands);
        onFrameRef.current?.(hands, aspect);
      };
      loop();
    } catch (e) {
      stop();
      // The camera can open even when the hand tracker fails to load: switch it off again.
      camera?.then((s) => s.getTracks().forEach((t) => t.stop()), () => {});
      if (!mountedRef.current) return;
      setStatus("error");
      setError(cameraErrorMessage(e));
    }
  }, [stop, onStart]);

  return (
    <div className={`relative overflow-hidden rounded-[28px] bg-neel ${className}`}>
      <div className="relative aspect-[4/3] w-full">
        <video ref={videoRef} className="mirror absolute inset-0 h-full w-full object-cover" playsInline muted aria-label="Your camera" />
        <canvas ref={canvasRef} className="mirror absolute inset-0 h-full w-full object-cover" aria-hidden="true" />
        {status !== "running" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-paper">
            <CameraGlyph />
            {status === "error" ? (
              <p className="max-w-sm text-paper" role="alert">{error}</p>
            ) : (
              <p className="max-w-sm text-paper/85">Your video stays on this device. Nothing is recorded or uploaded.</p>
            )}
            <button
              onClick={start}
              disabled={status === "starting"}
              className="rounded-full bg-paper px-6 py-2.5 font-display text-lg font-semibold text-neel transition hover:bg-white disabled:opacity-70"
            >
              {status === "starting" ? "Starting camera…" : status === "error" ? "Try again" : startLabel}
            </button>
          </div>
        )}
        {status === "running" && children}
      </div>
    </div>
  );
}

function draw(canvas: HTMLCanvasElement | null, w: number, h: number, hands: Hand[]) {
  if (!canvas) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  const lw = Math.max(3, w / 120);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const path = (hand: Hand, idx: number[], close = false) => {
    ctx.beginPath();
    idx.forEach((i, k) => (k === 0 ? ctx.moveTo(hand[i][0] * w, hand[i][1] * h) : ctx.lineTo(hand[i][0] * w, hand[i][1] * h)));
    if (close) ctx.closePath();
  };
  for (const hand of hands) {
    // Palm: a light veil so the fingers stand out against it.
    path(hand, PALM, true);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = lw * 0.6;
    ctx.stroke();
    // Fingers in the same colours as the drawings, back to front, with a dark edge so they read on any background.
    const order = FINGER_STYLES.map((f) => ({ f, z: f.chain.reduce((s, i) => s + hand[i][2], 0) })).sort((a, b) => b.z - a.z);
    for (const { f } of order) {
      path(hand, f.chain);
      ctx.strokeStyle = "rgba(12,16,48,0.6)";
      ctx.lineWidth = lw * 2.2;
      ctx.stroke();
      ctx.strokeStyle = f.color;
      ctx.lineWidth = lw * 1.4;
      ctx.stroke();
    }
  }
}

function CameraGlyph() {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <rect x="4" y="11" width="28" height="22" rx="6" fill="none" stroke="#f4f5fa" strokeOpacity="0.85" strokeWidth="3" />
      <path d="M32 19 L40 14 V30 L32 25 Z" fill="#f4f5fa" fillOpacity="0.85" />
    </svg>
  );
}
