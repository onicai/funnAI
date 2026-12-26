import { Actor } from "@dfinity/agent";
import { IDL } from "@dfinity/candid";
import { get } from "svelte/store";
import { push } from "svelte-spa-router";
import { store, HOST, chatModelGlobal } from "../stores/store";
import {
  airaProgress,
  DAILY_BURN_TRILLIONS,
  estimateAgentRunwayDays,
  fleetSnapshot,
  formatRunwayLabel,
  type AiraAction,
  type AiraMood,
  type BurnTier,
  type FleetSnapshot,
} from "../stores/airaStore";
import { generateAiraReply } from "./airaPersonality";
import {
  classifyAiraPrompt,
  getIntentPrototypes,
  type AiraClassificationResult,
  type AiraExtractedSlots,
  type AiraIntent,
} from "./airaClassifier";
import {
  estimateCyclesFromIcp,
  formatLedgerError,
  getOriginalCanisterInfo,
  icpAmountToE8s,
  loadIcpCyclesConversionRate,
  topUpAllMainersWithIcp,
  type BulkTopUpItemResult,
} from "./bulkMainerTopUp";
import { getBonusCyclesTopupInPercent, getIsProtocolActive, getOwnAgentPrice, getSharedAgentPrice } from "./gameState";
import { IcrcService } from "./IcrcService";
import { mainerHealthService } from "./mainerHealthService";
import { fetchTokens } from "./token_helpers";
import { MarketplaceService } from "./marketplaceService";
import { createAnonymousActorHelper } from "./utils/actorUtils";

export type AiraBrainMode = "classifier" | "wasm_gguf" | "webllm" | "canister_llm";
export type AiraGgufTask = "encoder" | "rerank" | "decoder";

export interface ResolvedMainerTarget {
  index: number; // 1-based UI order
  id: string;
  name: string;
  uiStatus: string;
  cycleBalance: number;
  cyclesBurnRateSetting: string;
  runwayDays: number | null;
  rawCanister: any;
  actor: any;
}

export type AiraActionCard =
  | {
      kind: "set_burn_rate";
      targets: ResolvedMainerTarget[];
      burnTier: BurnTier;
      cooldownMessages: string[];
      requiresFunnaiUnlock: boolean;
      status: "idle" | "running" | "success" | "error";
      resultText?: string;
    }
  | {
      kind: "top_up_icp";
      targets: ResolvedMainerTarget[];
      amountPerMainer: string;
      icpToken: FE.Token | null;
      icpBalanceE8s: bigint;
      cyclesEstimatePerMainer: string;
      cyclesPerIcpT: number;
      bonusPercent: number;
      protocolActive: boolean;
      tokenHint?: "ICP" | "FUNNAI" | "BOB" | "ckBTC" | null;
      status: "idle" | "running" | "success" | "error";
      progressItems: BulkTopUpItemResult[];
      resultText?: string;
    }
  | {
      kind: "navigate";
      label: string;
      route: string;
    };

export interface AiraTurnResponse {
  answer: string;
  mood: AiraMood;
  action: AiraAction;
  classification: AiraClassificationResult;
  actionCard?: AiraActionCard;
}

export interface WebLlmLoadState {
  ready: boolean;
  loading: boolean;
  progressText: string;
  error: string;
  webgpuSupported: boolean;
}

const WEBLLM_COMPACT_MODEL = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";
let localWebLlmEngine: any = null;

export function isWebGpuAvailable(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}

export async function ensureAiraWebLlmEngine(
  onProgress?: (text: string) => void
): Promise<any> {
  const existing = get(chatModelGlobal);
  if (existing) return existing;
  if (localWebLlmEngine) return localWebLlmEngine;
  if (!isWebGpuAvailable()) {
    throw new Error("WebGPU is not supported in this browser.");
  }

  onProgress?.("Downloading WebGPU compact model…");
  const webllm = await import("@mlc-ai/web-llm");
  localWebLlmEngine = await webllm.CreateMLCEngine(WEBLLM_COMPACT_MODEL, {
    initProgressCallback: (report: { text?: string; progress?: number }) => {
      if (report?.text) onProgress?.(report.text);
    },
  });
  return localWebLlmEngine;
}

/**
 * Protocol-exact llama_cpp_canister adapter (matching PoAIW's `InputRecord` = `{ args: [Text] }`
 * and `new_chat` + `run_update` multi-step inference loop).
 */
const llamaCppIdlFactory: IDL.InterfaceFactory = ({ IDL: T }) => {
  const InputRecord = T.Record({ args: T.Vec(T.Text) });
  const OutputRecord = T.Record({
    status_code: T.Nat16,
    output: T.Text,
    conversation: T.Text,
    error: T.Text,
    prompt_remaining: T.Text,
    generated_eog: T.Bool,
  });
  const ApiError = T.Variant({
    FailedOperation: T.Null,
    InvalidId: T.Null,
    ZeroAddress: T.Null,
    Unauthorized: T.Null,
    StatusCode: T.Nat16,
    Other: T.Text,
  });
  return T.Service({
    new_chat: T.Func(
      [InputRecord],
      [T.Variant({ Ok: OutputRecord, Err: ApiError })],
      []
    ),
    run_update: T.Func(
      [InputRecord],
      [T.Variant({ Ok: OutputRecord, Err: ApiError })],
      []
    ),
  });
};

export function getAvailableLlmCanisterIds(): string[] {
  const s = get(store);
  const progress = get(airaProgress);
  const ids = new Set<string>();
  if (progress.preferredLlmCanisterId) {
    ids.add(progress.preferredLlmCanisterId);
  }
  for (const info of s.userMainerAgentCanistersInfo || []) {
    if (Array.isArray(info?.llmCanisters)) {
      for (const cid of info.llmCanisters) {
        if (typeof cid === "string" && cid.trim()) ids.add(cid.trim());
      }
    }
  }
  return Array.from(ids);
}

