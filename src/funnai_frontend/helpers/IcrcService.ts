import {
  store,
  canisterIds,
  canisterIDLs
} from "../stores/store";

import { Principal } from "@dfinity/principal";
import { allowanceStore } from "../stores/allowanceStore";
import { createAnonymousActorHelper } from "./utils/actorUtils";

let storeState;
store.subscribe((value) => storeState = value);

const backendCanisterId = canisterIds.backendCanisterId;

// Error types for better handling
const enum ErrorType {
  CORS = "CORS",
  RATE_LIMIT = "RATE_LIMIT",
  NETWORK = "NETWORK",
  AUTH = "AUTH",
  UNKNOWN = "UNKNOWN",
}

export class IcrcService {
  private static readonly MAX_CONCURRENT_REQUESTS = 5;

  private static classifyError(error: any): ErrorType {
    if (!error) return ErrorType.UNKNOWN;
    const message = error.message?.toLowerCase() || "";

    if (
      message.includes("cors") ||
      message.includes("access-control-allow-origin")
    ) {
      return ErrorType.CORS;
    }
    if (message.includes("429") || message.includes("too many requests")) {
      return ErrorType.RATE_LIMIT;
    }
    if (
      message.includes("network") ||
      message.includes("failed to fetch") ||
      message.includes("net::")
    ) {
      return ErrorType.NETWORK;
    }
    if (message.includes("wallet") || message.includes("authentication")) {
      return ErrorType.AUTH;
    }
    return ErrorType.UNKNOWN;
  }

  private static handleError(methodName: string, error: any) {
    console.error(`Error in ${methodName}: `, error);
    const errorType = this.classifyError(error);

    if (errorType === ErrorType.AUTH) {
      throw new Error(
        "Please connect your wallet to proceed with this operation.",
      );
    }

    // Let the retry mechanism handle these types of errors
    if (
      errorType === ErrorType.CORS ||
      errorType === ErrorType.NETWORK ||
      errorType === ErrorType.RATE_LIMIT
    ) {
      throw error;
    }

    throw error;
  }

  private static async withConcurrencyLimit<T>(
    operations: (() => Promise<T>)[],
    limit: number = this.MAX_CONCURRENT_REQUESTS,
  ): Promise<T[]> {
    const results: T[] = [];
    const executing: Promise<void>[] = [];
    const queue = [...operations];

    async function executeNext(): Promise<void> {
      if (queue.length === 0) return;
      const operation = queue.shift()!;
      try {
        const result = await operation();
        results.push(result);
      } catch (error) {
        results.push(null as T);
        console.error("Operation failed: ", error);
      }
      await executeNext();
    }

    // Start initial batch of operations
    for (let i = 0; i < Math.min(limit, operations.length); i++) {
      executing.push(executeNext());
    }

    await Promise.all(executing);
    return results;
  }

  public static async getIcrc1Balance(
    token: FE.Token,
    principal: Principal,
    subaccount?: number[] | undefined,
    separateBalances: boolean = false,
  ): Promise<{ default: bigint; subaccount: bigint } | bigint> {
    try {
      const actor = await createAnonymousActorHelper(
        token.canister_id,
        canisterIDLs.icrc1,
      );

      // Get default balance with retry logic
      const defaultBalance = await actor.icrc1_balance_of({
        owner: principal,
        subaccount: [],
      });

      // If we don't need separate balances or there's no subaccount, return total
      if (!separateBalances || !subaccount) {
        return defaultBalance;
      }

      // Get subaccount balance with retry logic
      const subaccountBalance = await actor.icrc1_balance_of({
        owner: principal,
        subaccount: [subaccount],
      });

      return {
        default: defaultBalance,
        subaccount: subaccountBalance,
      };
    } catch (error) {
      console.error(`Error getting ICRC1 balance for ${token.symbol}: `, error);
      throw error;
    }
  }

