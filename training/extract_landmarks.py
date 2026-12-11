"""Extract MediaPipe hand landmarks from the ISL alphabet dataset (parquet) into landmarks.npz."""
import io, sys, numpy as np, pyarrow.parquet as pq
from multiprocessing import Pool
from PIL import Image

PARQUET = sys.argv[1]
MODEL = sys.argv[2]
OUT = sys.argv[3]
_det = None

def init():
    global _det
    import mediapipe as mp  # noqa
    from mediapipe.tasks import python as mpt
    from mediapipe.tasks.python import vision
    opts = vision.HandLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=MODEL),
                                        running_mode=vision.RunningMode.IMAGE, num_hands=2,
                                        min_hand_detection_confidence=0.3, min_hand_presence_confidence=0.3)
    _det = vision.HandLandmarker.create_from_options(opts)

def work(args):
    i, b = args
    import mediapipe as mp
    im = Image.open(io.BytesIO(b)).convert('RGB')
    W, H = im.size
    s = int(max(W, H) * 1.6)
    canvas = Image.new('RGB', (s, s), (20, 20, 30))
    canvas.paste(im, ((s - W) // 2, (s - H) // 2))
    canvas = canvas.resize((384, 384))
    r = _det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(canvas)))
    hands = np.zeros((2, 21, 3), np.float32)
    n = min(len(r.hand_landmarks), 2)
    for h in range(n):
        hands[h] = [[p.x, p.y, p.z] for p in r.hand_landmarks[h]]
    return i, n, hands

if __name__ == '__main__':
    t = pq.read_table(PARQUET)
    labels = np.array(t.column('label').to_pylist(), np.int16)
    col = t.column('image')
    N = len(labels)
    nh = np.zeros(N, np.int8)
    lm = np.zeros((N, 2, 21, 3), np.float32)
    def gen():
        for i in range(N):
            yield i, col[i].as_py()['bytes']
    with Pool(int(sys.argv[4]), initializer=init) as pool:
        for k, (i, n, hands) in enumerate(pool.imap_unordered(work, gen(), chunksize=64)):
            nh[i] = n; lm[i] = hands
            if k % 2000 == 0:
                print(k, flush=True)
    np.savez_compressed(OUT, labels=labels, n_hands=nh, landmarks=lm)
    print('done', N, 'detected', int((nh > 0).sum()))
