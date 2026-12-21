import { derived, writable } from "svelte/store";

export type AiraMood =
  | "idle"
  | "excited"
  | "celebrate"
  | "dance"
  | "hungry"
  | "sleepy";

export type AiraAction = "squawk" | "flap" | "roll" | "dance" | "celebrate";

export type CameraPreset = "hero" | "closeup" | "flight" | "side";

export type BurnTier = "Low" | "Medium" | "High" | "VeryHigh";

export const DAILY_BURN_TRILLIONS: Record<BurnTier, number> = {
  Low: 1,
  Medium: 2,
  High: 4,
  VeryHigh: 6,
};

export interface FleetAgentSummary {
  id: string;
  name: string;
  uiStatus: string;
  cycleBalance: number;
  burnedCycles: number;
  cyclesBurnRateSetting: string;
  runwayDays: number | null;
}

export interface FleetSnapshot {
  loaded: boolean;
  total: number;
  active: number;
  inactive: number;
  settingUp: number;
  lowRunwayCount: number;
  lowestRunwayDays: number | null;
  lowestRunwayName: string | null;
  lowestRunwayId: string | null;
  totalCyclesT: number;
  totalBurnedCyclesT: number;
  dailyBurnT: number;
  burnDistribution: Record<BurnTier, number>;
}

export interface AiraProgressState {
  bondXp: number;
  pokes: number;
  streakDays: number;
  lastCheckInDate: string | null;
  sharedSnapshotCount: number;
  askedCount: number;
  topUpCount: number;
  runwayAlertDays: number | null;
  preferredLlmCanisterId: string;
}

const PROGRESS_STORAGE_KEY = "funnai.aira.progress.v1";

const DEFAULT_FLEET: FleetSnapshot = {
  loaded: false,
  total: 0,
  active: 0,
  inactive: 0,
  settingUp: 0,
  lowRunwayCount: 0,
  lowestRunwayDays: null,
  lowestRunwayName: null,
  lowestRunwayId: null,
  totalCyclesT: 0,
  totalBurnedCyclesT: 0,
  dailyBurnT: 0,
  burnDistribution: { Low: 0, Medium: 0, High: 0, VeryHigh: 0 },
};

