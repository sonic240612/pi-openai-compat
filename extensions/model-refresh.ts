import type { Provider } from "@earendil-works/pi-ai";
import {
	AUTH_TYPE_API_KEY,
	ENV_API_KEY,
	ENV_BASE_URL,
	ENV_MODELS,
} from "./config.ts";
import { pickEffectiveApiKey, resolveBaseUrlFromCredential } from "./auth.ts";
import type { ModelCatalog } from "./model-catalog.ts";
import { buildManualModels, isStoredCompatModel } from "./model-mapper.ts";
import { extractStoredThinking } from "./thinking.ts";
import type {
	CompatModel,
	EnvReader,
	ModelDiscoverer,
	ThinkingConfig,
} from "./types.ts";
import { getStringEnv, toError } from "./utils.ts";

export interface ModelRefreshDeps {
	catalog: ModelCatalog;
	envReader: EnvReader;
	discoverModels: ModelDiscoverer;
	clock: () => number;
}

type RefreshContext = Parameters<NonNullable<Provider["refreshModels"]>>[0];

async function publishModels(
	context: RefreshContext,
	catalog: ModelCatalog,
	nextModels: CompatModel[],
	clock: () => number,
	persist: boolean,
): Promise<boolean> {
	return context.publish({
		...(persist ? { persist: { models: nextModels, checkedAt: clock() } } : {}),
		update: () => {
			catalog.replace(nextModels);
		},
	});
}

function restoreCachedModels(
	storedModels: readonly unknown[],
	baseUrl: string | undefined,
): { restored: CompatModel[]; cachedThinking: Map<string, ThinkingConfig> } {
	const restored = storedModels.filter(
		(model): model is CompatModel =>
			isStoredCompatModel(model) && (!baseUrl || model.baseUrl === baseUrl),
	);
	const cachedThinking = new Map<string, ThinkingConfig>();
	for (const model of restored) {
		cachedThinking.set(model.id, extractStoredThinking(model));
	}
	return { restored, cachedThinking };
}

export function createModelRefresher(
	deps: ModelRefreshDeps,
): NonNullable<Provider["refreshModels"]> {
	const { catalog, envReader, discoverModels, clock } = deps;

	return async (context) => {
		const credential =
			context.credential?.type === AUTH_TYPE_API_KEY ? context.credential : undefined;
		const baseUrl = resolveBaseUrlFromCredential(credential, envReader.get(ENV_BASE_URL));
		const manualModels = baseUrl
			? buildManualModels(
					baseUrl,
					getStringEnv(credential?.env, ENV_MODELS) ?? envReader.get(ENV_MODELS),
				)
			: [];

		let cachedThinking = new Map<string, ThinkingConfig>();
		if (context.stored) {
			const restoredResult = restoreCachedModels(context.stored.models, baseUrl);
			cachedThinking = restoredResult.cachedThinking;
			if (restoredResult.restored.length > 0) {
				const published = await publishModels(
					context,
					catalog,
					restoredResult.restored,
					clock,
					false,
				);
				if (!published) return;
			}
		}

		if (!baseUrl) return;

		if (!context.allowNetwork || context.signal.aborted) {
			if (catalog.isEmpty() && manualModels.length > 0) {
				await publishModels(context, catalog, manualModels, clock, true);
			}
			return;
		}

		const apiKey = pickEffectiveApiKey(credential, envReader.get(ENV_API_KEY), undefined);

		let refreshed: CompatModel[] = [];
		let discoveryError: Error | undefined;
		try {
			const result = await discoverModels(baseUrl, apiKey, context.signal, { cachedThinking });
			refreshed = result.models;
		} catch (error) {
			if (context.signal.aborted) return;
			discoveryError = toError(error);
		}

		if (context.signal.aborted) return;

		if (refreshed.length > 0) {
			await publishModels(context, catalog, refreshed, clock, true);
			return;
		}

		if (manualModels.length > 0) {
			await publishModels(context, catalog, manualModels, clock, true);
			return;
		}

		if (discoveryError && catalog.isEmpty()) {
			throw discoveryError;
		}
	};
}
