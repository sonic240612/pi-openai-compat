import type { CompatModel } from "./types.ts";

/**
 * Isolated mutable holder for the provider's active model catalog.
 * Centralizes state transitions so auth and refresh flows cannot drift.
 */
export class ModelCatalog {
	private models: CompatModel[] = [];

	getAll(): CompatModel[] {
		return this.models;
	}

	getDefaultId(): string | undefined {
		return this.models[0]?.id;
	}

	isEmpty(): boolean {
		return this.models.length === 0;
	}

	replace(nextModels: CompatModel[]): void {
		this.models = nextModels;
	}

	clear(): void {
		this.models = [];
	}
}