export async function queryLlamaCppCanisterForAira(
  canisterId: string,
  userPrompt: string,
  fleetSummary: string
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  try {
    const s = get(store);
    const existingAgent = s.gameStateCanisterActor
      ? Actor.agentOf(s.gameStateCanisterActor)
      : null;
    const actor = existingAgent
      ? (Actor.createActor(llamaCppIdlFactory, { agent: existingAgent, canisterId }) as any)
      : (createAnonymousActorHelper(canisterId, llamaCppIdlFactory) as any);

    const cacheId = `aira-${Date.now()}`;
    const resetRes = await actor.new_chat({ args: ["--prompt-cache", cacheId] });
    if (resetRes && "Err" in resetRes) {
      return { ok: false, error: JSON.stringify(resetRes.Err) };
    }

    const formattedPrompt =
      `<|im_start|>system\nYou are Aira, the funnAI parrot copilot. Respond ONLY with JSON: {"intent":"check_fleet|inspect_mainer|set_burn_rate|top_up|diagnose_health|recent_activity|daily_briefing|performance_coach|onboarding_concierge|set_guardrail|roast|reward_schedule|poaiw_explain|marketplace|emote_roll|emote_dance|help","reply":"concise reply <150 chars"}. Fleet: ${fleetSummary}<|im_end|>\n` +
      `<|im_start|>user\n${userPrompt}<|im_end|>\n<|im_start|>assistant\n`;

    let pendingPrompt = formattedPrompt;
    let combined = "";
    for (let step = 0; step < 8; step++) {
      const updateRes = await actor.run_update({
        args: [
          "--prompt-cache",
          cacheId,
          "--prompt-cache-all",
          "--simple-io",
          "--no-display-prompt",
          "-n",
          "16",
          "--temp",
          "0.2",
          "-p",
          pendingPrompt,
        ],
      });
      if (updateRes && "Err" in updateRes) {
        return { ok: false, error: JSON.stringify(updateRes.Err) };
      }
      if (!updateRes || !("Ok" in updateRes)) break;
      const rec = updateRes.Ok;
      if (rec.output) combined += String(rec.output);
      if (rec.prompt_remaining === "") pendingPrompt = "";
      if (rec.generated_eog) break;
    }
    return { ok: true, text: combined.trim() };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function getUserMainerTargets(): ResolvedMainerTarget[] {
  const s = get(store);
  const infos = s.userMainerAgentCanistersInfo || [];
  const actors = s.userMainerCanisterActors || [];
  return infos
    .map((info: any, idx: number) => {
      const id = String(info?.address || info?.id || "");
      const cycleBalance = Number(info?.cycleBalance || 0);
      const setting = String(info?.cyclesBurnRateSetting || "Medium");
      return {
        index: idx + 1,
        id,
        name: info?.name || `mAIner #${idx + 1}`,
        uiStatus: String(info?.uiStatus || "inactive"),
        cycleBalance,
        cyclesBurnRateSetting: setting,
        runwayDays: estimateAgentRunwayDays(cycleBalance, setting),
        rawCanister: info,
        actor: actors[idx] ?? null,
      };
    })
    .filter((m: ResolvedMainerTarget) => !!m.id && m.uiStatus !== "unlocked");
}

function resolveTargetMainers(
  slots: AiraExtractedSlots,
  allTargets: ResolvedMainerTarget[]
): ResolvedMainerTarget[] {
  if (allTargets.length === 0) return [];

  if (slots.targetScope === "index" && slots.mainerIndex !== null) {
    const match = allTargets.find((m) => m.index === slots.mainerIndex);
    return match ? [match] : [];
  }

  if (slots.targetScope === "canister_prefix" && slots.canisterPrefix) {
    const pref = slots.canisterPrefix.toLowerCase();
    const match = allTargets.find((m) => m.id.toLowerCase().startsWith(pref));
    return match ? [match] : [];
  }

  if (slots.targetScope === "idle") {
    return allTargets.filter((m) => m.uiStatus === "inactive");
  }

  if (slots.targetScope === "low_runway") {
    const sorted = [...allTargets].sort(
      (a, b) => (a.runwayDays ?? Number.MAX_VALUE) - (b.runwayDays ?? Number.MAX_VALUE)
    );
    return sorted.slice(0, 1);
  }

  if (slots.targetScope === "all") {
    return allTargets;
  }

  // Sensible default when scope omitted: if 1 mAIner -> that mAIner; otherwise prefer lowest runway or all
  if (allTargets.length === 1) return [allTargets[0]];
  return [];
}

function formatMainerLine(m: ResolvedMainerTarget): string {
  const tCycles = (m.cycleBalance / 1_000_000_000_000).toFixed(2);
  const statusTag = m.uiStatus === "active" ? "Active" : m.uiStatus === "setting-up" ? "Setting up" : "Idle";
  const runway = formatRunwayLabel(m.runwayDays);
  return `#${m.index} (${m.id.slice(0, 5)}…) · ${statusTag} · ${tCycles}T cycles · ${m.cyclesBurnRateSetting} (${runway})`;
}

function parseStructuredLlmJson(
  rawText: string,
  heuristic: AiraClassificationResult,
  engine: "wasm_gguf" | "webllm" | "canister_llm"
): { classification: AiraClassificationResult; customReply?: string } | null {
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  try {
    const parsed = JSON.parse(jsonMatch[0]);
    const allowed: AiraIntent[] = [
      "check_fleet",
      "inspect_mainer",
      "set_burn_rate",
      "top_up",
      "diagnose_health",
      "recent_activity",
      "daily_briefing",
      "performance_coach",
      "onboarding_concierge",
      "set_guardrail",
      "roast",
      "reward_schedule",
      "poaiw_explain",
      "marketplace",
      "emote_roll",
      "emote_dance",
      "help",
    ];
    if (!allowed.includes(parsed.intent)) return null;
    return {
      classification: {
        intent: parsed.intent,
        confidence: 0.94,
        engine,
        slots: heuristic.slots,
      },
      customReply:
        typeof parsed.reply === "string" && parsed.reply.trim().length > 0
          ? parsed.reply.trim()
          : undefined,
    };
  } catch {
    return null;
  }
}

async function classifyWithWebLlm(
  prompt: string,
  snapshot: FleetSnapshot,
  targets: ResolvedMainerTarget[]
): Promise<{ classification: AiraClassificationResult; customReply?: string } | null> {
  try {
    const engine = await ensureAiraWebLlmEngine();
    const heuristic = classifyAiraPrompt(prompt);
    const fleetDesc = `total=${snapshot.total}, active=${snapshot.active}, idle=${snapshot.inactive}, lowest=${targets[0]?.id?.slice(0, 5) ?? "none"}`;
    const systemPrompt =
      `You are Aira, the funnAI parrot mascot. Output ONLY valid JSON: ` +
      `{"intent":"check_fleet|inspect_mainer|set_burn_rate|top_up|diagnose_health|recent_activity|daily_briefing|performance_coach|onboarding_concierge|set_guardrail|roast|reward_schedule|poaiw_explain|marketplace|emote_roll|emote_dance|help","reply":"short friendly sentence (<160 chars)"}. Fleet: ${fleetDesc}`;

    const out = await engine.chat.completions.create({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt },
      ],
      temperature: 0.2,
      max_tokens: 110,
    });

    const rawText: string = out?.choices?.[0]?.message?.content?.trim() ?? "";
    return parseStructuredLlmJson(rawText, heuristic, "webllm");
  } catch (err) {
    console.warn("Aira WebLLM fallback to fast classifier:", err);
    return null;
  }
}

