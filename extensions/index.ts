import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { createOpenAICompatProvider } from "./provider.ts";

export {
	DEFAULT_BASE_URL,
	ENV_API_KEY,
	ENV_BASE_URL,
	ENV_MODELS,
	PROVIDER_ID,
	PROVIDER_NAME,
} from "./config.ts";
export { isStoredCompatModel } from "./model-mapper.ts";
export { createOpenAICompatProvider, discoverModels } from "./provider.ts";
export { detectThinkingFromModelId } from "./thinking.ts";
export { normalizeBaseUrl } from "./utils.ts";
export type {
	CompatModel,
	DiscoverOptions,
	DiscoverResult,
	EnvReader,
	HttpGetRequest,
	HttpResponse,
	HttpTransport,
	ModelDiscoverer,
	OpenAICompatProviderOptions,
	ThinkingConfig,
	ThinkingProbe,
	ThinkingProbeRequest,
	ThinkingProbeResult,
} from "./types.ts";

export default function openaiCompatExtension(pi: ExtensionAPI) {
	pi.registerProvider(createOpenAICompatProvider());
}