  public static async batchGetBalances(
    tokens: FE.Token[],
    principal: Principal,
  ): Promise<Map<string, bigint>> {
    // Add request deduplication with a shorter window and token-specific keys
    const requestKeys = tokens.map(
      (token) =>
        `${token.canister_id}-${principal.toString()}-${Date.now() - (Date.now() % 5000)}`,
    );

    const bypassCache = tokens.some((token) => Boolean((token as FE.Token & { timestamp?: number }).timestamp));

    // Check if any of these exact tokens are already being fetched
    const pendingPromises = requestKeys
      .map((key) => this.pendingRequests.get(key))
      .filter(Boolean);

    if (!bypassCache && pendingPromises.length === tokens.length) {
      // All tokens are already being fetched, wait for them
      const results = await Promise.all(pendingPromises);
      return new Map([...results.flatMap((m) => [...m.entries()])]);
    }

    // Some or none of the tokens are being fetched, do a fresh fetch
    const promise = this._batchGetBalances(tokens, principal);

    // Store the promise for each token
    requestKeys.forEach((key) => {
      this.pendingRequests.set(key, promise);
      // Clean up after 5 seconds
      setTimeout(() => this.pendingRequests.delete(key), 200);
    });

    try {
      const result = await promise;
      return result;
    } catch (error) {
      console.error("Error in batchGetBalances: ", error);
      requestKeys.forEach((key) => this.pendingRequests.delete(key));
      return new Map();
    }
  }

  // Add this as a static class property
  private static pendingRequests = new Map<
    string,
    Promise<Map<string, bigint>>
  >();

  private static async _batchGetBalances(
    tokens: FE.Token[],
    principal: Principal,
  ): Promise<Map<string, bigint>> {
    const results = new Map<string, bigint>();
    const subaccount = storeState.accountId
      ? (Array.from(storeState.accountId) as number[])
      : undefined;

    // Group tokens by subnet to minimize subnet key fetches
    const tokensBySubnet = tokens.reduce((acc, token) => {
      const subnet = token.canister_id.split("-")[1];
      if (!acc.has(subnet)) acc.set(subnet, []);
      acc.get(subnet).push(token);
      return acc;
    }, new Map<string, FE.Token[]>());

    // Process subnets in parallel with a higher concurrency limit
    const subnetEntries = Array.from(tokensBySubnet.entries());
    const subnetOperations = subnetEntries.map(
      ([subnet, subnetTokens]) =>
        async () => {
          const operations = subnetTokens.map((token) => async () => {
            try {
              const balance = await this.getIcrc1Balance(
                token,
                principal,
                subaccount,
              );
              return { token, balance, ok: true as const };
            } catch (error) {
              console.error(
                `Failed to get balance for ${token.symbol}: `,
                error,
              );
              return { token, balance: null, ok: false as const };
            }
          });

          // Increase concurrency limit for token balance fetching
          const balances = await this.withConcurrencyLimit(operations, 25);

          balances.forEach((result) => {
            if (result && result.ok) {
              const { token, balance } = result;
              results.set(
                token.canister_id,
                typeof balance === "bigint" ? balance : balance.default,
              );
            }
          });
        },
    );

    // Process all subnets with higher concurrency
    await this.withConcurrencyLimit(subnetOperations, 25);
    return results;
  }