async function classifyWithCanisterLlm(
  prompt: string,
  snapshot: FleetSnapshot,
  targets: ResolvedMainerTarget[],
  canisterId: string
): Promise<{ classification: AiraClassificationResult; customReply?: string; warning?: string } | null> {
  if (!canisterId) return null;
  const heuristic = classifyAiraPrompt(prompt);
  const fleetDesc = `total=${snapshot.total}, active=${snapshot.active}, idle=${snapshot.inactive}, lowest=${targets[0]?.id?.slice(0, 5) ?? "none"}`;
  const res = await queryLlamaCppCanisterForAira(canisterId, prompt, fleetDesc);
  if ("error" in res) {
    return {
      classification: heuristic,
      warning: `Canister LLM (${canisterId.slice(0, 5)}…) unavailable (${res.error}) — used fast classifier.`,
    };
  }
  const parsed = parseStructuredLlmJson(res.text, heuristic, "canister_llm");
  if (parsed) return parsed;
  return {
    classification: { ...heuristic, engine: "canister_llm" },
    customReply: res.text.slice(0, 220) || undefined,
  };
}

async function prepareBurnRateCard(
  targets: ResolvedMainerTarget[],
  burnTier: BurnTier
): Promise<AiraActionCard> {
  const cooldownMessages: string[] = [];
  await Promise.all(
    targets.map(async (m) => {
      if (!m.actor) return;
      try {
        if (typeof m.actor.timeToNextAgentSettingsUpdate === "function") {
          const res = await m.actor.timeToNextAgentSettingsUpdate();
          if (res && "Ok" in res && Number(res.Ok) > 0) {
            const hrs = (Number(res.Ok) / 3_600_000_000_000).toFixed(1);
            cooldownMessages.push(`${m.name}: cooldown ~${hrs}h left`);
          }
        } else if (typeof m.actor.canAgentSettingsBeUpdated === "function") {
          const res = await m.actor.canAgentSettingsBeUpdated();
          if (res && "Err" in res) {
            cooldownMessages.push(`${m.name}: 24h cooldown active`);
          }
        }
      } catch {
        // non-fatal preflight
      }
    })
  );

  return {
    kind: "set_burn_rate",
    targets,
    burnTier,
    cooldownMessages,
    requiresFunnaiUnlock: burnTier === "VeryHigh",
    status: "idle",
  };
}

async function prepareTopUpCard(
  targets: ResolvedMainerTarget[],
  slots: AiraExtractedSlots
): Promise<AiraActionCard> {
  const amountPerMainer = slots.icpAmount ? String(slots.icpAmount) : "1";
  const s = get(store);
  let icpToken: FE.Token | null = null;
  let icpBalanceE8s = 0n;
  let bonusPercent = 0;
  let cyclesPerIcpT = 10;
  let cyclesEstimatePerMainer = "~10.00T";
  let protocolActive = true;

  try {
    const [tokenRes, rate, bonus, active] = await Promise.all([
      fetchTokens({}).catch(() => ({ tokens: [] as FE.Token[] })),
      loadIcpCyclesConversionRate().catch(() => null),
      getBonusCyclesTopupInPercent().catch(() => 0),
      getIsProtocolActive().catch(() => true),
    ]);
    icpToken = tokenRes.tokens.find((t) => t.symbol === "ICP") || null;
    bonusPercent = bonus;
    protocolActive = active;
    if (icpToken && s.principal) {
      icpBalanceE8s = (await IcrcService.getIcrc1Balance(icpToken, s.principal)) as bigint;
    }
    const perOne = estimateCyclesFromIcp("1", rate, bonus);
    const perOneT = perOne.net.toNumber() / 1_000_000_000_000;
    if (Number.isFinite(perOneT) && perOneT > 0) {
      cyclesPerIcpT = perOneT;
    }
    const est = estimateCyclesFromIcp(amountPerMainer, rate, bonus);
    const estT = est.net.toNumber() / 1_000_000_000_000;
    cyclesEstimatePerMainer = estT > 0 ? `${estT.toFixed(2)}T` : "~10.00T";
  } catch {
    // non-fatal quote fallback
  }

  return {
    kind: "top_up_icp",
    targets,
    amountPerMainer,
    icpToken,
    icpBalanceE8s,
    cyclesEstimatePerMainer,
    cyclesPerIcpT,
    bonusPercent,
    protocolActive,
    tokenHint: slots.tokenHint,
    status: "idle",
    progressItems: [],
  };
}

let wasmWllama: any = null;
let wasmModelName = "";
let wasmLoadedTask: AiraGgufTask = "encoder";
let wasmProtoEmbeddings: { intent: Exclude<AiraIntent, "unknown">; vec: number[] }[] | null = null;
const FUNNAI_QLOG_KEY = "funnai.aira.qlog.v1";

export interface AiraTrainingEntry {
  ts: string;
  q: string;
  intent: AiraIntent;
  confidence: number;
  engine: string;
  answer: string;
}

export function readAiraQLog(): AiraTrainingEntry[] {
  try {
    return JSON.parse(localStorage.getItem(FUNNAI_QLOG_KEY) || "[]");
  } catch {
    return [];
  }
}

export function clearAiraQLog(): void {
  try {
    localStorage.removeItem(FUNNAI_QLOG_KEY);
  } catch {
    // ignore
  }
}

export function exportAiraQLogJsonl(): string {
  const rows = readAiraQLog().map((r) => JSON.stringify(r)).join("\n");
  return rows ? `${rows}\n` : "";
}

function appendAiraQLog(entry: AiraTrainingEntry): void {
  try {
    const cur = readAiraQLog();
    cur.push(entry);
    localStorage.setItem(FUNNAI_QLOG_KEY, JSON.stringify(cur.slice(-150)));
  } catch {
    // ignore storage quota errors
  }
}

