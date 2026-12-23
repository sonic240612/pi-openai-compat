import type { OpenAICompletionsCompat } from "@earendil-works/pi-ai";
import type { ModelIdThinkingRule, ThinkingConfig } from "./types.ts";

export const EFFORT_LEVELS = ["minimal", "low", "medium", "high", "xhigh", "max"] as const;

export const OFF_EFFORT_KEY = "none";

export const EFFORT_KWARGS = {
	enable_thinking: { $var: "thinking.enabled" },
	reasoning_effort: { $var: "thinking.effort" },
} as const;

export const BASE_COMPAT: OpenAICompletionsCompat = {
	supportsStore: false,
	supportsUsageInStreaming: true,
	supportsStrictMode: false,
	maxTokensField: "max_tokens",
};

export const THINKING_PRESETS = {
	none: {
		reasoning: false,
		compat: { supportsReasoningEffort: false },
	},
	qwenTemplate: {
		reasoning: true,
		thinkingLevelMap: { off: "off", minimal: null, low: null, medium: "medium", high: null, xhigh: null },
		compat: {
			supportsReasoningEffort: false,
			thinkingFormat: "qwen-chat-template",
		},
	},
	standardReasoning: {
		reasoning: true,
		compat: {
			supportsReasoningEffort: true,
		},
	},
	gptOss: {
		reasoning: true,
		thinkingLevelMap: {
			off: null,
			minimal: null,
			low: "low",
			medium: "medium",
			high: "high",
			xhigh: null,
			max: null,
		},
		compat: {
			supportsReasoningEffort: true,
		},
	},
	deepseek: {
		reasoning: true,
		compat: {
			supportsReasoningEffort: true,
			thinkingFormat: "deepseek",
			requiresReasoningContentOnAssistantMessages: true,
		},
	},
	zai: {
		reasoning: true,
		compat: {
			supportsReasoningEffort: true,
			thinkingFormat: "zai",
		},
	},
} as const satisfies Record<string, ThinkingConfig>;

/**
 * Ordered declarative rules for inferring thinking capabilities from model IDs.
 * First matching rule wins.
 */
export const MODEL_ID_THINKING_RULES: readonly ModelIdThinkingRule[] = [
	{
		// GPT-OSS supports low/medium/high reasoning effort without an off mode.
		name: "gpt-oss",
		pattern: /(?:^|[/:_.-])gpt-oss(?:[-_/:.]|$)/i,
		config: THINKING_PRESETS.gptOss,
	},
	{
		// Qwen3 / QwQ / Qwen*-Thinking (excluding pure Instruct variants without "think").
		name: "qwen-thinking",
		pattern: /(?:^|[/:_.-])(?:qwq|qwen3(?:\.\d+)?(?:[-_/:.]|$)|qwen.*think)/i,
		excludePattern: /^(?=[\s\S]*instruct)(?![\s\S]*think)/i,
		excludedConfig: THINKING_PRESETS.none,
		config: THINKING_PRESETS.qwenTemplate,
	},
	{
		// DeepSeek reasoning family (R1, Reasoner, Think, V3.1+, V4+).
		name: "deepseek-reasoning",
		pattern: /deepseek.*(?:r1|reason|think|v3\.[1-9]|v4)/i,
		config: THINKING_PRESETS.deepseek,
	},
	{
		// GLM-4.5+ / GLM-5+ reasoning models.
		name: "glm-reasoning",
		pattern: /(?:^|[/:_.-])glm[-_]?(?:4\.[5-9]|[5-9])/i,
		config: THINKING_PRESETS.zai,
	},
	{
		// OpenAI o-series / GPT-5+ and other well-known reasoning families.
		name: "standard-reasoning-families",
		pattern:
			/(?:^|[/:_.-])(?:o[1-9](?:[-_.]|$)|gpt-[5-9]|reason(?:er|ing)?|think(?:er|ing)?|r1(?:\b|[-_])|deep(?:\b|[-_])|magistral|gemma[-_]?4|claude[-_]?(?:3[.-]7|[4-9])|gemini[-_]?(?:2\.5|[3-9])|grok[-_]?(?:3[-_.]?mini|[4-9])|kimi[-_.]?k2[-_.]?(?:5|think)|minimax[-_.]?m[2-9]|mimo[-_.]?v[2-9])/i,
		config: THINKING_PRESETS.standardReasoning,
	},
];
