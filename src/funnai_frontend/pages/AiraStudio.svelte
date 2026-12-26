<script lang="ts">
  import { onMount } from "svelte";
  import { link } from "svelte-spa-router";
  import {
    Camera,
    CheckCircle2,
    Circle,
    Cpu,
    Download,
    Flame,
    Loader2,
    MessageCircle,
    Mic,
    MicOff,
    Music,
    RotateCw,
    Server,
    Share2,
    ShieldAlert,
    Sparkles,
    Upload,
    Volume2,
    VolumeX,
    Zap,
  } from "@lucide/svelte";
  import Aira3DCanvas from "../components/aira/Aira3DCanvas.svelte";
  import AiraActionCardView from "../components/aira/AiraActionCardView.svelte";
  import Footer from "../components/funnai/Footer.svelte";
  import {
    airaLevelInfo,
    airaProgress,
    fleetSnapshot,
    type AiraAction,
    type AiraMood,
  } from "../stores/airaStore";
  import { type CameraPreset } from "../stores/airaStore";
  import { getPokeLine, buildIgniteShareText } from "../helpers/airaPersonality";
  import {
    ensureAiraWebLlmEngine,
    exportAiraQLogJsonl,
    getAiraWasmState,
    getAvailableLlmCanisterIds,
    isWebGpuAvailable,
    loadAiraGgufModel,
    planAiraTurn,
    readAiraQLog,
    type AiraActionCard,
    type AiraBrainMode,
    type AiraGgufTask,
  } from "../helpers/airaCommandEngine";
  import {
    isSpeechInputSupported,
    playParrotChirp,
    speakWithAira,
    startVoiceListening,
    stopVoiceSpeech,
  } from "../helpers/airaVoice";
  import { DailyMetricsService } from "../helpers/DailyMetricsService";
  import { TokenRewardsService } from "../helpers/TokenRewardsService";
  import {
    formatRewardDecreaseWhen,
    resolveRewardSchedule,
  } from "../helpers/rewardSchedule";
  import { store } from "../stores/store";

  interface ChatMessage {
    id: string;
    sender: "aira" | "user";
    text: string;
    metaBadge?: string;
    actionCard?: AiraActionCard;
  }

  let airaCanvas: Aira3DCanvas;
  let mood: AiraMood = "excited";
  let speaking = false;
  let autoRotate = true;
  let cameraPreset: CameraPreset = "hero";

  let brainMode: AiraBrainMode = "classifier";
  let ggufTask: AiraGgufTask = "encoder";
  let ggufUrlInput = "";
  let ggufLoading = false;
  let ggufReady = getAiraWasmState().ready;
  let ggufStatus = getAiraWasmState().ready
    ? `Ready · ${getAiraWasmState().modelName}`
    : "Load a local .gguf or URL (zero third-party CDNs)";
  let qLogCount = typeof localStorage !== "undefined" ? readAiraQLog().length : 0;

  let webgpuSupported = isWebGpuAvailable();
  let webLlmLoading = false;
  let webLlmReady = false;
  let webLlmProgress = "";
  let webLlmError = "";
  let customCanisterInput = $airaProgress.preferredLlmCanisterId || "";

  let voiceReplyEnabled = false;
  let isListening = false;
  let voiceController: { stop: () => void } | null = null;
  let speechInputSupported = isSpeechInputSupported();

  $: detectedLlmCanisters = (() => {
    $store.userMainerAgentCanistersInfo;
    return getAvailableLlmCanisterIds();
  })();

  $: guardrailBreached =
    $airaProgress.runwayAlertDays !== null &&
    $fleetSnapshot.loaded &&
    ($fleetSnapshot.inactive > 0 ||
      ($fleetSnapshot.lowestRunwayDays !== null &&
        $fleetSnapshot.lowestRunwayDays < $airaProgress.runwayAlertDays));

  let promptInput = "";
  let isThinking = false;
  let messages: ChatMessage[] = [
    {
      id: "welcome",
      sender: "aira",
      text: 'SQUAWK! Welcome to my 3D Nest! Ask me naturally to inspect mAIners ("Check mAIner #1"), diagnose health, switch burn rates ("Set #1 burn High"), or quote a top-up ("Top up lowest 2 ICP")!',
      metaBadge: "TF-IDF Classifier · Ready",
    },
  ];

  let activeMainersNetwork: number | null = null;
  let rewardPerChallenge: number | null = null;
  let nextDecreaseLabel = "";
  let snapshotNotice = "";
  let speakTimer: ReturnType<typeof setTimeout> | null = null;

  const PRESETS: Array<{ id: CameraPreset; label: string }> = [
    { id: "hero", label: "Hero" },
    { id: "closeup", label: "Face" },
    { id: "flight", label: "Flight" },
    { id: "side", label: "Profile" },
  ];

  const EMOTES: Array<{
    label: string;
    mood: AiraMood;
    action: AiraAction;
    line: string;
    accent: string;
  }> = [
    {
      label: "Hype Flap",
      mood: "excited",
      action: "flap",
      line: "*massive macaw wing flare!* Ready to crush challenges!",
      accent: "border-[#29CCFD]/40 text-[#29CCFD] hover:bg-[#29CCFD]/15",
    },
    {
      label: "Party Dance",
      mood: "dance",
      action: "dance",
      line: "OG Party Parrot groove activated! Who's topping up today?!",
      accent: "border-[#62e22b]/40 text-[#62e22b] hover:bg-[#62e22b]/15",
    },
    {
      label: "Barrel Roll",
      mood: "celebrate",
      action: "roll",
      line: "360° barrel roll! *confetti feathers everywhere*",
      accent: "border-[#FFC943]/40 text-[#FFC943] hover:bg-[#FFC943]/15",
    },
    {
      label: "Hungry",
      mood: "hungry",
      action: "squawk",
      line: "Squawk! Feed those mAIners some ICP, BOB, or ckBTC cycles!",
      accent: "border-orange-400/40 text-orange-300 hover:bg-orange-500/15",
    },
    {
      label: "Sleepy",
      mood: "sleepy",
      action: "squawk",
      line: "Zzz… dreaming of 21,000,000 $FUNNAI… wake me for the next round!",
      accent: "border-white/15 text-gray-300 hover:bg-white/10",
    },
  ];

  const QUICK_PROMPTS = [
    "Why isn't #1 winning?",
    "I have 15 ICP, best move?",
    "Alert below 3d runway",
    "Set #1 burn High",
    "Top up lowest 2 ICP",
    "Daily briefing",
  ];

  $: igniteQuests = [
    {
      label: "Connect Internet Identity or NFID",
      done: !!$store.isAuthed,
      xp: 25,
    },
    {
      label: "Adopt at least 1 mAIner",
      done: $fleetSnapshot.total > 0,
      xp: 50,
    },
    {
      label: "Keep a mAIner actively mining",
      done: $fleetSnapshot.active > 0,
      xp: 75,
    },
    {
      label: "Fuel a mAIner with a top-up",
      done: $airaProgress.topUpCount > 0,
      xp: 50,
    },
    {
      label: "Share 3D Aira with the community",
      done: $airaProgress.sharedSnapshotCount > 0,
      xp: 30,
    },
  ];

  function makeMsgId(): string {
    return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function pushAiraLine(
    text: string,
    nextMood: AiraMood,
    action: AiraAction,
    options?: { metaBadge?: string; actionCard?: AiraActionCard }
  ) {
    mood = nextMood;
    speaking = true;
    airaCanvas?.triggerEmote(action);
    messages = [
      ...messages.slice(-11),
      {
        id: makeMsgId(),
        sender: "aira",
        text,
        metaBadge: options?.metaBadge,
        actionCard: options?.actionCard,
      },
    ];
    if (speakTimer) clearTimeout(speakTimer);
    speakTimer = setTimeout(() => {
      speaking = false;
    }, 1500);
  }

  function updateMessageCard(msgId: string, updater: (card: AiraActionCard) => AiraActionCard) {
    messages = messages.map((m) =>
      m.id === msgId && m.actionCard ? { ...m, actionCard: updater(m.actionCard) } : m
    );
  }

  function speakOutLoud(text: string, force = false) {
    if (!voiceReplyEnabled && !force) return;
    if (speakTimer) clearTimeout(speakTimer);
    speakWithAira(text, {
      chirp: mood === "hungry" ? "squawk" : "chirp",
      onStart: () => {
        speaking = true;
      },
      onEnd: () => {
        speaking = false;
      },
    });
  }

  function toggleVoiceReply() {
    voiceReplyEnabled = !voiceReplyEnabled;
    if (!voiceReplyEnabled) {
      stopVoiceSpeech();
      speaking = false;
    } else {
      playParrotChirp("cheer");
    }
  }

  function toggleVoiceInput() {
    if (!speechInputSupported) return;
    if (isListening && voiceController) {
      voiceController.stop();
      isListening = false;
      return;
    }
    voiceController = startVoiceListening({
      onInterim: (t) => {
        promptInput = t;
      },
      onFinal: (transcript) => {
        isListening = false;
        promptInput = transcript;
        if (!voiceReplyEnabled) voiceReplyEnabled = true;
        sendPrompt(transcript, true);
      },
      onError: () => {
        isListening = false;
      },
      onEnd: () => {
        isListening = false;
        voiceController = null;
      },
    });
    if (voiceController) isListening = true;
  }

  async function handleGgufFileChange(ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file || ggufLoading) return;
    await triggerGgufLoad({ file });
  }

  async function triggerGgufLoad(opts: { file?: File; url?: string }) {
    ggufLoading = true;
    webLlmError = "";
    brainMode = "wasm_gguf";
    try {
      const info = await loadAiraGgufModel({
        file: opts.file,
        url: opts.url,
        task: ggufTask,
        onStatus: (s) => (ggufStatus = s),
        onProgress: (pct) => (ggufStatus = `Loading GGUF… ${pct}%`),
      });
      ggufReady = true;
      ggufStatus = `Ready · ${info.modelName} (${info.arch}, ${ggufTask})`;
      airaCanvas?.triggerEmote("celebrate");
    } catch (err) {
      ggufReady = false;
      ggufStatus = `Could not load GGUF: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
      ggufLoading = false;
    }
  }

  function downloadTrainingJsonl() {
    const jsonl = exportAiraQLogJsonl();
    const blob = new Blob([jsonl], { type: "application/x-ndjson" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `funnai-aira-training-${new Date().toISOString().slice(0, 10)}.jsonl`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function toggleBrainMode(nextMode: AiraBrainMode) {
    webLlmError = "";
    if (nextMode === "classifier") {
      brainMode = "classifier";
      return;
    }
    if (nextMode === "wasm_gguf") {
      brainMode = "wasm_gguf";
      return;
    }
    if (nextMode === "canister_llm") {
      brainMode = "canister_llm";
      return;
    }
    if (!webgpuSupported) {
      webLlmError = "WebGPU is unavailable in this browser — using fast in-browser classifier.";
      return;
    }
    if (webLlmReady) {
      brainMode = "webllm";
      return;
    }
    webLlmLoading = true;
    try {
      await ensureAiraWebLlmEngine((progress) => {
        webLlmProgress = progress;
      });
      webLlmReady = true;
      brainMode = "webllm";
    } catch (err) {
      webLlmError =
        err instanceof Error ? err.message : "Could not load WebGPU LLM — using classifier.";
      brainMode = "classifier";
    } finally {
      webLlmLoading = false;
    }
  }

  function saveCanisterId() {
    airaProgress.setPreferredLlmCanisterId(customCanisterInput);
  }

  function handleInteract(e: CustomEvent<{ action: AiraAction }>) {
    airaProgress.recordPoke();
    const line = getPokeLine($airaProgress.pokes);
    const nextMood: AiraMood =
      e.detail.action === "dance"
        ? "dance"
        : e.detail.action === "roll"
        ? "celebrate"
        : "excited";
    pushAiraLine(line, nextMood, e.detail.action);
  }

  async function sendPrompt(preset?: string, fromVoice = false) {
    const text = (preset ?? promptInput).trim();
    if (!text || isThinking) return;
    if (!preset) promptInput = "";
    messages = [...messages.slice(-11), { id: makeMsgId(), sender: "user", text }];
    airaProgress.recordAsk();
    isThinking = true;

    try {
      const reply = await planAiraTurn(text, {
        brainMode,
        ggufTask,
        llmCanisterId: customCanisterInput.trim() || detectedLlmCanisters[0],
        isAuthed: !!$store.isAuthed,
        rewardPerChallenge,
        nextDecreaseLabel,
        activeMainersNetwork,
      });
      qLogCount = typeof localStorage !== "undefined" ? readAiraQLog().length : qLogCount;
      const pct = Math.round(reply.classification.confidence * 100);
      const engineLabel =
        reply.classification.engine === "wasm_gguf"
          ? `GGUF Wasm · ${pct}%`
          : reply.classification.engine === "webllm"
            ? "WebGPU LLM"
            : reply.classification.engine === "canister_llm"
              ? "Canister LLM"
              : `Classifier · ${pct}%`;
      const metaBadge = `${reply.classification.intent.replace(/_/g, " ")} (${engineLabel})`;
      pushAiraLine(reply.answer, reply.mood, reply.action, {
        metaBadge,
        actionCard: reply.actionCard,
      });
      speakOutLoud(reply.answer, fromVoice);
    } finally {
      isThinking = false;
    }
  }

  function celebrateActionSuccess() {
    mood = "celebrate";
    airaCanvas?.triggerEmote("roll");
  }

  function downloadSnapshot() {
    const dataUrl = airaCanvas?.captureSnapshot();
    if (!dataUrl) {
      snapshotNotice = "WebGL snapshot unavailable on this browser.";
      return;
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `aira-3d-funnai-lv${$airaLevelInfo.level}.png`;
    a.click();
    airaProgress.recordShare();
    snapshotNotice = "3D Aira snapshot saved! (+30 Spark XP)";
    setTimeout(() => (snapshotNotice = ""), 3500);
  }

  function shareOnX() {
    airaProgress.recordShare();
    const text = buildIgniteShareText({
      level: $airaLevelInfo.level,
      title: $airaLevelInfo.title,
      activeMainers: $fleetSnapshot.active,
      totalMainers: $fleetSnapshot.total,
    });
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  onMount(async () => {
    airaProgress.recordCheckIn();
    try {
      const [latest, rewards] = await Promise.all([
        DailyMetricsService.getLatestMetrics().catch(() => null),
        TokenRewardsService.fetchTokenRewardsData().catch(() => null),
      ]);
      if (latest) {
        activeMainersNetwork = latest.mainers.totals.active;
      }
      if (rewards) {
        const entries = rewards.data.filter(
          (e) => e.quarter !== "Q2 2025" && e.quarter !== ""
        );
        const resolved = resolveRewardSchedule(entries, new Date());
        rewardPerChallenge = resolved.rewardPerChallenge;
        nextDecreaseLabel = resolved.nextDecreaseDate
          ? formatRewardDecreaseWhen(resolved.nextDecreaseDate)
          : "";
      }
    } catch {
      // non-fatal
    }
  });
</script>

<div class="agent-page">
  <div class="agent-container">
    <div class="mx-auto max-w-6xl space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p class="agent-eyebrow mb-2">funnAI Mascot · Real 3D</p>
          <h1 class="agent-title flex items-center gap-3">
            <span>Meet Aira</span>
            <span class="inline-flex items-center gap-1 rounded-full border border-[#FFC943]/30 bg-[#FFC943]/10 px-3 py-1 text-xs font-semibold text-[#FFC943]">
              <Sparkles class="w-3.5 h-3.5" />
              Lv.{$airaLevelInfo.level} · {$airaLevelInfo.title}
            </span>
          </h1>
          <p class="agent-subtitle mt-1.5">
            The official funnAI parrot — back in interactive WebGL 3D to ignite your fleet.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            on:click={downloadSnapshot}
            class="agent-btn-ghost h-9! px-3.5! text-xs!"
          >
            <Camera class="w-3.5 h-3.5 text-[#29CCFD]" />
            <span>Snap 3D PNG</span>
          </button>
          <button
            type="button"
            on:click={shareOnX}
            class="agent-btn-neon h-9! px-3.5! text-xs!"
          >
            <Share2 class="w-3.5 h-3.5" />
            <span>Ignite on X</span>
          </button>
        </div>
      </div>

      {#if snapshotNotice}
        <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-300">
          {snapshotNotice}
        </div>
      {/if}

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Left: Full 3D Stage & Controls -->
        <div class="lg:col-span-7 space-y-4">
          <div class="relative overflow-hidden rounded-2xl border border-white/10 bg-[#08070d] shadow-[0_28px_70px_-30px_rgba(41,204,253,0.4)]">
            <div class="pointer-events-none absolute inset-0" aria-hidden="true">
              <div class="absolute -top-24 left-1/4 h-64 w-64 rounded-full bg-[#29CCFD]/14 blur-3xl"></div>
              <div class="absolute -bottom-24 right-1/4 h-64 w-64 rounded-full bg-agent-purple/22 blur-3xl"></div>
            </div>

            <!-- Top overlay bar -->
            <div class="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-white/6 px-4 py-3">
              <div class="flex items-center gap-1.5">
                {#each PRESETS as preset}
                  <button
                    type="button"
                    on:click={() => (cameraPreset = preset.id)}
                    class="rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors {cameraPreset === preset.id
                      ? 'bg-[#29CCFD]/20 text-[#29CCFD] border border-[#29CCFD]/40'
                      : 'bg-white/4 text-gray-400 border border-white/8 hover:text-white'}"
                  >
                    {preset.label}
                  </button>
                {/each}
              </div>

              <button
                type="button"
                on:click={() => (autoRotate = !autoRotate)}
                class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors {autoRotate
                  ? 'border-agent-purple/45 bg-agent-purple/20 text-[#c4b5fd]'
                  : 'border-white/10 bg-white/4 text-gray-400 hover:text-white'}"
              >
                <RotateCw class="w-3 h-3" />
                <span>Turntable {autoRotate ? "On" : "Off"}</span>
              </button>
            </div>

            <Aira3DCanvas
              bind:this={airaCanvas}
              {mood}
              {speaking}
              {autoRotate}
              allowZoom={true}
              {cameraPreset}
              heightClass="h-88 sm:h-[28rem]"
              interactiveHint={true}
              on:interact={handleInteract}
            />

            <!-- Emote Deck -->
            <div class="relative z-10 border-t border-white/6 bg-black/35 px-4 py-3">
              <p class="text-[10px] font-medium uppercase tracking-[0.14em] text-gray-500 mb-2">
                Personality & Emotes
              </p>
              <div class="flex flex-wrap gap-2">
                {#each EMOTES as emote}
                  <button
                    type="button"
                    on:click={() => {
                      airaProgress.recordPoke();
                      pushAiraLine(emote.line, emote.mood, emote.action);
                    }}
                    class="rounded-xl border bg-white/4 px-3 py-1.5 text-xs font-medium transition-colors {emote.accent}"
                  >
                    {emote.label}
                  </button>
                {/each}
              </div>
            </div>
          </div>
        </div>

        <!-- Right: Talk to Aira + Ignite Quests -->
        <div class="lg:col-span-5 space-y-4">
          <!-- Talk to Aira -->
          <div class="rounded-2xl border border-white/10 bg-agent-surface p-4 sm:p-5 space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <MessageCircle class="w-4 h-4 text-[#29CCFD]" />
                <h2 class="text-sm font-semibold text-white">Talk to Aira</h2>
                <button
                  type="button"
                  on:click={toggleVoiceReply}
                  title={voiceReplyEnabled ? "Mute spoken Aira replies" : "Speak Aira replies aloud"}
                  class="rounded-lg border p-1 transition-colors {voiceReplyEnabled
                    ? 'border-[#29CCFD]/40 bg-[#29CCFD]/15 text-[#29CCFD]'
                    : 'border-white/10 bg-white/4 text-gray-400 hover:text-white'}"
                >
                  {#if voiceReplyEnabled}
                    <Volume2 class="w-3 h-3" />
                  {:else}
                    <VolumeX class="w-3 h-3" />
                  {/if}
                </button>
              </div>

              <!-- 4-Way Brain Switcher: Fast Classifier | GGUF Wasm | WebGPU LLM | On-Chain llama_cpp_canister -->
              <div class="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-0.5">
                <button
                  type="button"
                  on:click={() => toggleBrainMode("classifier")}
                  class="rounded-lg px-2 py-0.5 text-[10px] font-semibold transition-colors {brainMode === 'classifier'
                    ? 'bg-[#29CCFD]/20 text-[#29CCFD]'
                    : 'text-gray-400 hover:text-white'}"
                >
                  Classifier
                </button>
                <button
                  type="button"
                  on:click={() => toggleBrainMode("wasm_gguf")}
                  title="Run a custom .gguf model locally in browser via self-hosted llama.cpp Wasm"
                  class="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition-colors {brainMode === 'wasm_gguf'
                    ? 'bg-[#FFC943]/20 text-[#FFC943]'
                    : 'text-gray-400 hover:text-white'}"
                >
                  <Cpu class="w-2.5 h-2.5" />
                  <span>{ggufLoading ? "Loading…" : "GGUF Wasm"}</span>
                </button>
                <button
                  type="button"
                  on:click={() => toggleBrainMode("webllm")}
                  disabled={webLlmLoading}
                  title={webgpuSupported ? "Enable optional in-browser Qwen2.5 WebGPU LLM (0 canister cycles)" : "WebGPU unavailable on this browser"}
                  class="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition-colors {brainMode === 'webllm'
                    ? 'bg-agent-purple/30 text-[#c4b5fd]'
                    : 'text-gray-400 hover:text-white'} disabled:opacity-50"
                >
                  <Cpu class="w-2.5 h-2.5" />
                  <span>{webLlmLoading ? "Loading…" : "WebGPU"}</span>
                </button>
                <button
                  type="button"
                  on:click={() => toggleBrainMode("canister_llm")}
                  title="Route through an Own-mAIner or Aira llama_cpp_canister"
                  class="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition-colors {brainMode === 'canister_llm'
                    ? 'bg-emerald-500/25 text-emerald-300'
                    : 'text-gray-400 hover:text-white'}"
                >
                  <Server class="w-2.5 h-2.5" />
                  <span>Canister</span>
                </button>
              </div>
            </div>

            {#if brainMode === "wasm_gguf"}
              <div class="rounded-xl border border-[#FFC943]/25 bg-[#FFC943]/5 p-2.5 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#FFC943]">
                  <span class="font-semibold">Browser llama.cpp Wasm (.gguf · zero CDNs)</span>
                  <button
                    type="button"
                    on:click={downloadTrainingJsonl}
                    class="inline-flex items-center gap-1 rounded-md border border-[#FFC943]/30 bg-black/30 px-2 py-0.5 text-[10px] text-[#FFC943] hover:bg-[#FFC943]/15"
                  >
                    <Download class="w-2.5 h-2.5" />
                    <span>JSONL ({qLogCount})</span>
                  </button>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <select
                    bind:value={ggufTask}
                    class="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[11px] text-gray-200 focus:border-[#FFC943]/50 focus:outline-none"
                  >
                    <option value="encoder">Encoder (Julia-1.5 / Laya)</option>
                    <option value="rerank">Classifier / Rerank (Ettin)</option>
                    <option value="decoder">Decoder Chat (Kev / Julia-2)</option>
                  </select>
                  <label class="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-[11px] font-medium text-gray-200 cursor-pointer">
                    <Upload class="w-3 h-3" />
                    <span>Load .gguf file</span>
                    <input type="file" accept=".gguf" on:change={handleGgufFileChange} class="hidden" />
                  </label>
                </div>
                <div class="flex items-center gap-1.5">
                  <input
                    type="url"
                    bind:value={ggufUrlInput}
                    placeholder="Or paste .gguf model URL…"
                    class="flex-1 min-w-0 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] text-gray-200 placeholder-gray-500 focus:border-[#FFC943]/50 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={ggufLoading || !ggufUrlInput.trim()}
                    on:click={() => triggerGgufLoad({ url: ggufUrlInput.trim() })}
                    class="rounded-lg border border-[#FFC943]/30 bg-[#FFC943]/15 px-2.5 py-1 text-[10px] font-semibold text-[#FFC943] hover:bg-[#FFC943]/25 disabled:opacity-40"
                  >
                    Load
                  </button>
                </div>
                <p class="text-[10px] text-gray-400">{ggufStatus}</p>
              </div>
            {/if}

            {#if brainMode === "canister_llm"}
              <div class="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-2.5 space-y-1.5">
                <div class="flex items-center justify-between gap-2 text-[10px] text-emerald-300">
                  <span class="font-semibold">On-Chain llama_cpp_canister Endpoint</span>
                  {#if detectedLlmCanisters.length > 0}
                    <span>{detectedLlmCanisters.length} canister(s) found</span>
                  {/if}
                </div>
                <div class="flex items-center gap-1.5">
                  <input
                    type="text"
                    bind:value={customCanisterInput}
                    on:change={saveCanisterId}
                    placeholder={detectedLlmCanisters[0] || "Paste llama_cpp_canister ID (e.g. xxxxx-cai)"}
                    class="flex-1 min-w-0 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] font-mono text-gray-200 placeholder-gray-500 focus:border-emerald-400/50 focus:outline-none"
                  />
                  <button
                    type="button"
                    on:click={saveCanisterId}
                    class="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    Set
                  </button>
                </div>
              </div>
            {/if}

            {#if guardrailBreached}
              <button
                type="button"
                on:click={() => sendPrompt("Daily briefing")}
                class="w-full flex items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200 hover:bg-amber-500/15 transition-colors text-left"
              >
                <span class="inline-flex items-center gap-1.5 font-medium">
                  <ShieldAlert class="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Guardrail &lt;{$airaProgress.runwayAlertDays}d triggered on your fleet</span>
                </span>
                <span class="text-[10px] font-semibold text-amber-300 shrink-0">View →</span>
              </button>
            {/if}

            {#if activeMainersNetwork !== null || webLlmLoading || webLlmError}
              <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-400">
                {#if activeMainersNetwork !== null}
                  <span class="tabular-nums">{activeMainersNetwork.toLocaleString()} active network mAIners</span>
                {:else}
                  <span>Conversational PoAIW Co-Pilot</span>
                {/if}
                {#if webLlmLoading && webLlmProgress}
                  <span class="text-[#c4b5fd] truncate max-w-[230px]">{webLlmProgress}</span>
                {:else if webLlmError}
                  <span class="text-amber-300">{webLlmError}</span>
                {/if}
              </div>
            {/if}

            <div class="max-h-72 overflow-y-auto space-y-2.5 pr-1">
              {#each messages as msg (msg.id)}
                <div
                  class="rounded-xl px-3.5 py-2.5 text-xs leading-relaxed {msg.sender === 'aira'
                    ? 'border border-[#29CCFD]/20 bg-[#29CCFD]/8 text-gray-100'
                    : 'ml-6 border border-white/10 bg-white/5 text-gray-300'}"
                >
                  <div class="flex items-center justify-between gap-2 mb-1">
                    <span class="text-[10px] font-semibold uppercase tracking-wider {msg.sender === 'aira' ? 'text-[#29CCFD]' : 'text-gray-500'}">
                      {msg.sender === "aira" ? "Aira" : "You"}
                    </span>
                    {#if msg.metaBadge}
                      <span class="rounded-full border border-white/10 bg-black/30 px-2 py-0.5 text-[9px] font-medium text-gray-400">
                        {msg.metaBadge}
                      </span>
                    {/if}
                  </div>
                  <p class="whitespace-pre-line">{msg.text}</p>

                  {#if msg.actionCard}
                    <AiraActionCardView
                      card={msg.actionCard}
                      onSuccessEmote={celebrateActionSuccess}
                      onCardUpdated={(next) => updateMessageCard(msg.id, () => next)}
                    />
                  {/if}
                </div>
              {/each}
            </div>

            <div class="flex flex-wrap gap-1.5">
              {#each QUICK_PROMPTS as qp}
                <button
                  type="button"
                  disabled={isThinking}
                  on:click={() => sendPrompt(qp)}
                  class="rounded-lg border border-white/10 bg-white/4 hover:border-[#29CCFD]/40 hover:bg-[#29CCFD]/10 px-2.5 py-1 text-[11px] text-gray-300 hover:text-white transition-colors disabled:opacity-50"
                >
                  {qp}
                </button>
              {/each}
            </div>

            <form
              class="flex items-center gap-2"
              on:submit|preventDefault={() => sendPrompt()}
            >
              <input
                type="text"
                bind:value={promptInput}
                placeholder={isListening ? "Listening… speak your command" : "Ask, coach, set guardrail, or top up…"}
                class="flex-1 min-w-0 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-white placeholder-gray-500 focus:border-[#29CCFD]/50 focus:outline-none"
              />
              {#if speechInputSupported}
                <button
                  type="button"
                  on:click={toggleVoiceInput}
                  disabled={isThinking}
                  title={isListening ? "Stop voice input" : "Speak command to Aira"}
                  class="shrink-0 rounded-xl border p-2 transition-colors {isListening
                    ? 'border-[#FF223E]/60 bg-[#FF223E]/20 text-[#FF223E] animate-pulse'
                    : 'border-white/10 bg-white/5 text-gray-300 hover:border-[#29CCFD]/40 hover:text-white'}"
                >
                  {#if isListening}
                    <MicOff class="w-3.5 h-3.5" />
                  {:else}
                    <Mic class="w-3.5 h-3.5" />
                  {/if}
                </button>
              {/if}
              <button
                type="submit"
                disabled={isThinking}
                class="inline-flex items-center gap-1 shrink-0 rounded-xl border border-[#29CCFD]/40 bg-[#29CCFD]/15 hover:bg-[#29CCFD]/25 px-3.5 py-2 text-xs font-semibold text-[#29CCFD] transition-colors disabled:opacity-50"
              >
                {#if isThinking}
                  <Loader2 class="w-3.5 h-3.5 animate-spin" />
                {:else}
                  <span>Send</span>
                {/if}
              </button>
            </form>
          </div>

          <!-- Aira Spark & Ignite Quests -->
          <div class="rounded-2xl border border-white/10 bg-agent-surface p-4 sm:p-5 space-y-4">
            <div class="flex items-center justify-between gap-2">
              <div>
                <p class="agent-eyebrow">Relaunch Progress</p>
                <h2 class="text-sm font-semibold text-white mt-0.5">Ignite funnAI Quests</h2>
              </div>
              <span class="inline-flex items-center gap-1 rounded-full border border-orange-400/25 bg-orange-500/10 px-2.5 py-0.5 text-[11px] font-medium text-orange-300">
                <Flame class="w-3.5 h-3.5" />
                {$airaProgress.streakDays}d streak
              </span>
            </div>

            <div>
              <div class="flex items-center justify-between text-[11px] text-gray-400 mb-1.5">
                <span>Lv.{$airaLevelInfo.level} · {$airaLevelInfo.title}</span>
                <span class="tabular-nums">{$airaLevelInfo.currentLevelXp}/{$airaLevelInfo.nextLevelXp} XP</span>
              </div>
              <div class="h-2 w-full overflow-hidden rounded-full bg-white/8">
                <div
                  class="h-full rounded-full bg-linear-to-r from-[#29CCFD] via-[#8b5cf6] to-[#FFC943] transition-all duration-500"
                  style="width: {$airaLevelInfo.currentLevelXp}%"
                ></div>
              </div>
            </div>

            <ul class="space-y-2">
              {#each igniteQuests as quest}
                <li class="flex items-center justify-between gap-3 rounded-xl border border-white/6 bg-white/3 px-3 py-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    {#if quest.done}
                      <CheckCircle2 class="w-4 h-4 text-emerald-400 shrink-0" />
                    {:else}
                      <Circle class="w-4 h-4 text-gray-600 shrink-0" />
                    {/if}
                    <span class="text-xs {quest.done ? 'text-gray-300 line-through decoration-emerald-500/50' : 'text-gray-200'}">
                      {quest.label}
                    </span>
                  </div>
                  <span class="shrink-0 text-[11px] font-semibold tabular-nums {quest.done ? 'text-emerald-400' : 'text-[#FFC943]'}">
                    +{quest.xp} XP
                  </span>
                </li>
              {/each}
            </ul>

            <div class="pt-1 flex flex-wrap gap-2">
              <a
                use:link
                href="/"
                class="agent-btn-neon h-9! px-3.5! text-xs! no-underline flex-1 justify-center"
              >
                <Zap class="w-3.5 h-3.5" />
                <span>Manage mAIners</span>
              </a>
              <a
                use:link
                href="/marketplace"
                class="agent-btn-ghost h-9! px-3.5! text-xs! no-underline flex-1 justify-center"
              >
                <Music class="w-3.5 h-3.5 text-[#c4b5fd]" />
                <span>Marketplace</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <Footer />
</div>

<script context="module">
  export const AiraStudio = (props) => {
    return {
      component: AiraStudio,
      props,
    };
  };
</script>