export function getAiraWasmState(): { ready: boolean; modelName: string; task: AiraGgufTask } {
  return {
    ready: !!(wasmWllama && wasmWllama.isModelLoaded?.()),
    modelName: wasmModelName,
    task: wasmLoadedTask,
  };
}

function cosineSim(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

/**
 * Load a custom .gguf model locally inside browser WebAssembly via self-hosted @wllama/wllama.
 */
export async function loadAiraGgufModel(options: {
  file?: File;
  url?: string;
  task: AiraGgufTask;
  onStatus?: (status: string) => void;
  onProgress?: (pct: number) => void;
}): Promise<{ modelName: string; arch: string; nCtx?: number }> {
  const baseUrl = import.meta.env.BASE_URL?.endsWith("/")
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL || ""}/`;
  const runtimePath = `${baseUrl}vendor/wllama-4.1.0/index.min.js`;
  const mod = await import(/* @vite-ignore */ runtimePath);
  const WllamaCtor = mod.Wllama;
  if (!WllamaCtor) throw new Error(`Wllama constructor not found in ${runtimePath}`);

  if (wasmWllama) {
    try {
      await wasmWllama.exit();
    } catch {
      // ignore cleanup error
    }
    wasmWllama = null;
  }
  wasmProtoEmbeddings = null;

  const wasmPath = `${baseUrl}vendor/wllama-4.1.0/wllama.wasm`;
  const wllama = new WllamaCtor(
    {
      default: wasmPath,
      "single-thread/wllama.wasm": wasmPath,
    },
    { suppressNativeLog: true, allowOffline: true }
  );
  wllama.setCompat(null);
  wasmWllama = wllama;
  wasmLoadedTask = options.task;

  const loadParams = {
    n_ctx: options.task === "decoder" ? 1536 : 512,
    embeddings: options.task === "encoder",
    pooling_type: options.task === "encoder" ? "mean" : undefined,
    progressCallback: ({ loaded, total }: { loaded: number; total: number }) => {
      if (options.onProgress && total > 0) {
        options.onProgress(Math.round((loaded / total) * 100));
      }
    },
  };

  if (options.file) {
    wasmModelName = options.file.name;
    options.onStatus?.(`Loading ${wasmModelName} into llama.cpp Wasm…`);
    await wllama.loadModel([options.file], loadParams);
  } else if (options.url) {
    wasmModelName = options.url.split("/").pop() || options.url;
    options.onStatus?.(`Downloading ${wasmModelName} into Wasm…`);
    await wllama.loadModelFromUrl(options.url, { ...loadParams, useCache: true });
  } else {
    throw new Error("Provide a local .gguf file or model URL.");
  }

  const info = wllama.getLoadedContextInfo();
  const arch = info?.metadata?.["general.architecture"] || "llama.cpp";

  if (options.task === "encoder") {
    options.onStatus?.(`Indexing Aira intents with ${wasmModelName}…`);
    const protos = getIntentPrototypes();
    const res = await wllama.createEmbedding({
      input: protos.map((p) => p.text),
      encoding_format: "float",
      embd_normalize: 2,
    });
    wasmProtoEmbeddings = protos.map((p, idx) => ({
      intent: p.intent,
      vec: res.data[idx].embedding,
    }));
  }

  options.onStatus?.(`Ready · ${wasmModelName} (${arch})`);
  return { modelName: wasmModelName, arch, nCtx: info?.n_ctx };
}

async function classifyWithWasmGguf(
  prompt: string,
  snapshot: FleetSnapshot,
  targets: ResolvedMainerTarget[],
  task: AiraGgufTask
): Promise<{ classification: AiraClassificationResult; customReply?: string; warning?: string } | null> {
  const heuristic = classifyAiraPrompt(prompt);
  if (!wasmWllama || !wasmWllama.isModelLoaded?.()) {
    return {
      classification: heuristic,
      warning: "No .gguf loaded yet — answered via fast Classifier fallback.",
    };
  }

  try {
    const activeTask = task || wasmLoadedTask;
    if (activeTask === "encoder") {
      if (!wasmProtoEmbeddings) {
        const protos = getIntentPrototypes();
        const res = await wasmWllama.createEmbedding({
          input: protos.map((p) => p.text),
          encoding_format: "float",
          embd_normalize: 2,
        });
        wasmProtoEmbeddings = protos.map((p, idx) => ({
          intent: p.intent,
          vec: res.data[idx].embedding,
        }));
      }
      const qRes = await wasmWllama.createEmbedding({
        input: prompt,
        encoding_format: "float",
        embd_normalize: 2,
      });
      const qVec = qRes.data[0].embedding;
      let best = wasmProtoEmbeddings[0];
      let bestScore = -1;
      for (const p of wasmProtoEmbeddings) {
        const s = cosineSim(qVec, p.vec);
        if (s > bestScore) {
          bestScore = s;
          best = p;
        }
      }
      return {
        classification: {
          intent: best.intent,
          confidence: Math.max(0.25, Math.min(0.99, bestScore)),
          engine: "wasm_gguf",
          slots: heuristic.slots,
        },
      };
    }

    if (activeTask === "rerank") {
      const protos = getIntentPrototypes();
      try {
        const rr = await wasmWllama.createRerank({
          query: prompt,
          documents: protos.map((p) => p.text),
          top_n: 1,
        });
        const top = rr.results[0];
        return {
          classification: {
            intent: protos[top.index].intent,
            confidence: Math.max(0.25, Math.min(0.99, top.relevance_score)),
            engine: "wasm_gguf",
            slots: heuristic.slots,
          },
        };
      } catch {
        // Fallback to decoder path if GGUF model doesn't expose a rerank head
      }
    }

    const fleetDesc = `total=${snapshot.total}, active=${snapshot.active}, idle=${snapshot.inactive}, lowest=${targets[0]?.id?.slice(0, 5) ?? "none"}`;
    const systemPrompt =
      `You are Aira, the funnAI parrot mascot. Output ONLY JSON: ` +
      `{"intent":"check_fleet|inspect_mainer|set_burn_rate|top_up|diagnose_health|recent_activity|daily_briefing|performance_coach|onboarding_concierge|set_guardrail|roast|reward_schedule|poaiw_explain|marketplace|emote_roll|emote_dance|help","reply":"short friendly sentence (<160 chars)"}. Fleet: ${fleetDesc}`;
    const info = wasmWllama.getLoadedContextInfo?.();
    let rawText = "";
    if (info?.has_chat) {
      const res = await wasmWllama.createChatCompletion({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
        max_tokens: 140,
        temperature: 0.2,
        stream: false,
      });
      rawText = String(res.choices?.[0]?.message?.content || "").trim();
    } else {
      const res = await wasmWllama.createCompletion({
        prompt: `${systemPrompt}\n\nUser: ${prompt}\nAira:`,
        max_tokens: 140,
        temperature: 0.2,
        stop: ["User:", "\n\n"],
        stream: false,
      });
      rawText = String(res.choices?.[0]?.text || "").trim();
    }

    const parsed = parseStructuredLlmJson(rawText, heuristic, "wasm_gguf");
    if (parsed) return parsed;
    return {
      classification: { ...heuristic, engine: "wasm_gguf" },
      customReply: rawText ? rawText.slice(0, 220) : undefined,
    };
  } catch (err) {
    return {
      classification: heuristic,
      warning: `GGUF Wasm fallback (${err instanceof Error ? err.message : String(err)})`,
    };
  }
}

export async function planAiraTurn(
  rawPrompt: string,
  context: {
    brainMode: AiraBrainMode;
    ggufTask?: AiraGgufTask;
    llmCanisterId?: string;
    isAuthed: boolean;
    rewardPerChallenge: number | null;
    nextDecreaseLabel: string;
    activeMainersNetwork: number | null;
  }
): Promise<AiraTurnResponse> {
  const snapshot = get(fleetSnapshot);
  const allTargets = getUserMainerTargets();

  let classification = classifyAiraPrompt(rawPrompt);
  let llmCustomReply: string | undefined;
  let llmWarning: string | undefined;

  if (context.brainMode === "wasm_gguf") {
    const wasmOut = await classifyWithWasmGguf(
      rawPrompt,
      snapshot,
      allTargets,
      context.ggufTask || "encoder"
    );
    if (wasmOut) {
      classification = wasmOut.classification;
      llmCustomReply = wasmOut.customReply;
      llmWarning = wasmOut.warning;
    }
  } else if (context.brainMode === "webllm") {
    const llmOut = await classifyWithWebLlm(rawPrompt, snapshot, allTargets);
    if (llmOut) {
      classification = llmOut.classification;
      llmCustomReply = llmOut.customReply;
    }
  } else if (context.brainMode === "canister_llm") {
    const cid = context.llmCanisterId || getAvailableLlmCanisterIds()[0] || "";
    const canisterOut = await classifyWithCanisterLlm(rawPrompt, snapshot, allTargets, cid);
    if (canisterOut) {
      classification = canisterOut.classification;
      llmCustomReply = canisterOut.customReply;
      llmWarning = canisterOut.warning;
    }
  }

  const resp = await planAiraTurnCore(
    rawPrompt,
    classification,
    llmCustomReply,
    snapshot,
    allTargets,
    context
  );
  const finalResp = llmWarning ? { ...resp, answer: `${resp.answer}\n(${llmWarning})` } : resp;
  appendAiraQLog({
    ts: new Date().toISOString(),
    q: rawPrompt.trim(),
    intent: finalResp.classification.intent,
    confidence: Number((finalResp.classification.confidence || 0).toFixed(4)),
    engine: finalResp.classification.engine,
    answer: finalResp.answer,
  });
  return finalResp;
}

async function planAiraTurnCore(
  rawPrompt: string,
  classification: AiraClassificationResult,
  llmCustomReply: string | undefined,
  snapshot: FleetSnapshot,
  allTargets: ResolvedMainerTarget[],
  context: {
    isAuthed: boolean;
    rewardPerChallenge: number | null;
    nextDecreaseLabel: string;
    activeMainersNetwork: number | null;
  }
): Promise<AiraTurnResponse> {
  const { intent, slots } = classification;
  const resolvedTargets = resolveTargetMainers(slots, allTargets);

  // Help / capabilities discovery
  if (intent === "help") {
    return {
      answer:
        'Try natural commands: "Check my fleet", "Why isn\'t #1 winning?", "I have 15 ICP, what should I buy?", "Alert below 3d runway", "Set #1 burn High", "Top up lowest 2 ICP", "Run health check", or "Daily briefing"!',
      mood: "excited",
      action: "flap",
      classification,
    };
  }

  // Emotes
  if (intent === "emote_roll") {
    return {
      answer:
        llmCustomReply ||
        "WOOO! *360° macaw barrel roll* — Aira has entered full aerospace Proof-of-AI-Work mode!",
      mood: "celebrate",
      action: "roll",
      classification,
    };
  }

  if (intent === "emote_dance") {
    return {
      answer:
        llmCustomReply ||
        "PARTY PARROT MODE ENGAGED! Let's get those mAIners humming and cycles burning!",
      mood: "dance",
      action: "dance",
      classification,
    };
  }

  // Auth guard for fleet-mutating or personal fleet inspection commands
  const needsFleetAuth =
    intent === "check_fleet" ||
    intent === "inspect_mainer" ||
    intent === "set_burn_rate" ||
    intent === "top_up" ||
    intent === "diagnose_health" ||
    intent === "daily_briefing" ||
    intent === "performance_coach";

  if (needsFleetAuth && !context.isAuthed) {
    return {
      answer:
        "Connect your Internet Identity or NFID first so I can read and control your personal mAIner canisters!",
      mood: "idle",
      action: "squawk",
      classification,
    };
  }

  // Inspect single or filtered mAIner
  if (intent === "inspect_mainer") {
    if (allTargets.length === 0) {
      return {
        answer: "You don't own any active/configured mAIners yet — check the Marketplace to adopt one!",
        mood: "idle",
        action: "flap",
        classification,
        actionCard: { kind: "navigate", label: "Browse Marketplace", route: "/marketplace" },
      };
    }
    const chosen = resolvedTargets.length > 0 ? resolvedTargets : allTargets.slice(0, 1);
    const lines: string[] = [];
    for (const m of chosen.slice(0, 3)) {
      let extra = "";
      if (m.actor?.getRecentSubmittedResponsesAdmin) {
        try {
          const res = await m.actor.getRecentSubmittedResponsesAdmin();
          if (res && "Ok" in res && Array.isArray(res.Ok)) {
            extra = ` · ${res.Ok.length} recent challenge submission${res.Ok.length === 1 ? "" : "s"}`;
          }
        } catch {
          // ignore
        }
      }
      lines.push(`${formatMainerLine(m)}${extra}`);
    }
    return {
      answer: lines.join("\n"),
      mood: chosen.some((m) => m.uiStatus === "inactive" || (m.runwayDays ?? 99) < 3)
        ? "hungry"
        : "excited",
      action: "flap",
      classification,
    };
  }

  // Check fleet overview
  if (intent === "check_fleet") {
    if (allTargets.length === 0) {
      return {
        answer:
          "Your perch is empty! Adopt your first mAIner on the Marketplace and I'll track its runway and PoAIW wins here.",
        mood: "idle",
        action: "flap",
        classification,
        actionCard: { kind: "navigate", label: "Browse Marketplace", route: "/marketplace" },
      };
    }
    const topList = allTargets.slice(0, 4).map(formatMainerLine).join("\n");
    const more = allTargets.length > 4 ? `\n…plus ${allTargets.length - 4} more mAIner(s).` : "";
    return {
      answer: `Fleet scan (${snapshot.active}/${snapshot.total} active · ${snapshot.totalCyclesT.toFixed(2)}T total · ~${snapshot.dailyBurnT}T/day):\n${topList}${more}`,
      mood: snapshot.inactive > 0 || snapshot.lowRunwayCount > 0 ? "hungry" : "excited",
      action: "flap",
      classification,
    };
  }

  // Live canister health diagnostics
  if (intent === "diagnose_health") {
    if (allTargets.length === 0) {
      return {
        answer: "No mAIner canisters found under this account to run a health diagnostic on yet.",
        mood: "idle",
        action: "squawk",
        classification,
      };
    }
    const checks = await Promise.all(
      allTargets.map(async (m) => {
        if (!m.actor) return `#${m.index} (${m.id.slice(0, 5)}…): Actor unavailable`;
        const h = await mainerHealthService.checkMainerHealth(m.id, m.actor);
        return h.isHealthy
          ? `#${m.index} (${m.id.slice(0, 5)}…): Healthy (${formatRunwayLabel(m.runwayDays)})`
          : `#${m.index} (${m.id.slice(0, 5)}…): ${h.maintenanceMessage || "Issue detected"}`;
      })
    );
    const anyIssue = checks.some((c) => !c.includes("Healthy"));
    return {
      answer: `${anyIssue ? "Health issues spotted:" : "All canisters healthy!"}\n${checks.join("\n")}`,
      mood: anyIssue ? "hungry" : "celebrate",
      action: anyIssue ? "squawk" : "flap",
      classification,
    };
  }

  // Change burn rate -> stage confirmation card inside chat
  if (intent === "set_burn_rate") {
    if (allTargets.length === 0) {
      return {
        answer: "Adopt a mAIner first before adjusting daily burn rates!",
        mood: "idle",
        action: "squawk",
        classification,
      };
    }
    const targets =
      resolvedTargets.length > 0
        ? resolvedTargets
        : allTargets.length === 1
          ? allTargets
          : [];
    if (targets.length === 0) {
      return {
        answer: `Which mAIner should I update? Say e.g. "Set mAIner #1 burn rate to High" or "Set all mAIners to Low". (You have ${allTargets.length} mAIners: #1–#${allTargets.length}.)`,
        mood: "idle",
        action: "squawk",
        classification,
      };
    }
    const tier: BurnTier = slots.burnTier ?? "Medium";
    const card = await prepareBurnRateCard(targets, tier);
    const tierBurn = DAILY_BURN_TRILLIONS[tier];
    return {
      answer:
        tier === "VeryHigh"
          ? `VeryHigh (~6T/day) requires burning $FUNNAI in the mAIner panel. Confirm below to jump straight to your mAIners or switch to High (~4T/d) instead!`
          : `Ready to set ${targets.map((t) => `#${t.index}`).join(", ")} to ${tier} (~${tierBurn}T/day). Review and confirm below:`,
      mood: "excited",
      action: "flap",
      classification,
      actionCard: card,
    };
  }

  // Top up -> stage interactive quoted ICP confirmation card inside chat
  if (intent === "top_up") {
    if (slots.tokenHint && slots.tokenHint !== "ICP") {
      return {
        answer: `${slots.tokenHint} top-ups use the full swap/transfer flow on the mAIners page — tap below to open your mAIners (or ask me to quote an ICP top-up right here)!`,
        mood: "excited",
        action: "flap",
        classification,
        actionCard: { kind: "navigate", label: "Open Top-Up Controls", route: "/" },
      };
    }
    if (allTargets.length === 0) {
      return {
        answer: "You don't have a mAIner canister to fuel yet — grab one on the Marketplace!",
        mood: "idle",
        action: "flap",
        classification,
        actionCard: { kind: "navigate", label: "Browse Marketplace", route: "/marketplace" },
      };
    }
    const fallbackTargets =
      resolvedTargets.length > 0
        ? resolvedTargets
        : snapshot.inactive > 0
          ? allTargets.filter((m) => m.uiStatus === "inactive")
          : [
              [...allTargets].sort(
                (a, b) => (a.runwayDays ?? 999) - (b.runwayDays ?? 999)
              )[0],
            ];
    const card = await prepareTopUpCard(fallbackTargets, slots);
    return {
      answer: `Prepared a live ICP top-up quote for ${fallbackTargets.map((m) => `#${m.index}`).join(", ")}. Adjust the amount or confirm directly below:`,
      mood: "hungry",
      action: "flap",
      classification,
      actionCard: card,
    };
  }

  // Recent submissions & live protocol activity
  if (intent === "recent_activity") {
    const s = get(store);
    try {
      const actRes = await s.gameStateCanisterActor?.getRecentProtocolActivity?.();
      if (actRes && "Ok" in actRes) {
        const challenges = actRes.Ok?.challenges?.length ?? 0;
        const winners = actRes.Ok?.winners?.length ?? 0;
        return {
          answer: `Live PoAIW pulse: ${challenges} recent protocol challenge${challenges === 1 ? "" : "s"} and ${winners} recent challenge winner declaration${winners === 1 ? "" : "s"} on-chain!`,
          mood: "excited",
          action: "flap",
          classification,
        };
      }
    } catch {
      // fall through
    }
    return {
      answer: "Head to the Live Feed on your Dashboard to inspect recent PoAIW challenge questions, Judge scores, and $FUNNAI payouts!",
      mood: "excited",
      action: "flap",
      classification,
      actionCard: { kind: "navigate", label: "Open Dashboard Feed", route: "/dashboard" },
    };
  }

  // Marketplace check
  if (intent === "marketplace") {
    try {
      const res = await MarketplaceService.getAllListings();
      const listings = res.success && Array.isArray(res.listings) ? res.listings : [];
      if (listings.length > 0) {
        const sorted = [...listings].sort(
          (a, b) => Number(a.priceE8S ?? 0) - Number(b.priceE8S ?? 0)
        );
        const floorIcp = (Number(sorted[0].priceE8S ?? 0) / 100_000_000).toFixed(2);
        return {
          answer: `Marketplace snapshot: ${listings.length} active mAIner listing${listings.length === 1 ? "" : "s"} live right now, starting at ${floorIcp} ICP!`,
          mood: "excited",
          action: "flap",
          classification,
          actionCard: { kind: "navigate", label: "Open Marketplace", route: "/marketplace" },
        };
      }
    } catch {
      // fallback link
    }
    return {
      answer: "Explore live mAIner canisters listed by community owners on the Marketplace:",
      mood: "excited",
      action: "flap",
      classification,
      actionCard: { kind: "navigate", label: "Open Marketplace", route: "/marketplace" },
    };
  }

  // Performance Coach ("Why isn't #2 winning?" / optimize burn rate)
  if (intent === "performance_coach") {
    if (allTargets.length === 0) {
      return {
        answer: "Adopt a mAIner first so I can analyze submission counts, burn rates, and cycle efficiency!",
        mood: "idle",
        action: "flap",
        classification,
        actionCard: { kind: "navigate", label: "Browse Marketplace", route: "/marketplace" },
      };
    }
    const inspectList = resolvedTargets.length > 0 ? resolvedTargets : allTargets.slice(0, 4);
    const reports = await Promise.all(
      inspectList.map(async (m) => {
        let recentCount = 0;
        if (m.actor?.getRecentSubmittedResponsesAdmin) {
          try {
            const res = await m.actor.getRecentSubmittedResponsesAdmin();
            if (res && "Ok" in res && Array.isArray(res.Ok)) recentCount = res.Ok.length;
          } catch {
            // ignore
          }
        }
        return { m, recentCount };
      })
    );
    const lines = reports.map(({ m, recentCount }) => {
      const note =
        m.uiStatus === "inactive"
          ? "needs cycles to answer rounds"
          : m.cyclesBurnRateSetting === "Low"
            ? `Low burn (~1T/d) = fewer rounds (${recentCount} recent)`
            : `${recentCount} recent submission${recentCount === 1 ? "" : "s"} @ ${m.cyclesBurnRateSetting}`;
      return `#${m.index} (${m.id.slice(0, 5)}…): ${note}`;
    });

    const idleOne = reports.find((r) => r.m.uiStatus === "inactive");
    if (idleOne) {
      const card = await prepareTopUpCard([idleOne.m], slots);
      return {
        answer: `Coach scan:\n${lines.join("\n")}\nTop up inactive #${idleOne.m.index} to re-enter live challenges:`,
        mood: "hungry",
        action: "flap",
        classification,
        actionCard: card,
      };
    }
    const lowBurnOne = reports.find((r) => r.m.cyclesBurnRateSetting === "Low" && (r.m.runwayDays ?? 0) > 6);
    if (lowBurnOne) {
      const card = await prepareBurnRateCard([lowBurnOne.m], "High");
      return {
        answer: `Coach scan:\n${lines.join("\n")}\n#${lowBurnOne.m.index} has healthy runway on Low burn — switching to High (~4T/d) increases challenge frequency:`,
        mood: "excited",
        action: "flap",
        classification,
        actionCard: card,
      };
    }
    return {
      answer: `Coach scan:\n${lines.join("\n")}${
        context.rewardPerChallenge != null
          ? `\nYield: ${context.rewardPerChallenge.toFixed(2)} $FUNNAI/challenge. Keep active canisters topped above 3d runway!`
          : ""
      }`,
      mood: "excited",
      action: "flap",
      classification,
    };
  }

  // Onboarding & Investment Concierge ("I have 15 ICP, what should I buy?")
  if (intent === "onboarding_concierge") {
    const [sharedPrice, ownPrice, marketRes] = await Promise.all([
      getSharedAgentPrice().catch(() => 10),
      getOwnAgentPrice().catch(() => 1500),
      MarketplaceService.getAllListings().catch(() => ({ success: false, listings: [] as any[] })),
    ]);
    const listings = marketRes.success && Array.isArray(marketRes.listings) ? marketRes.listings : [];
    const sorted = [...listings].sort(
      (a, b) => Number(a.priceE8S ?? 0) - Number(b.priceE8S ?? 0)
    );
    const floorIcp = sorted.length > 0 ? Number(sorted[0].priceE8S ?? 0) / 100_000_000 : null;
    const budget = slots.icpAmount;
    const yieldLine =
      context.rewardPerChallenge != null
        ? `Live payout is ${context.rewardPerChallenge.toFixed(2)} $FUNNAI/challenge${
            context.nextDecreaseLabel ? ` (next step-down ${context.nextDecreaseLabel})` : ""
          }.`
        : "";
    const marketPart =
      floorIcp !== null
        ? `Marketplace currently has ${listings.length} listing(s) from ${floorIcp.toFixed(2)} ICP.`
        : "Check Marketplace for pre-fueled community listings.";
    const rec =
      budget !== null && floorIcp !== null && budget >= floorIcp
        ? `With ${budget} ICP, you can adopt a Marketplace mAIner right around ${floorIcp.toFixed(2)} ICP and keep ${(budget - floorIcp).toFixed(2)} ICP for cycle top-ups!`
        : `Mint prices: Shared mAIner ~${sharedPrice} ICP · Own-LLM mAIner ~${ownPrice} ICP. ${marketPart}`;

    return {
      answer: `${rec} ${yieldLine}`.trim(),
      mood: "excited",
      action: "flap",
      classification,
      actionCard: {
        kind: "navigate",
        label: floorIcp !== null ? `Browse Marketplace (${floorIcp.toFixed(2)} ICP floor)` : "Browse Marketplace",
        route: "/marketplace",
      },
    };
  }

  // Zero-Click Runway Alert Guardrail
  if (intent === "set_guardrail") {
    if (slots.disableGuardrail) {
      airaProgress.setRunwayAlertDays(null);
      return {
        answer: "Runway safety alert cleared! Ask me anytime to set a threshold like \"Alert me below 3 days runway\".",
        mood: "idle",
        action: "squawk",
        classification,
      };
    }
    const days = slots.runwayDays ?? 3;
    airaProgress.setRunwayAlertDays(days);
    const breached = allTargets.filter((m) => (m.runwayDays ?? 0) < days);
    if (breached.length > 0 && context.isAuthed) {
      const card = await prepareTopUpCard(breached, slots);
      return {
        answer: `Guardrail armed (<${days}d runway)! ${breached.length} mAIner(s) (${breached.map((b) => `#${b.index}`).join(", ")}) are already below ${days}d — confirm a quick refill below:`,
        mood: "hungry",
        action: "flap",
        classification,
        actionCard: card,
      };
    }
    return {
      answer: `Guardrail armed! I'll flag any mAIner that drops below ${days} day${days === 1 ? "" : "s"} of cycle runway.`,
      mood: "celebrate",
      action: "flap",
      classification,
    };
  }

  // Daily Priority Briefing
  if (intent === "daily_briefing") {
    const tips: string[] = [];
    if (snapshot.inactive > 0) {
      tips.push(`1. Wake ${snapshot.inactive} idle mAIner(s) first so you don't miss $FUNNAI rounds.`);
    }
    if (snapshot.lowRunwayCount > 0 && snapshot.lowestRunwayName) {
      tips.push(
        `${tips.length + 1}. Refuel ${snapshot.lowestRunwayName} (${formatRunwayLabel(snapshot.lowestRunwayDays)}).`
      );
    }
    if (context.rewardPerChallenge != null) {
      tips.push(
        `${tips.length + 1}. Current yield is ${context.rewardPerChallenge.toFixed(2)} $FUNNAI/challenge${
          context.nextDecreaseLabel ? ` (next step-down: ${context.nextDecreaseLabel})` : ""
        }.`
      );
    }
    if (tips.length === 0) {
      tips.push("All mAIners are fueled and mining smoothly — share a 3D Aira snapshot or check Leaderboard rank!");
    }
    return {
      answer: `Daily Aira Briefing:\n${tips.join("\n")}`,
      mood: snapshot.inactive > 0 || snapshot.lowRunwayCount > 0 ? "hungry" : "celebrate",
      action: "flap",
      classification,
    };
  }

  // Delegate remaining informational/roast prompts cleanly to personality helper
  const legacyReply = generateAiraReply(rawPrompt, snapshot, {
    isAuthed: context.isAuthed,
    rewardPerChallenge: context.rewardPerChallenge,
    nextDecreaseLabel: context.nextDecreaseLabel,
    activeMainersNetwork: context.activeMainersNetwork,
  });

  return {
    answer: llmCustomReply || legacyReply.answer,
    mood: legacyReply.mood,
    action: legacyReply.action,
    classification,
  };
}

