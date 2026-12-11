"""Train Ishaara's ISL sign classifier on MediaPipe hand landmarks.

Usage:
    python extract_landmarks.py <dataset.parquet> <hand_landmarker.task> landmarks.npz 4
    python train.py landmarks.npz ../public/model

Outputs (read by the web app):
    isl-mlp.json   weights of the classifier (base64 float32)
    signs.json     per-sign reference pose, hand count and finger-curl stats
    anchors.json   a few feature vectors per sign, used when fine-tuning in the browser
    metrics.json   accuracy, confusion matrix and training curves for the "How it works" page
"""
import base64
import json
import sys
import time
from pathlib import Path

import numpy as np
from sklearn.metrics import confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler

from features import FEATURE_SIZE, featurize, finger_curls, order_hands

CLASSES = [str(i) for i in range(1, 10)] + [chr(c) for c in range(ord("A"), ord("Z") + 1)]
FINGER_NAMES = ["thumb", "index", "middle", "ring", "pinky"]
rng = np.random.default_rng(7)


def hands_of(lm, n):
    return [lm[i] for i in range(n)]


def mirror(hands):
    out = []
    for h in hands:
        m = h.copy()
        m[:, 0] = 1.0 - m[:, 0]
        out.append(m)
    return out


def jitter(hands):
    """Random rotation (+-12 deg), small scale change and landmark noise, applied to raw coords."""
    allp = np.concatenate(hands, axis=0)
    c = allp[:, :2].mean(axis=0)
    t = np.radians(rng.uniform(-12, 12))
    s = rng.uniform(0.9, 1.1)
    R = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]) * s
    out = []
    for h in hands:
        m = h.copy()
        m[:, :2] = (m[:, :2] - c) @ R.T + c
        m += rng.normal(0, 0.004, m.shape)
        out.append(m)
    return out


def b64(a):
    return base64.b64encode(np.asarray(a, dtype=np.float32).tobytes()).decode()


def describe(curls_by_slot, two_hands):
    def state(c):
        if c < 55:
            return "straight"
        if c > 110:
            return "folded"
        return "bent"

    parts = []
    for slot, curls in enumerate(curls_by_slot):
        if curls is None:
            continue
        groups = {"straight": [], "bent": [], "folded": []}
        for name, c in zip(FINGER_NAMES, curls):
            groups[state(c)].append(name)
        bits = []
        for k in ("straight", "bent", "folded"):
            if groups[k]:
                names = groups[k]
                if len(names) == 5:
                    txt = "all fingers and thumb"
                elif names == ["index", "middle", "ring", "pinky"]:
                    txt = "all four fingers"
                else:
                    txt = names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]
                bits.append(f"{txt} {k}")
        if bits:
            bits[0] = bits[0][0].upper() + bits[0][1:]
        if two_hands:
            # Reference drawings are shown mirrored, so slot 0 (leftmost in the raw image) appears on the right.
            who = "Hand on the right" if slot == 0 else "Hand on the left"
        else:
            who = "Hand"
        parts.append({"hand": who, "text": "; ".join(bits)})
    return parts


