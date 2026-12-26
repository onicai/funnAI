# @wllama/wllama v4.1.0 (vendored, MIT)

Self-hosted WebAssembly bindings for `llama.cpp` (`@wllama/wllama@4.1.0`, MIT License, see `LICENSE`) so the Aira FAQ chatbot can load and run `.gguf` models locally in the browser with zero third-party network requests.

Files in this directory:
- `index.min.js` (~115 KB) — ESM runtime (`Wllama`)
- `wllama.wasm` (~9.66 MiB / 10,126,184 bytes) — under Caffeine's 10 MiB per-file limit
- `LICENSE` — MIT license from `@wllama/wllama`

Note: `@wllama/wllama-compat` (`16.8 MB`) exceeds Caffeine's 10 MiB file limit and is omitted; browsers without WebAssembly SIMD/JSPI fall back cleanly to the built-in FAQ classifier or an optional host canister endpoint.
