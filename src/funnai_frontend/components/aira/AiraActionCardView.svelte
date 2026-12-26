<script lang="ts">
  import { push } from "svelte-spa-router";
  import { Zap } from "@lucide/svelte";
  import {
    executeBurnRateAction,
    executeTopUpAction,
    type AiraActionCard,
  } from "../../helpers/airaCommandEngine";

  export let card: AiraActionCard;
  export let onSuccessEmote: () => void = () => {};
  export let onCardUpdated: (next: AiraActionCard) => void = () => {};

  function updateCard(next: AiraActionCard) {
    card = next;
    onCardUpdated(next);
  }

  async function handleBurnConfirm() {
    if (card.kind !== "set_burn_rate") return;
    updateCard({ ...card, status: "running" });
    const res = await executeBurnRateAction(card);
    updateCard({
      ...card,
      status: res.ok ? "success" : "error",
      resultText: res.message,
    });
    if (res.ok) onSuccessEmote();
  }

  async function handleTopUpConfirm() {
    if (card.kind !== "top_up_icp") return;
    updateCard({ ...card, status: "running", progressItems: [] });
    try {
      const res = await executeTopUpAction(card, (item) => {
        if (card.kind !== "top_up_icp") return;
        const idx = card.progressItems.findIndex((x) => x.id === item.id);
        const nextItems = [...card.progressItems];
        if (idx >= 0) nextItems[idx] = item;
        else nextItems.push(item);
        updateCard({ ...card, progressItems: nextItems });
      });
      if (card.kind === "top_up_icp") {
        updateCard({
          ...card,
          status: res.ok ? "success" : "error",
          resultText: res.message,
        });
      }
      if (res.ok) onSuccessEmote();
    } catch (err) {
      if (card.kind === "top_up_icp") {
        updateCard({
          ...card,
          status: "error",
          resultText: err instanceof Error ? err.message : "Top-up failed.",
        });
      }
    }
  }
</script>

{#if card.kind === "set_burn_rate"}
  <div class="mt-2.5 rounded-xl border border-white/12 bg-black/40 p-2.5 space-y-2">
    <div class="flex flex-wrap items-center justify-between gap-1 text-[11px]">
      <span class="font-semibold text-white">
        Target: {card.targets.map((t) => `#${t.index}`).join(", ")}
      </span>
      <span class="rounded-md bg-[#29CCFD]/15 px-2 py-0.5 text-[10px] font-semibold text-[#29CCFD]">
        Burn → {card.burnTier}
      </span>
    </div>
    {#if card.cooldownMessages.length > 0}
      <p class="text-[11px] text-amber-300">
        {card.cooldownMessages.join(" · ")}
      </p>
    {/if}
    {#if card.resultText}
      <p class="text-[11px] {card.status === 'error' ? 'text-red-300' : 'text-emerald-300'}">
        {card.resultText}
      </p>
    {/if}
    {#if card.status !== "success"}
      <button
        type="button"
        disabled={card.status === "running" || card.cooldownMessages.length > 0}
        on:click={handleBurnConfirm}
        class="w-full rounded-lg bg-[#29CCFD]/20 hover:bg-[#29CCFD]/30 border border-[#29CCFD]/40 px-3 py-1.5 text-[11px] font-semibold text-[#29CCFD] transition-colors disabled:opacity-50"
      >
        {#if card.status === "running"}
          Updating Canister…
        {:else if card.requiresFunnaiUnlock}
          Open Mainers for VeryHigh Unlock
        {:else}
          Confirm Burn Rate Change
        {/if}
      </button>
    {/if}
  </div>
{:else if card.kind === "top_up_icp"}
  <div class="mt-2.5 rounded-xl border border-white/12 bg-black/40 p-2.5 space-y-2">
    <div class="flex flex-wrap items-center justify-between gap-1 text-[11px]">
      <span class="font-semibold text-white">
        Top up {card.targets.map((t) => `#${t.index}`).join(", ")}
      </span>
      <span class="text-gray-400">
        Wallet: {(Number(card.icpBalanceE8s) / 100_000_000).toFixed(3)} ICP
      </span>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">
      {#each ["0.5", "1", "2", "5"] as amt}
        <button
          type="button"
          disabled={card.status === "running" || card.status === "success"}
          on:click={() =>
            card.kind === "top_up_icp" &&
            updateCard({
              ...card,
              amountPerMainer: amt,
              cyclesEstimatePerMainer: `${(card.cyclesPerIcpT * Number(amt)).toFixed(2)}T`,
            })}
          class="rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors {card.amountPerMainer === amt
            ? 'border-[#FFC943]/50 bg-[#FFC943]/20 text-[#FFC943]'
            : 'border-white/10 bg-white/5 text-gray-300 hover:text-white'}"
        >
          {amt} ICP
        </button>
      {/each}
      <span class="ml-auto text-[10px] text-emerald-300">
        ~{card.cyclesEstimatePerMainer}/ea
      </span>
    </div>
    {#if card.progressItems.length > 0}
      <div class="space-y-1">
        {#each card.progressItems as item}
          <div class="flex items-center justify-between text-[10px] text-gray-300">
            <span>{item.name || item.id.slice(0, 6)}</span>
            <span class="uppercase {item.status === 'success' ? 'text-emerald-300' : item.status === 'error' ? 'text-red-300' : 'text-[#29CCFD]'}">
              {item.status}
            </span>
          </div>
        {/each}
      </div>
    {/if}
    {#if card.resultText}
      <p class="text-[11px] {card.status === 'error' ? 'text-red-300' : 'text-emerald-300'}">
        {card.resultText}
      </p>
    {/if}
    {#if card.status !== "success"}
      <div class="flex gap-1.5">
        <button
          type="button"
          disabled={card.status === "running" || !card.protocolActive || !card.icpToken}
          on:click={handleTopUpConfirm}
          class="flex-1 rounded-lg bg-[#FFC943]/20 hover:bg-[#FFC943]/30 border border-[#FFC943]/40 px-3 py-1.5 text-[11px] font-semibold text-[#FFC943] transition-colors disabled:opacity-50"
        >
          {card.status === "running"
            ? "Sending ICP…"
            : `Confirm ${(Number(card.amountPerMainer) * card.targets.length).toFixed(2)} ICP Total`}
        </button>
        <button
          type="button"
          on:click={() => push("/")}
          class="rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-[10px] text-gray-300"
        >
          Other Tokens
        </button>
      </div>
    {/if}
  </div>
{:else if card.kind === "navigate"}
  <div class="mt-2">
    <button
      type="button"
      on:click={() => card.kind === "navigate" && push(card.route)}
      class="inline-flex items-center gap-1.5 rounded-lg border border-[#29CCFD]/40 bg-[#29CCFD]/15 hover:bg-[#29CCFD]/25 px-3 py-1 text-[11px] font-semibold text-[#29CCFD] transition-colors"
    >
      <Zap class="w-3 h-3" />
      <span>{card.label}</span>
    </button>
  </div>
{/if}
