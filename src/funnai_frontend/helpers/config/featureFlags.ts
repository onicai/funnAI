/**
 * Frontend feature flags.
 * Flip these to enable/disable product surfaces without a canister upgrade.
 * The GameState has its own marketplace switch: see "The marketplace switch" in README-prd-upgrade-commands.md.
 */
export const MARKETPLACE_ENABLED = true;

export const MARKETPLACE_DISABLED_MESSAGE =
  'The marketplace is temporarily unavailable and will return soon.';
