import { FINGER_NAMES, fingerCurls, orderHands, type Hand } from "./features";
import type { CurlStats, SignInfo } from "./signs";

export type Tip = { level: "good" | "tip" | "warn"; text: string; severity: number; /** 0 thumb .. 4 pinky, when the tip is about one finger. */ finger?: number };

const fingerText = (i: number) => (i === 0 ? "thumb" : `${FINGER_NAMES[i]} finger`);

function compare(user: number[], stats: NonNullable<CurlStats>) {
  return user.map((u, i) => {
    const diff = u - stats.mean[i];
    const thr = Math.max(28, 1.6 * stats.std[i]);
    return { finger: i, diff, score: Math.abs(diff) / thr };
  });
}

function cost(user: number[], stats: CurlStats) {
  if (!stats) return 0;
  return compare(user, stats).reduce((s, d) => s + Math.min(d.score, 3), 0);
}

/**
 * Finger-level coaching: compares the bend of each finger with the
 * average bend in the training data for this sign.
 */
export function coach(sign: SignInfo, rawHands: Hand[], aspect: number): Tip[] {
  if (rawHands.length === 0) {
    return [{ level: "warn", text: "Show your hand to the camera.", severity: 9 }];
  }
  const tips: Tip[] = [];
  // In overlapping signs (M, N, G…) the tracker often loses the hidden hand, so don't nag.
  if (sign.hands === 2 && rawHands.length === 1 && !sign.overlap) {
    tips.push({ level: "warn", text: "This sign uses both hands. Bring your other hand into view.", severity: 8 });
  }
  if (sign.hands === 1 && rawHands.length === 2) {
    tips.push({ level: "tip", text: "This sign uses one hand. Lower your other hand.", severity: 5 });
  }

  const hands = orderHands(rawHands).slice(0, 2);
  const userCurls = hands.map((h) => fingerCurls(h, aspect));
  const [t0, t1] = sign.curls;

  // Match user hands to reference hands, allowing for left-handed (mirrored) signing.
  let pairs: { user: number; stats: CurlStats }[];
  if (userCurls.length === 2 && t0 && t1) {
    const direct = cost(userCurls[0], t0) + cost(userCurls[1], t1);
    const swapped = cost(userCurls[0], t1) + cost(userCurls[1], t0);
    pairs = direct <= swapped
      ? [{ user: 0, stats: t0 }, { user: 1, stats: t1 }]
      : [{ user: 0, stats: t1 }, { user: 1, stats: t0 }];
  } else if (userCurls.length === 1) {
    const c0 = cost(userCurls[0], t0), c1 = t1 ? cost(userCurls[0], t1) : Infinity;
    pairs = [{ user: 0, stats: c0 <= c1 ? t0 : t1 }];
  } else {
    pairs = [{ user: 0, stats: t0 }];
  }

  for (const { user, stats } of pairs) {
    if (!stats) continue;
    const worst = compare(userCurls[user], stats).sort((a, b) => b.score - a.score)[0];
    if (worst && worst.score > 1) {
      const who = sign.hands === 2 && hands.length === 2 ? (user === 0 ? "Hand on the right: " : "Hand on the left: ") : "";
      const action = worst.diff > 0
        ? `straighten your ${fingerText(worst.finger)}`
        : `${worst.finger === 0 ? "bend" : "curl"} your ${fingerText(worst.finger)} more`;
      const text = who ? `${who}${action}.` : `${action[0].toUpperCase()}${action.slice(1)}.`;
      tips.push({ level: "tip", text, severity: Math.min(worst.score, 4) + 2, finger: worst.finger });
    }
  }

  if (tips.length === 0) tips.push({ level: "good", text: "Hand shape looks right. Hold it steady.", severity: 0 });
  return tips.sort((a, b) => b.severity - a.severity).slice(0, 2);
}
