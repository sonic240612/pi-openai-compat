import type {
	ApiKeyCredential,
	ProviderAuthMethods,
	ProviderEnv,
} from "@earendil-works/pi-ai";
import {
	AUTH_METHOD_NAME,
	AUTH_TYPE_API_KEY,
	DEFAULT_BASE_URL,
	DEFAULT_LOCAL_API_KEY,
	ENV_API_KEY,
	ENV_BASE_URL,
	ENV_MODELS,
	LOGIN_COPY,
} from "./config.ts";
import type { ModelCatalog } from "./model-catalog.ts";
import { createCompatModel } from "./model-mapper.ts";
import type { CompatModel, EnvReader, ModelDiscoverer } from "./types.ts";
import {
	getErrorMessage,
	getStringEnv,
	normalizeBaseUrl,
	parseManualModelIds,
	resolveConfiguredBaseUrl,
	toNonEmptyString,
} from "./utils.ts";

export interface AuthMethodDeps {
	catalog: ModelCatalog;
	envReader: EnvReader;
	discoverModels: ModelDiscoverer;
}

export function isUsingStoredBaseUrl(credential: ApiKeyCredential | undefined): boolean {
	return Boolean(getStringEnv(credential?.env, ENV_BASE_URL));
}

export function pickEffectiveApiKey(
	credential: ApiKeyCredential | undefined,
	envApiKey: string | undefined,
	fallback: string | undefined,
): string | undefined {
	const usingStored = isUsingStoredBaseUrl(credential);
	return credential?.key || (usingStored ? undefined : envApiKey) || fallback;
}

export function resolveBaseUrlFromCredential(
	credential: ApiKeyCredential | undefined,
	envBaseUrl: string | undefined,
): string | undefined {
	return resolveConfiguredBaseUrl(credential?.env, envBaseUrl, ENV_BASE_URL);
}

async function resolveEndpointFromContext(
	ctx: { env(name: string): Promise<string | undefined> },
	credential: ApiKeyCredential | undefined,
	signal: AbortSignal,
): Promise<string | undefined> {
	signal.throwIfAborted();
	const envBaseUrl = await ctx.env(ENV_BASE_URL);
	signal.throwIfAborted();
	return resolveBaseUrlFromCredential(credential, envBaseUrl);
}

export function createApiKeyAuthMethod(
	deps: AuthMethodDeps,
): NonNullable<ProviderAuthMethods["apiKey"]> {
	const { catalog, envReader, discoverModels } = deps;

	return {
		name: AUTH_METHOD_NAME,
		login: async (interaction) => {
			interaction.signal.throwIfAborted();
			const defaultUrl = toNonEmptyString(envReader.get(ENV_BASE_URL)) ?? DEFAULT_BASE_URL;
			const enteredUrl = await interaction.prompt({
				type: "text",
				message: LOGIN_COPY.baseUrlPrompt,
				placeholder: defaultUrl,
			});
			interaction.signal.throwIfAborted();
			let baseUrl = normalizeBaseUrl(enteredUrl.trim() || defaultUrl);

			const apiKey = (
				await interaction.prompt({
					type: "secret",
					message: LOGIN_COPY.apiKeyPrompt,
					placeholder: LOGIN_COPY.apiKeyPlaceholder,
				})
			).trim();
			interaction.signal.throwIfAborted();

			interaction.notify({
				type: "progress",
				message: LOGIN_COPY.checkingModels(baseUrl),
			});

			let discovered: CompatModel[] = [];
			let discoveryError: string | undefined;
			try {
				const result = await discoverModels(baseUrl, apiKey || undefined, interaction.signal);
				baseUrl = result.baseUrl;
				discovered = result.models;
			} catch (error) {
				interaction.signal.throwIfAborted();
				discoveryError = getErrorMessage(error);
			}

			const env: ProviderEnv = { [ENV_BASE_URL]: baseUrl };

			if (discovered.length > 0) {
				interaction.notify({
					type: "progress",
					message: LOGIN_COPY.foundModels(discovered.length, baseUrl),
				});
				catalog.replace(discovered);
			} else {
				interaction.notify({
					type: "info",
					message: discoveryError
						? LOGIN_COPY.discoveryFailed(discoveryError)
						: LOGIN_COPY.noModelsReturned(baseUrl),
				});
				const enteredModels = await interaction.prompt({
					type: "text",
					message: LOGIN_COPY.manualModelsPrompt,
					placeholder: LOGIN_COPY.manualModelsPlaceholder,
				});
				interaction.signal.throwIfAborted();
				const manualIds = parseManualModelIds(enteredModels);
				if (manualIds.length > 0) {
					env[ENV_MODELS] = manualIds.join(",");
					catalog.replace(manualIds.map((id) => createCompatModel(id, baseUrl)));
				} else {
					catalog.clear();
				}
			}

			return {
				type: AUTH_TYPE_API_KEY,
				...(apiKey ? { key: apiKey } : {}),
				env,
			};
		},
		check: async ({ ctx, credential, signal }) => {
			const baseUrl = await resolveEndpointFromContext(ctx, credential, signal);
			if (!baseUrl) return undefined;
			return {
				type: AUTH_TYPE_API_KEY,
				source: credential?.env?.[ENV_BASE_URL] ? baseUrl : ENV_BASE_URL,
			};
		},
		resolve: async ({ ctx, credential, signal }) => {
			const baseUrl = await resolveEndpointFromContext(ctx, credential, signal);
			if (!baseUrl) return undefined;

			const usingStored = isUsingStoredBaseUrl(credential);
			const envApiKey = usingStored ? undefined : await ctx.env(ENV_API_KEY);
			const apiKey = pickEffectiveApiKey(credential, envApiKey, DEFAULT_LOCAL_API_KEY)!;
			signal.throwIfAborted();

			return {
				auth: { apiKey, baseUrl },
				env: { ...credential?.env, [ENV_BASE_URL]: baseUrl },
				source: usingStored ? baseUrl : ENV_BASE_URL,
			};
		},
	};
}
