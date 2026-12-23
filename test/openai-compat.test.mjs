import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function resolveGlobalPiCodingAgent() {
	const npmRoot =
		process.platform === "win32"
			? execFileSync("cmd.exe", ["/d", "/s", "/c", "npm root -g"], { encoding: "utf8" }).trim()
			: execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
	const candidate = path.join(npmRoot, "@earendil-works", "pi-coding-agent");
	if (!fs.existsSync(candidate)) {
		throw new Error(`Global @earendil-works/pi-coding-agent not found at ${candidate}`);
	}
	return candidate;
}

const piRoot = resolveGlobalPiCodingAgent();
const { loadExtensions } = await import(
	pathToFileURL(path.join(piRoot, "dist", "core", "extensions", "loader.js")).href,
);
const { createModels, getSupportedThinkingLevels } = await import(
	pathToFileURL(path.join(piRoot, "node_modules", "@earendil-works", "pi-ai", "dist", "models.js"))
		.href,
);
const { findMatchingProviders } = await import(
	pathToFileURL(path.join(piRoot, "dist", "core", "provider-matching.js")).href,
);

async function loadExtensionProvider() {
	const extensionPath = path.join(REPO_ROOT, "extensions", "index.ts");
	const result = await loadExtensions([extensionPath], REPO_ROOT);
	assert.deepEqual(result.errors, [], `Extension load errors: ${JSON.stringify(result.errors)}`);
	assert.deepEqual(result.warnings, [], `Extension load warnings: ${JSON.stringify(result.warnings)}`);
	assert.equal(result.extensions.length, 1);

	const registrations = result.runtime.pendingNativeProviderRegistrations;
	assert.equal(registrations.length, 1);
	return registrations[0].provider ?? registrations[0];
}

function createMemoryCredentialStore() {
	const store = new Map();
	return {
		read: async (id) => store.get(id),
		list: async () => [...store.entries()].map(([providerId, c]) => ({ providerId, type: c.type })),
		modify: async (id, fn) => {
			const next = await fn(store.get(id));
			if (next) store.set(id, next);
			return store.get(id);
		},
		delete: async (id) => {
			store.delete(id);
		},
	};
}

function createMockOpenAIServer(handler) {
	return new Promise((resolve) => {
		const server = http.createServer(handler);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			resolve({
				server,
				baseUrl: `http://127.0.0.1:${address.port}`,
				close: () => new Promise((done) => server.close(done)),
			});
		});
	});
}

