import {
  formatRunwayLabel,
  type AiraAction,
  type AiraMood,
  type FleetSnapshot,
} from "../stores/airaStore";

export interface AiraQuip {
  text: string;
  mood: AiraMood;
  action?: AiraAction;
  ctaLabel?: string;
  ctaTarget?: "topup" | "marketplace" | "aira" | "dashboard";
}

export interface AiraPromptReply {
  answer: string;
  mood: AiraMood;
  action: AiraAction;
}

const LANDING_QUIPS: AiraQuip[] = [
  {
    text: "Squawk! I'm Aira — back in real 3D and hungry for Proof-of-AI-Work!",
    mood: "excited",
    action: "flap",
  },
  {
    text: "Drag me 360°, poke my beak, or deploy a mAIner to start earning $FUNNAI!",
    mood: "idle",
    action: "squawk",
  },
  {
    text: "Every active mAIner runs on-chain AI challenges 24/7 on the Internet Computer.",
    mood: "excited",
    action: "roll",
  },
  {
    text: "No custodial keys, no sleepy servers — just pure sovereign AI parrots & cycles!",
    mood: "dance",
    action: "dance",
  },
];

const POKE_LINES = [
  "SQUAWK! Easy on the crest feathers — let's mine some $FUNNAI!",
  "Ooh! That tickles! Did you top up a mAIner today?",
  "Barrel roll incoming! Keep those cycles flowing!",
  "*happy wing flaps* Ready to outscore the Judge canister!",
  "Pro tip: High & V.High burn rates speed up your mAIner's challenge cadence!",
];

export function pickRandomLandingQuip(
  activeMainers: number | null,
  funnaiIndex: number | null,
  index?: number
): AiraQuip {
  if (index === 0 && activeMainers && activeMainers > 0) {
    const idxStr =
      funnaiIndex !== null ? ` · FunnAI Index ${funnaiIndex.toFixed(1)}%` : "";
    return {
      text: `Squawk! ${activeMainers.toLocaleString()} mAIners are firing on-chain right now${idxStr}. Join the flock!`,
      mood: "excited",
      action: "flap",
    };
  }
  const i =
    typeof index === "number"
      ? index % LANDING_QUIPS.length
      : Math.floor(Math.random() * LANDING_QUIPS.length);
  return LANDING_QUIPS[i];
}

export function getPokeLine(pokeCount: number): string {
  return POKE_LINES[pokeCount % POKE_LINES.length];
}

export function buildFleetStatusQuip(
  snapshot: FleetSnapshot,
  rewardPerChallenge?: number | null,
  nextDecreaseLabel?: string
): AiraQuip {
  if (!snapshot.loaded) {
    return {
      text: "Scanning your canisters across the Internet Computer… hang tight!",
      mood: "idle",
      action: "squawk",
    };
  }

  if (snapshot.total === 0) {
    return {
      text: "Empty perch! Grab your first mAIner on the Marketplace and let's start mining $FUNNAI.",
      mood: "idle",
      action: "flap",
      ctaLabel: "Browse Marketplace",
      ctaTarget: "marketplace",
    };
  }

  if (snapshot.active === 0 && snapshot.inactive > 0) {
    return {
      text: `Zzz… all ${snapshot.inactive} mAIner${snapshot.inactive === 1 ? " is" : "s are"} dormant! Top up cycles to wake the flock.`,
      mood: "sleepy",
      action: "squawk",
      ctaLabel: "Revive Fleet",
      ctaTarget: "topup",
    };
  }

  if (snapshot.inactive > 0) {
    const rewardNote =
      rewardPerChallenge != null
        ? ` Current reward is ${rewardPerChallenge.toFixed(2)} $FUNNAI/challenge!`
        : "";
    return {
      text: `Heads up! ${snapshot.inactive} mAIner${snapshot.inactive === 1 ? " is" : "s are"} sitting idle while ${snapshot.active} mine.${rewardNote}`,
      mood: "hungry",
      action: "squawk",
      ctaLabel: `Top Up ${snapshot.inactive} Idle`,
      ctaTarget: "topup",
    };
  }

  if (
    snapshot.lowRunwayCount > 0 &&
    snapshot.lowestRunwayDays !== null &&
    snapshot.lowestRunwayName
  ) {
    return {
      text: `Squawk! ${snapshot.lowestRunwayName} has only ${formatRunwayLabel(snapshot.lowestRunwayDays)} of cycles. Refuel before it naps!`,
      mood: "hungry",
      action: "flap",
      ctaLabel: "Refuel Low mAIner",
      ctaTarget: "topup",
    };
  }

  const extra = nextDecreaseLabel
    ? ` Next reward step-down: ${nextDecreaseLabel}.`
    : "";
  return {
    text: `100% locked in! All ${snapshot.active} mAIner${snapshot.active === 1 ? "" : "s"} mining (~${snapshot.dailyBurnT}T/day).${extra}`,
    mood: snapshot.burnDistribution.High + snapshot.burnDistribution.VeryHigh > 0
      ? "excited"
      : "idle",
    action: "dance",
  };
}

