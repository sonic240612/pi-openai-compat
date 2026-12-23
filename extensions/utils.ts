import type { ProviderEnv } from "@earendil-works/pi-ai";
import { ERROR_MESSAGES, URL_CONFIG } from "./config.ts";
import type { NamedModelEntry, RawRemoteModel } from "./types.ts";

export function toNonEmptyString(value: unknown): string | undefined {
	if (typeof value !== "string") return undefined;
	const trimmed = value.trim();
	return trimmed || undefined;
}

export function filterStringArray(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return value.filter((item): item is string => typeof item === "string");
}

export function extractPositiveInt(...values: unknown[]): number | undefined {
	for (const value of values) {
		if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
			return value;
		}
	}
	return undefined;
}

export function toError(error: unknown): Error {
	return error instanceof Error ? error : new Error(String(error));
}

export function getErrorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export function getStringEnv(env: ProviderEnv | undefined, key: string): string | undefined {
	return toNonEmptyString(env?.[key]);
}

export function dedupeStrings(values: Iterable<string>): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const value of values) {
		const trimmed = value.trim();
		if (trimmed && !seen.has(trimmed)) {
			seen.add(trimmed);
			result.push(trimmed);
		}
	}
	return result;
}

export function parseManualModelIds(raw: string | undefined): string[] {
	if (!raw) return [];
	return dedupeStrings(raw.split(/[\s,]+/));
}

export function dedupeNamedModelEntries(rawModels: readonly RawRemoteModel[]): NamedModelEntry[] {
	const seen = new Set<string>();
	const entries: NamedModelEntry[] = [];
	for (const entry of rawModels) {
		const id = toNonEmptyString(entry?.id);
		if (!id || seen.has(id)) continue;
		seen.add(id);
		entries.push({ id, raw: entry });
	}
	return entries;
}

export function normalizeBaseUrl(raw: string): string {
	const trimmed = raw.trim();
	if (!trimmed) {
		throw new Error(ERROR_MESSAGES.emptyBaseUrl);
	}
	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		throw new Error(ERROR_MESSAGES.invalidBaseUrl(trimmed));
	}
	if (!URL_CONFIG.allowedProtocols.has(parsed.protocol)) {
		throw new Error(ERROR_MESSAGES.unsupportedProtocol(parsed.protocol));
	}
	parsed.search = "";
	parsed.hash = "";
	let pathname = parsed.pathname.replace(URL_CONFIG.trailingSlashesPattern, "");
	pathname = pathname
		.replace(URL_CONFIG.chatCompletionsSuffixPattern, "")
		.replace(URL_CONFIG.modelsSuffixPattern, "");
	parsed.pathname = pathname || "/";
	return parsed.toString().replace(URL_CONFIG.trailingSlashesPattern, "");
}

export function isRootUrl(baseUrl: string): boolean {
	try {
		const pathname = new URL(baseUrl).pathname;
		return pathname === "" || pathname === "/";
	} catch {
		return false;
	}
}

export function buildCandidateBaseUrls(normalizedBaseUrl: string): string[] {
	return isRootUrl(normalizedBaseUrl)
		? [normalizedBaseUrl, `${normalizedBaseUrl}${URL_CONFIG.apiVersionSuffix}`]
		: [normalizedBaseUrl];
}

export function toPropsRootUrl(baseUrl: string): string {
	return baseUrl.replace(URL_CONFIG.apiVersionSuffixPattern, "");
}

export function resolveConfiguredBaseUrl(
	env: ProviderEnv | undefined,
	fallbackEnvBaseUrl: string | undefined,
	envBaseUrlKey: string,
): string | undefined {
	const raw = getStringEnv(env, envBaseUrlKey) ?? toNonEmptyString(fallbackEnvBaseUrl);
	if (!raw) return undefined;
	try {
		return normalizeBaseUrl(raw);
	} catch {
		return undefined;
	}
}
