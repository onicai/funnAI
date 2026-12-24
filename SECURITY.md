# Security policy

## Reporting a vulnerability

Report it privately: on this repository's
[Security page](https://github.com/onicai/funnAI/security), click
"Report a vulnerability". Please do not open a public issue or pull request
for it.

Describe the canister or page it is in, how to reproduce it, and what an
attacker gains. Please test on your own local network, not on the live canisters:
they hold the tokens of players. You are credited in the published advisory,
unless you prefer not to be.

## Supported versions

The version that runs on https://funnai.onicai.com/ is supported;
[WASM-HASHES.md](https://github.com/onicai/funnAI/blob/master/WASM-HASHES.md) lists
it. Fixes go into the next release. If you run your own copy, upgrade it to the
fixed release.

## What counts

- A flaw in the website, the backend canister or the scripts that lets someone do
  what they should not, such as take or lock a player's tokens, act as another
  player, or stop the game.
- Not something that a controller or an admin can do within the role they were
  given. The owner of a mAIner is a player here, not an admin.

A flaw in the protocol canisters, such as the GameState or the mAIners, belongs
to [PoAIW](https://github.com/onicai/PoAIW/security) and is reported there. If
you are not sure where it belongs, either repository is fine.

Confirmed vulnerabilities in code that is released or runs live are published as
[security advisories](https://github.com/onicai/funnAI/security/advisories). We
request a CVE for each.