describe("pi-openai-compat extension", () => {
	it("registers an API-key-only openai-compat provider", async () => {
		const provider = await loadExtensionProvider();
		assert.equal(provider.id, "openai-compat");
		assert.equal(provider.name, "OpenAI-compatible API");
		assert.equal(provider.auth.oauth, undefined);
		assert.equal(typeof provider.auth.apiKey?.login, "function");
		assert.equal(typeof provider.auth.apiKey?.check, "function");
		assert.equal(typeof provider.auth.apiKey?.resolve, "function");
		assert.equal(typeof provider.refreshModels, "function");

		const matches = findMatchingProviders([provider], "openai-compat");
		assert.equal(matches.length, 1);
		assert.equal(matches[0].id, "openai-compat");
	});

	it("connects to a local OpenAI-compatible server without an API key and discovers models", async () => {
		let seenAuthHeader = "unset";
		const mock = await createMockOpenAIServer((req, res) => {
			seenAuthHeader = req.headers.authorization;
			if (req.url === "/v1/models") {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(
					JSON.stringify({
						data: [
							{ id: "Qwen/Qwen2.5-Coder-32B-Instruct", max_model_len: 32768 },
							{
								id: "llava-vision",
								context_length: 8192,
								architecture: { input_modalities: ["text", "image"] },
							},
						],
					}),
				);
				return;
			}
			res.writeHead(404);
			res.end("Not found");
		});

		try {
			const provider = await loadExtensionProvider();
			const models = createModels({
				credentials: createMemoryCredentialStore(),
				authContext: { env: async () => undefined, fileExists: async () => false },
			});
			models.setProvider(provider);

			const answers = [`${mock.baseUrl}/v1/`, "   "];
			let answerIndex = 0;
			const credential = await models.login("openai-compat", "api_key", {
				signal: new AbortController().signal,
				prompt: async () => answers[answerIndex++] ?? "",
				notify: () => {},
			});

			assert.equal(seenAuthHeader, undefined);
			assert.deepEqual(credential, {
				type: "api_key",
				env: { OPENAI_COMPAT_BASE_URL: `${mock.baseUrl}/v1` },
			});

			const auth = await models.getAuth("openai-compat");
			assert.equal(auth?.auth.apiKey, "local");
			assert.equal(auth?.auth.baseUrl, `${mock.baseUrl}/v1`);

			await models.refresh({ providers: ["openai-compat"] });
			const available = await models.getAvailable("openai-compat");
			assert.equal(available.length, 2);
			assert.equal(available[0].id, "Qwen/Qwen2.5-Coder-32B-Instruct");
			assert.equal(available[0].api, "openai-completions");
			assert.equal(available[0].contextWindow, 32768);
			assert.equal(available[0].maxTokens, 16384);
			assert.deepEqual(available[1].input, ["text", "image"]);
			assert.equal(available[1].maxTokens, 8192);
			assert.equal(provider.getDefaultModelId?.(), "Qwen/Qwen2.5-Coder-32B-Instruct");

			await models.logout("openai-compat");
			assert.equal(await models.getAuth("openai-compat"), undefined);
		} finally {
			await mock.close();
		}
	});

	it("retries /v1/models when a bare host URL returns 404 and forwards bearer key", async () => {
		const requestedPaths = [];
		let seenAuthHeader;
		const mock = await createMockOpenAIServer((req, res) => {
			requestedPaths.push(req.url);
			seenAuthHeader = req.headers.authorization;
			if (req.url === "/v1/models") {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ data: [{ id: "local-coder" }] }));
				return;
			}
			res.writeHead(404);
			res.end("Not found");
		});

		try {
			const provider = await loadExtensionProvider();
			const answers = [mock.baseUrl, "sk-local-secret"];
			let answerIndex = 0;
			const credential = await provider.auth.apiKey.login({
				signal: new AbortController().signal,
				prompt: async () => answers[answerIndex++] ?? "",
				notify: () => {},
			});

			assert.deepEqual(requestedPaths, ["/models", "/v1/models", "/props?model=local-coder"]);
			assert.equal(seenAuthHeader, "Bearer sk-local-secret");
			assert.deepEqual(credential, {
				type: "api_key",
				key: "sk-local-secret",
				env: { OPENAI_COMPAT_BASE_URL: `${mock.baseUrl}/v1` },
			});
		} finally {
			await mock.close();
		}
	});

	it("falls back to manual model IDs when /models fails", async () => {
		const mock = await createMockOpenAIServer((_req, res) => {
			res.writeHead(500);
			res.end("boom");
		});

		try {
			const provider = await loadExtensionProvider();
			const answers = [`${mock.baseUrl}/v1`, "", "my-model-a, my-model-b"];
			let answerIndex = 0;
			const credential = await provider.auth.apiKey.login({
				signal: new AbortController().signal,
				prompt: async () => answers[answerIndex++] ?? "",
				notify: () => {},
			});

			assert.deepEqual(credential, {
				type: "api_key",
				env: {
					OPENAI_COMPAT_BASE_URL: `${mock.baseUrl}/v1`,
					OPENAI_COMPAT_MODELS: "my-model-a,my-model-b",
				},
			});

			const models = createModels({
				credentials: {
					read: async () => credential,
					list: async () => [{ providerId: "openai-compat", type: "api_key" }],
					modify: async () => credential,
					delete: async () => {},
				},
				authContext: { env: async () => undefined, fileExists: async () => false },
			});
			models.setProvider(provider);
			await models.refresh({ providers: ["openai-compat"] });
			const available = await models.getAvailable("openai-compat");
			assert.deepEqual(
				available.map((m) => m.id),
				["my-model-a", "my-model-b"],
			);
		} finally {
			await mock.close();
		}
	});

	it("stays unconfigured when only OPENAI_COMPAT_API_KEY env var is set without base URL", async () => {
		const provider = await loadExtensionProvider();
		const signal = new AbortController().signal;
		const ctxOnlyKey = {
			env: async (name) => (name === "OPENAI_COMPAT_API_KEY" ? "sk-cloud-only" : undefined),
			fileExists: async () => false,
		};

		assert.equal(
			await provider.auth.apiKey.check({ ctx: ctxOnlyKey, credential: undefined, signal }),
			undefined,
		);
		assert.equal(
			await provider.auth.apiKey.resolve({ ctx: ctxOnlyKey, credential: undefined, signal }),
			undefined,
		);
	});

	it("auto-detects thinking levels from /models metadata and model IDs", async () => {
		const propsRequests = [];
		const mock = await createMockOpenAIServer((req, res) => {
			if (req.url === "/v1/models") {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(
					JSON.stringify({
						data: [
							{ id: "Qwen/Qwen3-32B" },
							{ id: "Qwen/Qwen3-30B-A3B-Instruct-2507" },
							{ id: "deepseek-ai/DeepSeek-R1" },
							{ id: "openai/gpt-oss-120b" },
							{ id: "custom-server-model", supported_parameters: ["reasoning_effort"] },
							{ id: "custom-explicit-levels", reasoning_effort_levels: ["none", "low", "high", "max"] },
							{ id: "Qwen/Qwen3-ForcedOff", reasoning: false },
							{ id: "glm-4.7" },
							{ id: "Qwen/Qwen2.5-Coder-32B-Instruct" },
						],
					}),
				);
				return;
			}
			if (req.url?.startsWith("/props")) {
				propsRequests.push(req.url);
				res.writeHead(404);
				res.end("Not found");
				return;
			}
			res.writeHead(404);
			res.end("Not found");
		});

		try {
			const provider = await loadExtensionProvider();
			const answers = [`${mock.baseUrl}/v1`, ""];
			let idx = 0;
			await provider.auth.apiKey.login({
				signal: new AbortController().signal,
				prompt: async () => answers[idx++] ?? "",
				notify: () => {},
			});

			// Stops probing /props after the first 404.
			assert.equal(propsRequests.length, 1);

			const byId = new Map(provider.getModels().map((m) => [m.id, m]));

			const qwen3 = byId.get("Qwen/Qwen3-32B");
			assert.equal(qwen3.reasoning, true);
			assert.equal(qwen3.compat.thinkingFormat, "qwen-chat-template");
			assert.deepEqual(getSupportedThinkingLevels(qwen3), ["off", "medium"]);

			const qwen3Instruct = byId.get("Qwen/Qwen3-30B-A3B-Instruct-2507");
			assert.equal(qwen3Instruct.reasoning, false);
			assert.deepEqual(getSupportedThinkingLevels(qwen3Instruct), ["off"]);

			const deepseek = byId.get("deepseek-ai/DeepSeek-R1");
			assert.equal(deepseek.reasoning, true);
			assert.equal(deepseek.compat.thinkingFormat, "deepseek");
			assert.equal(deepseek.compat.requiresReasoningContentOnAssistantMessages, true);
			assert.deepEqual(getSupportedThinkingLevels(deepseek), [
				"off",
				"minimal",
				"low",
				"medium",
				"high",
			]);

			const gptOss = byId.get("openai/gpt-oss-120b");
			assert.equal(gptOss.reasoning, true);
			assert.deepEqual(getSupportedThinkingLevels(gptOss), ["low", "medium", "high"]);

			const customParam = byId.get("custom-server-model");
			assert.equal(customParam.reasoning, true);
			assert.equal(customParam.compat.supportsReasoningEffort, true);

			const customLevels = byId.get("custom-explicit-levels");
			assert.equal(customLevels.reasoning, true);
			assert.deepEqual(getSupportedThinkingLevels(customLevels), ["off", "low", "high", "max"]);

			const forcedOff = byId.get("Qwen/Qwen3-ForcedOff");
			assert.equal(forcedOff.reasoning, false);
			assert.deepEqual(getSupportedThinkingLevels(forcedOff), ["off"]);

			const glm = byId.get("glm-4.7");
			assert.equal(glm.reasoning, true);
			assert.equal(glm.compat.thinkingFormat, "zai");

			const plain = byId.get("Qwen/Qwen2.5-Coder-32B-Instruct");
			assert.equal(plain.reasoning, false);
			assert.deepEqual(getSupportedThinkingLevels(plain), ["off"]);
		} finally {
			await mock.close();
		}
	});

	it("auto-detects exact thinking levels from llama.cpp /props without probing unloaded models", async () => {
		const probedModels = [];
		const mock = await createMockOpenAIServer((req, res) => {
			const url = new URL(req.url, "http://127.0.0.1");
			if (url.pathname === "/v1/models") {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(
					JSON.stringify({
						data: [
							{ id: "loaded-effort-model", status: { value: "loaded" } },
							{ id: "sleeping-toggle-model", status: { value: "sleeping" } },
							{ id: "unloaded-model", status: { value: "unloaded" } },
						],
					}),
				);
				return;
			}
			if (url.pathname === "/props") {
				const modelId = url.searchParams.get("model");
				probedModels.push(modelId);
				res.writeHead(200, { "Content-Type": "application/json" });
				if (modelId === "loaded-effort-model") {
					res.end(
						JSON.stringify({
							chat_template_caps: { reasoning_effort_levels: ["none", "low", "medium", "high"] },
						}),
					);
					return;
				}
				if (modelId === "sleeping-toggle-model") {
					res.end(
						JSON.stringify({
							chat_template: "{% if enable_thinking %}<think>{% endif %}",
						}),
					);
					return;
				}
			}
			res.writeHead(404);
			res.end("Not found");
		});

		try {
			const provider = await loadExtensionProvider();
			const answers = [`${mock.baseUrl}/v1`, ""];
			let idx = 0;
			await provider.auth.apiKey.login({
				signal: new AbortController().signal,
				prompt: async () => answers[idx++] ?? "",
				notify: () => {},
			});

			assert.deepEqual(probedModels, ["loaded-effort-model", "sleeping-toggle-model"]);

			const byId = new Map(provider.getModels().map((m) => [m.id, m]));
			const effortModel = byId.get("loaded-effort-model");
			assert.equal(effortModel.reasoning, true);
			assert.equal(effortModel.compat.thinkingFormat, "chat-template");
			assert.deepEqual(getSupportedThinkingLevels(effortModel), ["off", "low", "medium", "high"]);

			const toggleModel = byId.get("sleeping-toggle-model");
			assert.equal(toggleModel.reasoning, true);
			assert.equal(toggleModel.compat.thinkingFormat, "qwen-chat-template");
			assert.deepEqual(getSupportedThinkingLevels(toggleModel), ["off", "medium"]);

			const unloadedModel = byId.get("unloaded-model");
			assert.equal(unloadedModel.reasoning, false);
		} finally {
			await mock.close();
		}
	});
});
