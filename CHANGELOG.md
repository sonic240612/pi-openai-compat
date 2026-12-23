# Changelog

## [0.4.0] - 2026-12-23

- **Breaking:** Renamed package, provider ID, and environment variables to avoid confusion with the official OpenAI API:
  - Package: `pi-openai-api` → `pi-openai-compat`
  - Provider ID: `openai-api` → `openai-compat`
  - Env vars: `OPENAI_API_BASE_URL` → `OPENAI_COMPAT_BASE_URL`, `OPENAI_API_KEY` → `OPENAI_COMPAT_API_KEY`, `OPENAI_API_MODELS` → `OPENAI_COMPAT_MODELS`
  - Exports: `createOpenAIApiProvider` → `createOpenAICompatProvider`, `OpenAIApiProviderOptions` → `OpenAICompatProviderOptions`
- Refactored `extensions/index.ts` into a layered module architecture with dependency-injected ports, isolated `ModelCatalog` state, and separated config/thinking rule data.
- Added Korean documentation in `README.ko.md` and expanded `README.md`.

## [0.3.0] - 2026-12-22

- Added automatic thinking/reasoning level detection for OpenAI-compatible models:
  - Probes llama.cpp-compatible `/props` (`chat_template_caps.reasoning_effort_levels` and `enable_thinking` templates) when supported, without loading unloaded models.
  - Reads explicit `/models` metadata (`reasoning`, `capabilities.reasoning`/`thinking`, `supported_parameters`, `reasoning_effort_levels`/`thinking_levels`).
  - Falls back to model ID detection for Qwen3/QwQ, DeepSeek R1/V3.1+/V4+, GLM-4.5+/5+, GPT-OSS, o-series/GPT-5+, and other reasoning families.
  - Preserves cached thinking capabilities across offline refreshes.
- Clears stale in-memory models when re-logging in to a different endpoint that returns no models and has no manual model IDs.

## [0.2.0] - 2026-12-22

- Redesigned `openai-api` to connect arbitrary OpenAI-compatible API endpoints (e.g. `http://127.0.0.1:8000/v1`) directly from `/login openai-api` without editing `models.json`.
- Prompts for Base URL and optional API key, auto-discovers models via `GET {baseUrl}/models` (with bare-host `/v1` fallback), and supports manual comma-separated model ID entry when auto-discovery fails.
- Persists endpoint configuration in `auth.json` and caches discovered models in `models-store.json`.
- Switches streaming API to `openai-completions` with safe local-server defaults.

## [0.1.0] - 2026-12-22

- Initial release.
