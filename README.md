# pi-openai-compat

**English** | [한국어](README.ko.md)

[![Node.js >=22.19.0](https://img.shields.io/badge/node-%3E%3D22.19.0-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](package.json)
[![Pi Extension](https://img.shields.io/badge/pi-extension-6e56cf)](package.json)

A Pi extension package that adds an `openai-compat` login provider so you can connect any **OpenAI-compatible API endpoint** (vLLM, SGLang, Ollama, LM Studio, llama.cpp server, LiteLLM, LocalAI, and more) directly from `/login` — without manually editing `models.json`.

## Features

- **Zero-config interactive login**: Run `/login openai-compat` (or `pi auth login openai-compat`) and enter your Base URL and optional API key.
- **Smart Base URL normalization**: Accepts full paths like `http://127.0.0.1:8000/v1`, trailing `/models` or `/chat/completions`, or bare hosts like `http://127.0.0.1:8000` (automatically retries `/v1/models` on HTTP `404`).
- **Automatic model discovery & caching**: Fetches `GET {baseUrl}/models`, reads context window / max tokens / vision modalities, and persists results in `~/.pi/agent/models-store.json`.
- **Automatic thinking / reasoning detection**: Infers reasoning capabilities and supported effort levels from llama.cpp `/props`, `/models` metadata, cached capabilities, and declarative model-ID rules.
- **Manual fallback**: When `/models` is unreachable or returns no models, prompts for comma-separated model IDs (or reads `OPENAI_COMPAT_MODELS`).
- **Persistent auth & clean logout**: Stores endpoint config under `"openai-compat"` in `~/.pi/agent/auth.json` and removes it cleanly with `/logout`.
- **Environment variable support**: Works seamlessly with `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_API_KEY`, and `OPENAI_COMPAT_MODELS`.
- **Clean streaming defaults**: Uses Pi's built-in `openai-completions` API with safe local-server compatibility flags.

## Requirements

- Node.js `>=22.19.0`
- `@earendil-works/pi-ai` and `@earendil-works/pi-coding-agent` (peer dependencies provided by Pi)

## Installation

Install from a local clone:

```bash
pi install /path/to/pi-openai-compat
```

Or try it for a single session without installing:

```bash
pi -e /path/to/pi-openai-compat
```

> On Windows, pass your local directory path (for example `pi install C:\Workspace\pi-openai-compat`).

## Usage

### Interactive login

```text
/login openai-compat
```

Or open `/login` → **Sign in with an API key** → **OpenAI-compatible API**, then enter:

1. **Base URL** (e.g. `http://127.0.0.1:8000/v1`, or bare host `http://127.0.0.1:8000`)
2. **API key** (optional — press Enter to leave blank for local servers that do not require authentication)

### CLI login

```bash
pi auth login openai-compat
```

### Example Local Endpoints

| Server | Base URL |
|---|---|
| vLLM / SGLang | `http://127.0.0.1:8000/v1` |
| Ollama | `http://127.0.0.1:11434/v1` |
| LM Studio | `http://127.0.0.1:1234/v1` |
| llama.cpp server | `http://127.0.0.1:8080/v1` |

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `OPENAI_COMPAT_BASE_URL` | Yes (if not logged in) | Base URL of the OpenAI-compatible API endpoint. |
| `OPENAI_COMPAT_API_KEY` | No | Bearer API key sent when using `OPENAI_COMPAT_BASE_URL` from env. Ignored when a stored credential defines its own base URL without a key. |
| `OPENAI_COMPAT_MODELS` | No | Comma- or whitespace-separated fallback model IDs used when `/models` returns none or fails. |

> **Note:** Setting only `OPENAI_COMPAT_API_KEY` without `OPENAI_COMPAT_BASE_URL` intentionally leaves `openai-compat` unconfigured. Using the `OPENAI_COMPAT_*` prefix avoids colliding with standard OpenAI `OPENAI_API_KEY` credentials.

### Selecting Models & Logout

- After login, Pi automatically selects the first discovered model when none is active.
- Switch models anytime with `/model` under `[openai-compat]`.
- Run `/logout` and select **OpenAI-compatible API** (`openai-compat`) to clear the stored endpoint and key from `~/.pi/agent/auth.json`.

### Overriding Model Metadata (Optional)

You can override `contextWindow`, `maxTokens`, `reasoning`, or `compat` flags per model in `~/.pi/agent/models.json`:

```json
{
  "providers": {
    "openai-compat": {
      "modelOverrides": {
        "my-local-model": {
          "contextWindow": 65536,
          "maxTokens": 8192,
          "reasoning": true
        }
      }
    }
  }
}
```

## Thinking / Reasoning Auto-Detection

Capabilities are resolved in the following priority order:

| Priority | Source | What is detected |
|---|---|---|
| 1 | llama.cpp `/props` probe | `chat_template_caps.reasoning_effort_levels` and `enable_thinking` templates. Automatically skips models marked unloaded, and stops probing after the first unsupported (`404`/`405`/`501`) or unreachable response. |
| 2 | `/models` metadata | Explicit `reasoning: false` / `capabilities.reasoning: false`, explicit `reasoning_effort_levels` / `thinking_levels`, `capabilities.thinking`, or `supported_parameters` (`reasoning`, `reasoning_effort`, `include_reasoning`). |
| 3 | Cached model store | Previously discovered thinking config preserved across offline refreshes. |
| 4 | Model ID rules | Declarative rules for Qwen3 / QwQ (excluding pure Instruct variants), DeepSeek R1 / V3.1+ / V4+, GLM-4.5+ / 5+, GPT-OSS, o-series / GPT-5+, and other reasoning families. |

## Architecture

The extension is organized into a layered, acyclic module structure separating data, domain logic, high-level orchestration, low-level adapters, and the composition root:

```mermaid
flowchart TD
    index["index.ts (Extension Entrypoint & Re-exports)"] --> provider["provider.ts (Composition Root)"]
    provider --> auth["auth.ts (Auth Use Cases)"]
    provider --> refresh["model-refresh.ts (Refresh Use Case)"]
    provider --> discovery["discovery.ts (Discovery Use Case)"]
    provider --> http["http-client.ts (Fetch, /props & Env Adapters)"]
    provider --> catalog["model-catalog.ts (Isolated State)"]
    refresh --> auth
    refresh --> catalog
    refresh --> mapper["model-mapper.ts (Model Mapping)"]
    refresh --> thinking["thinking.ts (Thinking Logic)"]
    auth --> catalog
    auth --> mapper
    discovery --> mapper
    discovery --> thinking
    mapper --> thinking
    thinking --> tdata["thinking-data.ts (Presets & Rules Data)"]
    http --> thinking
    auth --> utils["utils.ts (Pure Helpers & URLs)"]
    discovery --> utils
    mapper --> utils
    thinking --> utils
    utils --> config["config.ts (Constants & Copy)"]
    types["types.ts (Domain Types & Ports)"] --> config
```

| Module | Layer | Responsibility |
|---|---|---|
| `extensions/config.ts` | Data | Constants, timeouts, defaults, HTTP statuses, endpoint paths, env keys, and UI copy. |
| `extensions/types.ts` | Contracts | Shared domain types (`CompatModel`, `ThinkingConfig`) and port interfaces (`HttpTransport`, `ThinkingProbe`, `EnvReader`, `ModelDiscoverer`). |
| `extensions/thinking-data.ts` | Data | Declarative thinking presets, effort levels, `chatTemplateKwargs`, and ordered model-ID rule table. |
| `extensions/utils.ts` | Utilities | Pure helpers for string/array/int coercion, error normalization, deduplication, and Base URL handling. |
| `extensions/thinking.ts` | Domain | Effort-level map construction, `/props` parsing, rule evaluation, precedence resolution, and cache extraction. |
| `extensions/model-mapper.ts` | Domain | Remote payload parsing, `RawRemoteModel` → `CompatModel` mapping, manual model building, and type guard. |
| `extensions/model-catalog.ts` | State | Isolated mutable state container (`ModelCatalog`) encapsulating active provider models. |
| `extensions/discovery.ts` | Use Case | Model discovery orchestration depending solely on `HttpTransport` and optional `ThinkingProbe` ports. |
| `extensions/auth.ts` | Use Case | Login flow, credential checks, and API-key / Base URL resolution via `EnvReader` and `ModelDiscoverer`. |
| `extensions/model-refresh.ts` | Use Case | Cache restoration, offline/manual fallback, network refresh, and publish orchestration. |
| `extensions/http-client.ts` | Adapter | Low-level Fetch `HttpTransport`, llama.cpp `/props` `ThinkingProbe`, and `process.env` `EnvReader`. |
| `extensions/provider.ts` | Composition | Wires default or injected adapters into `createOpenAICompatProvider()` and `discoverModels()`. |
| `extensions/index.ts` | Entrypoint | Registers the provider with Pi and re-exports the public API. |

## Development

Run the test suite:

```bash
npm test
```

For unit testing or custom integrations, `createOpenAICompatProvider(options)` accepts injectable ports:

- `httpTransport`: Custom `HttpTransport` implementation
- `thinkingProbe`: Custom `ThinkingProbe` implementation
- `envReader`: Custom `EnvReader` implementation
- `clock`: Custom timestamp provider (`() => number`)
- `discoverModels`: Custom `ModelDiscoverer` function
- `fetchImpl`: Convenience `fetch` override for the default Fetch transport

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for release history.

## License

MIT
