# Deployed wasm hashes

The canisters of funnAI on prd, the source each is built from, and the hash it runs on.
Anyone can rebuild each wasm from source and check that it matches the deployed module
hash. No special rights are needed.

**Status.** Every canister runs the hash or the files listed below. They differ in who has built
them so far:

- **Rebuilt from source by the maintainers, with the same hash (2026-10-05):** Challenger, Judge,
  mAInerCreator, Archive, API, ShareService controller, Backend, and the wasm of the 754
  ShareAgents.
- **Compared with the files of the DFINITY release, with the same hash (2026-10-05):** Token
  Ledger and Token Index.
- **Built by CI for the release; nobody has rebuilt it independently yet:** GameState, Treasury,
  Frontend and the 9 LLM canisters.

## Verify with your AI agent

You need git, Docker (builds run as `linux/amd64`; on Apple Silicon this is emulated and
slow) and [dfx](https://internetcomputer.org/docs/building-apps/getting-started/install).
Give your agent this prompt:

> Clone https://github.com/onicai/funnAI and read `WASM-HASHES.md`. For every canister in
> its tables, follow the "Build & verify" instructions: build the wasm from the listed
> commit, and read the deployed module hash with `dfx canister --network ic info
> <canister-id>`. Report one row per canister with the expected hash, your build's hash,
> the deployed hash and MATCH / MISMATCH. Do not trust any hash you did not build or read
> yourself.

`dfx` prints the module hash with a `0x` prefix. The tables use bare hex, which is how the
builds print it.

## Deployed hashes

Every deploy updates these tables: `release` is the release that holds the deployed source,
`deployed` the date (Detroit time) of the deploy.

- PoAIW releases up to `release-21` are only git tags, without files. `c69ed39` has two,
  `release-19` and `release-20`.
- A canister can have been deployed from an earlier commit that builds the same wasm.
- `none`: funnAI had no releases yet.
- `unknown`: nobody recorded the date. All of these canisters ran the listed hash on
  2026-09-17.

### Protocol and app canisters

| canister                | canister-id                   | source                    | release                      | deployed   | module hash                                                      |
| ----------------------- | ----------------------------- | ------------------------- | ---------------------------- | ---------- | ---------------------------------------------------------------- |
| GameState               | `r5m5y-diaaa-aaaaa-qanaa-cai` | PoAIW `ea30e0c` (A)       | release-27                   | 2026-12-23 | 0e01061c7625293531f9da507413a20dc7b1b9c51dc7a67b1f7899bf4d7cbe2a |
| Challenger              | `rtoqq-yyaaa-aaaaa-qanba-cai` | PoAIW `c69ed39` (A)       | release-20                   | unknown    | 47f386b76144ef1a0fccd20608c099de7c83480a9a7e87a8ae1fa64b10f97db1 |
| Judge                   | `qmgdh-3aaaa-aaaaa-qanfq-cai` | PoAIW `c69ed39` (A)       | release-20                   | unknown    | 24ade07da97f8e6026c15b150f81e6486360025fc846cf2eefa74bb195f7edd6 |
| mAInerCreator           | `r2n3m-oqaaa-aaaaa-qanaq-cai` | PoAIW `c69ed39` (A)       | release-20                   | 2026-08-25 | 6441d67f73af48d06e06106db1ce6f23eaf7d7c7782f352accead7a9a622d52d |
| Treasury                | `qbhxa-ziaaa-aaaaa-qbqza-cai` | PoAIW `a493db1` (A)       | release-22                   | 2026-12-21 | 624d0b3c6bb289c35ba7a1b328415136eb2972afd48ca3207b2e7df7344b8c99 |
| Archive                 | `yiobo-hyaaa-aaaaf-qdjnq-cai` | PoAIW `c69ed39` (A)       | release-20                   | unknown    | 1220f961d72159c8ddbee7eb6f89ac71a1a054781e4db7ca90add749c37061b7 |
| API                     | `bgm6p-5aaaa-aaaaf-qbzda-cai` | PoAIW `c69ed39` (A)       | release-20                   | unknown    | 13ef2f45052b5b914cb867a02b281440307ab6ce861ef489d34ab71a1ede5513 |
| ShareService controller | `rilmv-caaaa-aaaaa-qandq-cai` | PoAIW `c69ed39` (B)       | release-20                   | 2026-10-05 | ce262a7b1167a86204d4f80273b05b7b299df852a99e6c3134e1f22dd41199d7 |
| Token Ledger (FUNNAI)   | `vpyot-zqaaa-aaaaa-qavaq-cai` | DFINITY release (D)       | ledger-suite-icrc-2025-01-07 | unknown    | 3b03d1bb1145edbcd11101ab2788517bc0f427c3bd7b342b9e3e7f42e29d5822 |
| Token Index             | `mziuv-biaaa-aaaaa-qccrq-cai` | DFINITY release (D)       | ledger-suite-icrc-2025-01-07 | unknown    | e155db9d06b6147ece4f9defe599844f132a7db21693265671aa6ac60912935f |
| Frontend                | `vizih-uiaaa-aaaaa-qavaa-cai` | funnAI `88868cd` (E)      | release-4                    | 2026-12-23 | see E: verify the assets, not the module hash                    |
| Backend                 | `6wp2z-paaaa-aaaaa-qau7q-cai` | funnAI `274e912` (E)      | none                         | unknown    | 9fca8da6b78fe5c4aa0957596c28c32ebe90bdb16573c64880809577aca688cb |

### LLM canisters

All 9 run llama_cpp_canister v0.23.0, built from tag `v0.23.0` (C):
`8b79fc5376662afa44a169a607c2adaccb9594f6f597495ef65ef9ab1cd17e9c`.

| canister           | canister-id                   | release | deployed   |
| ------------------ | ----------------------------- | ------- | ---------- |
| Challenger LLM     | `psgg4-iqaaa-aaaac-qgtza-cai` | v0.23.0 | 2026-11-25 |
| Judge LLM 0        | `pvhai-fiaaa-aaaac-qgtzq-cai` | v0.23.0 | 2026-11-25 |
| Judge LLM 1        | `tem27-5yaaa-aaaam-ajawq-cai` | v0.23.0 | 2026-11-25 |
| Judge LLM 2        | `ftzot-hiaaa-aaaah-avtja-cai` | v0.23.0 | 2026-11-25 |
| Judge LLM 3        | `lk5m5-hqaaa-aaaad-agqwa-cai` | v0.23.0 | 2026-11-25 |
| ShareService LLM 0 | `q6xar-uyaaa-aaaag-ayxxq-cai` | v0.23.0 | 2026-11-25 |
| ShareService LLM 1 | `k26rl-vqaaa-aaaai-rakcq-cai` | v0.23.0 | 2026-11-25 |
| ShareService LLM 2 | `tb4fe-6qaaa-aaaac-be5tq-cai` | v0.23.0 | 2026-11-25 |
| ShareService LLM 3 | `6tx5a-raaaa-aaaan-q6hfa-cai` | v0.23.0 | 2026-11-25 |

### ShareAgents (754 mAIner canisters)

Their only controller is mAInerCreator, which installs the wasm they all run:
`ce262a7b1167a86204d4f80273b05b7b299df852a99e6c3134e1f22dd41199d7`, from PoAIW `c69ed39` (B).
This is the same wasm as the ShareService controller. Release: `release-20`, deployed
2026-08-26.

## Build & verify

Source repositories:

| repo                                         | commit                                     |
| -------------------------------------------- | ------------------------------------------ |
| https://github.com/onicai/PoAIW              | `c69ed39e370529ff3348f00b53d0ce6a542e0ced` |
| https://github.com/onicai/PoAIW (GameState)  | `ea30e0c7e5e767c0071450b5b3b7c34c11e15087` |
| https://github.com/onicai/PoAIW (Treasury)   | `a493db163a16f689c98d007d44b80a9fefcb290f` |
| https://github.com/onicai/funnAI (Frontend)  | `88868cd5ccee991f199c47a8e05b4735a70dbee9` |
| https://github.com/onicai/funnAI (Backend)   | `274e9123d5e533f85c215b0b0f4e5dc5cc3b283c` |
| https://github.com/onicai/llama_cpp_canister | tag `v0.23.0` (`7d3d580`)                  |

### Release files

From PoAIW `release-22` and funnAI `release-1` on, CI builds each release and attaches the
files to it, with their sha256 in the release notes and in `SHA256SUMS`:

- each Motoko canister: `<name>.wasm`, `<name>.did` (Candid) and `<name>.most` (stable types)
- the website, built for prd: `funnai_frontend_dist.tar.xz`, which unpacks to `dist/`, and
  `dist.sha256`, the hash of each file in it. The sha256 of `dist.sha256` is the fingerprint.

Download the files of one canister and check them, for example the Treasury:

```bash
gh release download release-22 --repo onicai/PoAIW --dir release-22 --pattern 'funnai_treasury_canister.*' --pattern SHA256SUMS
(cd release-22 && shasum -a 256 --ignore-missing -c SHA256SUMS)
```

And the website:

```bash
gh release download release-4 --repo onicai/funnAI --dir release-4 --pattern '*dist*' --pattern SHA256SUMS
(cd release-4 && shasum -a 256 --ignore-missing -c SHA256SUMS && tar -xJf funnai_frontend_dist.tar.xz && cd dist && shasum -a 256 -c ../dist.sha256)
```

In A to E, start each block in the directory that holds your clones, unless the text says
otherwise.

### A. PoAIW Motoko canisters

```bash
git clone https://github.com/onicai/PoAIW.git
cd PoAIW && git checkout c69ed39
cd src/Challenger           # or Judge, mAInerCreator, ArchiveChallenges, Api
make docker-build-base      # the toolchain image, shared by A and B
make docker-verify-wasm VERIFY_NETWORK=prd   # builds, reads the deployed hash, prints MATCH / MISMATCH
```

GameState is built from `ea30e0c` (release-27, unpaid rewards, failed payouts, minimum top-up and reservations):

```bash
cd PoAIW && git checkout ea30e0c
cd src/GameState
make docker-build-base
make docker-verify-wasm VERIFY_NETWORK=prd
```

The Treasury is built from `a493db1` (release-22, liquidity endpoints):

```bash
cd PoAIW && git checkout a493db1
cd src/Treasury
make docker-build-base
make docker-verify-wasm VERIFY_NETWORK=prd
```

### B. mAIner wasm (ShareService controller and every ShareAgent)

```bash
cd PoAIW && git checkout c69ed39   # the clone from A
cd src/mAIner
make docker-build-base
make docker-verify-wasm VERIFY_NETWORK=prd   # compares against the ShareService controller
```

For the ShareAgents, `src/mAIner/canister_ids.json` lists every prd ShareAgent
(`mainer_ctrlb_canister_*`). Each must run `ce262a7b…`, and its only controller must be
mAInerCreator (`r2n3m-oqaaa-aaaaa-qanaq-cai`). This tallies module hash and controllers
across the whole fleet (754 public read-state calls). Run it in `src/mAIner`, at the same
checkout:

```bash
python3 -c 'import json; d=json.load(open("canister_ids.json")); print("\n".join(v["prd"] for k,v in d.items() if k.startswith("mainer_ctrlb_canister_") and "prd" in v))' | while read id; do dfx canister --network ic info "$id" | tr '\n' ' ' | grep -oE 'Controllers: [^M]*|Module hash: 0x[0-9a-f]+' | tr '\n' ' '; echo; done | sort | uniq -c
```

It must print a single line, with a count of 754, showing
`Controllers: r2n3m-oqaaa-aaaaa-qanaq-cai` and `Module hash: 0xce262a7b…`.

### C. LLM canisters

```bash
git clone https://github.com/onicai/llama_cpp_canister.git && cd llama_cpp_canister && git checkout v0.23.0
make docker-build-base
make docker-build-wasm      # must print 8b79fc53...; compare with `dfx canister --network ic info` for each LLM
```

Since v0.23.0 the build image is pinned in the repository itself: the llama.cpp fork commit
in `version_fork.env`, and the toolchain versions in `docker/docker-compose.yml` (icpp-pro
7.1.0). The release page https://github.com/onicai/llama_cpp_canister/releases/tag/v0.23.0
shows the same hash. `make docker-verify-wasm VERIFY_CANISTER=<canister-id>` rebuilds and
compares with a live canister in one step; it needs
[icp-cli](https://github.com/dfinity/icp-cli) instead of dfx.

### D. Token Ledger and Index

These are the standard DFINITY ICRC canisters, not built from funnAI source. The IC stores
the gzipped module, so hash each `.gz` as-is, without unzipping it:

```bash
curl -sL https://github.com/dfinity/ic/releases/download/ledger-suite-icrc-2025-01-07/ic-icrc1-ledger.wasm.gz | shasum -a 256     # 3b03d1bb...
curl -sL https://github.com/dfinity/ic/releases/download/ledger-suite-icrc-2025-01-07/ic-icrc1-index-ng.wasm.gz | shasum -a 256   # e155db9d...
```

### E. Frontend and Backend

```bash
git clone https://github.com/onicai/funnAI.git && cd funnAI && git checkout 88868cd
cd src/funnai_backend
make docker-build-base
make docker-verify-wasm VERIFY_NETWORK=prd   # MATCH / MISMATCH

cd ../funnai_frontend
make docker-verify-frontend VERIFY_NETWORK=prd
```

The frontend is an asset canister. Its module hash is DFINITY's stock asset-canister wasm
and says nothing about the UI. `docker-verify-frontend` builds `dist/` and checks that every
file is served bit for bit at https://vizih-uiaaa-aaaaa-qavaa-cai.icp0.io.

The backend is unchanged since `274e912`, so `88868cd` reproduces it too.

Frontend `out/dist.fingerprint` at `88868cd`: `0afbb675ea42fe7ce5d23fd7311cafdb84948914c5aa594926143097724d71c1`