def main():
    src, out_dir = sys.argv[1], Path(sys.argv[2])
    out_dir.mkdir(parents=True, exist_ok=True)
    d = np.load(src)
    labels, nh, lm = d["labels"], d["n_hands"], d["landmarks"]
    total_per_class = np.bincount(labels, minlength=len(CLASSES))
    keep = nh > 0
    print(f"{keep.sum()} / {len(labels)} images have a detected hand")
    idx = np.where(keep)[0]
    y_all = labels[idx]
    det_per_class = np.bincount(y_all, minlength=len(CLASSES))

    tr_idx, te_idx = train_test_split(idx, test_size=0.2, stratify=y_all, random_state=42)

    def build(ids, augment):
        X, Y = [], []
        for i in ids:
            hs = hands_of(lm[i], int(nh[i]))
            variants = [hs]
            if augment:
                variants += [mirror(hs), jitter(hs), jitter(mirror(hs))]
            for v in variants:
                X.append(featurize(v))
                Y.append(labels[i])
        return np.array(X, np.float32), np.array(Y)

    t0 = time.time()
    Xtr, ytr = build(tr_idx, True)
    Xte, yte = build(te_idx, False)
    Xte_m = np.array([featurize(mirror(hands_of(lm[i], int(nh[i])))) for i in te_idx], np.float32)
    print("features", Xtr.shape, Xte.shape, f"{time.time() - t0:.0f}s")

    scaler = StandardScaler().fit(Xtr)
    scaler.scale_[scaler.scale_ < 1e-6] = 1.0
    clf = MLPClassifier(hidden_layer_sizes=(256, 128), activation="relu", alpha=1e-4, batch_size=256,
                        learning_rate_init=1e-3, max_iter=60, early_stopping=True, n_iter_no_change=6,
                        validation_fraction=0.1, random_state=0, verbose=True)
    t0 = time.time()
    clf.fit(scaler.transform(Xtr), ytr)
    print(f"trained in {time.time() - t0:.0f}s, {clf.n_iter_} epochs")

    pred = clf.predict(scaler.transform(Xte))
    acc = float((pred == yte).mean())
    acc_m = float((clf.predict(scaler.transform(Xte_m)) == yte).mean())
    cm = confusion_matrix(yte, pred, labels=list(range(len(CLASSES))))
    per_class = (cm.diagonal() / np.maximum(cm.sum(axis=1), 1)).tolist()
    print(f"test accuracy {acc:.4f}, mirrored test accuracy {acc_m:.4f}")

    # ---- model weights ----
    layers = []
    for w, b in zip(clf.coefs_, clf.intercepts_):
        layers.append({"in": int(w.shape[0]), "out": int(w.shape[1]), "w": b64(w), "b": b64(b)})
    model = {
        "name": "ishaara-isl-mlp",
        "version": 1,
        "classes": CLASSES,
        "featureSize": FEATURE_SIZE,
        "scaler": {"mean": b64(scaler.mean_), "scale": b64(scaler.scale_)},
        "layers": layers,
        "activation": "relu",
    }
    (out_dir / "isl-mlp.json").write_text(json.dumps(model))

    # ---- per-sign reference data ----
    signs, anchors = [], {}
    for c, name in enumerate(CLASSES):
        ids = idx[labels[idx] == c]
        counts = nh[ids]
        two_rate = float((counts == 2).mean())
        # Overlapping hands often hide one hand from the detector, so even a small
        # share of two-hand detections means the sign really uses both hands.
        modal = 2 if two_rate >= 0.05 else 1
        pool = ids[counts == modal]
        if len(pool) == 0:
            pool = ids
        F = np.array([featurize(hands_of(lm[i], int(nh[i]))) for i in pool])
        med = pool[int(np.argmin(np.linalg.norm(F - F.mean(axis=0), axis=1)))]
        med_hands = order_hands(hands_of(lm[med], int(nh[med])))

        curls = {0: [], 1: []}
        for i in pool:
            hs = order_hands(hands_of(lm[i], int(nh[i])))
            for s, h in enumerate(hs[:2]):
                curls[s].append(finger_curls(h))
        stats = []
        for s in (0, 1):
            if len(curls[s]) >= 5:
                arr = np.array(curls[s])
                stats.append({"mean": np.round(arr.mean(0).astype(np.float64), 1).tolist(), "std": np.round(arr.std(0).astype(np.float64), 1).tolist()})
            else:
                stats.append(None)
        med_curls = [finger_curls(h).astype(np.float64).tolist() for h in med_hands]
        desc = describe(med_curls + ([None] if len(med_curls) == 1 else []), modal == 2)
        signs.append({
            "id": name,
            "kind": "number" if name.isdigit() else "letter",
            "hands": modal,
            "twoHandRate": round(two_rate, 3),
            "overlap": bool(0.05 <= two_rate < 0.6),
            "reference": [np.round(h.astype(np.float64), 4).tolist() for h in med_hands],
            "curls": stats,
            "description": desc,
            "samples": int(det_per_class[c]),
        })
        pick = rng.choice(ids, size=min(4, len(ids)), replace=False)
        anchors[name] = [np.round(featurize(hands_of(lm[i], int(nh[i]))).astype(np.float64), 3).tolist() for i in pick]

    (out_dir / "signs.json").write_text(json.dumps({"signs": signs}))
    (out_dir / "anchors.json").write_text(json.dumps(anchors))

    metrics = {
        "dataset": {
            "name": "Indian Sign Language alphabet and numbers (static images)",
            "source": "https://huggingface.co/datasets/Hemg/Indian_sign_language_dataset",
            "images": int(len(labels)),
            "imagesWithHands": int(keep.sum()),
            "perClassImages": total_per_class.tolist(),
            "perClassDetected": det_per_class.tolist(),
        },
        "split": {"train": int(len(tr_idx)), "test": int(len(te_idx)), "trainAugmented": int(len(Xtr))},
        "model": {"type": "MLP", "hidden": [256, 128], "params": int(sum(w.size + b.size for w, b in zip(clf.coefs_, clf.intercepts_))),
                  "epochs": int(clf.n_iter_)},
        "testAccuracy": round(acc, 4),
        "mirroredTestAccuracy": round(acc_m, 4),
        "perClassAccuracy": [round(x, 4) for x in per_class],
        "confusion": cm.tolist(),
        "lossCurve": [round(float(x), 4) for x in clf.loss_curve_],
        "valAccuracyCurve": [round(float(x), 4) for x in (clf.validation_scores_ or [])],
        "classes": CLASSES,
        "trainedAt": time.strftime("%Y-%m-%d"),
    }
    (out_dir / "metrics.json").write_text(json.dumps(metrics))
    for f in ("isl-mlp.json", "signs.json", "anchors.json", "metrics.json"):
        print(f, (out_dir / f).stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
