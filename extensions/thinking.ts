import type { OpenAICompletionsCompat, ThinkingLevelMap } from "@earendil-works/pi-ai";
import {
	ENABLE_THINKING_TEMPLATE_TOKEN,
	REASONING_SUPPORTED_PARAMETERS,
} from "./config.ts";
import {
	EFFORT_KWARGS,
	EFFORT_LEVELS,
	MODEL_ID_THINKING_RULES,
	OFF_EFFORT_KEY,
	THINKING_PRESETS,
} from "./thinking-data.ts";
import type {
	CompatModel,
	LlamaPropsResponse,
	RawRemoteModel,
	ThinkingConfig,
} from "./types.ts";
import { filterStringArray } from "./utils.ts";

function hasKnownEffortLevel(levels: readonly string[]): boolean {
	return EFFORT_LEVELS.some((level) => levels.includes(level));
}

export function buildEffortLevelMap(levels: readonly string[]): ThinkingLevelMap {
	const thinkingLevelMap: ThinkingLevelMap = levels.includes(OFF_EFFORT_KEY) ? { off: OFF_EFFORT_KEY } : {};
	for (const level of EFFORT_LEVELS) {
		thinkingLevelMap[level] = levels.includes(level) ? level : null;
	}
	return thinkingLevelMap;
}

function buildEffortThinkingConfig(
	levels: readonly string[],
	compat: OpenAICompletionsCompat,
): ThinkingConfig | undefined {
	if (!hasKnownEffortLevel(levels)) {
		return undefined;
	}
	return {
		reasoning: true,
		thinkingLevelMap: buildEffortLevelMap(levels),
		compat,
	};
}

export function resolveThinkingFromProps(props: LlamaPropsResponse): ThinkingConfig | undefined {
	const levels = filterStringArray(props.chat_template_caps?.reasoning_effort_levels);
	const fromEffortLevels = buildEffortThinkingConfig(levels, {
		supportsReasoningEffort: false,
		thinkingFormat: "chat-template",
		chatTemplateKwargs: EFFORT_KWARGS,
	});
	if (fromEffortLevels) {
		return fromEffortLevels;
	}
	if (
		typeof props.chat_template === "string" &&
		props.chat_template.includes(ENABLE_THINKING_TEMPLATE_TOKEN)
	) {
		return THINKING_PRESETS.qwenTemplate;
	}
	return undefined;
}

export function detectThinkingFromModelId(id: string): ThinkingConfig {
	for (const rule of MODEL_ID_THINKING_RULES) {
		if (!rule.pattern.test(id)) continue;
		if (rule.excludePattern?.test(id)) {
			if (rule.excludedConfig) {
				return rule.excludedConfig;
			}
			continue;
		}
		return rule.config;
	}
	return THINKING_PRESETS.none;
}

function extractRawEffortLevels(raw: RawRemoteModel | undefined): string[] | undefined {
	if (Array.isArray(raw?.reasoning_effort_levels)) {
		return filterStringArray(raw.reasoning_effort_levels);
	}
	if (Array.isArray(raw?.thinking_levels)) {
		return filterStringArray(raw.thinking_levels);
	}
	return undefined;
}

function explicitlySupportsReasoning(raw: RawRemoteModel | undefined): boolean {
	if (!raw) return false;
	if (
		raw.reasoning === true ||
		raw.capabilities?.reasoning === true ||
		raw.capabilities?.thinking === true
	) {
		return true;
	}
	const supportedParams = filterStringArray(raw.supported_parameters);
	return supportedParams.some((param) => REASONING_SUPPORTED_PARAMETERS.has(param));
}

export function detectThinking(
	id: string,
	raw?: RawRemoteModel,
	fromProbe?: ThinkingConfig,
	cached?: ThinkingConfig,
): ThinkingConfig {
	if (fromProbe) {
		return fromProbe;
	}

	if (raw?.reasoning === false || raw?.capabilities?.reasoning === false) {
		return THINKING_PRESETS.none;
	}

	const rawLevels = extractRawEffortLevels(raw);
	if (rawLevels) {
		const fromLevels = buildEffortThinkingConfig(rawLevels, {
			supportsReasoningEffort: true,
		});
		if (fromLevels) {
			return fromLevels;
		}
	}

	if (explicitlySupportsReasoning(raw)) {
		const byId = detectThinkingFromModelId(id);
		return byId.reasoning ? byId : THINKING_PRESETS.standardReasoning;
	}

	if (cached) {
		return cached;
	}

	return detectThinkingFromModelId(id);
}

export function extractStoredThinking(model: CompatModel): ThinkingConfig {
	return {
		reasoning: model.reasoning,
		...(model.thinkingLevelMap ? { thinkingLevelMap: model.thinkingLevelMap } : {}),
		compat: {
			supportsReasoningEffort: model.compat?.supportsReasoningEffort ?? false,
			...(model.compat?.thinkingFormat ? { thinkingFormat: model.compat.thinkingFormat } : {}),
			...(model.compat?.chatTemplateKwargs
				? { chatTemplateKwargs: model.compat.chatTemplateKwargs }
				: {}),
			...(model.compat?.requiresReasoningContentOnAssistantMessages !== undefined
				? {
						requiresReasoningContentOnAssistantMessages:
							model.compat.requiresReasoningContentOnAssistantMessages,
					}
				: {}),
		},
	};
}
