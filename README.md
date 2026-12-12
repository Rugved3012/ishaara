# Ishaara

Learn and practise Indian Sign Language (ISL) with your webcam.

**Try it:** https://ishaara-amber.vercel.app

Project 07/60 in the Nikita & Rugved series. [All our projects](https://nikita-rugved.vercel.app)

Ishaara starts with the ISL fingerspelling alphabet (A to Z) and numbers 1 to 9. It watches your hands through
the webcam, tells you which finger to fix, and can retrain itself on your own hands, all inside the browser.

## What's in it

| Page | What it does |
| --- | --- |
| Learn | Every letter and number drawn from real hands, with what each finger should do |
| Practise | Sign to the camera and get finger-by-finger tips. Spaced repetition brings back the signs you miss |
| Spell | Fingerspell words letter by letter, get word suggestions, and have them read aloud |
| Train on your hand | Record your own samples and fine-tune the model's last layer in the browser, with live loss and accuracy charts |
| How it works | The pipeline, training curves, every test mistake, and the model's limits |
| Help card | Large-text phrase cards in English and Hindi to show someone, with read-aloud |

## Privacy

Video never leaves the device. Hand tracking (MediaPipe) and the sign classifier both run in the browser, and
the model files are served from this site. Practice history, recorded samples and the personal model are kept
in `localStorage` and can be deleted from the Train page.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. The camera needs `localhost` or HTTPS.

```bash
npm run build && npm start
```

## How the model works

1. **Hand tracking.** MediaPipe Hand Landmarker finds 21 joints per hand (up to two hands).
2. **Features.** Joints are measured from the wrist and scaled by palm size; the second hand's offset and size
   are added. 130 numbers per frame (`lib/features.ts`, mirrored exactly in `training/features.py`).
3. **Classifier.** A small MLP (130 → 256 → 128 → 35) trained with scikit-learn, exported as base64 float32
   and run in plain TypeScript (`lib/model.ts`).
4. **Coaching.** The bend of each finger is compared with the mean and spread in the training data for that sign
   (`lib/feedback.ts`).
5. **Personal fine-tuning.** The last layer is retrained with Adam on your samples plus a few anchor examples of
   every sign, with a pull back towards the original weights so other signs aren't forgotten (`lib/personal.ts`).

Test accuracy on held-out images is 99.9%, but those images come from the same few signers as the training set,
so real-world accuracy is lower. The How it works page explains this in full.

## Retrain the model

```bash
cd training
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 1. Download the dataset's parquet file from Hugging Face (see Data below) and the hand landmarker model:
curl -LO https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task

# 2. Extract hand landmarks (last argument: number of processes)
python extract_landmarks.py train.parquet hand_landmarker.task landmarks.npz 4

# 3. Train and export to the web app
python train.py landmarks.npz ../public/model
```

This writes `isl-mlp.json`, `signs.json`, `anchors.json` and `metrics.json` into `public/model/`.

## Data and credits

- **Images:** [Indian Sign Language dataset](https://huggingface.co/datasets/Hemg/Indian_sign_language_dataset)
  on Hugging Face (42,745 images, 35 classes). The uploader doesn't state a licence, so it is used here only for a
  non-commercial learning project. We plan to replace it with signing recorded with consent.
- **Hand tracking:** [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) by
  Google, Apache 2.0. The WASM runtime is copied into `public/mediapipe/wasm` from `@mediapipe/tasks-vision`.
- **Fonts:** Anek Latin and Mukta (SIL Open Font Licence).

Ishaara is a practice aid built by learners. It doesn't replace learning from Deaf teachers and the ISL
community.
