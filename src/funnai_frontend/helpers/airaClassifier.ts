import type { BurnTier } from "../stores/airaStore";

export type AiraIntent =
  | "check_fleet"
  | "inspect_mainer"
  | "set_burn_rate"
  | "top_up"
  | "diagnose_health"
  | "recent_activity"
  | "daily_briefing"
  | "performance_coach"
  | "onboarding_concierge"
  | "set_guardrail"
  | "roast"
  | "reward_schedule"
  | "poaiw_explain"
  | "marketplace"
  | "emote_roll"
  | "emote_dance"
  | "help"
  | "unknown";

export type TargetScope =
  | "all"
  | "idle"
  | "low_runway"
  | "index"
  | "canister_prefix"
  | "unspecified";

export interface AiraExtractedSlots {
  targetScope: TargetScope;
  mainerIndex: number | null; // 1-based user index (#1 -> 1)
  canisterPrefix: string | null;
  burnTier: BurnTier | null;
  icpAmount: number | null;
  tokenHint: "ICP" | "FUNNAI" | "BOB" | "ckBTC" | null;
  runwayDays: number | null;
  disableGuardrail: boolean;
}

export interface AiraClassificationResult {
  intent: AiraIntent;
  confidence: number; // 0..1
  engine: "classifier" | "wasm_gguf" | "webllm" | "canister_llm";
  slots: AiraExtractedSlots;
}

const ORDINAL_MAP: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
};

const INTENT_EXEMPLARS: Record<Exclude<AiraIntent, "unknown">, string[]> = {
  check_fleet: [
    "check my fleet",
    "how are my mainers doing",
    "fleet status and runway",
    "show my active mainers and cycles",
    "how many cycles do i have left",
    "how much runway is remaining",
    "list my mainers",
    "fleet summary",
  ],
  inspect_mainer: [
    "check mainer number 1",
    "how is my second mainer doing",
    "inspect mainer #3",
    "status of my lowest mainer",
    "details on mainer 2",
    "which mainer has lowest cycles",
    "show cycles for mainer #1",
  ],
  set_burn_rate: [
    "set mainer #1 burn rate to high",
    "switch all mainers to low burn",
    "change daily burn rate to medium",
    "crank burn rate up to very high",
    "turn down burn rate to save cycles",
    "update cycles burn rate",
    "make my mainer burn faster",
    "slow down cycle burn on #2",
  ],
  top_up: [
    "top up my lowest mainer with 2 icp",
    "put 5 icp into mainer #1",
    "refuel all idle mainers",
    "add cycles to my sleeping canisters",
    "top up all mainers 1 icp each",
    "feed my mainers fuel",
    "how do i top up with funnai bob or ckbtc",
    "send 2 icp to recharge my fleet",
  ],
  diagnose_health: [
    "run a health check on my mainers",
    "are any canisters unhealthy or paused",
    "why is my mainer inactive",
    "check canister health issues",
    "diagnose my fleet errors",
    "is anything offline or in maintenance",
  ],
  recent_activity: [
    "show recent protocol activity",
    "did my mainers submit answers recently",
    "did my mainers win anything lately",
    "have i won any challenges or earned funnai recently",
    "latest challenge responses and scores",
    "am i winning challenges right now",
    "check recent submissions",
    "show live poaiw activity",
  ],
  daily_briefing: [
    "give me a daily briefing",
    "what should i do next with my fleet",
    "summarize everything i need to know today",
    "morning status report",
    "recommend next action for my mainers",
    "fleet priorities right now",
  ],
  performance_coach: [
    "why isnt mainer #1 winning challenges",
    "which mainer is performing best today",
    "how did my mainers score and perform",
    "coach me on burn rate and challenge yield",
    "why are my submissions not winning",
    "optimize my fleet performance",
  ],
  onboarding_concierge: [
    "i have 15 icp what should i buy or deploy",
    "compare marketplace floor price vs minting a new mainer",
    "whats my best entry strategy with 20 icp",
    "should i mint a new mainer or buy on marketplace",
    "help me get started investing in funnai",
  ],
  set_guardrail: [
    "alert me when runway drops below 3 days",
    "set runway safety alert to 5 days",
    "warn me if any mainer goes under 2 days",
    "keep 4 days safety runway guardrail",
    "turn off runway alerts",
  ],
  roast: [
    "roast my mainers",
    "roast my fleet",
    "be honest how bad is my setup",
    "tease my idle canisters",
  ],
  reward_schedule: [
    "when is the next reward drop",
    "how much funnai per challenge right now",
    "when is the next halving step down",
    "show reward schedule and minting rate",
    "how much do active mainers earn",
  ],
  poaiw_explain: [
    "how does poaiw work",
    "explain proof of ai work",
    "what do challenger and judge canisters do",
    "explain how mainers earn funnai",
  ],
  marketplace: [
    "open marketplace",
    "are there cheap mainers for sale",
    "check marketplace listings and prices",
    "where can i buy or adopt a mainer",
    "browse mainers to adopt",
  ],
  emote_roll: [
    "do a barrel roll",
    "spin 360 in the air",
    "flip aira",
    "aerobatic roll",
  ],
  emote_dance: [
    "party parrot mode",
    "dance aira",
    "celebrate and vibe",
    "do the parrot dance",
  ],
  help: [
    "what can you control",
    "help show available voice or chat commands",
    "what commands do you understand",
    "how can i talk to control my mainers",
  ],
};

