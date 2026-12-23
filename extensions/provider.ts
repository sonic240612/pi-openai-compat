import { stream, streamSimple, type Provider } from "@earendil-works/pi-ai";
import { createApiKeyAuthMethod } from "./auth.ts";
import {
	COMPLETIONS_API,
	DEFAULT_BASE_URL,
	PROVIDER_ID,
	PROVIDER_NAME,
} from "./config.ts";
import { discoverModelsWithPorts } from "./discovery.ts";
import {
	createFetchHttpTransport,
	createLlamaPropsProbe,
	createProcessEnvReader,
} from "./http-client.ts";
import { ModelCatalog } from "./model-catalog.ts";
import { createModelRefresher } from "./model-refresh.ts";
import type {
	DiscoverOptions,
	DiscoverResult,
	ModelDiscoverer,
	OpenAICompatProviderOptions,
} from "./types.ts";

function resolveDiscoveryPorts(options: DiscoverOptions | OpenAICompatProviderOptions) {
	const httpTransport = options.httpTransport ?? createFetchHttpTransport(options.fetchImpl ?? fetch);
	const thinkingProbe = options.thinkingProbe ?? createLlamaPropsProbe(httpTransport);
	return { httpTransport, thinkingProbe };
}

/**
 * Convenience wrapper around `discoverModelsWithPorts` that wires default
 * Fetch transport and llama.cpp `/props` probe adapters when not provided.
 */
export async function discoverModels(
	rawBaseUrl: string,
	apiKey: string | undefined,
	signal: AbortSignal,
	optionsOrFetch: DiscoverOptions | typeof fetch = {},
): Promise<DiscoverResult> {
	const options: DiscoverOptions =
		typeof optionsOrFetch === "function" ? { fetchImpl: optionsOrFetch } : optionsOrFetch;
	const { httpTransport, thinkingProbe } = resolveDiscoveryPorts(options);

	return discoverModelsWithPorts(rawBaseUrl, apiKey, signal, {
		httpTransport,
		thinkingProbe,
		cachedThinking: options.cachedThinking,
	});
}

function createDefaultDiscoverer(options: OpenAICompatProviderOptions): ModelDiscoverer {
	if (options.discoverModels) {
		return options.discoverModels;
	}
	const { httpTransport, thinkingProbe } = resolveDiscoveryPorts(options);

	return (rawBaseUrl, apiKey, signal, discoverOptions) =>
		discoverModelsWithPorts(rawBaseUrl, apiKey, signal, {
			httpTransport,
			thinkingProbe,
			cachedThinking: discoverOptions?.cachedThinking,
		});
}

export function createOpenAICompatProvider(options: OpenAICompatProviderOptions = {}): Provider {
	const catalog = new ModelCatalog();
	const envReader = options.envReader ?? createProcessEnvReader();
	const clock = options.clock ?? Date.now;
	const discover = createDefaultDiscoverer(options);

	return {
		id: PROVIDER_ID,
		name: PROVIDER_NAME,
		baseUrl: DEFAULT_BASE_URL,
		auth: {
			apiKey: createApiKeyAuthMethod({
				catalog,
				envReader,
				discoverModels: discover,
			}),
		},
		getModels: () => catalog.getAll(),
		getAllModels: () => catalog.getAll(),
		getDefaultModelId: () => catalog.getDefaultId(),
		refreshModels: createModelRefresher({
			catalog,
			envReader,
			discoverModels: discover,
			clock,
		}),
		chatApis: [COMPLETIONS_API],
		stream: (model, context, streamOptions) => stream(model, context, streamOptions),
		streamSimple: (model, context, streamOptions) => streamSimple(model, context, streamOptions),
	};
}
