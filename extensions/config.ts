export const PROVIDER_ID = "openai-compat";
export const PROVIDER_NAME = "OpenAI-compatible API";
export const AUTH_METHOD_NAME = "OpenAI-compatible endpoint";
export const AUTH_TYPE_API_KEY = "api_key" as const;
export const COMPLETIONS_API = "openai-completions" as const;
export const CHAT_MODEL_TYPE = "chat" as const;

export const DEFAULT_BASE_URL = "http://127.0.0.1:8000/v1";
export const DEFAULT_LOCAL_API_KEY = "local";

export const ENV_BASE_URL = "OPENAI_COMPAT_BASE_URL";
export const ENV_MODELS = "OPENAI_COMPAT_MODELS";
export const ENV_API_KEY = "OPENAI_COMPAT_API_KEY";

export const MODEL_DEFAULTS = {
	contextWindow: 128_000,
	maxTokensCap: 16_384,
	zeroCost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	defaultInputModalities: ["text"] as ("text" | "image")[],
	visionInputModalities: ["text", "image"] as ("text" | "image")[],
	imageModality: "image",
} as const;

export const NETWORK_CONFIG = {
	discoveryTimeoutMs: 10_000,
	propsTimeoutMs: 2_000,
	errorBodyMaxLength: 200,
	httpMethodGet: "GET",
	jsonAcceptHeader: "application/json",
	bearerPrefix: "Bearer ",
	notFoundStatus: 404,
	propsUnsupportedStatuses: new Set([404, 405, 501]),
} as const;

export const URL_CONFIG = {
	allowedProtocols: new Set(["http:", "https:"]),
	apiVersionSuffix: "/v1",
	modelsPath: "/models",
	propsPath: "/props",
	trailingSlashesPattern: /\/+$/,
	chatCompletionsSuffixPattern: /\/chat\/completions$/i,
	modelsSuffixPattern: /\/models$/i,
	apiVersionSuffixPattern: /\/v1$/i,
} as const;

export const PROBEABLE_MODEL_STATUSES = new Set<string>(["loaded", "sleeping"]);

export const REASONING_SUPPORTED_PARAMETERS = new Set<string>([
	"reasoning",
	"reasoning_effort",
	"include_reasoning",
]);

export const ENABLE_THINKING_TEMPLATE_TOKEN = "enable_thinking";

export const LOGIN_COPY = {
	baseUrlPrompt: "OpenAI-compatible API Base URL",
	apiKeyPrompt: "API key (optional, leave blank for local servers)",
	apiKeyPlaceholder: "sk-... or press Enter",
	manualModelsPrompt: "Model ID(s) (comma-separated, optional)",
	manualModelsPlaceholder: "e.g. llama-3.3-70b, Qwen/Qwen2.5-Coder-32B-Instruct",
	checkingModels: (baseUrl: string) => `Checking ${baseUrl}${URL_CONFIG.modelsPath}...`,
	foundModels: (count: number, baseUrl: string) => `Found ${count} model(s) at ${baseUrl}.`,
	discoveryFailed: (errorMessage: string) =>
		`Could not auto-discover models (${errorMessage}). You can enter model ID(s) manually below.`,
	noModelsReturned: (baseUrl: string) =>
		`No models returned by ${baseUrl}${URL_CONFIG.modelsPath}. You can enter model ID(s) manually below.`,
} as const;

export const ERROR_MESSAGES = {
	emptyBaseUrl: "Base URL cannot be empty.",
	invalidBaseUrl: (raw: string) => `Invalid Base URL: "${raw}". Expected an http:// or https:// URL.`,
	unsupportedProtocol: (protocol: string) =>
		`Unsupported protocol "${protocol}". Use http:// or https://.`,
	modelsHttpFailure: (candidate: string, status: number, detail: string) =>
		`GET ${candidate}${URL_CONFIG.modelsPath} failed with HTTP ${status}${detail ? `: ${detail}` : ""}`,
	modelsFetchFallback: (normalized: string) =>
		`Failed to fetch models from ${normalized}${URL_CONFIG.modelsPath}`,
} as const;
