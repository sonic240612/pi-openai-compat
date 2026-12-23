# pi-openai-compat

[English](README.md) | **한국어**

[![Node.js >=22.19.0](https://img.shields.io/badge/node-%3E%3D22.19.0-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](package.json)
[![Pi Extension](https://img.shields.io/badge/pi-extension-6e56cf)](package.json)

`models.json`을 직접 수정하지 않고 `/login`만으로 **OpenAI 호환 API 엔드포인트**(vLLM, SGLang, Ollama, LM Studio, llama.cpp server, LiteLLM, LocalAI 등)에 바로 연결할 수 있게 해주는 Pi 확장 패키지입니다.

## 주요 기능

- **간편한 대화형 로그인**: `/login openai-compat` (또는 `pi auth login openai-compat`) 실행 후 Base URL과 선택적 API 키만 입력하면 됩니다.
- **유연한 Base URL 정규화**: `http://127.0.0.1:8000/v1`, 끝부분에 `/models`나 `/chat/completions`가 붙은 주소, 또는 호스트만 있는 `http://127.0.0.1:8000`을 입력해도 자동으로 정규화합니다(호스트만 입력 시 `404` 응답이면 `/v1/models`로 자동 재시도).
- **자동 모델 탐색 및 캐싱**: `GET {baseUrl}/models`로 모델 목록, 컨텍스트 길이, 최대 출력 토큰, 이미지 입력 지원 여부를 읽어 `~/.pi/agent/models-store.json`에 캐싱합니다.
- **사고(Thinking / Reasoning) 기능 자동 감지**: llama.cpp `/props`, `/models` 메타데이터, 캐시된 정보, 선언적 모델 ID 규칙을 조합해 추론 지원 여부와 사고 레벨을 자동 감지합니다.
- **수동 입력 폴백**: `/models` 조회에 실패하거나 빈 목록이 반환되면 쉼표로 구분된 모델 ID를 직접 입력하거나 `OPENAI_COMPAT_MODELS` 환경 변수를 사용할 수 있습니다.
- **영구 인증 저장 및 깔끔한 로그아웃**: 설정은 `~/.pi/agent/auth.json`의 `"openai-compat"` 항목에 저장되며 `/logout`으로 깔끔하게 삭제됩니다.
- **환경 변수 지원**: `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_API_KEY`, `OPENAI_COMPAT_MODELS` 환경 변수를 그대로 지원합니다.
- **안전한 스트리밍 기본값**: 로컬 서버 호환 기본값이 적용된 Pi 내장 `openai-completions` API를 사용합니다.

## 요구 사항

- Node.js `>=22.19.0`
- `@earendil-works/pi-ai`, `@earendil-works/pi-coding-agent` (Pi 환경에서 제공하는 peer dependency)

## 설치

로컬 경로에서 설치:

```bash
pi install /path/to/pi-openai-compat
```

설치 없이 한 세션만 테스트:

```bash
pi -e /path/to/pi-openai-compat
```

> Windows 환경에서는 로컬 폴더 경로를 그대로 전달하면 됩니다 (예: `pi install C:\Workspace\pi-openai-compat`).

## 사용법

### 대화형 로그인

```text
/login openai-compat
```

또는 `/login` → **Sign in with an API key** → **OpenAI-compatible API**를 선택한 뒤 다음 정보를 입력합니다.

1. **Base URL** (예: `http://127.0.0.1:8000/v1`, 또는 `http://127.0.0.1:8000`)
2. **API key** (선택 사항 — 인증이 필요 없는 로컬 서버는 Enter로 비워둘 수 있습니다)

### CLI 로그인

```bash
pi auth login openai-compat
```

### 자주 쓰는 로컬 서버 주소 예시

| 서버 | Base URL |
|---|---|
| vLLM / SGLang | `http://127.0.0.1:8000/v1` |
| Ollama | `http://127.0.0.1:11434/v1` |
| LM Studio | `http://127.0.0.1:1234/v1` |
| llama.cpp server | `http://127.0.0.1:8080/v1` |

### 환경 변수

| 변수명 | 필수 여부 | 설명 |
|---|---|---|
| `OPENAI_COMPAT_BASE_URL` | 조건부 필수 (미로그인 시) | OpenAI 호환 API 엔드포인트 Base URL |
| `OPENAI_COMPAT_API_KEY` | 선택 | 환경 변수 Base URL을 사용할 때 전송할 Bearer API 키. 저장된 자격 증명에 자체 Base URL이 있으면 환경 변수 키를 섞어 쓰지 않습니다. |
| `OPENAI_COMPAT_MODELS` | 선택 | `/models` 조회가 실패하거나 비어 있을 때 사용할 쉼표/공백 구분 폴백 모델 ID 목록 |

> **참고:** `OPENAI_COMPAT_BASE_URL` 없이 `OPENAI_COMPAT_API_KEY`만 설정된 경우 의도적으로 미설정 상태를 유지합니다. `OPENAI_COMPAT_*` 접두사를 사용해 공식 OpenAI `OPENAI_API_KEY`와 충돌하지 않습니다.

### 모델 선택 및 로그아웃

- 로그인 후 활성 모델이 없으면 탐색된 첫 번째 모델이 자동으로 선택됩니다.
- 언제든지 `/model` 명령의 `[openai-compat]` 아래에서 모델을 변경할 수 있습니다.
- `/logout`에서 **OpenAI-compatible API**(`openai-compat`)를 선택하면 `~/.pi/agent/auth.json`에서 저장된 엔드포인트와 키가 제거됩니다.

### 모델 메타데이터 수동 오버라이드 (선택)

특정 모델의 `contextWindow`, `maxTokens`, `reasoning`, `compat` 등을 재정의하려면 `~/.pi/agent/models.json`에 아래처럼 설정할 수 있습니다.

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

## Thinking / Reasoning 자동 감지 우선순위

추론 기능과 지원 레벨은 아래 순서로 결정됩니다.

| 우선순위 | 출처 | 감지 내용 |
|---|---|---|
| 1 | llama.cpp `/props` 프로브 | `chat_template_caps.reasoning_effort_levels` 및 `enable_thinking` 템플릿을 확인합니다. `unloaded` 상태 모델은 로드하지 않도록 건너뛰며, 미지원(`404`/`405`/`501`) 또는 연결 실패 시 이후 프로브를 중단합니다. |
| 2 | `/models` 메타데이터 | 명시적 `reasoning: false` / `capabilities.reasoning: false`, `reasoning_effort_levels` / `thinking_levels`, `capabilities.thinking`, `supported_parameters`(`reasoning`, `reasoning_effort`, `include_reasoning`)를 확인합니다. |
| 3 | 캐시된 모델 저장소 | 오프라인 새로고침 시 이전에 감지한 사고 설정을 유지합니다. |
| 4 | 모델 ID 규칙 테이블 | Qwen3 / QwQ(순수 Instruct 모델 제외), DeepSeek R1 / V3.1+ / V4+, GLM-4.5+ / 5+, GPT-OSS, o-시리즈 / GPT-5+ 등 선언적 규칙으로 판별합니다. |

## 아키텍처

데이터, 도메인 로직, 상위 유스케이스, 하위 어댑터, 조합 루트(Composition Root)를 명확히 분리한 단방향 계층 구조로 설계되어 있습니다.

```mermaid
flowchart TD
    index["index.ts (진입점 및 공개 API 재수출)"] --> provider["provider.ts (조합 루트)"]
    provider --> auth["auth.ts (인증 유스케이스)"]
    provider --> refresh["model-refresh.ts (모델 갱신 유스케이스)"]
    provider --> discovery["discovery.ts (모델 탐색 유스케이스)"]
    provider --> http["http-client.ts (Fetch, /props, Env 어댑터)"]
    provider --> catalog["model-catalog.ts (격리된 모델 상태)"]
    refresh --> auth
    refresh --> catalog
    refresh --> mapper["model-mapper.ts (모델 매핑)"]
    refresh --> thinking["thinking.ts (사고 감지 로직)"]
    auth --> catalog
    auth --> mapper
    discovery --> mapper
    discovery --> thinking
    mapper --> thinking
    thinking --> tdata["thinking-data.ts (프리셋·규칙 데이터)"]
    http --> thinking
    auth --> utils["utils.ts (순수 헬퍼·URL 처리)"]
    discovery --> utils
    mapper --> utils
    thinking --> utils
    utils --> config["config.ts (상수·설정·문구)"]
    types["types.ts (도메인 타입·포트 인터페이스)"] --> config
```

| 모듈 | 계층 | 책임 |
|---|---|---|
| `extensions/config.ts` | Data | 상수, 타임아웃, 기본값, HTTP 상태 코드, 엔드포인트 경로, 환경 변수 키, UI 문구 |
| `extensions/types.ts` | Contracts | 공유 도메인 타입(`CompatModel`, `ThinkingConfig`) 및 포트 인터페이스(`HttpTransport`, `ThinkingProbe`, `EnvReader`, `ModelDiscoverer`) |
| `extensions/thinking-data.ts` | Data | 선언적 사고 프리셋, 노력 레벨, `chatTemplateKwargs`, 우선순위 모델 ID 규칙 테이블 |
| `extensions/utils.ts` | Utilities | 문자열/배열/정수 파싱, 에러 정규화, 중복 제거, Base URL 정규화 순수 함수 |
| `extensions/thinking.ts` | Domain | 노력 레벨 맵 생성, `/props` 해석, 규칙 평가, 우선순위 결정, 캐시 추출 로직 |
| `extensions/model-mapper.ts` | Domain | 원격 응답 파싱, `RawRemoteModel` → `CompatModel` 변환, 수동 모델 생성, 타입 가드 |
| `extensions/model-catalog.ts` | State | 활성 모델 목록 변경을 캡슐화하는 격리된 상태 컨테이너(`ModelCatalog`) |
| `extensions/discovery.ts` | Use Case | `HttpTransport` 및 선택적 `ThinkingProbe` 포트에만 의존하는 모델 탐색 흐름 |
| `extensions/auth.ts` | Use Case | `EnvReader`, `ModelDiscoverer` 기반 로그인, 자격 증명 확인, 키/URL 해석 |
| `extensions/model-refresh.ts` | Use Case | 캐시 복원, 오프라인/수동 폴백, 네트워크 갱신 및 게시 흐름 |
| `extensions/http-client.ts` | Adapter | Fetch 기반 `HttpTransport`, llama.cpp `/props` `ThinkingProbe`, `process.env` `EnvReader` 구현체 |
| `extensions/provider.ts` | Composition | 기본 또는 주입된 어댑터를 조합해 `createOpenAICompatProvider()` 및 `discoverModels()` 제공 |
| `extensions/index.ts` | Entrypoint | Pi 확장 등록 및 공개 API 재수출 |

## 개발 및 테스트

테스트 실행:

```bash
npm test
```

단위 테스트나 커스텀 연동을 위해 `createOpenAICompatProvider(options)`에 아래 포트를 주입할 수 있습니다.

- `httpTransport`: 커스텀 `HttpTransport` 구현체
- `thinkingProbe`: 커스텀 `ThinkingProbe` 구현체
- `envReader`: 커스텀 `EnvReader` 구현체
- `clock`: 커스텀 타임스탬프 함수 (`() => number`)
- `discoverModels`: 커스텀 `ModelDiscoverer` 함수
- `fetchImpl`: 기본 Fetch 어댑터에 전달할 `fetch` 대체 함수

## 변경 이력

릴리스 내역은 [CHANGELOG.md](CHANGELOG.md)에서 확인할 수 있습니다.

## 라이선스

MIT
