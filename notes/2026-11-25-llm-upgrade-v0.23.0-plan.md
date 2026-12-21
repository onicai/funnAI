# Upgrade plan: all prd LLM canisters to llama_cpp_canister v0.23.0

**Carried out on 2026-11-25. This is a record, not a runbook: see "Corrections" at the end
before you reuse a step.**

Written 2026-11-25. Every command below is run from the funnAI repo root, as dfx identity
`icpp-llm` (it is dfx's default identity on this laptop, and a controller of every LLM).

## Why

The IC replica now refuses a wasm with more than 1100 exports (dfinity/ic #12100), at install
and on every call once it compiles the wasm again. All 9 prd LLMs run v0.17.0 (module hash
`0x4f89aa15…`, built with icpp-pro 6.0.0, **3519 exports**). v0.23.0 is built with icpp-pro
7.1.0 and has 57 exports.

## The canisters (state on 2026-11-25)

| # | Role         | Canister                      | Subnet | Controller canister                        | health now                 |
| - | ------------ | ----------------------------- | ------ | ------------------------------------------ | -------------------------- |
| 1 | ShareService | `tb4fe-6qaaa-aaaac-be5tq-cai` | 4zbus… | ShareService `rilmv-caaaa-aaaaa-qandq-cai` | **refused (3519 exports)** |
| 2 | ShareService | `q6xar-uyaaa-aaaag-ayxxq-cai` |        | ShareService `rilmv-caaaa-aaaaa-qandq-cai` | 200                        |
| 3 | ShareService | `k26rl-vqaaa-aaaai-rakcq-cai` |        | ShareService `rilmv-caaaa-aaaaa-qandq-cai` | 200                        |
| 4 | ShareService | `6tx5a-raaaa-aaaan-q6hfa-cai` |        | ShareService `rilmv-caaaa-aaaaa-qandq-cai` | 200                        |
| 5 | Judge        | `pvhai-fiaaa-aaaac-qgtzq-cai` | w4asl… | Judge `qmgdh-3aaaa-aaaaa-qanfq-cai`        | **refused (3519 exports)** |
| 6 | Judge        | `tem27-5yaaa-aaaam-ajawq-cai` | 4ecnw… | Judge `qmgdh-3aaaa-aaaaa-qanfq-cai`        | 200                        |
| 7 | Judge        | `ftzot-hiaaa-aaaah-avtja-cai` |        | Judge `qmgdh-3aaaa-aaaaa-qanfq-cai`        | 200                        |
| 8 | Judge        | `lk5m5-hqaaa-aaaad-agqwa-cai` |        | Judge `qmgdh-3aaaa-aaaaa-qanfq-cai`        | 200                        |
| 9 | Challenger   | `psgg4-iqaaa-aaaac-qgtza-cai` | w4asl… | Challenger `rtoqq-yyaaa-aaaaa-qanba-cai`   | **refused (3519 exports)** |

All 9: running, 17–30 T cycles (the snapshot needs ~6 T), memory 2.8–4.3 GB, wasm memory
limit already 4_026_531_840, controllers = the two maintainers + `jh35u-eqaaa-aaaag-abf3a-cai`.
The controller canisters are **not** controllers of the LLMs. No snapshots exist yet.

Protocol state: paused (`getPauseProtocolFlag` = true), 7 current challenges, 0 open
submissions for open challenges, ShareService queue empty.

## What the upgrade does and does not keep

- **Kept (stable memory):** the model `models/model.gguf` and all files, including prompt caches.
- **Lost (heap is reset):** loaded model, max_tokens, log/chats pause, **admin roles**, and both
  timers. v0.17 had no settings file, so v0.23 starts with defaults. From v0.23 on, admin roles
  and the cache-cleanup config are saved in `.canister_settings.json` and survive later upgrades.
- **`--skip-pre-upgrade` on every canister.** The 3 refused canisters cannot run their old
  `canister_pre_upgrade`, because the replica cannot compile the old wasm. v0.17 defines no
  `canister_pre_upgrade` of its own, so skipping it loses nothing. Using it on all 9 keeps one
  procedure, and it also covers a subnet that starts enforcing the limit during the upgrade.
- **Interface:** every method funnAI calls (`run_update`, `new_chat`, `copy_prompt_cache`,
  `remove_prompt_cache`, `upload_prompt_cache_chunk`, `load_model`, `set_max_tokens`,
  `log_pause`, `get_cycle_balance`, …) has the same types as in v0.17. The new `opt` fields in
  `RunOutputRecord` are ignored by Motoko. v0.23's stricter Candid decoding does not affect
  the arguments funnAI sends. **No funnAI canister needs a change.**
- **Prompt caches:** the llama.cpp fork changed (91c63a2 → 7021420), so the cache format changed.
  A drain is still not needed: an uploaded cache (Judge and ShareService download the
  Challenger's caches from GameState) carries no stamp and is discarded on first use. That
  already happens on v0.17. A cache saved by v0.17 inside an LLM has a v0.17 stamp, which v0.23
  rejects. Either way the prompt is ingested again, cold, and nothing traps. The 7 open
  challenges just cost a full ingest. Step g below deletes the old caches anyway.

## Why not `scripts/upgrade_llms.sh` as it is

Besides being interactive, two of its steps are wrong today:
- On prd it runs `dfx sns prepare-canisters add-nns-root`. **Do not**: funnAI did not become an SNS.
- It removes the controller canister as a controller of the LLM, which it no longer is, so the
  step may fail.

It also has no `--skip-pre-upgrade`, which the 3 refused canisters need. The manual steps below
follow the script's order otherwise.

## 0. Prepare (once)

1. Wait for the release: https://github.com/onicai/llama_cpp_canister/releases/tag/v0.23.0
2. Per `PoAIW/llms/llama_cpp_canister/README-instructions.md`: empty that folder except
   `README-instructions.md`, download `llama_cpp_canister_v0.23.0.zip`, and unzip its contents
   into the folder.
3. Check the wasm. The hash must equal the one in the release title and in the `.sha256` asset:

```bash
shasum -a 256 PoAIW/llms/llama_cpp_canister/build/llama_cpp.wasm
```

4. Read-only pre-flight:

```bash
source scripts/canister_ids-prd.env; dfx identity whoami
```
```bash
dfx canister --network prd call $SUBNET_0_1_GAMESTATE getPauseProtocolFlag
```
```bash
dfx canister --network prd call $SUBNET_0_1_SHARE_SERVICE getChallengeQueueAdmin
```

   Expect `icpp-llm`, `flag = true`, and an empty queue. Also confirm that the Challenger,
   ShareService and Judge timers are stopped (`stopTimerExecutionAdmin` was run, see
   `README-prd-upgrade-commands.md`).

## 1. Per-canister procedure

Set the variables for one canister. The upgrade itself is identical for all three roles:

```bash
LLM=tb4fe-6qaaa-aaaac-be5tq-cai; CTRLB=$SUBNET_0_1_SHARE_SERVICE; NOTE="Share_service controller canister"
```
(Judge: `CTRLB=$SUBNET_0_1_JUDGE; NOTE="Judge controller canister"`. Challenger: `CTRLB=$SUBNET_0_1_CHALLENGER; NOTE="Challenger controller canister"`.)

a. Take it offline. The cleanup script in step g refuses to run while the LLM is registered:
```bash
dfx canister --network prd call $CTRLB remove_llm_canister "(record {canister_id = \"$LLM\"})"
```

b. Stop it **fully**. The status must say `Stopped`, not `Stopping`:
```bash
dfx canister --network prd stop $LLM && dfx canister --network prd status $LLM | grep -E "Status|Module hash"
```

c. Take a snapshot and write down its ID:
```bash
dfx canister --network prd snapshot create $LLM
```

d. Upgrade, without the old `pre_upgrade`. Never use `--mode reinstall`: it wipes the model.
```bash
dfx canister --network prd install $LLM --mode upgrade --skip-pre-upgrade --wasm PoAIW/llms/llama_cpp_canister/build/llama_cpp.wasm --yes
```

e. Start it, and check that the module hash equals the release hash:
```bash
dfx canister --network prd start $LLM && dfx canister --network prd status $LLM | grep -E "Status|Module hash"
```

f. Check health:
```bash
dfx canister --network prd call $LLM health
```

g. Delete the old prompt caches. The script is not interactive, and it runs as dfx's default
   identity, `icpp-llm`:
```bash
scripts/cleanup_llm_promptcache.sh --network prd --canister-id $LLM
```

h. Reload the model and the settings:
```bash
dfx canister --network prd call $LLM load_model '(record { args = vec {"--model"; "models/model.gguf"} })'
```
```bash
dfx canister --network prd call $LLM set_max_tokens '(record { max_tokens_query = 20 : nat64; max_tokens_update = 20 : nat64 })'
```
```bash
dfx canister --network prd call $LLM log_pause && dfx canister --network prd call $LLM chats_pause
```

i. Assign the admin roles again:
```bash
dfx canister --network prd call $LLM assignAdminRole "(record { \"principal\" = \"$CTRLB\"; role = variant { AdminUpdate }; note = \"$NOTE\" })"
```
```bash
dfx canister --network prd call $LLM assignAdminRole '(record { "principal" = "chfec-vmrjj-vsmhw-uiolc-dpldl-ujifg-k6aph-pwccq-jfwii-nezv4-2ae"; role = variant { AdminUpdate }; note = "maintainer" })'
```
```bash
dfx canister --network prd call $LLM assignAdminRole '(record { "principal" = "cda4n-7jjpo-s4eus-yjvy7-o6qjc-vrueo-xd2hh-lh5v2-k7fpf-hwu5o-yqe"; role = variant { AdminUpdate }; note = "maintainer" })'
```

j. Start both timers. They live in memory, so the upgrade dropped them:
```bash
dfx canister --network prd call $LLM cache_cleanup_start_timer && dfx canister --network prd call $LLM cycle_balance_start_timer
```

k. Run a smoke test. The `run_update` must return `status_code = 200` and a token:
```bash
dfx canister --network prd call $LLM new_chat '(record { args = vec { "--prompt-cache"; "prompt.cache"; "--cache-type-k"; "q8_0" } })'
```
```bash
dfx canister --network prd call $LLM run_update '(record { args = vec { "--prompt-cache"; "prompt.cache"; "--prompt-cache-all"; "--cache-type-k"; "q8_0"; "--repeat-penalty"; "1.1"; "--temp"; "0.6"; "-sp"; "-p"; "<|im_start|>system\nYou are a helpful assistant.<|im_end|>\n<|im_start|>user\ngive me a short introduction to LLMs.<|im_end|>\n<|im_start|>assistant\n"; "-n"; "1" } })'
```
```bash
dfx canister --network prd call $LLM remove_prompt_cache '(record { args = vec { "--prompt-cache"; "prompt.cache" } })'
```

l. Put it back online:
```bash
dfx canister --network prd call $CTRLB add_llm_canister "(record {canister_id = \"$LLM\"})" && dfx canister --network prd call $CTRLB get_llm_canisters --output json
```

## 2. Order

1. **Pilot: #1 `tb4fe` (ShareService, refused).** This proves `--skip-pre-upgrade` on a
   refused canister. Stop the whole round if anything in a–l differs from what is expected.
2. ShareService #2–#4.
3. Judge #5 (refused), then #6–#8.
4. Challenger #9 (refused).

A canister takes about 10 minutes, depending on how many caches step g deletes.

## 3. Resume the protocol

1. Check that all 9 run the new hash and are registered again (`get_llm_canisters` on the
   three controllers: 1 + 4 + 4 LLMs, as before).
2. Unpause (`togglePauseProtocolFlagAdmin`, verify with `getPauseProtocolFlag`), and start the
   timers in the order Judge → ShareService → Challenger (`startTimerExecutionAdmin`). See
   `README-prd-upgrade-commands.md`.
3. Watch the first full round: the Challenger generates a challenge, the mAIners respond, and
   the Judge scores. **Check that the Judge's scores are not empty.** The Judge stops after one
   generation step (`maxContinueLoopCount = 1`, with `max_tokens_update = 20`). llama
   README #75 documents that the last prompt-ingest call can return no token when the prompt
   tokens use up that call's budget, and the first token then comes from a later call. The
   behaviour is not new, but the llama.cpp upgrade can change how often it happens. If scores
   come back empty, that loop needs one more step, in a funnAI change.
4. Check that `get_cycle_balance` answers on an LLM: it proves the cycle-balance timer runs.

## 4. Rollback

`dfx canister --network prd snapshot load $LLM <snapshot-id>` (with the canister stopped)
restores the v0.17 module and memory. **On subnets that enforce the limit (w4asl, 4zbus, and
soon all of them) v0.17 cannot run.** There a rollback only restores the memory, and the fix
must go forward: a new llama_cpp_canister build.

**A snapshot counts as canister memory.** It roughly doubles the idle burn and the freezing
threshold (30 days of idle burn). On the llama test canister (2026-11-25) a 4.2 GiB snapshot
took the memory to 9.6 GB and the threshold to 7.4 T. The canister froze during its tests with
7.4 T on hand. The funnAI LLMs have 17–30 T, enough for one snapshot each, but check before
step c that each balance is above 2 × 30 × its current idle burn (`dfx canister status`).
Delete the snapshots once the protocol has run well for a day or two:
`dfx canister --network prd snapshot delete $LLM <snapshot-id>`.

## 5. Afterwards

- `WASM-HASHES.md`: update the LLM row to the v0.23.0 hash.
- `scripts/upgrade_llms.py`: drop the `add-nns-root` and `--remove-controller` steps, and add
  `--skip-pre-upgrade`, so the next upgrade can use the script again.
- Optional: v0.23 can stamp an uploaded prompt cache (`stamp_uploaded_prompt_cache`, llama
  #69), so that Judge and ShareService use the Challenger's caches instead of ingesting every
  prompt cold. That is a funnAI feature, separate from this upgrade.

## Result (2026-11-25)

All 9 prd LLMs run v0.23.0 (module hash `0x8b79fc53…`), answer `ready` with 200, and are registered with their controllers again (Challenger 1, ShareService 4, Judge 4). Each one went through steps a–l. The protocol is still **paused**, and the controller timers have not been restarted (section 3 still to do).

| Canister                      | Snapshot (v0.17.0, before the upgrade) |
| ----------------------------- | -------------------------------------- |
| `tb4fe-6qaaa-aaaac-be5tq-cai` | `000000000000000400000000004127670101` |
| `q6xar-uyaaa-aaaag-ayxxq-cai` | `00000000000000040000000000c0c5ef0101` |
| `k26rl-vqaaa-aaaai-rakcq-cai` | `000000000000000400000000011102850101` |
| `6tx5a-raaaa-aaaan-q6hfa-cai` | `00000000000000040000000001b0f1ca0101` |
| `pvhai-fiaaa-aaaac-qgtzq-cai` | `000000000000000400000000005034f30101` |
| `tem27-5yaaa-aaaam-ajawq-cai` | `0000000000000004000000000180482d0101` |
| `ftzot-hiaaa-aaaah-avtja-cai` | `00000000000000040000000000e0acd20101` |
| `lk5m5-hqaaa-aaaad-agqwa-cai` | `0000000000000004000000000060342c0101` |
| `psgg4-iqaaa-aaaac-qgtza-cai` | `000000000000000400000000005034f20101` |

Lessons:
- `dfx canister status` (dfx 0.27.0) aborts on this laptop. Use `icp canister status <id> -n ic --identity icpp-llm` instead.
- Right after `remove_llm_canister`, `stop` or `start`, a read can reach a replica that has not caught up yet. Retry such checks for a few seconds before calling them failed.
- The installed wasm is the verified release asset. `PoAIW/llms/llama_cpp_canister` still holds v0.17.0, so vendoring v0.23.0 there is a follow-up.

## Corrections (2026-12-21)

- **`scripts/upgrade_llms.sh`** was fixed in f491a0d: it no longer adds the NNS root or removes the
  controller canister, and it has `--skip-pre-upgrade`. The reasons above not to use it, and the
  matching item in section 5, no longer apply.
  It still reads the balance with `dfx canister status`, after it has unregistered and stopped the
  LLM. Where that command aborts (see Lessons), the script leaves the LLM stopped and unregistered:
  check first that the command works.
- **Vendoring** is done: `PoAIW/llms/llama_cpp_canister` holds v0.23.0 since PoAIW a7ed99a.
- **Step j and section 3, item 4:** since v0.22.0 `get_cycle_balance` returns the live balance without
  a timer. `cycle_balance_start_timer` is not needed, and an answer proves nothing about the timers.
- **Step k:** `max_tokens_update = 20` counts prompt tokens too, so the first `run_update` can return
  200 with an empty `output`. Repeat it until `prompt_remaining` is empty. If `output` is still empty
  then, make one more `run_update` with an empty prompt (`"-p"; ""`) and expect the token there.
- **Section 3, item 3:** the Judge turns an empty LLM output into a score of 0, not an empty score.
  Look for a 0 with an empty `generatedScoreText`.
- **No drain:** the cache format changed, and the upgrade still went ahead with 7 open challenges.
  That was a one-off choice for a paused protocol. The rule in `README-prd-upgrade-commands.md`
  stands: when the cache format changes, drain first, then pause.
