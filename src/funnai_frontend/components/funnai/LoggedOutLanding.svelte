<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { link } from "svelte-spa-router";
  import {
    Music,
    RotateCw,
    Sparkles,
    ArrowUpRight,
    Mic,
    MicOff,
    Volume2,
    VolumeX,
    MessageCircle,
  } from "@lucide/svelte";
  import InternetIdentityButton from "../login/InternetIdentityButton.svelte";
  import NfidButton from "../login/NfidButton.svelte";
  import Aira3DCanvas from "../aira/Aira3DCanvas.svelte";
  import { DailyMetricsService } from "../../helpers/DailyMetricsService";
  import { pickRandomLandingQuip, getPokeLine } from "../../helpers/airaPersonality";
  import { planAiraTurn } from "../../helpers/airaCommandEngine";
  import {
    isSpeechInputSupported,
    playParrotChirp,
    speakWithAira,
    startVoiceListening,
    stopVoiceSpeech,
  } from "../../helpers/airaVoice";
  import { airaProgress, type AiraAction, type AiraMood } from "../../stores/airaStore";

  let loading = "";
  let metricsLoading = true;
  let activeMainers: number | null = null;
  let funnaiIndex: number | null = null;
  let auraEl: HTMLImageElement | null = null;
  let auraReady = false;

  let airaCanvas: Aira3DCanvas;
  let airaMood: AiraMood = "excited";
  let airaSpeaking = false;
  let airaSpeech = "Squawk! I'm Aira — back in real 3D to ignite Proof-of-AI-Work!";
  let quipIndex = 0;
  let speakTimer: ReturnType<typeof setTimeout> | null = null;
  let quipInterval: ReturnType<typeof setInterval> | null = null;

  let landingPrompt = "";
  let landingAsking = false;
  let landingVoiceEnabled = false;
  let landingListening = false;
  let landingVoiceController: { stop: () => void } | null = null;
  const speechInputSupported = isSpeechInputSupported();
  const LANDING_PROMPTS = [
    "How does PoAIW work?",
    "I have 15 ICP, best move?",
    "Do a barrel roll!",
  ];

  const toggleModal = () => {};

  function revealAura(img: HTMLImageElement) {
    if (auraReady) return;
    const show = () => {
      auraReady = true;
    };
    if (typeof img.decode === "function") {
      img.decode().then(show).catch(show);
    } else {
      show();
    }
  }

  function handleAuraLoad(event: Event) {
    revealAura(event.currentTarget as HTMLImageElement);
  }

  function speakLine(text: string, mood: AiraMood, action?: AiraAction, forceVoice = false) {
    airaSpeech = text;
    airaMood = mood;
    airaSpeaking = true;
    if (action) airaCanvas?.triggerEmote(action);
    if (speakTimer) clearTimeout(speakTimer);
    if (landingVoiceEnabled || forceVoice) {
      speakWithAira(text, {
        chirp: action === "roll" ? "cheer" : "chirp",
        onStart: () => {
          airaSpeaking = true;
        },
        onEnd: () => {
          airaSpeaking = false;
        },
      });
    } else {
      speakTimer = setTimeout(() => {
        airaSpeaking = false;
      }, 1500);
    }
  }

  function toggleLandingVoice() {
    landingVoiceEnabled = !landingVoiceEnabled;
    if (!landingVoiceEnabled) {
      stopVoiceSpeech();
      airaSpeaking = false;
    } else {
      playParrotChirp("cheer");
    }
  }

  async function askLandingAira(preset?: string, fromVoice = false) {
    const q = (preset ?? landingPrompt).trim();
    if (!q || landingAsking) return;
    if (!preset) landingPrompt = "";
    landingAsking = true;
    if (quipInterval) {
      clearInterval(quipInterval);
      quipInterval = null;
    }
    try {
      const reply = await planAiraTurn(q, {
        brainMode: "classifier",
        isAuthed: false,
        rewardPerChallenge: null,
        nextDecreaseLabel: "",
        activeMainersNetwork: activeMainers,
      });
      speakLine(reply.answer, reply.mood, reply.action, fromVoice);
    } finally {
      landingAsking = false;
    }
  }

  function toggleLandingMic() {
    if (!speechInputSupported) return;
    if (landingListening && landingVoiceController) {
      landingVoiceController.stop();
      landingListening = false;
      return;
    }
    landingVoiceController = startVoiceListening({
      onInterim: (t) => {
        landingPrompt = t;
      },
      onFinal: (spoken) => {
        landingListening = false;
        landingPrompt = spoken;
        if (!landingVoiceEnabled) landingVoiceEnabled = true;
        askLandingAira(spoken, true);
      },
      onError: () => {
        landingListening = false;
      },
      onEnd: () => {
        landingListening = false;
        landingVoiceController = null;
      },
    });
    if (landingVoiceController) landingListening = true;
  }

  function handleAiraInteract(event: CustomEvent<{ action: AiraAction }>) {
    airaProgress.recordPoke();
    const nextMood: AiraMood =
      event.detail.action === "dance"
        ? "dance"
        : event.detail.action === "roll"
        ? "celebrate"
        : "excited";
    speakLine(getPokeLine($airaProgress.pokes), nextMood, event.detail.action);
  }

  onMount(async () => {
    if (auraEl && auraEl.complete && auraEl.naturalWidth > 0) {
      revealAura(auraEl);
    }

    try {
      const latest = await DailyMetricsService.getLatestMetrics();
      if (latest) {
        activeMainers = latest.mainers.totals.active;
        funnaiIndex = latest.system_metrics.funnai_index * 100;
        const firstQuip = pickRandomLandingQuip(activeMainers, funnaiIndex, 0);
        airaSpeech = firstQuip.text;
        airaMood = firstQuip.mood;
      }
    } catch (err) {
      console.warn("Logged-out landing metrics unavailable:", err);
    } finally {
      metricsLoading = false;
    }

    quipInterval = setInterval(() => {
      quipIndex += 1;
      const next = pickRandomLandingQuip(activeMainers, funnaiIndex, quipIndex);
      airaSpeech = next.text;
      airaMood = next.mood;
    }, 8500);
  });

  onDestroy(() => {
    if (speakTimer) clearTimeout(speakTimer);
    if (quipInterval) clearInterval(quipInterval);
  });
