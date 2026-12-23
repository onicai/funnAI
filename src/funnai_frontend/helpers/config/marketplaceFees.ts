// GameState setting protocolOperationFeesCut: change it here too when it changes there.
// The query quoteCycles returns it as feePercent, but src/declarations does not have that query yet.
export const PROTOCOL_FEE_PERCENT = 10;

const ICP_LEDGER_FEE_E8S = 10_000;

// The same calculation as the GameState makes when it pays the seller
export function sellerAmounts(priceICP: number) {
  const priceE8s = Math.round(priceICP * 100_000_000);
  const protocolFeeE8s = Math.floor((priceE8s * PROTOCOL_FEE_PERCENT) / 100);
  return {
    protocolFee: protocolFeeE8s / 100_000_000,
    networkFee: ICP_LEDGER_FEE_E8S / 100_000_000,
    received: (priceE8s - protocolFeeE8s - ICP_LEDGER_FEE_E8S) / 100_000_000,
  };
}

export function formatIcp(amount: number): string {
  return amount.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 8 });
}