export const VALID_AIRA_INTENTS = Object.keys(INTENT_EXEMPLARS) as Exclude<AiraIntent, "unknown">[];

export function getIntentPrototypes(): { intent: Exclude<AiraIntent, "unknown">; text: string }[] {
  return VALID_AIRA_INTENTS.map((intent) => ({
    intent,
    text: `${intent.replace(/_/g, " ")}: ${INTENT_EXEMPLARS[intent].join("; ")}`,
  }));
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9#$.-]+/g, " ")
    .trim();
}

function tokenizeFeatures(text: string): string[] {
  const norm = normalizeText(text);
  if (!norm) return [];
  const words = norm.split(/\s+/).filter(Boolean);
  const features: string[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    features.push(`w:${w}`);
    if (i < words.length - 1) {
      features.push(`bg:${w}_${words[i + 1]}`);
    }
    const clean = w.replace(/[^a-z0-9]/g, "");
    if (clean.length >= 3) {
      for (let j = 0; j <= clean.length - 3; j++) {
        features.push(`tri:${clean.slice(j, j + 3)}`);
      }
    }
  }
  return features;
}

type SparseVector = Map<string, number>;

interface TrainedExample {
  intent: Exclude<AiraIntent, "unknown">;
  vec: SparseVector;
}

const idfMap = new Map<string, number>();
const trainedVectors: TrainedExample[] = [];

function buildSparseVector(features: string[], applyIdf: boolean): SparseVector {
  const tf = new Map<string, number>();
  for (const f of features) {
    tf.set(f, (tf.get(f) ?? 0) + 1);
  }
  const vec = new Map<string, number>();
  let sqSum = 0;
  for (const [term, count] of tf.entries()) {
    const weight = (1 + Math.log(count)) * (applyIdf ? (idfMap.get(term) ?? 1) : 1);
    vec.set(term, weight);
    sqSum += weight * weight;
  }
  const norm = Math.sqrt(sqSum) || 1;
  for (const [term, val] of vec.entries()) {
    vec.set(term, val / norm);
  }
  return vec;
}

function initClassifierModel(): void {
  if (trainedVectors.length > 0) return;

  const docs: Array<{ intent: Exclude<AiraIntent, "unknown">; features: string[] }> = [];
  const df = new Map<string, number>();

  for (const [intent, phrases] of Object.entries(INTENT_EXEMPLARS) as Array<
    [Exclude<AiraIntent, "unknown">, string[]]
  >) {
    for (const phrase of phrases) {
      const features = tokenizeFeatures(phrase);
      docs.push({ intent, features });
      const unique = new Set(features);
      for (const f of unique) {
        df.set(f, (df.get(f) ?? 0) + 1);
      }
    }
  }

  const totalDocs = docs.length;
  for (const [term, docFreq] of df.entries()) {
    idfMap.set(term, Math.log((totalDocs + 1) / (docFreq + 1)) + 1);
  }

  for (const doc of docs) {
    trainedVectors.push({
      intent: doc.intent,
      vec: buildSparseVector(doc.features, true),
    });
  }
}

initClassifierModel();

function cosineSimilarity(a: SparseVector, b: SparseVector): number {
  let sum = 0;
  for (const [term, weight] of a.entries()) {
    const bVal = b.get(term);
    if (bVal) sum += weight * bVal;
  }
  return sum;
}