</script>

<section class="relative mx-auto w-full max-w-5xl px-2 sm:px-0 pt-4 sm:pt-8 pb-16 sm:pb-24 min-h-112 sm:min-h-136">
  <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <img
      bind:this={auraEl}
      src="/landing-aura.jpg"
      alt=""
      width="1024"
      height="635"
      decoding="async"
      on:load={handleAuraLoad}
      class="landing-aura absolute left-1/2 bottom-0 w-[160%] max-w-none -translate-x-1/2 translate-y-[4%] mix-blend-screen select-none {auraReady ? 'is-ready' : ''}"
    />
    <img
      src="/landing-stars.png"
      alt=""
      class="absolute -top-6 left-[4%] w-40 sm:w-52 mix-blend-screen opacity-80 select-none"
    />
    <img
      src="/landing-stars.png"
      alt=""
      class="absolute top-[8%] right-[2%] w-36 sm:w-48 mix-blend-screen opacity-70 select-none rotate-12"
    />
    <img
      src="/landing-stars.png"
      alt=""
      class="absolute bottom-[28%] left-[8%] w-28 sm:w-36 mix-blend-screen opacity-55 select-none -rotate-6"
    />
    <img
      src="/landing-stars.png"
      alt=""
      class="absolute bottom-[12%] right-[10%] w-32 sm:w-40 mix-blend-screen opacity-65 select-none -rotate-12"
    />
  </div>

  <!-- Relaunch Hero: Headline + Interactive Real-3D Aira Stage -->
  <div class="relative grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
    <div class="lg:col-span-7 text-center lg:text-left">
      <div class="inline-flex items-center gap-2 rounded-full border border-[#29CCFD]/30 bg-[#29CCFD]/10 px-3 py-1 mb-4">
        <span class="h-1.5 w-1.5 rounded-full bg-[#29CCFD] animate-pulse"></span>
        <span class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#29CCFD]">
          Aira is back in 3D · funnAI Relaunch
        </span>
      </div>

      <h1 class="text-[1.95rem] sm:text-4xl lg:text-[2.85rem] font-semibold tracking-tight text-white leading-[1.12]">
        Own your
        <span class="bg-linear-to-r from-[#29CCFD] via-[#c4b5fd] to-[#FFC943] bg-clip-text text-transparent">autonomous agents</span>
        on Proof-of-AI-Work
      </h1>

      <p class="mt-4 sm:mt-5 text-sm sm:text-base font-normal leading-relaxed text-gray-400 max-w-xl mx-auto lg:mx-0">
        Deploy mAIners, compete in on-chain AI challenges, and earn $FUNNAI — with Internet Identity or NFID and no custodial keys.
      </p>

      <!-- Aira Live Speech Bubble + Brain & Voice Chat -->
      <div class="mt-5 rounded-2xl border border-[#29CCFD]/20 bg-agent-surface/85 backdrop-blur-xl px-4 py-3 text-left shadow-[0_18px_40px_-24px_rgba(41,204,253,0.35)] space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#29CCFD]">
              <MessageCircle class="w-3 h-3" />
              <span>Aira says</span>
            </span>
            <button
              type="button"
              on:click={toggleLandingVoice}
              title={landingVoiceEnabled ? "Mute Aira voice replies" : "Let Aira speak replies aloud"}
              class="inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[10px] font-medium transition-colors {landingVoiceEnabled
                ? 'border-[#29CCFD]/45 bg-[#29CCFD]/15 text-[#29CCFD]'
                : 'border-white/10 bg-white/4 text-gray-400 hover:text-white'}"
            >
              {#if landingVoiceEnabled}
                <Volume2 class="w-2.5 h-2.5" />
                <span>Voice On</span>
              {:else}
                <VolumeX class="w-2.5 h-2.5" />
                <span>Voice</span>
              {/if}
            </button>
          </div>
          <a
            use:link
            href="/aira"
            class="inline-flex items-center gap-1 text-[11px] font-medium text-gray-400 hover:text-[#29CCFD] transition-colors no-underline"
          >
            <span>Open 3D Studio</span>
            <ArrowUpRight class="w-3 h-3" />
          </a>
        </div>

        <p class="text-sm text-gray-100 leading-snug whitespace-pre-line">
          “{airaSpeech}”
        </p>

        <div class="flex flex-wrap gap-1.5">
          {#each LANDING_PROMPTS as qp}
            <button
              type="button"
              disabled={landingAsking}
              on:click={() => askLandingAira(qp)}
              class="rounded-lg border border-white/10 bg-white/4 hover:border-[#29CCFD]/40 hover:bg-[#29CCFD]/10 px-2 py-0.5 text-[10px] text-gray-300 hover:text-white transition-colors"
            >
              {qp}
            </button>
          {/each}
        </div>

        <form
          class="flex items-center gap-1.5"
          on:submit|preventDefault={() => askLandingAira()}
        >
          <input
            type="text"
            bind:value={landingPrompt}
            placeholder={landingListening ? "Listening… ask Aira anything" : "Ask Aira about PoAIW, mAIners, or ICP…"}
            class="flex-1 min-w-0 rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:border-[#29CCFD]/50 focus:outline-none"
          />
          {#if speechInputSupported}
            <button
              type="button"
              on:click={toggleLandingMic}
              title={landingListening ? "Stop mic" : "Talk to Aira by voice"}
              class="shrink-0 rounded-xl border p-1.5 transition-colors {landingListening
                ? 'border-[#FF223E]/60 bg-[#FF223E]/20 text-[#FF223E] animate-pulse'
                : 'border-white/10 bg-white/5 text-gray-300 hover:border-[#29CCFD]/40 hover:text-white'}"
            >
              {#if landingListening}
                <MicOff class="w-3.5 h-3.5" />
              {:else}
                <Mic class="w-3.5 h-3.5" />
              {/if}
            </button>
          {/if}
          <button
            type="submit"
            disabled={landingAsking}
            class="shrink-0 rounded-xl border border-[#29CCFD]/35 bg-[#29CCFD]/15 hover:bg-[#29CCFD]/25 px-3 py-1.5 text-xs font-semibold text-[#29CCFD] transition-colors disabled:opacity-50"
          >
            {landingAsking ? "…" : "Ask"}
          </button>
        </form>
      </div>
    </div>

    <!-- Real 3D Aira Stage -->
    <div class="lg:col-span-5">
      <div class="relative overflow-hidden rounded-3xl border border-white/10 bg-agent-surface/75 backdrop-blur-xl shadow-[0_28px_70px_-28px_rgba(41,204,253,0.45)]">
        <div class="pointer-events-none absolute inset-0" aria-hidden="true">
          <div class="absolute -top-12 right-0 h-40 w-40 rounded-full bg-[#29CCFD]/16 blur-3xl"></div>
          <div class="absolute -bottom-12 left-0 h-40 w-40 rounded-full bg-agent-purple/24 blur-3xl"></div>
        </div>

        <Aira3DCanvas
          bind:this={airaCanvas}
          mood={airaMood}
          speaking={airaSpeaking}
          autoRotate={false}
          cameraPreset="hero"
          heightClass="h-72 sm:h-80"
          interactiveHint={true}
          on:interact={handleAiraInteract}
        />

        <!-- Emote Trigger Bar -->
        <div class="relative z-10 flex items-center justify-center gap-2 border-t border-white/6 bg-black/30 px-3 py-2.5">
          <button
            type="button"
            on:click={() =>
              speakLine(
                "*massive macaw wing flare!* Let's ignite funnAI!",
                "excited",
                "flap"
              )}
            class="inline-flex items-center gap-1 rounded-lg border border-[#29CCFD]/30 bg-[#29CCFD]/10 hover:bg-[#29CCFD]/20 px-2.5 py-1 text-[11px] font-medium text-[#29CCFD] transition-colors"
          >
            <Sparkles class="w-3 h-3" />
            <span>Hype</span>
          </button>
          <button
            type="button"
            on:click={() =>
              speakLine(
                "PARTY PARROT MODE! Who's deploying a mAIner today?!",
                "dance",
                "dance"
              )}
            class="inline-flex items-center gap-1 rounded-lg border border-[#62e22b]/30 bg-[#62e22b]/10 hover:bg-[#62e22b]/20 px-2.5 py-1 text-[11px] font-medium text-[#62e22b] transition-colors"
          >
            <Music class="w-3 h-3" />
            <span>Party</span>
          </button>
          <button
            type="button"
            on:click={() =>
              speakLine(
                "WOOO! 360° macaw barrel roll!",
                "celebrate",
                "roll"
              )}
            class="inline-flex items-center gap-1 rounded-lg border border-[#FFC943]/30 bg-[#FFC943]/10 hover:bg-[#FFC943]/20 px-2.5 py-1 text-[11px] font-medium text-[#FFC943] transition-colors"
          >
            <RotateCw class="w-3 h-3" />
            <span>Roll</span>
          </button>
        </div>
      </div>
    </div>
  </div>

  <div class="relative mt-10 sm:mt-12 grid grid-cols-1 xl:grid-cols-[11rem_minmax(0,28rem)_11rem] xl:justify-center gap-3 xl:gap-5 items-start">
    <!-- Floating metric -->
    <div class="order-2 xl:order-1 w-full rounded-2xl border border-white/8 bg-agent-surface/80 backdrop-blur-xl p-4 shadow-[0_18px_40px_-24px_rgba(101,63,197,0.45)] xl:mt-6">
      <div class="flex items-center gap-1.5 mb-3">
        <span class="h-1.5 w-1.5 rounded-full bg-[#a78bfa] animate-pulse"></span>
        <p class="text-[10px] font-medium uppercase tracking-[0.14em] text-gray-400">Live network</p>
      </div>
      <p class="text-[11px] text-gray-500">Active mAIners</p>
      <p class="mt-1 text-3xl font-semibold tracking-tight text-white tabular-nums leading-8 min-h-8">
        {#if metricsLoading}
          <span class="agent-metric-pulse w-[4ch]" aria-hidden="true"></span>
        {:else}
          {(activeMainers ?? 0).toLocaleString()}
        {/if}
      </p>
    </div>

    <!-- Connect module — identity options on-page, not in a dropdown -->
    <div class="order-1 xl:order-2 relative overflow-hidden rounded-2xl border border-white/8 bg-agent-surface/85 backdrop-blur-xl shadow-[0_24px_64px_-28px_rgba(101,63,197,0.4)]">
      <div class="pointer-events-none absolute inset-0">
        <div class="absolute -top-16 left-1/2 h-32 w-56 -translate-x-1/2 rounded-full bg-agent-purple/20 blur-3xl"></div>
      </div>

      <div class="relative p-4 sm:p-5">
        <p class="agent-eyebrow mb-3">Connect</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <InternetIdentityButton bind:loading {toggleModal} />
          <NfidButton bind:loading {toggleModal} />
        </div>
      </div>

      <div class="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-t border-white/6 px-4 sm:px-5 py-3.5">
        <p class="text-sm font-medium text-[#c4b5fd]">
          ✓ Ready to deploy mAIners
        </p>
        <p class="text-[11px] text-gray-500">
          End-to-end identity · no custodial keys
        </p>
      </div>
    </div>

    <!-- Floating chips -->
    <div class="order-3 flex flex-wrap xl:flex-col gap-2 justify-center xl:items-end xl:mt-10">
      <span class="inline-flex items-center rounded-xl border border-white/8 bg-agent-surface/80 backdrop-blur-xl px-3.5 py-2 text-[12px] font-medium text-gray-200 shadow-[0_12px_28px_-18px_rgba(0,0,0,0.65)]">
        Proof-of-AI-Work
      </span>
      <span class="inline-flex items-center rounded-xl border border-white/8 bg-agent-surface/80 backdrop-blur-xl px-3.5 py-2 text-[12px] font-medium text-gray-200 xl:translate-x-2">
        On-chain identity
      </span>
      <span class="inline-flex items-center rounded-xl border border-white/8 bg-agent-surface/80 backdrop-blur-xl px-3.5 py-2 text-[12px] font-medium text-gray-200">
        {#if metricsLoading}
          Internet Computer
        {:else if funnaiIndex !== null}
          FunnAI Index {funnaiIndex.toFixed(1)}%
        {:else}
          Internet Computer
        {/if}
      </span>
    </div>
  </div>
</section>

<style>
  .landing-aura {
    opacity: 0;
    transition: opacity 0.85s ease-out;
  }

  .landing-aura.is-ready {
    opacity: 1;
  }
</style>