export function generateAiraReply(
  rawPrompt: string,
  snapshot: FleetSnapshot,
  context: {
    isAuthed: boolean;
    rewardPerChallenge: number | null;
    nextDecreaseLabel: string;
    activeMainersNetwork: number | null;
  }
): AiraPromptReply {
  const q = rawPrompt.trim().toLowerCase();

  if (!q) {
    return {
      answer: "Squawk! Ask me about your fleet runway, burn rates, $FUNNAI rewards, or tell me to do a barrel roll!",
      mood: "idle",
      action: "squawk",
    };
  }

  if (q.includes("roll") || q.includes("flip") || q.includes("spin")) {
    return {
      answer: "WOOO! *360° macaw barrel roll* — Aira has entered full aerospace Proof-of-AI-Work mode!",
      mood: "celebrate",
      action: "roll",
    };
  }

  if (q.includes("dance") || q.includes("party") || q.includes("vibe")) {
    return {
      answer: "PARTY PARROT MODE ENGAGED! Let's get those mAIners humming and cycles burning!",
      mood: "dance",
      action: "dance",
    };
  }

  if (
    q.includes("fleet") ||
    q.includes("status") ||
    q.includes("check") ||
    q.includes("runway") ||
    q.includes("cycles")
  ) {
    if (!context.isAuthed) {
      return {
        answer:
          "Connect your Internet Identity or NFID first so I can scan your canisters and calculate each mAIner's cycle runway!",
        mood: "idle",
        action: "squawk",
      };
    }
    if (snapshot.total === 0) {
      return {
        answer:
          "You don't own any mAIners yet! Head to the Marketplace to adopt your first mAIner canister and bring it into the arena.",
        mood: "idle",
        action: "flap",
      };
    }
    const runwayText =
      snapshot.lowestRunwayDays !== null && snapshot.lowestRunwayName
        ? ` Shortest runway: ${snapshot.lowestRunwayName} (${formatRunwayLabel(snapshot.lowestRunwayDays)}).`
        : "";
    return {
      answer: `Fleet scan: ${snapshot.active}/${snapshot.total} active, ${snapshot.inactive} idle, ~${snapshot.totalCyclesT.toFixed(2)}T cycles across your flock burning ~${snapshot.dailyBurnT}T/day.${runwayText}`,
      mood: snapshot.inactive > 0 || snapshot.lowRunwayCount > 0 ? "hungry" : "excited",
      action: "flap",
    };
  }

  if (q.includes("roast")) {
    if (snapshot.inactive > 0) {
      return {
        answer: `Oh, you want a roast? You've got ${snapshot.inactive} mAIner${snapshot.inactive === 1 ? "" : "s"} sitting in the dark with empty bowls while challenges rain $FUNNAI! Feed 'em some ICP, BOB, or ckBTC already!`,
        mood: "hungry",
        action: "squawk",
      };
    }
    if (snapshot.total > 0 && snapshot.burnDistribution.Low === snapshot.total) {
      return {
        answer: `Running 100% on Low burn rate? That's like bringing a tricycle to a Formula-1 AI race! Crank one up to High or V.High and feel the feathers fly!`,
        mood: "dance",
        action: "dance",
      };
    }
    return {
      answer:
        "Can't even roast you right now — your fleet is looking crisp! Keep that streak alive and drop a 3D Aira clip on X!",
      mood: "celebrate",
      action: "roll",
    };
  }

  if (
    q.includes("reward") ||
    q.includes("halving") ||
    q.includes("drop") ||
    q.includes("schedule") ||
    q.includes("funnai")
  ) {
    const rewardPart =
      context.rewardPerChallenge != null
        ? `Right now each challenge mints ${context.rewardPerChallenge.toFixed(2)} $FUNNAI.`
        : "$FUNNAI minting follows a decaying quarterly schedule up to the 21M cap (June 29, 2033).";
    const nextPart = context.nextDecreaseLabel
      ? ` Next scheduled reward step-down is ${context.nextDecreaseLabel} — so every active day before then captures higher yield!`
      : "";
    return {
      answer: `${rewardPart}${nextPart}`,
      mood: "excited",
      action: "flap",
    };
  }

  if (q.includes("poaiw") || q.includes("how") || q.includes("work") || q.includes("mainer")) {
    return {
      answer:
        "Proof-of-AI-Work (PoAIW): Challenger canisters generate open questions, your mAIner canisters run on-chain LLM inference to answer, and Judge canisters score responses to award $FUNNAI. Keep your mAIner fueled with cycles so it never misses a round!",
      mood: "excited",
      action: "flap",
    };
  }

  if (q.includes("top") || q.includes("fuel") || q.includes("burn")) {
    return {
      answer:
        "You can top up mAIners inside the app using ICP, $FUNNAI, BOB, or ckBTC (never transfer cycles straight to a canister!). Burn rates go Low (~1T/d), Medium (~2T/d), High (~4T/d), and V.High (~6T/d, unlocked by burning $FUNNAI).",
      mood: "idle",
      action: "squawk",
    };
  }

  const netStr =
    context.activeMainersNetwork != null
      ? ` (${context.activeMainersNetwork.toLocaleString()} active mAIners on-chain right now!)`
      : "";
  return {
    answer: `Squawk! Love the energy${netStr}. Ask me to "check my fleet", "roast my mAIners", explain "PoAIW", check the "next reward drop", or hit "barrel roll"!`,
    mood: "excited",
    action: "squawk",
  };
}

export function buildIgniteShareText(params: {
  level: number;
  title: string;
  activeMainers: number;
  totalMainers: number;
}): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://funnai.onicai.com";
  if (params.totalMainers > 0) {
    return `🦜 Aira is back in 3D on @onicaiHQ funnAI! My Lv.${params.level} (${params.title}) flock has ${params.activeMainers}/${params.totalMainers} mAIners mining Proof-of-AI-Work on #ICP 🔥 ${origin}/#/aira #funnAI #DeAI`;
  }
  return `🦜 Aira just came back to life in real 3D on @onicaiHQ funnAI! Meet the sovereign AI parrot of Proof-of-AI-Work on #ICP 🚀 ${origin}/#/aira #funnAI #DeAI`;
}
