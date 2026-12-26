<script lang="ts">
  import { onMount } from "svelte";
  import { link } from "svelte-spa-router";
  import {
    Sparkles,
    Flame,
    Zap,
    RotateCw,
    Music,
    MessageCircle,
    ArrowUpRight,
    ShieldAlert,
    Mic,
    MicOff,
    Volume2,
    VolumeX,
  } from "@lucide/svelte";
  import Aira3DCanvas from "./Aira3DCanvas.svelte";
  import AiraActionCardView from "./AiraActionCardView.svelte";
  import {
    airaLevelInfo,
    airaProgress,
    deriveFleetMood,
    fleetSnapshot,
    type AiraAction,
    type AiraMood,
  } from "../../stores/airaStore";
  import {
    buildFleetStatusQuip,
    getPokeLine,
  } from "../../helpers/airaPersonality";
  import {
    planAiraTurn,
    type AiraActionCard,
  } from "../../helpers/airaCommandEngine";
  import {
    isSpeechInputSupported,
    playParrotChirp,
    speakWithAira,
    startVoiceListening,
    stopVoiceSpeech,
  } from "../../helpers/airaVoice";
  import { TokenRewardsService } from "../../helpers/TokenRewardsService";
  import {
    formatRewardDecreaseWhen,
    resolveRewardSchedule,
  } from "../../helpers/rewardSchedule";
  import { store } from "../../stores/store";

  export let onReviveClick: () => void = () => {};

  let airaCanvas: Aira3DCanvas;
  let overrideMood: AiraMood | null = null;
  let speaking = false;
  let speechText = "";
  let ctaLabel: string | undefined;
  let ctaTarget: "topup" | "marketplace" | "aira" | "dashboard" | undefined;
  let quickPrompt = "";
  let isAsking = false;
  let activeActionCard: AiraActionCard | null = null;
  let moodResetTimer: ReturnType<typeof setTimeout> | null = null;
  let speakTimer: ReturnType<typeof setTimeout> | null = null;
  let rewardPerChallenge: number | null = null;
  let nextDecreaseLabel = "";
  let checkInAwarded = false;
  let voiceEnabled = false;
  let isListening = false;
  let voiceController: { stop: () => void } | null = null;
  const speechInputSupported = isSpeechInputSupported();

  $: fleetMood = deriveFleetMood($fleetSnapshot);
  $: activeMood = overrideMood ?? fleetMood;
  $: guardrailTriggered =
    $airaProgress.runwayAlertDays !== null &&
    $fleetSnapshot.loaded &&
    ($fleetSnapshot.inactive > 0 ||
      ($fleetSnapshot.lowestRunwayDays !== null &&
        $fleetSnapshot.lowestRunwayDays < $airaProgress.runwayAlertDays));

  $: if (!overrideMood) {
    const quip = buildFleetStatusQuip(
      $fleetSnapshot,
      rewardPerChallenge,
      nextDecreaseLabel
    );
    speechText = quip.text;
    ctaLabel = quip.ctaLabel;
    ctaTarget = quip.ctaTarget;
  }

  function flashSpeech(
    text: string,
    tempMood: AiraMood,
    action: AiraAction,
    durationMs = 4500,
    actionCard: AiraActionCard | null = null,
    forceVoice = false
  ) {
    speechText = text;
    activeActionCard = actionCard;
    overrideMood = tempMood;
    speaking = true;
    airaCanvas?.triggerEmote(action);

    if (speakTimer) clearTimeout(speakTimer);
    if (voiceEnabled || forceVoice) {
      speakWithAira(text, {
        chirp: tempMood === "hungry" ? "squawk" : "chirp",
        onStart: () => {
          speaking = true;
        },
        onEnd: () => {
          speaking = false;
        },
      });
    } else {
      speakTimer = setTimeout(() => {
        speaking = false;
      }, 1400);
    }

    if (moodResetTimer) clearTimeout(moodResetTimer);
    if (!actionCard) {
      moodResetTimer = setTimeout(() => {
        overrideMood = null;
      }, durationMs);
    }
  }

  function toggleCompanionVoice() {
    voiceEnabled = !voiceEnabled;
    if (!voiceEnabled) {
      stopVoiceSpeech();
      speaking = false;
    } else {
      playParrotChirp("cheer");
    }
  }

  function toggleCompanionMic() {
    if (!speechInputSupported) return;
    if (isListening && voiceController) {
      voiceController.stop();
      isListening = false;
      return;
    }
    voiceController = startVoiceListening({
      onInterim: (t) => {
        quickPrompt = t;
      },
      onFinal: (spoken) => {
        isListening = false;
        quickPrompt = spoken;
        if (!voiceEnabled) voiceEnabled = true;
        submitQuickPrompt(spoken, true);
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

  function handleCanvasInteract(e: CustomEvent<{ action: AiraAction }>) {
    airaProgress.recordPoke();
    const line = getPokeLine($airaProgress.pokes);
    const tempMood: AiraMood =
      e.detail.action === "dance"
        ? "dance"
        : e.detail.action === "roll"
        ? "celebrate"
        : "excited";
    flashSpeech(line, tempMood, e.detail.action, 4000);
  }

  function triggerQuickEmote(action: AiraAction, tempMood: AiraMood, line: string) {
    airaProgress.recordPoke();
    flashSpeech(line, tempMood, action, 4200);
  }

  async function submitQuickPrompt(preset?: string, fromVoice = false) {
    const text = (preset ?? quickPrompt).trim();
    if (!text || isAsking) return;
    airaProgress.recordAsk();
    if (!preset) quickPrompt = "";
    isAsking = true;
    try {
      const reply = await planAiraTurn(text, {
        brainMode: "classifier",
        isAuthed: !!$store.isAuthed,
        rewardPerChallenge,
        nextDecreaseLabel,
        activeMainersNetwork: null,
      });
      flashSpeech(reply.answer, reply.mood, reply.action, 7500, reply.actionCard ?? null, fromVoice);
    } finally {
      isAsking = false;
    }
  }

  function handleCta() {
    if (ctaTarget === "topup") {
      onReviveClick();
    }
  }

  onMount(async () => {
    checkInAwarded = airaProgress.recordCheckIn();
    try {
      const data = await TokenRewardsService.fetchTokenRewardsData();
      const entries = data.data.filter(
        (entry) => entry.quarter !== "Q2 2025" && entry.quarter !== ""
      );
      const resolved = resolveRewardSchedule(entries, new Date());
      rewardPerChallenge = resolved.rewardPerChallenge;
      nextDecreaseLabel = resolved.nextDecreaseDate
        ? formatRewardDecreaseWhen(resolved.nextDecreaseDate)
        : "";
    } catch {
      // ignore offline/uninitialized reward fetch
    }
  });
</script>

<div class="relative overflow-hidden rounded-2xl border border-[#29CCFD]/20 bg-agent-surface shadow-[0_20px_50px_-28px_rgba(41,204,253,0.35)]">
  <div class="pointer-events-none absolute inset-0" aria-hidden="true">
    <div class="absolute -top-20 -left-12 h-48 w-48 rounded-full bg-[#29CCFD]/12 blur-3xl"></div>
    <div class="absolute -bottom-20 right-0 h-48 w-48 rounded-full bg-agent-purple/20 blur-3xl"></div>
  </div>

  <div class="relative grid grid-cols-1 md:grid-cols-[220px_minmax(0,1fr)] items-center gap-4 p-4 sm:p-5">
    <!-- 3D Aira Stage -->
    <div class="relative rounded-xl border border-white/8 bg-[#09080f]/80 overflow-hidden">
      <Aira3DCanvas
        bind:this={airaCanvas}
        mood={activeMood}
        {speaking}
        cameraPreset="hero"
        heightClass="h-52 md:h-56"
        interactiveHint={true}
        on:interact={handleCanvasInteract}
      />
      <div class="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full border border-white/10 bg-black/55 backdrop-blur-md px-2 py-0.5 text-[10px] font-semibold text-white">
        <span class="h-1.5 w-1.5 rounded-full bg-[#29CCFD] animate-pulse"></span>
        <span>Aira 3D</span>
      </div>
    </div>

    <!-- Personality, Fleet Status & Quick Commands -->
    <div class="flex flex-col gap-3 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="inline-flex items-center gap-1.5 rounded-full border border-[#FFC943]/30 bg-[#FFC943]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFC943]">
            <Sparkles class="w-3 h-3" />
            Lv.{$airaLevelInfo.level} · {$airaLevelInfo.title}
          </span>
          <span class="inline-flex items-center gap-1 rounded-full border border-orange-400/25 bg-orange-500/10 px-2 py-0.5 text-[11px] font-medium text-orange-300">
            <Flame class="w-3 h-3" />
            {$airaProgress.streakDays}d streak
          </span>
          {#if checkInAwarded}
            <span class="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
              +25 Daily Spark XP
            </span>
          {/if}
          {#if guardrailTriggered}
            <button
              type="button"
              on:click={() => submitQuickPrompt("daily briefing")}
              class="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 text-[10px] font-medium text-amber-300 hover:bg-amber-500/25 transition-colors"
            >
              <ShieldAlert class="w-3 h-3" />
              <span>&lt;{$airaProgress.runwayAlertDays}d Alert</span>
            </button>
          {/if}
        </div>

        <a
          use:link
          href="/aira"
          class="inline-flex items-center gap-1 text-[11px] font-medium text-[#29CCFD] hover:text-white transition-colors no-underline"
        >
          <span>Open Aira Studio</span>
          <ArrowUpRight class="w-3.5 h-3.5" />
        </a>
      </div>

      <!-- Speech Bubble -->
      <div class="rounded-xl border border-white/10 bg-white/4 px-3.5 py-3">
        <p class="text-sm leading-relaxed text-gray-100 whitespace-pre-line">
          “{speechText}”
        </p>

        {#if activeActionCard}
          <AiraActionCardView
            card={activeActionCard}
            onSuccessEmote={() => airaCanvas?.triggerEmote("roll")}
            onCardUpdated={(next) => (activeActionCard = next)}
          />
        {:else if ctaLabel && ctaTarget}
          <div class="mt-2.5 flex flex-wrap items-center gap-2">
            {#if ctaTarget === "marketplace"}
              <a
                use:link
                href="/marketplace"
                class="agent-btn-neon agent-btn-neon-pink h-8! px-3! text-xs! no-underline"
              >
                <Zap class="w-3.5 h-3.5" />
                <span>{ctaLabel}</span>
              </a>
            {:else if ctaTarget === "topup"}
              <button
                type="button"
                on:click={handleCta}
                class="agent-btn-neon h-8! px-3! text-xs!"
              >
                <Zap class="w-3.5 h-3.5" />
                <span>{ctaLabel}</span>
              </button>
            {/if}
          </div>
        {/if}
      </div>

      <!-- Quick Emotes & Ask Aira -->
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          on:click={() =>
            triggerQuickEmote(
              "dance",
              "dance",
              "PARTY PARROT ENGAGED! Keep those cycles humming!"
            )}
          class="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/4 hover:bg-[#62e22b]/15 hover:border-[#62e22b]/35 px-2.5 py-1 text-[11px] font-medium text-gray-300 hover:text-white transition-colors"
        >
          <Music class="w-3 h-3 text-[#62e22b]" />
          <span>Party</span>
        </button>

        <button
          type="button"
          on:click={() =>
            triggerQuickEmote(
              "roll",
              "celebrate",
              "WOOO! 360° macaw barrel roll! Let's ignite funnAI!"
            )}
          class="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/4 hover:bg-[#FFC943]/15 hover:border-[#FFC943]/35 px-2.5 py-1 text-[11px] font-medium text-gray-300 hover:text-white transition-colors"
        >
          <RotateCw class="w-3 h-3 text-[#FFC943]" />
          <span>Barrel Roll</span>
        </button>

        <button
          type="button"
          on:click={() => submitQuickPrompt("optimize my fleet performance")}
          class="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/4 hover:bg-[#29CCFD]/15 hover:border-[#29CCFD]/35 px-2.5 py-1 text-[11px] font-medium text-gray-300 hover:text-white transition-colors"
        >
          <Sparkles class="w-3 h-3 text-[#29CCFD]" />
          <span>Coach Me</span>
        </button>

        <button
          type="button"
          on:click={() => submitQuickPrompt("roast my fleet")}
          class="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/4 hover:bg-[#FF223E]/15 hover:border-[#FF223E]/35 px-2.5 py-1 text-[11px] font-medium text-gray-300 hover:text-white transition-colors"
        >
          <MessageCircle class="w-3 h-3 text-[#FF223E]" />
          <span>Roast Fleet</span>
        </button>

        <button
          type="button"
          on:click={() => submitQuickPrompt("next reward drop")}
          class="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/4 hover:bg-[#29CCFD]/15 hover:border-[#29CCFD]/35 px-2.5 py-1 text-[11px] font-medium text-gray-300 hover:text-white transition-colors"
        >
          <Sparkles class="w-3 h-3 text-[#29CCFD]" />
          <span>Reward Drop</span>
        </button>
      </div>

      <form
        class="flex items-center gap-2"
        on:submit|preventDefault={() => submitQuickPrompt()}
      >
        <input
          type="text"
          bind:value={quickPrompt}
          placeholder={isListening ? "Listening… speak to Aira" : "Ask Aira about your fleet, PoAIW, or tell her to dance…"}
          class="flex-1 min-w-0 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:border-[#29CCFD]/50 focus:outline-none"
        />
        {#if speechInputSupported}
          <button
            type="button"
            on:click={toggleCompanionMic}
            title={isListening ? "Stop mic" : "Talk to Aira by voice"}
            class="shrink-0 rounded-xl border p-1.5 transition-colors {isListening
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
          type="button"
          on:click={toggleCompanionVoice}
          title={voiceEnabled ? "Mute spoken Aira replies" : "Speak Aira replies aloud"}
          class="shrink-0 rounded-xl border p-1.5 transition-colors {voiceEnabled
            ? 'border-[#29CCFD]/45 bg-[#29CCFD]/15 text-[#29CCFD]'
            : 'border-white/10 bg-white/5 text-gray-400 hover:text-white'}"
        >
          {#if voiceEnabled}
            <Volume2 class="w-3.5 h-3.5" />
          {:else}
            <VolumeX class="w-3.5 h-3.5" />
          {/if}
        </button>
        <button
          type="submit"
          class="shrink-0 rounded-xl border border-[#29CCFD]/35 bg-[#29CCFD]/15 hover:bg-[#29CCFD]/25 px-3 py-1.5 text-xs font-semibold text-[#29CCFD] transition-colors"
        >
          Ask
        </button>
      </form>
    </div>
  </div>
</div>