  public static async checkAndRequestIcrc2Allowances(
    token: FE.Token,
    payAmount: bigint,
    spender: string = backendCanisterId,
    exactAmount: boolean = false,
  ): Promise<bigint | null> {
    if (!token?.canister_id) {
      throw new Error("Invalid token: missing canister_id");
    }

    try {
      const expiresAt =
        BigInt(Date.now() + 1000 * 60 * 60 * 24 * 29) * BigInt(1000000);

      // Calculate total amount including fee
      const tokenFee = token.fee_fixed
        ? BigInt(token.fee_fixed.toString().replace("_", ""))
        : 0n;
      const totalAmount = payAmount + tokenFee;

      // The cached allowance goes stale when the spender pulls funds, so ask the ledger
      const current = await this.checkIcrc2Allowance(
        token,
        storeState.principal,
        Principal.fromText(spender),
      );
      // Must outlive the spender's pull, e.g. the marketplace's 2-minute reservation
      const minExpiresAt = BigInt(Date.now() + 1000 * 60 * 10) * BigInt(1000000);
      const lastsLongEnough =
        current.expiresAt === null || current.expiresAt > minExpiresAt;

      // An approve overwrites the allowance, so an exact one also takes back a larger leftover
      const isRightAmount = exactAmount
        ? current.allowance === totalAmount
        : current.allowance >= totalAmount;

      if (lastsLongEnough && isRightAmount) {
        return current.allowance;
      }

      const approveArgs = {
        fee: [],
        memo: [],
        from_subaccount: [],
        created_at_time: [],
        amount: exactAmount
          ? totalAmount
          : token?.metrics?.total_supply
            ? BigInt(token.metrics.total_supply.toString().replace("_", ""))
            : totalAmount * 10n,
        expected_allowance: [],
        expires_at: [expiresAt],
        spender: {
          owner: Principal.fromText(spender),
          subaccount: [],
        },
      };

      const approveActor = await store.getActor(
        token.canister_id,
        canisterIDLs.icrc2,
        {
          anon: false,
          requiresSigning: true,
        },
      );

      const result = await approveActor.icrc2_approve(approveArgs);
      allowanceStore.addAllowance(token.canister_id, {
        address: token.canister_id,
        wallet_address: storeState.principal.toString(),
        spender: spender,
        amount: approveArgs.amount,
        timestamp: Date.now(),
      });
      //@ts-ignore
      if ("Err" in result) {
        // Convert BigInt values to strings in the error object
        const stringifiedError = JSON.stringify(result.Err, (_, value) =>
          typeof value === "bigint" ? value.toString() : value,
        );
        throw new Error(`ICRC2 approve error: ${stringifiedError}`);
      };
      //@ts-ignore
      return result.Ok;
    } catch (error) {
      console.error("ICRC2 approve error: ", error);
      throw error;
    }
  }

  public static async checkIcrc2Allowance(
    token: FE.Token,
    owner: Principal,
    spender: Principal,
  ): Promise<{ allowance: bigint; expiresAt: bigint | null }> {
    try {
      const actor = await store.getActor(token.canister_id, canisterIDLs.icrc2, {
        anon: true,
        requiresSigning: false,
      });
      const result = await actor.icrc2_allowance({
        account: { owner, subaccount: [] },
        spender: {
          owner: spender,
          subaccount: [],
        },
      });
      allowanceStore.addAllowance(token.canister_id, {
        address: token.canister_id,
        wallet_address: owner.toString(),
        spender: spender.toString(),
        //@ts-ignore
        amount: BigInt(result.allowance),
        timestamp: Date.now(),
      });
      return {
        //@ts-ignore
        allowance: BigInt(result.allowance),
        //@ts-ignore
        expiresAt: result.expires_at.length > 0 ? BigInt(result.expires_at[0]) : null,
      };
    } catch (error) {
      this.handleError("checkIcrc2Allowance", error);
    }
  }

  private static extractExpectedFee(err: unknown): bigint | null {
    if (!err || typeof err !== "object" || !("BadFee" in err)) {
      return null;
    }

    const badFee = (err as { BadFee?: { expected_fee?: unknown } }).BadFee;
    const expected = badFee?.expected_fee;
    if (expected === undefined || expected === null) {
      return null;
    }

    try {
      if (typeof expected === "object" && expected !== null && "e8s" in expected) {
        return BigInt((expected as { e8s: bigint | number | string }).e8s);
      }
      return BigInt(expected as bigint | number | string);
    } catch {
      return null;
    }
  }

  public static async getTokenFee(token: FE.Token): Promise<bigint> {
    try {
      const actor = await store.getActor(token.canister_id, canisterIDLs.icrc1, {
        anon: true,
        requiresSigning: false,
      });
      //@ts-ignore
      return await actor.icrc1_fee();
    } catch (error) {
      console.error(`Error getting token fee for ${token.symbol}: `, error);
      throw error;
    }
  }

