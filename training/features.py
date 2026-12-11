"""Feature extraction shared by training and the web app.

The TypeScript twin of this file is lib/features.ts. Keep the two in sync:
any change here must be made there too, or the model will see different
numbers in the browser than it saw during training.
"""
import numpy as np

FEATURE_SIZE = 130
FINGERS = {
    "thumb": [0, 1, 2, 3, 4],
    "index": [0, 5, 6, 7, 8],
    "middle": [0, 9, 10, 11, 12],
    "ring": [0, 13, 14, 15, 16],
    "pinky": [0, 17, 18, 19, 20],
}
SCALE_POINTS = [5, 9, 13, 17]


def to_units(hand, aspect=1.0):
    """Normalised image coords -> roughly isotropic units (x and z scaled by width/height)."""
    h = np.asarray(hand, dtype=np.float64).copy()
    h[:, 0] *= aspect
    h[:, 2] *= aspect
    return h


def order_hands(hands):
    """Sort hands left-to-right by wrist x in the raw (unmirrored) camera image."""
    return sorted(hands, key=lambda h: h[0, 0])


def hand_scale(h):
    d = np.linalg.norm(h[SCALE_POINTS, :2] - h[0, :2], axis=1)
    return max(float(d.mean()), 1e-6)


def featurize(hands, aspect=1.0):
    """hands: list of 0-2 arrays of shape (21, 3) in normalised image coords."""
    f = np.zeros(FEATURE_SIZE, dtype=np.float32)
    hs = order_hands([to_units(h, aspect) for h in hands][:2])
    if not hs:
        return f
    a = hs[0]
    sa = hand_scale(a)
    f[0:63] = ((a - a[0]) / sa).reshape(-1)
    if len(hs) > 1:
        b = hs[1]
        sb = hand_scale(b)
        f[63:126] = ((b - b[0]) / sb).reshape(-1)
        f[126] = 1.0
        f[127:129] = (b[0, :2] - a[0, :2]) / sa
        f[129] = np.log(sb / sa)
    return f


def finger_curls(hand, aspect=1.0):
    """Total bend (degrees) of each finger, thumb..pinky. 0 = straight."""
    h = to_units(hand, aspect)
    out = []
    for chain in FINGERS.values():
        total = 0.0
        for i in range(1, len(chain) - 1):
            p, j, n = h[chain[i - 1]], h[chain[i]], h[chain[i + 1]]
            v1, v2 = p - j, n - j
            c = np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-9)
            total += 180.0 - np.degrees(np.arccos(np.clip(c, -1.0, 1.0)))
        out.append(total)
    return np.array(out, dtype=np.float32)