export function extractSlots(rawPrompt: string): AiraExtractedSlots {
  const lower = rawPrompt.toLowerCase();

  // Burn tier detection
  let burnTier: BurnTier | null = null;
  if (/\bvery\s*high\b|\bv\.?\s*high\b|\bmax\b/.test(lower)) burnTier = "VeryHigh";
  else if (/\bhigh\b|\bfast\b|\bup\b|\bcrank\b/.test(lower) && /burn|rate|speed|tier/.test(lower)) burnTier = "High";
  else if (/\bhigh\b/.test(lower)) burnTier = "High";
  else if (/\bmed(ium)?\b|\bmid\b/.test(lower)) burnTier = "Medium";
  else if (/\blow\b|\bslow\b|\bsave cycles\b/.test(lower)) burnTier = "Low";

  // Token detection
  let tokenHint: AiraExtractedSlots["tokenHint"] = null;
  if (/\bicp\b/i.test(lower)) tokenHint = "ICP";
  else if (/funnai/i.test(lower)) tokenHint = "FUNNAI";
  else if (/\bbob\b/i.test(lower)) tokenHint = "BOB";
  else if (/ckbtc|btc/i.test(lower)) tokenHint = "ckBTC";

  // ICP amount detection (avoid matching mAIner #2 as amount!)
  let icpAmount: number | null = null;
  const amountWithToken = lower.match(/(\d+(?:\.\d+)?)\s*(?:icp|funnai|bob|ckbtc)\b/);
  if (amountWithToken) {
    const val = Number(amountWithToken[1]);
    if (Number.isFinite(val) && val > 0) icpAmount = val;
  } else if (/top\s*up|refuel|feed|add|send|put/.test(lower)) {
    const stripped = lower.replace(/#\d+|mainer\s*(?:number\s*)?\d+/g, " ");
    const bareAmount = stripped.match(/\bwith\s+(\d+(?:\.\d+)?)\b|\bput\s+(\d+(?:\.\d+)?)\b|\bsend\s+(\d+(?:\.\d+)?)\b/);
    const numStr = bareAmount?.[1] || bareAmount?.[2] || bareAmount?.[3];
    if (numStr) {
      const val = Number(numStr);
      if (Number.isFinite(val) && val > 0) icpAmount = val;
    }
  }

  // Target scope & mAIner reference extraction
  let targetScope: TargetScope = "unspecified";
  let mainerIndex: number | null = null;
  let canisterPrefix: string | null = null;

  const idxMatch = lower.match(/#\s*(\d+)\b|\bmainer\s*(?:number\s*|no\.?\s*|#)?(\d+)\b|\b(\d+)(?:st|nd|rd|th)\s*(?:mainer|canister)?\b/);
  if (idxMatch) {
    const n = Number(idxMatch[1] || idxMatch[2] || idxMatch[3]);
    if (Number.isInteger(n) && n >= 1) {
      targetScope = "index";
      mainerIndex = n;
    }
  } else {
    for (const [word, idx] of Object.entries(ORDINAL_MAP)) {
      if (new RegExp(`\\b${word}\\b`).test(lower) && /mainer|canister|one/.test(lower)) {
        targetScope = "index";
        mainerIndex = idx;
        break;
      }
    }
  }

  if (targetScope === "unspecified") {
    const prinMatch = lower.match(/\b([a-z0-9]{4,5}-[a-z0-9-]{3,})\b/);
    if (prinMatch && !/proof-of-ai|on-chain/.test(prinMatch[1])) {
      targetScope = "canister_prefix";
      canisterPrefix = prinMatch[1];
    } else if (/\b(?:idle|inactive|sleeping|dormant|paused|dead|empty)\b/.test(lower)) {
      targetScope = "idle";
    } else if (/\b(?:lowest|shortest|hungry|dying|weakest)\b/.test(lower)) {
      targetScope = "low_runway";
    } else if (/\b(?:all|every|fleet|everyone|each)\b/.test(lower)) {
      targetScope = "all";
    }
  }

  // Runway threshold & guardrail toggle extraction
  let runwayDays: number | null = null;
  const runwayMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:d|day|days)\b/);
  if (runwayMatch) {
    const val = Number(runwayMatch[1]);
    if (Number.isFinite(val) && val > 0 && val <= 90) runwayDays = val;
  }
  const disableGuardrail =
    /\b(?:turn\s*off|disable|clear|remove)\b/.test(lower) && /\b(?:alert|guardrail|warning|runway)\b/.test(lower);

  return {
    targetScope,
    mainerIndex,
    canisterPrefix,
    burnTier,
    icpAmount,
    tokenHint,
    runwayDays,
    disableGuardrail,
  };
}

