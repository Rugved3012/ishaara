"use client";

import Link from "next/link";
import { use, useCallback, useMemo, useRef, useState } from "react";
import { browser } from "react-dom";
import CameraStage from "@/components/CameraStage";
import HandSkeleton from "@/components/HandSkeleton";
import LineChart, { CHART } from "@/components/LineChart";
import { GuessBars } from "@/components/ModelReadout";
import { featurize, type Hand } from "@/lib/features";
import { loadModel, predict, type Layer, type Model } from "@/lib/model";
import {
  addSamples, clearPersonal, fineTune, isPersonalEnabled, MAX_PER_SIGN, readHead, readSamples,
  removeSamplesFor, setPersonalEnabled, type EpochStat, type Sample, type StoredHead,
} from "@/lib/personal";
import { Recognizer, type Guess } from "@/lib/recognizer";
import type { SignInfo } from "@/lib/signs";

const PER_TAKE = 20;
const GAP_MS = 90; // time between samples, so they aren't all the same frame
const EPOCHS = 80;
const MIN_SAMPLES = 10;

type Rec = { phase: "idle" | "countdown" | "recording"; count: number; got: number };

const pct = (v: number) => `${Math.round(v * 100)}%`;

export default function Train({ signs }: { signs: SignInfo[] }) {
  use(browser("Your samples and personal model are stored in this browser."));

  const [selected, setSelected] = useState(signs.find((s) => s.kind === "letter")?.id ?? signs[0].id);
  const [samples, setSamples] = useState<Sample[]>(() => readSamples());
  const [rec, setRec] = useState<Rec>({ phase: "idle", count: 0, got: 0 });
  const [top, setTop] = useState<Guess[]>([]);
  const [model, setModel] = useState<Model | null>(null);
  const [modelState, setModelState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [meta, setMeta] = useState<StoredHead | null>(null);
  const [head, setHead] = useState<Layer | null>(null);
  const [enabled, setEnabled] = useState(() => isPersonalEnabled());
  const [epochs, setEpochs] = useState<EpochStat[]>([]);
  const [training, setTraining] = useState(false);
  const [message, setMessage] = useState("");
  const [noHand, setNoHand] = useState(false);

  const recRef = useRef<Recognizer | null>(null);
  const recState = useRef({ phase: "idle" as Rec["phase"], id: "", buf: [] as Float32Array[], lastSample: 0, lastUi: 0, lastHand: 0 });

  const byId = useMemo(() => new Map(signs.map((s) => [s.id, s])), [signs]);
  const sign = byId.get(selected)!;
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const s of samples) c[s.id] = (c[s.id] ?? 0) + 1;
    return c;
  }, [samples]);
  const mine = useMemo(() => samples.filter((s) => s.id === selected), [samples, selected]);

  const ensureModel = useCallback(async (): Promise<Model | null> => {
    if (model) return model;
    setModelState("loading");
    try {
      const m = await loadModel();
      const h = readHead(m);
      recRef.current = new Recognizer(m, h && isPersonalEnabled() ? h : undefined);
      setModel(m);
      setMeta(h?.meta ?? null);
      setHead(h ?? null);
      setModelState("ready");
      return m;
    } catch {
      setModelState("error");
      return null;
    }
  }, [model]);

  // How many of your recorded samples each model gets right, for the selected sign.
  const score = useMemo(() => {
    if (!model || mine.length === 0) return null;
    const k = model.classes.indexOf(selected);
    const right = (h?: Layer) =>
      mine.filter((s) => {
        const p = predict(model, Float32Array.from(s.f), h);
        let best = 0;
        for (let j = 1; j < p.length; j++) if (p[j] > p[best]) best = j;
        return best === k;
      }).length;
    return { base: right(), personal: head ? right(head) : null, n: mine.length };
  }, [model, mine, selected, head]);

  const onFrame = useCallback((hands: Hand[], aspect: number) => {
    const r = recState.current;
    const now = performance.now();
    if (hands.length) r.lastHand = now;
    if (r.phase === "recording") {
      if (hands.length && now - r.lastSample >= GAP_MS) {
        r.lastSample = now;
        r.buf.push(featurize(hands, aspect));
        setRec((s) => ({ ...s, got: r.buf.length }));
        if (r.buf.length >= PER_TAKE) {
          r.phase = "idle";
          try {
            setSamples(addSamples(r.id, r.buf));
            setMessage(`Saved ${r.buf.length} samples of ${r.id}.`);
          } catch {
            setMessage("Your browser storage is full. Delete some samples, then try again.");
          }
          r.buf = [];
          setRec({ phase: "idle", count: 0, got: 0 });
        }
      }
      setNoHand(now - r.lastHand > 1500);
    }
    const reading = recRef.current?.push(hands, aspect);
    if (reading && now - r.lastUi > 120) {
      r.lastUi = now;
      setTop(reading.top);
    }
  }, []);

  const record = () => {
    if (rec.phase !== "idle") return;
    const r = recState.current;
    r.id = selected;
    r.buf = [];
    r.phase = "countdown";
    setMessage("");
    setNoHand(false);
    let n = 3;
    setRec({ phase: "countdown", count: n, got: 0 });
    const tick = () => {
      n -= 1;
      if (r.phase !== "countdown") return;
      if (n > 0) {
        setRec({ phase: "countdown", count: n, got: 0 });
        setTimeout(tick, 800);
      } else {
        r.phase = "recording";
        r.lastHand = performance.now();
        setRec({ phase: "recording", count: 0, got: 0 });
      }
    };
    setTimeout(tick, 800);
  };

  const cancel = () => {
    recState.current.phase = "idle";
    recState.current.buf = [];
    setRec({ phase: "idle", count: 0, got: 0 });
  };

  const train = async () => {
    const m = await ensureModel();
    if (!m || training) return;
    setTraining(true);
    setEpochs([]);
    setMessage("");
    try {
      const anchors = (await fetch("/model/anchors.json").then((r) => r.json())) as Record<string, number[][]>;
      const log: EpochStat[] = [];
      const res = await fineTune(m, samples, anchors, (e) => {
        log.push(e);
        setEpochs([...log]);
      }, EPOCHS);
      setMeta(res.meta);
      setHead(res.head);
      setEnabled(true);
      setPersonalEnabled(true);
      recRef.current?.setHead(res.head);
      setMessage(`Training finished. Your model is on.`);
    } catch {
      setMessage("Training stopped because something went wrong. Reload the page and try again.");
    } finally {
      setTraining(false);
    }
  };

  const toggle = () => {
    const on = !enabled;
    setEnabled(on);
    setPersonalEnabled(on);
    recRef.current?.setHead(on && head ? head : undefined);
  };

  const download = () => {
    const blob = new Blob([JSON.stringify({ format: "ishaara-samples-v1", featureSize: 130, samples }, null, 0)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ishaara-my-samples.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const deleteAll = () => {
    if (!confirm("Delete all your samples and your personal model from this browser? This can't be undone.")) return;
    clearPersonal();
    setSamples([]);
    setMeta(null);
    setHead(null);
    setEpochs([]);
    recRef.current?.setHead(undefined);
    setMessage("Deleted your samples and personal model.");
  };

  const deleteSign = () => {
    setSamples(removeSamplesFor(selected));
    setMessage(`Deleted your samples of ${selected}.`);
  };

  const total = samples.length;
  const signsRecorded = Object.keys(counts).length;
  const busy = rec.phase !== "idle";
  const lastEpoch = epochs[epochs.length - 1];

  return (
    <div className="mt-8 space-y-10">
      {/* Step 1: record */}
      <section aria-labelledby="rec-h">
        <h2 id="rec-h" className="text-2xl font-bold">Record your signs</h2>
        <p className="mt-2 max-w-[42rem] text-slate">
          Pick a sign, press record and hold the sign while Ishaara takes {PER_TAKE} snapshots of your hand. Move a little
          as you go: closer, further, slightly turned. Start with the signs Practise finds hard to read.
        </p>

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div>
            <CameraStage onFrame={onFrame} onStart={() => void ensureModel()} startLabel="Turn on camera to record">
              {rec.phase === "countdown" && (
                <div className="absolute inset-0 flex items-center justify-center bg-neel/30">
                  <span className="font-display text-[8rem] font-extrabold leading-none text-paper drop-shadow">{rec.count}</span>
                </div>
              )}
              {rec.phase === "recording" && (
                <div className="absolute inset-x-4 top-4 flex items-center gap-3 rounded-full bg-paper/95 px-4 py-2 text-neel">
                  <span className="h-3 w-3 animate-pulse rounded-full bg-sindoor" aria-hidden="true" />
                  <span className="text-sm font-medium">
                    Recording {sign.id}: {rec.got} of {PER_TAKE}
                  </span>
                  <span className="ml-auto h-2 w-28 overflow-hidden rounded-full bg-line">
                    <span className="block h-full rounded-full bg-haldi" style={{ width: `${(rec.got / PER_TAKE) * 100}%` }} />
                  </span>
                </div>
              )}
              {rec.phase === "recording" && noHand && (
                <p className="absolute bottom-4 left-4 rounded-full bg-sindoor px-4 py-1.5 text-sm text-white">Can&apos;t see your hand. Bring it into view.</p>
              )}
            </CameraStage>
            <p className="sr-only" aria-live="assertive">
              {rec.phase === "countdown" ? `${rec.count}` : rec.phase === "recording" ? "Recording" : ""}
            </p>
          </div>

          <div className="flex flex-col gap-5 rounded-[28px] bg-mist p-5 sm:p-6">
            <div className="flex items-center gap-5">
              <div className="shrink-0 rounded-3xl bg-neel p-3">
                <HandSkeleton hands={sign.reference} tone="light" className="h-32 w-32" title={`Hand shape for ${sign.id}`} />
              </div>
              <div>
                <p className="font-display text-[4.5rem] font-extrabold leading-[0.9]">{sign.id}</p>
                <p className="mt-1 text-slate">
                  {counts[selected] ?? 0} of {MAX_PER_SIGN} samples saved
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {busy ? (
                <button onClick={cancel} className="rounded-full border border-neel px-5 py-2.5 font-display text-lg font-semibold text-neel hover:bg-white">
                  Stop recording
                </button>
              ) : (
                <button onClick={record} className="rounded-full bg-neel px-5 py-2.5 font-display text-lg font-semibold text-paper hover:bg-neel-soft">
                  Record {PER_TAKE} samples of {sign.id}
                </button>
              )}
              {(counts[selected] ?? 0) > 0 && !busy && (
                <button onClick={deleteSign} className="rounded-full px-4 py-2.5 font-medium text-slate hover:bg-white hover:text-neel">
                  Delete samples of {sign.id}
                </button>
              )}
            </div>
            <p className="-mt-2 text-sm text-slate">Turn on the camera first. Recording starts after a 3 second countdown.</p>

            {score && (
              <div className="rounded-2xl bg-white p-4">
                <p className="font-display text-lg font-semibold">How the models read your {sign.id}</p>
                <p className="mt-1 text-slate">
                  Standard model: <strong className="text-neel">{score.base} of {score.n}</strong> right.
                  {score.personal != null && (
                    <>
                      {" "}Your model: <strong className="text-neel">{score.personal} of {score.n}</strong> right.
                    </>
                  )}
                </p>
              </div>
            )}

            <div className="border-t border-line pt-5">
              <GuessBars top={top} target={sign.id} label={enabled && head ? "Your model sees" : "The standard model sees"} />
            </div>
          </div>
        </div>

        <fieldset className="mt-6">
          <legend className="font-display text-lg font-semibold">Choose a sign</legend>
          <div className="mt-3 grid grid-cols-6 gap-2 sm:grid-cols-9 lg:grid-cols-[repeat(18,minmax(0,1fr))]">
            {signs.map((s) => {
              const c = counts[s.id] ?? 0;
              const on = s.id === selected;
              return (
                <button
                  key={s.id}
                  onClick={() => !busy && setSelected(s.id)}
                  disabled={busy && !on}
                  aria-pressed={on}
                  aria-label={`${s.id}, ${c} samples`}
                  className={`relative flex flex-col items-center rounded-xl border pb-1.5 pt-1 transition-colors disabled:opacity-40 ${
                    on ? "border-neel bg-neel text-paper" : "border-line bg-white text-neel hover:border-neel"
                  }`}
                >
                  <span className="font-display text-xl font-bold leading-tight">{s.id}</span>
                  <span className={`text-xs tabular-nums ${on ? "text-paper/80" : "text-slate"}`}>{c}</span>
                  {c > 0 && <span className={`absolute inset-x-2 bottom-0.5 h-[3px] rounded-full ${on ? "bg-haldi" : "bg-leaf"}`} style={{ width: `${(c / MAX_PER_SIGN) * 100}%` }} />}
                </button>
              );
            })}
          </div>
        </fieldset>
      </section>

      {/* Step 2: train */}
      <section aria-labelledby="train-h" className="rounded-[28px] border border-line bg-white p-5 sm:p-8">
        <h2 id="train-h" className="text-2xl font-bold">Train your model</h2>
        <p className="mt-2 max-w-[44rem] text-slate">
          Ishaara keeps the part of the model that understands hand shapes and retrains only the last layer, the part
          that decides which sign it is, on your samples. A few reference examples of every sign go in too, so it
          doesn&apos;t forget the signs you didn&apos;t record. Training runs here in your browser.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            onClick={train}
            disabled={training || total < MIN_SAMPLES || busy}
            className="rounded-full bg-haldi px-6 py-2.5 font-display text-lg font-semibold text-neel hover:bg-[#ffc623] disabled:opacity-50"
          >
            {training ? `Training… ${lastEpoch?.epoch ?? 0} of ${EPOCHS}` : meta ? "Train again" : "Train my model"}
          </button>
          <span className="text-slate">
            {total < MIN_SAMPLES
              ? `Record at least ${MIN_SAMPLES} samples first. You have ${total}.`
              : `${total} samples of ${signsRecorded} ${signsRecorded === 1 ? "sign" : "signs"}. ${Math.round(total * 0.2)} are held back to test the result.`}
          </span>
        </div>
        {modelState === "error" && (
          <p className="mt-3 text-sindoor" role="alert">The sign model didn&apos;t load. Check your connection and reload the page.</p>
        )}
        <p className="mt-3 min-h-[1.5rem] text-neel" aria-live="polite">{message}</p>

        {epochs.length > 0 && (
          <div className="mt-4 grid gap-8 md:grid-cols-2">
            <LineChart
              title="Loss (lower is better)"
              series={[{ name: "Loss", values: epochs.map((e) => e.loss), color: CHART.s1 }]}
              yMin={0}
              yMax={Math.max(0.5, Math.ceil(Math.max(...epochs.map((e) => e.loss)) * 2) / 2)}
              yTicks={ticks(0, Math.max(0.5, Math.ceil(Math.max(...epochs.map((e) => e.loss)) * 2) / 2))}
              format={(v) => v.toFixed(2)}
              xCount={EPOCHS}
            />
            <LineChart
              title="Accuracy"
              series={[
                { name: "Training samples", values: epochs.map((e) => e.trainAcc), color: CHART.s1 },
                { name: "Held-back samples", values: epochs.map((e) => e.valAcc), color: CHART.s2 },
              ]}
              yMin={0}
              yMax={1}
              yTicks={[0, 0.25, 0.5, 0.75, 1]}
              format={pct}
              xCount={EPOCHS}
            />
          </div>
        )}

        {meta && !training && (
          <div className="mt-8 grid gap-4 sm:grid-cols-[repeat(2,minmax(0,12rem))_minmax(0,1fr)] sm:items-end">
            <div className="rounded-2xl bg-mist p-4">
              <p className="text-sm text-slate">Before training</p>
              <p className="text-4xl font-semibold">{pct(meta.before)}</p>
            </div>
            <div className="rounded-2xl bg-leaf-soft p-4">
              <p className="text-sm text-slate">After training</p>
              <p className="text-4xl font-semibold text-leaf">{pct(meta.after)}</p>
            </div>
            <p className="text-sm text-slate">
              Share of your held-back samples read correctly. Trained on {meta.samples} samples of {meta.signs.length}{" "}
              {meta.signs.length === 1 ? "sign" : "signs"} on {new Date(meta.trainedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.
            </p>
          </div>
        )}
      </section>

      {/* Step 3: use, export, delete */}
      <section aria-labelledby="use-h" className="grid gap-6 md:grid-cols-2">
        <div className="rounded-[28px] bg-mist p-5 sm:p-6">
          <h2 id="use-h" className="text-xl font-bold">Use your model</h2>
          <div className="mt-3 flex items-center justify-between gap-4">
            <span id="use-label" className="text-slate">Use my model in Practise and Spell</span>
            <button
              role="switch"
              aria-checked={enabled && Boolean(meta)}
              aria-labelledby="use-label"
              disabled={!meta}
              onClick={toggle}
              className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-40 ${enabled && meta ? "bg-leaf" : "bg-line"}`}
            >
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-[left] ${enabled && meta ? "left-7" : "left-1"}`} />
            </button>
          </div>
          {!meta && <p className="mt-2 text-sm text-slate">Train a model first.</p>}
          <p className="mt-4 text-sm text-slate">
            Then try it in <Link href="/practice" className="font-medium text-neel underline underline-offset-2">Practise</Link> or{" "}
            <Link href="/spell" className="font-medium text-neel underline underline-offset-2">Spell</Link>.
          </p>
        </div>
        <div className="rounded-[28px] bg-mist p-5 sm:p-6">
          <h2 className="text-xl font-bold">Your data</h2>
          <p className="mt-2 text-sm text-slate">
            Samples are hand-joint positions, not pictures, and they stay in this browser. Download them to keep a copy,
            or delete them at any time.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={download} disabled={!total} className="rounded-full border border-neel px-5 py-2 font-medium text-neel hover:bg-white disabled:opacity-40">
              Download my samples
            </button>
            <button onClick={deleteAll} disabled={!total && !meta} className="rounded-full px-5 py-2 font-medium text-sindoor hover:bg-sindoor-soft disabled:opacity-40">
              Delete everything
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function ticks(min: number, max: number) {
  const step = max <= 1 ? 0.25 : max <= 2 ? 0.5 : 1;
  const out: number[] = [];
  for (let t = min; t <= max + 1e-9; t += step) out.push(Math.round(t * 100) / 100);
  return out;
}