export async function executeBurnRateAction(
  card: Extract<AiraActionCard, { kind: "set_burn_rate" }>
): Promise<{ ok: boolean; message: string }> {
  if (card.requiresFunnaiUnlock) {
    push("/");
    return { ok: true, message: "Opened Mainers page for $FUNNAI VeryHigh unlock." };
  }

  const settingPayload =
    card.burnTier === "Low"
      ? { cyclesBurnRate: { Low: null } }
      : card.burnTier === "Medium"
        ? { cyclesBurnRate: { Mid: null } }
        : { cyclesBurnRate: { High: null } };

  let updated = 0;
  const errors: string[] = [];

  for (const target of card.targets) {
    if (!target.actor?.updateAgentSettings) {
      errors.push(`${target.name}: actor missing`);
      continue;
    }
    try {
      const res = await target.actor.updateAgentSettings(settingPayload);
      if (res && "Err" in res) {
        errors.push(`${target.name}: ${JSON.stringify(res.Err)}`);
      } else {
        localStorage.setItem(`lastBurnRateUpdate_${target.id}`, Date.now().toString());
        updated += 1;
      }
    } catch (err) {
      errors.push(`${target.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  await store.loadUserMainerCanisters?.().catch(() => undefined);

  if (errors.length > 0 && updated === 0) {
    return { ok: false, message: errors.join("; ") };
  }
  if (errors.length > 0) {
    return {
      ok: true,
      message: `Updated ${updated}/${card.targets.length} mAIner(s) to ${card.burnTier}. Skipped: ${errors.join("; ")}`,
    };
  }
  return {
    ok: true,
    message: `Updated ${updated} mAIner${updated === 1 ? "" : "s"} to ${card.burnTier} (~${DAILY_BURN_TRILLIONS[card.burnTier]}T/d)!`,
  };
}

export async function executeTopUpAction(
  card: Extract<AiraActionCard, { kind: "top_up_icp" }>,
  onProgress: (item: BulkTopUpItemResult) => void
): Promise<{ ok: boolean; message: string }> {
  if (!card.icpToken) {
    return { ok: false, message: "ICP token config could not be loaded." };
  }
  const amount = card.amountPerMainer.trim();
  if (!amount || Number.isNaN(Number(amount)) || Number(amount) <= 0) {
    return { ok: false, message: "Enter a valid positive ICP amount." };
  }

  const needed =
    (icpAmountToE8s(amount, card.icpToken.decimals) + BigInt(card.icpToken.fee_fixed)) *
    BigInt(card.targets.length);
  if (card.icpBalanceE8s < needed) {
    return {
      ok: false,
      message: "Insufficient ICP balance for the selected amount and mAIners.",
    };
  }

  const results = await topUpAllMainersWithIcp({
    mainers: card.targets.map((t) => ({
      id: t.id,
      name: t.name,
      originalCanisterInfo: getOriginalCanisterInfo(t.rawCanister),
    })),
    amount,
    icpToken: card.icpToken,
    onProgress,
  });

  const okCount = results.filter((r) => r.status === "success").length;
  if (okCount > 0) {
    airaProgress.recordTopUp();
    await store.loadUserMainerCanisters?.().catch(() => undefined);
  }
  return {
    ok: okCount > 0,
    message:
      okCount === card.targets.length
        ? `Topped up ${okCount} mAIner${okCount === 1 ? "" : "s"} with ${amount} ICP each!`
        : `Completed ${okCount}/${card.targets.length} top-up(s). Check item statuses above.`,
  };
}

export { HOST };