  public static async getIcrc1TotalSupply(token: FE.Token): Promise<bigint> {
    try {
      const actor = await createAnonymousActorHelper(
        token.canister_id,
        canisterIDLs.icrc1,
      );
      const totalSupply = await actor.icrc1_total_supply();
      return BigInt(totalSupply);
    } catch (error) {
      console.error(`Error getting total supply for ${token.symbol}: `, error);
      return BigInt(0); // Fallback to 0
    }
  }

  public static async transfer(
    token: FE.Token,
    to: string | Principal,
    amount: bigint,
    opts: {
      memo?: number[];
      fee?: bigint;
      fromSubaccount?: number[];
      createdAtTime?: bigint;
    } = {},
  ) {
    try {
      const fee = opts.fee === 0n ? 0n : await this.getTokenFee(token);
      const result = await this.executeTransfer(token, to, amount, { ...opts, fee });

      const expectedFee = result && typeof result === "object" && "Err" in result
        ? this.extractExpectedFee((result as { Err: unknown }).Err)
        : null;

      if (expectedFee !== null && expectedFee !== fee) {
        console.warn(
          `Retrying ${token.symbol} transfer with ledger expected fee ${expectedFee.toString()} (was ${fee.toString()})`,
        );
        return await this.executeTransfer(token, to, amount, { ...opts, fee: expectedFee });
      }

      return result;
    } catch (error) {
      console.error(`Transfer error for ${token.symbol}:`, error);
      if (error instanceof Error) {
        console.error("Error message:", error.message);
        console.error("Error stack:", error.stack);
      }
      return { Err: error };
    }
  }

  private static async executeTransfer(
    token: FE.Token,
    to: string | Principal,
    amount: bigint,
    opts: {
      memo?: number[];
      fee?: bigint;
      fromSubaccount?: number[];
      createdAtTime?: bigint;
    },
  ) {
    const fee = opts.fee ?? 0n;

    // If it's an ICP transfer to an account ID
    if (
      token.symbol === "ICP" &&
      typeof to === "string" &&
      to.length === 64
    ) {
      const wallet = storeState.isAuthed;
      if (wallet === "oisy") {
        return { Err: "Oisy subaccount transfer is temporarily disabled." };
      }
      const ledgerActor = await store.getActor(token.canister_id, canisterIDLs.ICP, {
        anon: false,
        requiresSigning: true,
      });

      const transfer_args = {
        to: this.hex2Bytes(to),
        amount: { e8s: amount },
        fee: { e8s: fee },
        memo: 0n,
        from_subaccount: opts.fromSubaccount
          ? [Array.from(opts.fromSubaccount)]
          : [],
        created_at_time: opts.createdAtTime
          ? [{ timestamp_nanos: opts.createdAtTime }]
          : [],
      };

      return await ledgerActor.transfer(transfer_args);
    }

    console.log(`Creating ICRC1 actor for token ${token.symbol} (${token.canister_id})`);
    const actor = await store.getActor(token.canister_id, canisterIDLs.icrc1, {
      anon: false,
      requiresSigning: true,
    });

    const transferArgs = {
      to: {
        owner: typeof to === "string" ? Principal.fromText(to) : to,
        subaccount: [],
      },
      amount,
      fee: [fee],
      memo: opts.memo ? [opts.memo] : [],
      from_subaccount: opts.fromSubaccount ? [opts.fromSubaccount] : [],
      created_at_time: opts.createdAtTime ? [opts.createdAtTime] : [],
    };

    console.log(`Calling icrc1_transfer for ${token.symbol}:`, {
      to: transferArgs.to.owner.toString(),
      amount: amount.toString(),
      fee: fee.toString(),
    });

    const result = await actor.icrc1_transfer(transferArgs);
    console.log(`Transfer result for ${token.symbol}:`, result);
    return result;
  }

  // to byte array
  private static hex2Bytes(hex: string): number[] {
    const bytes = [];
    for (let i = 0; i < hex.length; i += 2) {
      bytes.push(parseInt(hex.substr(i, 2), 16));
    }
    return bytes;
  }
}
