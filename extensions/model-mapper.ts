import { isModelType, type Api, type Model } from "@earendil-works/pi-ai";
import {
	CHAT_MODEL_TYPE,
	COMPLETIONS_API,
	MODEL_DEFAULTS,
	PROVIDER_ID,
} from "./config.ts";
import { BASE_COMPAT } from "./thinking-data.ts";
import { detectThinking } from "./thinking.ts";
import type { CompatModel, RawRemoteModel, ThinkingConfig } from "./types.ts";
import { extractPositiveInt, parseManualModelIds, toNonEmptyString } from "./utils.ts";

export function parseModelsPayload(payload: unknown): RawRemoteModel[] {
	if (Array.isArray(payload)) {
		return payload as RawRemoteModel[];
	}
	if (payload && typeof payload === "object") {
		const record = payload as Record<string, unknown>;
		if (Array.isArray(record.data)) {
			return record.data as RawRemoteModel[];
		}
		if (Array.isArray(record.models)) {
			return record.models as RawRemoteModel[];
		}
	}
	return [];
}

function resolveContextWindow(raw: RawRemoteModel | undefined): number {
	return (
		extractPositiveInt(
			raw?.max_model_len,
			raw?.context_length,
			raw?.context_window,
			raw?.max_context_length,
			raw?.meta?.n_ctx,
			raw?.meta?.n_ctx_train,
		) ?? MODEL_DEFAULTS.contextWindow
	);
}

function resolveMaxTokens(raw: RawRemoteModel | undefined, contextWindow: number): number {
	const rawMaxTokens = extractPositiveInt(raw?.max_output_tokens, raw?.max_tokens);
	return rawMaxTokens !== undefined
		? Math.min(rawMaxTokens, contextWindow)
		: Math.min(contextWindow, MODEL_DEFAULTS.maxTokensCap);
}

function resolveInputModalities(raw: RawRemoteModel | undefined): ("text" | "image")[] {
	const inputModalities = Array.isArray(raw?.architecture?.input_modalities)
		? raw.architecture.input_modalities
		: [];
	return inputModalities.includes(MODEL_DEFAULTS.imageModality)
		? [...MODEL_DEFAULTS.visionInputModalities]
		: [...MODEL_DEFAULTS.defaultInputModalities];
}

export function createCompatModel(
	id: string,
	baseUrl: string,
	raw?: RawRemoteModel,
	thinking?: ThinkingConfig,
): CompatModel {
	const contextWindow = resolveContextWindow(raw);
	const maxTokens = resolveMaxTokens(raw, contextWindow);
	const input = resolveInputModalities(raw);
	const name = toNonEmptyString(raw?.name) ?? id;
	const resolvedThinking = thinking ?? detectThinking(id, raw);

	return {
		id,
		name,
		api: COMPLETIONS_API,
		provider: PROVIDER_ID,
		baseUrl,
		reasoning: resolvedThinking.reasoning,
		...(resolvedThinking.thinkingLevelMap
			? { thinkingLevelMap: resolvedThinking.thinkingLevelMap }
			: {}),
		input,
		cost: { ...MODEL_DEFAULTS.zeroCost },
		contextWindow,
		maxTokens,
		compat: {
			...BASE_COMPAT,
			...resolvedThinking.compat,
		},
	};
}

export function buildManualModels(baseUrl: string, rawIds: string | undefined): CompatModel[] {
	return parseManualModelIds(rawIds).map((id) => createCompatModel(id, baseUrl));
}

export function isStoredCompatModel(model: unknown): model is CompatModel {
	return (
		typeof model === "object" &&
		model !== null &&
		isModelType(model as Model<Api>, CHAT_MODEL_TYPE) &&
		(model as Model<Api>).provider === PROVIDER_ID &&
		(model as Model<Api>).api === COMPLETIONS_API
	);
}
