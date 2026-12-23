import { NETWORK_CONFIG, URL_CONFIG } from "./config.ts";
import { resolveThinkingFromProps } from "./thinking.ts";
import type {
	EnvReader,
	HttpGetRequest,
	HttpResponse,
	HttpTransport,
	LlamaPropsResponse,
	ThinkingProbe,
} from "./types.ts";
import { toPropsRootUrl } from "./utils.ts";

export function buildJsonHeaders(apiKey: string | undefined): Record<string, string> {
	const headers: Record<string, string> = {
		Accept: NETWORK_CONFIG.jsonAcceptHeader,
	};
	if (apiKey) {
		headers.Authorization = `${NETWORK_CONFIG.bearerPrefix}${apiKey}`;
	}
	return headers;
}

export function createRequestSignal(signal: AbortSignal, timeoutMs: number): AbortSignal {
	const timeoutSignal = AbortSignal.timeout(timeoutMs);
	return AbortSignal.any([signal, timeoutSignal]);
}

/**
 * Low-level `HttpTransport` adapter backed by the standard Fetch API.
 */
export function createFetchHttpTransport(fetchImpl: typeof fetch = fetch): HttpTransport {
	return {
		get: async (request: HttpGetRequest): Promise<HttpResponse> => {
			const response = await fetchImpl(request.url, {
				method: NETWORK_CONFIG.httpMethodGet,
				headers: buildJsonHeaders(request.apiKey),
				signal: createRequestSignal(request.signal, request.timeoutMs),
			});
			return response;
		},
	};
}

/**
 * Low-level llama.cpp `/props` adapter implementing `ThinkingProbe`.
 */
export function createLlamaPropsProbe(httpTransport: HttpTransport): ThinkingProbe {
	return {
		probe: async ({ baseUrl, modelId, apiKey, signal }) => {
			const root = toPropsRootUrl(baseUrl);
			const url = `${root}${URL_CONFIG.propsPath}?model=${encodeURIComponent(modelId)}`;
			try {
				const response = await httpTransport.get({
					url,
					apiKey,
					timeoutMs: NETWORK_CONFIG.propsTimeoutMs,
					signal,
				});
				if (NETWORK_CONFIG.propsUnsupportedStatuses.has(response.status)) {
					return { supported: false };
				}
				if (!response.ok) {
					return { supported: true };
				}
				const payload = await response.json();
				if (payload && typeof payload === "object") {
					return {
						supported: true,
						thinking: resolveThinkingFromProps(payload as LlamaPropsResponse),
					};
				}
				return { supported: true };
			} catch {
				return { supported: false };
			}
		},
	};
}

/**
 * Default `EnvReader` adapter backed by `process.env`.
 */
export function createProcessEnvReader(): EnvReader {
	return {
		get: (key) => process.env[key],
	};
}
