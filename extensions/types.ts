import type {
	Model,
	OpenAICompletionsCompat,
	ThinkingLevelMap,
} from "@earendil-works/pi-ai";
import type { COMPLETIONS_API } from "./config.ts";

export type CompatModel = Model<typeof COMPLETIONS_API>;

export interface ThinkingConfig {
	reasoning: boolean;
	thinkingLevelMap?: ThinkingLevelMap;
	compat?: OpenAICompletionsCompat;
}

export interface ModelIdThinkingRule {
	readonly name: string;
	readonly pattern: RegExp;
	readonly excludePattern?: RegExp;
	readonly excludedConfig?: ThinkingConfig;
	readonly config: ThinkingConfig;
}

export interface LlamaPropsResponse {
	chat_template?: string;
	chat_template_caps?: {
		reasoning_effort_levels?: string[];
	};
}

export interface RawRemoteModel {
	id?: unknown;
	name?: unknown;
	reasoning?: unknown;
	context_length?: unknown;
	context_window?: unknown;
	max_context_length?: unknown;
	max_model_len?: unknown;
	max_output_tokens?: unknown;
	max_tokens?: unknown;
	supported_parameters?: unknown;
	reasoning_effort_levels?: unknown;
	thinking_levels?: unknown;
	capabilities?: {
		reasoning?: unknown;
		thinking?: unknown;
		thinking_format?: unknown;
	};
	status?: {
		value?: unknown;
	};
	meta?: {
		n_ctx?: unknown;
		n_ctx_train?: unknown;
	};
	architecture?: {
		input_modalities?: unknown;
	};
}

export interface NamedModelEntry {
	id: string;
	raw: RawRemoteModel;
}

export interface DiscoverResult {
	baseUrl: string;
	models: CompatModel[];
}

export interface DiscoverOptions {
	fetchImpl?: typeof fetch;
	cachedThinking?: ReadonlyMap<string, ThinkingConfig>;
	httpTransport?: HttpTransport;
	thinkingProbe?: ThinkingProbe;
}

export interface OpenAICompatProviderOptions {
	fetchImpl?: typeof fetch;
	httpTransport?: HttpTransport;
	thinkingProbe?: ThinkingProbe;
	envReader?: EnvReader;
	clock?: () => number;
	discoverModels?: ModelDiscoverer;
}

export interface HttpGetRequest {
	url: string;
	apiKey?: string;
	timeoutMs: number;
	signal: AbortSignal;
}

export interface HttpResponse {
	ok: boolean;
	status: number;
	json(): Promise<unknown>;
	text(): Promise<string>;
}

/**
 * High-level HTTP abstraction so discovery and capability probes do not
 * depend directly on the global `fetch` implementation.
 */
export interface HttpTransport {
	get(request: HttpGetRequest): Promise<HttpResponse>;
}

export interface ThinkingProbeRequest {
	baseUrl: string;
	modelId: string;
	apiKey?: string;
	signal: AbortSignal;
}

export interface ThinkingProbeResult {
	supported: boolean;
	thinking?: ThinkingConfig;
}

/**
 * Optional server-specific capability probe (e.g. llama.cpp `/props`).
 * Returning `supported: false` tells discovery to stop probing remaining models.
 */
export interface ThinkingProbe {
	probe(request: ThinkingProbeRequest): Promise<ThinkingProbeResult>;
}

/**
 * Abstraction over environment variable access (e.g. `process.env`).
 */
export interface EnvReader {
	get(key: string): string | undefined;
}

/**
 * Abstraction over model discovery used by auth and refresh use cases.
 */
export interface ModelDiscoverer {
	(
		rawBaseUrl: string,
		apiKey: string | undefined,
		signal: AbortSignal,
		options?: Pick<DiscoverOptions, "cachedThinking">,
	): Promise<DiscoverResult>;
}
