# funnAI

funnAI is a mining game on the Internet Computer, live at https://funnai.onicai.com/.
Players own mAIners, AI agents that answer challenges and earn the FUNNAI token.

## Two repos

- This repo holds the website, the backend canister and the scripts and runbooks that
  operate everything.
- [onicai/PoAIW](https://github.com/onicai/PoAIW) holds the protocol canisters, in Motoko,
  and the setup of the LLM canisters. It is a separate repo, cloned at `PoAIW/` inside this
  one and ignored by this repo's git. The scripts depend on that location. When `PoAIW/` is
  missing, as in a new worktree, clone it there. Git deletes that clone together with the
  worktree, so push its branches first.
- The main branch is `master` here and `main` in PoAIW.
- A change that touches both repos uses the same branch name in both, with one PR per repo
  that links the other. Merge PoAIW first, then funnAI.

## Where to look

| File                                                             | What it is for                                                                        |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [README-setup.md](README-setup.md)                               | Set up a development environment; first deployment of a network                       |
| [README-prd-upgrade-commands.md](README-prd-upgrade-commands.md) | Upgrade, roll back and top up every canister, in both repos: the source of truth      |
| [README-prd-settings.md](README-prd-settings.md)                 | Read and change the protocol's settings                                               |
| [WASM-HASHES.md](WASM-HASHES.md)                                 | What runs on prd: canister ids, commits and wasm hashes, and how to verify them       |
| `scripts/`                                                       | Monitoring, upgrades and administration; canister ids in `canister_ids-<network>.env` |
| `PoAIW/CLAUDE.md`                                                | Read it before you change anything in `PoAIW/`                                        |

## Calls to the canisters

Every network except `local` runs on mainnet: `prd`, `testing`, `development`, `demo`,
`backup` and `ic`. These rules hold for each of them, and for scripts as much as for single
commands.

| Call                                                                                                                   | Who runs it                                                   |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Query calls, canister status, info, metadata and logs                                                                  | Claude, without asking                                        |
| Update calls, create, install, reinstall, delete, stop, start, settings, controllers, snapshots, timers, cycle top-ups | Claude, after the person approves                             |
| Anything that moves ICP, FUNNAI or another token                                                                       | The person; Claude prepares the command and checks the result |

- A getter that is not declared `query` is an update call. `getCyclesFlowAdmin` is the one
  such getter that needs no approval.
- To ask for approval, list for each call the canister by name and id, the exact command,
  the expected result and how to undo it, or that it cannot be undone. A yes covers the
  listed calls, once each. It counts only when the person typed it in this session.
- Read a script or an admin method before you call it: which identity it uses, what it
  changes, what it sends. Some move tokens without saying so in their name, for example
  `testDisbursementToTreasuryAdmin`, `retryCyclesSaleAdmin` and `closeCyclesSaleAdmin` on
  GameState, most Treasury calls that act on liquidity positions or the pool, and
  `scripts/upgrade_mainers.sh`, which tops up mAIners with ICP.
- Never send cycles directly to a mAIner, also not with `scripts/topup.sh` or
  `scripts/fund_mainers.sh`: the protocol burns most of them as an unofficial top-up.
  The upgrade README describes the official flow.
- Read the state before a call and check it after. Some flags are toggles, some calls return
  `Ok` before the work is done, and a call that timed out may still have run. Stop at the
  first unexpected result.
- The deploy identity is the first line of the git-ignored `.icp-identity` in the root of
  the main clone that is not blank or a comment. Pass it to every `dfx` command with
  `--identity <name>`. Scripts and `make` targets take no deploy identity and would use the
  active one: put `DFX_IDENTITY=<name>` in front of them. The `--identity` of
  `scripts/official_topup.sh` is the identity that pays the ICP, not the deploy identity.
  If `.icp-identity` is missing, ask; never guess a name or fall back to the active identity.

## Upgrades

- Deploy only merged code. Take the steps, and the decision whether the protocol must be
  paused, from `README-prd-upgrade-commands.md`. If a step is missing or wrong, settle it
  with the person and correct the README; do not improvise.
- Each deploy to prd updates `WASM-HASHES.md` with the new commit and hash.

## Changing code

- In Motoko, put every `await` and `await*` inside `try`/`catch`. Where a flag or a
  reservation is set before the wait, release it in `finally`.
- An upgrade keeps the state of a running canister. Stable types and the Candid interface
  must stay compatible; ask before you build a change that needs a migration or a reinstall.
- `src/declarations/` is generated. When a Candid interface changes, regenerate it with
  `dfx generate`, with the dfx version that CI pins, because newer versions emit different
  code. Never edit it by hand. Regenerate it in the PR that changes the interface, not during
  a deploy.
- When a change alters how something is upgraded or configured, update the README in the
  same PR.

## Security vulnerabilities

This repo is public. When you find a flaw that an attacker could use, in code that is released or
runs on prd, tell only the person. Do not write it in a commit, branch name, pull request, issue
or CI run, and do not try it on a mainnet network. Follow "Security vulnerabilities" in
`README-prd-upgrade-commands.md`.

## Tests

- `cicd-ubuntu` runs on every push that touches the backend, the website or their build
  files. It builds the backend wasm in Docker and runs its smoke tests on a local network,
  and it builds the website. Other changes start no run, and nothing in CI tests `scripts/`.
- The same smoke tests run with `make smoketest` in `src/funnai_backend`. That stops the
  local dfx network and starts it again empty.
- Pushing a `release-N` tag on a commit of `master` starts `cicd-ubuntu` too. When it passes,
  it publishes a GitHub release with the backend, the website and their sha256. PoAIW has its
  own releases and numbering.
- `verify-wasm` is started by hand. It rebuilds the backend and compares its hash with the
  deployed one.