const DEFAULT_PROGRESS: AiraProgressState = {
  bondXp: 15,
  pokes: 0,
  streakDays: 1,
  lastCheckInDate: null,
  sharedSnapshotCount: 0,
  askedCount: 0,
  topUpCount: 0,
  runwayAlertDays: 3,
  preferredLlmCanisterId: "",
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayIso(): string {
  return new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
}

function readProgress(): AiraProgressState {
  if (typeof localStorage === "undefined") return { ...DEFAULT_PROGRESS };
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

function persistProgress(state: AiraProgressState): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function estimateAgentRunwayDays(
  cycleBalanceRaw: number,
  burnRateSetting: string
): number | null {
  if (!Number.isFinite(cycleBalanceRaw) || cycleBalanceRaw <= 0) return 0;
  const tier = (burnRateSetting in DAILY_BURN_TRILLIONS
    ? burnRateSetting
    : "Medium") as BurnTier;
  const dailyCycles = DAILY_BURN_TRILLIONS[tier] * 1_000_000_000_000;
  return cycleBalanceRaw / dailyCycles;
}

export function formatRunwayLabel(days: number | null): string {
  if (days === null) return "—";
  if (days <= 0) return "Empty";
  if (days < 1 / 24) return "<1h left";
  if (days < 1) return `~${Math.max(1, Math.round(days * 24))}h left`;
  if (days < 10) return `~${days.toFixed(1)}d left`;
  return `~${Math.round(days)}d left`;
}

export const fleetSnapshot = writable<FleetSnapshot>({ ...DEFAULT_FLEET });

function createAiraProgressStore() {
  const { subscribe, update, set } = writable<AiraProgressState>(readProgress());

  const mutate = (fn: (prev: AiraProgressState) => AiraProgressState) => {
    update((prev) => {
      const next = fn(prev);
      persistProgress(next);
      return next;
    });
  };

  return {
    subscribe,
    recordCheckIn(): boolean {
      const today = todayIso();
      let awarded = false;
      mutate((prev) => {
        if (prev.lastCheckInDate === today) return prev;
        awarded = true;
        const continued = prev.lastCheckInDate === yesterdayIso();
        return {
          ...prev,
          streakDays: continued ? prev.streakDays + 1 : 1,
          lastCheckInDate: today,
          bondXp: prev.bondXp + 25,
        };
      });
      return awarded;
    },
    recordPoke(): void {
      mutate((prev) => ({
        ...prev,
        pokes: prev.pokes + 1,
        bondXp: prev.bondXp + 5,
      }));
    },
    recordAsk(): void {
      mutate((prev) => ({
        ...prev,
        askedCount: prev.askedCount + 1,
        bondXp: prev.bondXp + 10,
      }));
    },
    recordShare(): void {
      mutate((prev) => ({
        ...prev,
        sharedSnapshotCount: prev.sharedSnapshotCount + 1,
        bondXp: prev.bondXp + 30,
      }));
    },
    recordTopUp(): void {
      mutate((prev) => ({
        ...prev,
        topUpCount: prev.topUpCount + 1,
        bondXp: prev.bondXp + 50,
      }));
    },
    setRunwayAlertDays(days: number | null): void {
      mutate((prev) => ({
        ...prev,
        runwayAlertDays: days,
      }));
    },
    setPreferredLlmCanisterId(canisterId: string): void {
      mutate((prev) => ({
        ...prev,
        preferredLlmCanisterId: canisterId.trim(),
      }));
    },
    reset(): void {
      const fresh = { ...DEFAULT_PROGRESS };
      persistProgress(fresh);
      set(fresh);
    },
  };
}

export const airaProgress = createAiraProgressStore();

export const airaLevelInfo = derived(airaProgress, ($progress) => {
  const level = Math.floor($progress.bondXp / 100) + 1;
  const currentLevelXp = $progress.bondXp % 100;
  const titles = [
    "Hatchling",
    "Signal Scout",
    "Canister Spark",
    "Swarm Pilot",
    "PoAIW Ace",
    "Overdrive Parrot",
  ];
  const title = titles[Math.min(level - 1, titles.length - 1)];
  return {
    level,
    title,
    currentLevelXp,
    nextLevelXp: 100,
    totalXp: $progress.bondXp,
  };
});

export function updateFleetSnapshotFromAgents(agents: any[]): void {
  const burnDistribution: Record<BurnTier, number> = {
    Low: 0,
    Medium: 0,
    High: 0,
    VeryHigh: 0,
  };

  let active = 0;
  let inactive = 0;
  let settingUp = 0;
  let lowRunwayCount = 0;
  let lowestRunwayDays: number | null = null;
  let lowestRunwayName: string | null = null;
  let lowestRunwayId: string | null = null;
  let totalCycles = 0;
  let totalBurned = 0;
  let dailyBurnT = 0;

  for (const agent of agents || []) {
    if (!agent?.id) continue;
    if (agent.uiStatus === "active") active += 1;
    else if (agent.uiStatus === "setting-up") settingUp += 1;
    else if (agent.uiStatus === "inactive") inactive += 1;

    const setting = (
      agent.cyclesBurnRateSetting in DAILY_BURN_TRILLIONS
        ? agent.cyclesBurnRateSetting
        : "Medium"
    ) as BurnTier;
    burnDistribution[setting] += 1;

    const balance = Number(agent.cycleBalance || 0);
    const burned = Number(agent.burnedCycles || 0);
    totalCycles += balance;
    totalBurned += burned;

    if (agent.uiStatus === "active") {
      dailyBurnT += DAILY_BURN_TRILLIONS[setting];
      const runway = estimateAgentRunwayDays(balance, setting);
      if (runway !== null) {
        if (runway < 3) lowRunwayCount += 1;
        if (lowestRunwayDays === null || runway < lowestRunwayDays) {
          lowestRunwayDays = runway;
          lowestRunwayName = agent.name || agent.id;
          lowestRunwayId = agent.id;
        }
      }
    }
  }

  fleetSnapshot.set({
    loaded: true,
    total: (agents || []).filter((a) => !!a?.id).length,
    active,
    inactive,
    settingUp,
    lowRunwayCount,
    lowestRunwayDays,
    lowestRunwayName,
    lowestRunwayId,
    totalCyclesT: totalCycles / 1_000_000_000_000,
    totalBurnedCyclesT: totalBurned / 1_000_000_000_000,
    dailyBurnT,
    burnDistribution,
  });
}

export function deriveFleetMood(snapshot: FleetSnapshot): AiraMood {
  if (!snapshot.loaded || snapshot.total === 0) return "idle";
  if (snapshot.active === 0 && snapshot.inactive > 0) return "sleepy";
  if (snapshot.inactive > 0 || snapshot.lowRunwayCount > 0) return "hungry";
  if (snapshot.burnDistribution.High + snapshot.burnDistribution.VeryHigh > 0) {
    return "excited";
  }
  return "idle";
}
