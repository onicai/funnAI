<script lang="ts">
  import { link, router } from 'svelte-spa-router';
  import {
    Bot,
    Sparkles,
    LayoutDashboard,
    Wallet,
    ShoppingCart,
    LayoutGrid,
  } from '@lucide/svelte';

  let { closeSidebar = () => {} }: { closeSidebar?: () => void } = $props();

  const currentPath = $derived(router.location);

  const navItems = [
    { href: '/', label: 'mAIners', icon: Bot },
    { href: '/aira', label: 'Aira 3D', icon: Sparkles },
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/wallet', label: 'Wallet', icon: Wallet },
    { href: '/marketplace', label: 'Marketplace', icon: ShoppingCart },
    { href: '/store', label: 'App Store', icon: LayoutGrid },
  ];
</script>

<div class="sidebar-header font-sans flex flex-col h-full min-h-0 bg-transparent">
  <div class="px-5 pt-5 pb-4">
    <a
      use:link
      href="/"
      class="brand-mark inline-flex items-center gap-2.5 no-underline group"
      onclick={closeSidebar}
      aria-label="funnAI home"
    >
      <img
        src="/aira-parrot.png"
        alt="Aira mascot"
        class="w-9 h-9 object-contain transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 drop-shadow-[0_4px_12px_rgba(41,204,253,0.35)]"
      />
      <span class="brand-mark-text font-fredoka text-[1.65rem] font-semibold tracking-tight text-white leading-none">
        funn<span class="text-[#29CCFD]">AI</span>
      </span>
    </a>
  </div>

  <nav class="flex-1 min-h-0 px-3 pb-3 overflow-y-auto overscroll-contain" aria-label="Primary">
    <ul class="space-y-0.5">
      {#each navItems as item}
        {@const active = currentPath === item.href}
        <li>
          <a
            use:link
            href={item.href}
            class="nav-item group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] tracking-tight transition-colors duration-200 cursor-pointer
              {active
                ? 'font-medium bg-white/[0.07] text-white'
                : 'font-normal text-gray-500 hover:bg-white/5 hover:text-gray-200'}"
            aria-current={active ? 'page' : undefined}
            onclick={closeSidebar}
          >
            {#if active}
              <span
                class="nav-active-rail absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-agent-purple"
                aria-hidden="true"
              ></span>
            {/if}
            <svelte:component
              this={item.icon}
              class="nav-item-icon w-[18px] h-[18px] shrink-0 stroke-[1.6] transition-all duration-200
                {active
                  ? 'text-agent-purple'
                  : 'text-gray-600 group-hover:text-agent-purple group-hover:scale-110'}"
            />
            <span class="leading-none">{item.label}</span>
          </a>
        </li>
      {/each}
    </ul>
  </nav>

  <div class="shrink-0 px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-white/6">
    <div class="rounded-2xl border border-white/8 bg-linear-to-b from-white/4 to-transparent p-3">
      <div class="px-1 mb-3">
        <p class="text-[10px] font-medium uppercase tracking-[0.14em] text-gray-500">Connect</p>
        <p class="mt-1 text-[12px] leading-snug text-gray-500">Community & support</p>
      </div>

      <a
        href="https://oc.app/community/mepna-eqaaa-aaaar-bclua-cai/channel/2881126157/?ref=mwte3-ciaaa-aaaaf-ad7aq-cai"
        target="_blank"
        rel="noopener noreferrer"
        class="group flex items-center gap-3 rounded-xl border border-agent-purple/25 bg-agent-purple/12 px-3 py-2.5 transition-all duration-200 hover:border-agent-purple/45 hover:bg-agent-purple/18"
        aria-label="Open support community"
        onclick={closeSidebar}
      >
        <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/6 text-[#c4b5fd]">
          <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
          </svg>
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-[13px] font-medium tracking-tight text-white leading-none">Support</span>
          <span class="mt-1 block text-[11px] text-gray-400 leading-none">OpenChat community</span>
        </span>
        <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 shrink-0 text-gray-500 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#c4b5fd]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
        </svg>
      </a>

      <div class="mt-2.5 grid grid-cols-2 gap-2">
        <a
          href="https://www.onicai.com/"
          target="_blank"
          rel="noopener noreferrer"
          class="group flex items-center gap-2 rounded-xl border border-white/10 bg-white/3 px-2.5 py-2 text-gray-400 transition-colors hover:border-agent-purple/35 hover:bg-agent-purple/10 hover:text-gray-200"
          aria-label="onicai website"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 shrink-0 text-gray-500 group-hover:text-[#a78bfa] transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <circle cx="12" cy="12" r="9" stroke-width="1.75"/>
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 12h18"/>
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 3c-2.5 3-2.5 9 0 18"/>
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 3c2.5 3 2.5 9 0 18"/>
          </svg>
          <span class="text-[11px] font-medium leading-none tracking-tight">Website</span>
        </a>
        <a
          href="https://x.com/onicaiHQ"
          target="_blank"
          rel="noopener noreferrer"
          class="group flex items-center gap-2 rounded-xl border border-white/10 bg-white/3 px-2.5 py-2 text-gray-400 transition-colors hover:border-agent-purple/35 hover:bg-agent-purple/10 hover:text-gray-200"
          aria-label="onicai on X"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 shrink-0 text-gray-500 group-hover:text-[#a78bfa] transition-colors" fill="currentColor" viewBox="0 0 24 24">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
          </svg>
          <span class="text-[11px] font-medium leading-none tracking-tight">X / Twitter</span>
        </a>
      </div>
    </div>
  </div>
</div>