export function classifyAiraPrompt(rawPrompt: string): AiraClassificationResult {
  const slots = extractSlots(rawPrompt);
  const features = tokenizeFeatures(rawPrompt);
  if (features.length === 0) {
    return { intent: "unknown", confidence: 0, engine: "classifier", slots };
  }

  const queryVec = buildSparseVector(features, true);
  const lower = rawPrompt.toLowerCase();

  // Score each intent using max exemplar similarity + average top-2 support
  const intentScores = new Map<Exclude<AiraIntent, "unknown">, number[]>();
  for (const ex of trainedVectors) {
    const sim = cosineSimilarity(queryVec, ex.vec);
    const list = intentScores.get(ex.intent) ?? [];
    list.push(sim);
    intentScores.set(ex.intent, list);
  }

  let bestIntent: Exclude<AiraIntent, "unknown"> = "check_fleet";
  let bestScore = 0;

  for (const [intent, sims] of intentScores.entries()) {
    sims.sort((a, b) => b - a);
    let score = sims[0] * 0.78 + (sims[1] ?? sims[0]) * 0.22;

    // Gentle disambiguation boosts for explicit action verbs/slots
    if (intent === "set_burn_rate" && (slots.burnTier || /\bburn\s*rate\b/.test(lower)) && !/\boptimi|\bcoach|\bwhy\b/.test(lower)) {
      score += 0.22;
    }
    if (intent === "top_up" && (/\btop\s*up\b|\brefuel\b|\bfeed\b/.test(lower) || (slots.icpAmount !== null && !/\bshould i buy\b|\bbest entry|\bmint\b|\bcompare\b|\bstrategy\b/.test(lower)))) {
      score += 0.22;
    }
    if (intent === "onboarding_concierge" && /\bbest entry|\bshould i buy|\bwhat should i buy|\bmint\b|\bcompare\b|\bget started|\bi have \d/.test(lower)) {
      score += 0.26;
    }
    if (intent === "performance_coach" && /\bwhy isn|\bperform|\boptimiz|\bcoach|\bscore|\bbest mainer/.test(lower)) {
      score += 0.25;
    }
    if (intent === "set_guardrail" && /\balert\b|\bguardrail\b|\bsafety\b|\bwarn\b/.test(lower)) {
      score += 0.28;
    }
    if (intent === "diagnose_health" && /\bhealth\b|\bdiagnos|\bunhealthy|\bmaintenance/.test(lower)) {
      score += 0.2;
    }
    if (intent === "inspect_mainer" && (slots.targetScope === "index" || slots.targetScope === "canister_prefix") && !slots.burnTier && slots.icpAmount === null && !/\btop\s*up\b|\bwhy isn|\bperform/.test(lower)) {
      score += 0.2;
    }
    if (intent === "roast" && /\broast\b/.test(lower)) score += 0.28;
    if (intent === "emote_roll" && /\broll\b|\bflip\b|\bspin\b/.test(lower)) score += 0.26;
    if (intent === "emote_dance" && /\bdance\b|\bparty\b/.test(lower)) score += 0.26;
    if (intent === "marketplace" && /\bmarket|\bbuy\b|\badopt\b|\bsale\b/.test(lower)) score += 0.22;
    if (intent === "recent_activity" && /\brecent\b|\bsubmis|\bchallenge|\bscore|\bactivity|\bwin(?:ning|ner)?\b|\bwon\b|\blately\b/.test(lower)) score += 0.22;
    if (intent === "daily_briefing" && /\bbrief|\btoday|\bsummar|\bpriorit|\bnext\s+step/.test(lower)) score += 0.2;

    if (score > bestScore) {
      bestScore = score;
      bestIntent = intent;
    }
  }

  const normalizedConfidence = Math.min(0.99, Math.max(0, bestScore));
  if (normalizedConfidence < 0.18) {
    return {
      intent: "unknown",
      confidence: normalizedConfidence,
      engine: "classifier",
      slots,
    };
  }

  return {
    intent: bestIntent,
    confidence: normalizedConfidence,
    engine: "classifier",
    slots,
  };
}
