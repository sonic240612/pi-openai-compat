import {
	ERROR_MESSAGES,
	NETWORK_CONFIG,
	PROBEABLE_MODEL_STATUSES,
	URL_CONFIG,
} from "./config.ts";
import { createCompatModel, parseModelsPayload } from "./model-mapper.ts";
import { detectThinking } from "./thinking.ts";
import type {
	CompatModel,
	DiscoverResult,
	HttpTransport,
	NamedModelEntry,
	ThinkingConfig,
	ThinkingProbe,
} from "./types.ts";
import {
	buildCandidateBaseUrls,
	dedupeNamedModelEntries,
	normalizeBaseUrl,
	toError,
} from "./utils.ts";

export interface DiscoveryPorts {
	httpTransport: HttpTransport;
	thinkingProbe?: ThinkingProbe;
	cachedThinking?: ReadonlyMap<string, ThinkingConfig>;
}

function canProbeModelStatus(statusValue: unknown): boolean {
	return statusValue === undefined || (typeof statusValue === "string" && PROBEABLE_MODEL_STATUSES.has(statusValue));
}

async function resolveDiscoveredModels(
	baseUrl: string,
	entries: readonly NamedModelEntry[],
	apiKey: string | undefined,
	signal: AbortSignal,
	ports: DiscoveryPorts,
): Promise<CompatModel[]> {
	// Stop probing after the first unsupported/unreachable response.
	let probeSupported = Boolean(ports.thinkingProbe);
	const models: CompatModel[] = [];

	for (const { id, raw } of entries) {
		let probedThinking: ThinkingConfig | undefined;
		if (probeSupported && canProbeModelStatus(raw.status?.value) && !signal.aborted) {
			const probeResult = await ports.thinkingProbe!.probe({
				baseUrl,
				modelId: id,
				apiKey,
				signal,
			});
			probeSupported = probeResult.supported;
			probedThinking = probeResult.thinking;
		}
		const thinking = detectThinking(id, raw, probedThinking, ports.cachedThinking?.get(id));
		models.push(createCompatModel(id, baseUrl, raw, thinking));
	}

	return models;
}

/**
 * High-level model discovery orchestration.
 * Depends only on abstract `HttpTransport` and optional `ThinkingProbe` ports.
 */
export async function discoverModelsWithPorts(
	rawBaseUrl: string,
	apiKey: string | undefined,
	signal: AbortSignal,
	ports: DiscoveryPorts,
): Promise<DiscoverResult> {
	const normalized = normalizeBaseUrl(rawBaseUrl);
	const candidates = buildCandidateBaseUrls(normalized);

	let lastError: Error | undefined;
	for (let index = 0; index < candidates.length; index++) {
		const candidate = candidates[index];
		const modelsUrl = `${candidate}${URL_CONFIG.modelsPath}`;
		try {
			const response = await ports.httpTransport.get({
				url: modelsUrl,
				apiKey,
				timeoutMs: NETWORK_CONFIG.discoveryTimeoutMs,
				signal,
			});
			if (!response.ok) {
				// Retry with /v1 suffix when a bare host URL returns 404.
				if (response.status === NETWORK_CONFIG.notFoundStatus && index < candidates.length - 1) {
					lastError = new Error(ERROR_MESSAGES.modelsHttpFailure(candidate, response.status, ""));
					continue;
				}
				const bodyText = await response.text().catch(() => "");
				const detail = bodyText.trim().slice(0, NETWORK_CONFIG.errorBodyMaxLength);
				throw new Error(ERROR_MESSAGES.modelsHttpFailure(candidate, response.status, detail));
			}

			const payload = await response.json();
			const entries = dedupeNamedModelEntries(parseModelsPayload(payload));
			const models = await resolveDiscoveredModels(candidate, entries, apiKey, signal, ports);
			return { baseUrl: candidate, models };
		} catch (error) {
			if (signal.aborted) {
				throw error;
			}
			lastError = toError(error);
		}
	}

	throw lastError ?? new Error(ERROR_MESSAGES.modelsFetchFallback(normalized));
}
