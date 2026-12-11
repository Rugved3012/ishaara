import type { Metadata } from "next";
import Link from "next/link";
import HandSkeleton from "@/components/HandSkeleton";
import TrainingCurves from "@/components/TrainingCurves";
import { METRICS, getSign } from "@/lib/signsData";

export const metadata: Metadata = {
  title: "How it works",
  description: "How Ishaara reads ISL hand shapes: hand tracking, features, a small neural network, its accuracy and its limits.",
};

const fmt = (n: number) => n.toLocaleString("en-IN");
const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;

export default function ModelPage() {
  const m = METRICS;
  const cls = m.classes;
  const testTotal = m.confusion.flat().reduce((a, b) => a + b, 0);
  const mistakes = m.confusion
    .flatMap((row, i) => row.map((n, j) => ({ truth: cls[i], said: cls[j], n })).filter((c, j) => j !== i && c.n > 0))
    .sort((a, b) => b.n - a.n);
  const wrong = mistakes.reduce((a, b) => a + b.n, 0);
  const imperfect = cls
    .map((id, i) => ({ id, acc: m.perClassAccuracy[i], n: m.confusion[i].reduce((a, b) => a + b, 0) }))
    .filter((c) => c.acc < 1)
    .sort((a, b) => a.acc - b.acc);
  const worst = mistakes[0];
  const pair = worst ? [getSign(worst.truth), getSign(worst.said)] : [];
  const sample = getSign("A");

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="text-4xl font-extrabold">How Ishaara works</h1>
      <p className="mt-3 max-w-[42rem] text-lg text-slate">
        Everything below runs in your browser, about 30 times a second. Your video is never sent anywhere.
      </p>

      <section className="mt-10" aria-labelledby="steps-h">
        <h2 id="steps-h" className="text-2xl font-bold">From camera to sign</h2>
        <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <ol className="space-y-5">
            {[
              ["Find the hands", "Google's MediaPipe hand tracker finds 21 joints on each hand: fingertips, knuckles and wrist, each with a position and a rough depth."],
              ["Remove where you are", "Joint positions are measured from the wrist and divided by the size of the palm, so it doesn't matter where you sit or how close you are. With both hands, the second hand's position relative to the first is kept. That gives 130 numbers per frame."],
              ["Guess the sign", `A small neural network (130 inputs, two hidden layers of ${m.model.hidden.join(" and ")}, ${cls.length} outputs, ${fmt(m.model.params)} weights) turns those numbers into a probability for every sign.`],
              ["Steady it and coach", "Guesses are averaged over a few frames so they don't flicker. Separately, the bend of each finger is compared with the training images to give tips like “curl your index finger more”."],
            ].map(([t, d], i) => (
              <li key={t} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-haldi font-display text-xl font-bold text-neel" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-xl font-semibold">{t}</h3>
                  <p className="mt-1 max-w-[40rem] text-slate">{d}</p>
                </div>
              </li>
            ))}
          </ol>
          {sample && (
            <figure className="m-0 self-start rounded-[28px] bg-neel p-5">
              <HandSkeleton hands={sample.reference} tone="light" className="aspect-square w-full" title="The 21 tracked joints on each hand, signing A" />
              <figcaption className="mt-3 text-sm text-paper/85">The 21 joints the tracker finds on each hand, here signing A.</figcaption>
            </figure>
          )}
        </div>
      </section>

      <section className="mt-14" aria-labelledby="data-h">
        <h2 id="data-h" className="text-2xl font-bold">The training data</h2>
        <dl className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Images", fmt(m.dataset.images)],
            ["Hands found", `${fmt(m.dataset.imagesWithHands)}`],
            ["Signs", `${cls.length}`],
            ["Test accuracy", pct(m.testAccuracy)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line bg-white p-4">
              <dt className="text-sm text-slate">{k}</dt>
              <dd className="mt-1 text-3xl font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 max-w-[44rem] text-slate">
          Letters A to Z and numbers 1 to 9, from a public ISL image set. The tracker found a hand in{" "}
          {pct(m.dataset.imagesWithHands / m.dataset.images)} of the images. {fmt(m.split.train)} were used for training
          (each also mirrored and slightly rotated, so left-handed signing works) and {fmt(m.split.test)} were kept aside
          for the test.
        </p>
      </section>

      <section className="mt-14" aria-labelledby="curves-h">
        <h2 id="curves-h" className="text-2xl font-bold">Training</h2>
        <p className="mt-2 max-w-[44rem] text-slate">
          The network trained for {m.model.epochs} passes over the data and stopped when validation accuracy stopped
          improving. Most of the learning happens in the first pass.
        </p>
        <div className="mt-6 rounded-[28px] border border-line bg-white p-5 sm:p-7">
          <TrainingCurves loss={m.lossCurve} valAcc={m.valAccuracyCurve} />
        </div>
      </section>

      <section className="mt-14" aria-labelledby="mistakes-h">
        <h2 id="mistakes-h" className="text-2xl font-bold">Every mistake on the test set</h2>
        <p className="mt-2 max-w-[44rem] text-slate">
          {wrong} wrong out of {fmt(testTotal)} test images.{" "}
          {imperfect.length > 0 &&
            `Every sign was read perfectly except ${imperfect.map((c) => `${c.id} (${pct(c.acc)})`).join(", ").replace(/, ([^,]*)$/, " and $1")}.`}
        </p>
        <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <table className="w-full self-start overflow-hidden rounded-2xl border border-line bg-white text-left tabular-nums">
            <thead>
              <tr className="border-b border-line bg-mist">
                <th className="px-4 py-2 font-semibold">The sign was</th>
                <th className="px-4 py-2 font-semibold">The model said</th>
                <th className="px-4 py-2 text-right font-semibold">Times</th>
              </tr>
            </thead>
            <tbody>
              {mistakes.map((c) => (
                <tr key={c.truth + c.said} className="border-b border-mist last:border-0">
                  <td className="px-4 py-2 font-display text-xl font-bold">{c.truth}</td>
                  <td className="px-4 py-2 font-display text-xl font-bold">{c.said}</td>
                  <td className="px-4 py-2 text-right">{c.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pair[0] && pair[1] && (
            <figure className="m-0 rounded-[28px] bg-mist p-5">
              <div className="grid grid-cols-2 gap-4">
                {pair.map((s) => (
                  <div key={s!.id} className="rounded-2xl bg-white p-3 text-center">
                    <HandSkeleton hands={s!.reference} className="aspect-square w-full" title={`Hand shape for ${s!.id}`} />
                    <p className="font-display text-3xl font-bold">{s!.id}</p>
                  </div>
                ))}
              </div>
              <figcaption className="mt-3 text-sm text-slate">
                The most common mix-up: {worst.truth} read as {worst.said}. The shapes are close, and in both signs one
                hand partly hides the other from the camera.
              </figcaption>
            </figure>
          )}
        </div>
      </section>

      <section className="mt-14 rounded-[28px] bg-haldi-soft p-6 sm:p-8" aria-labelledby="limits-h">
        <h2 id="limits-h" className="text-2xl font-bold">What that {pct(m.testAccuracy)} doesn&apos;t tell you</h2>
        <ul className="mt-4 max-w-[46rem] list-disc space-y-3 pl-5 text-neel">
          <li>
            The dataset was recorded by only a few people, and many images are near-identical frames. Test images look a lot
            like training images, so the score shows how well the model learned this dataset, not how well it will read
            you. Expect it to be less sure of your hands, which is why{" "}
            <Link href="/train" className="font-semibold underline underline-offset-2">Train on your hand</Link> exists.
          </li>
          <li>
            It only knows still hand shapes: fingerspelled letters and numbers. ISL words also use movement, facial
            expression and where the hands are in relation to the body. This model sees none of that.
          </li>
          <li>Low light, busy backgrounds, and hands at the edge of the frame make the tracker less reliable.</li>
          <li>
            Ishaara is a practice aid built by learners. Learn from Deaf teachers and the ISL community, and check signs
            with the{" "}
            <a href="https://islrtc.nic.in" className="font-semibold underline underline-offset-2" target="_blank" rel="noreferrer">
              Indian Sign Language Research and Training Centre
            </a>
            .
          </li>
        </ul>
      </section>

      <section className="mt-14" aria-labelledby="credits-h">
        <h2 id="credits-h" className="text-2xl font-bold">Credits and sources</h2>
        <dl className="mt-4 grid max-w-[52rem] gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-white p-4">
            <dt className="font-semibold">Images</dt>
            <dd className="mt-1 text-slate">
              <a href={m.dataset.source} className="text-neel underline underline-offset-2" target="_blank" rel="noreferrer">
                Indian Sign Language dataset on Hugging Face
              </a>
              . The uploader doesn&apos;t state a licence, so we use it only for this non-commercial learning project and
              plan to replace it with signing recorded with consent.
            </dd>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4">
            <dt className="font-semibold">Hand tracking</dt>
            <dd className="mt-1 text-slate">
              <a href="https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker" className="text-neel underline underline-offset-2" target="_blank" rel="noreferrer">
                MediaPipe Hand Landmarker
              </a>{" "}
              by Google, Apache 2.0 licence. The model file runs from this site, not Google&apos;s servers.
            </dd>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4">
            <dt className="font-semibold">Training code</dt>
            <dd className="mt-1 text-slate">
              Python with MediaPipe and scikit-learn, in the <code className="rounded bg-mist px-1">training</code> folder of
              the source code. Trained {new Date(m.trainedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.
            </dd>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4">
            <dt className="font-semibold">Fonts</dt>
            <dd className="mt-1 text-slate">Baloo 2 and Mukta, both with Devanagari, under the SIL Open Font Licence.</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
