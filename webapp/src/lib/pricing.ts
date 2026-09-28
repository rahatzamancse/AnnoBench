/**
 * Pricing utilities that read model pricing from the providers state
 * (loaded from GET /providers). For unknown models the user enters
 * custom prices in the cost confirmation modal.
 */

import {
	providersState,
	dynamicModelsState,
	type ModelPricing,
	type RasterGenPricing
} from './stores.svelte';

/**
 * Look up text-token pricing for a model name from the loaded providers.
 * Uses prefix matching so dated snapshots like "claude-sonnet-4-20250514" resolve.
 */
export function getModelPricing(modelName: string): ModelPricing | null {
	for (const provider of providersState.providers) {
		for (const model of provider.models) {
			if (!model.pricing) continue;
			if (modelName === model.value || modelName.startsWith(model.value)) {
				return model.pricing;
			}
		}
	}
	for (const catalog of Object.values(dynamicModelsState)) {
		for (const model of catalog.models) {
			if (model.pricing && modelName === model.value) return model.pricing;
		}
	}
	return null;
}

/**
 * Look up per-raster generation pricing by raster-generation model/quality/size.
 * If sizeCounts is provided, returns a weighted average per-raster cost.
 */
export function getRasterGenPricing(
	rasterModelName: string,
	quality: string = 'high',
	sizeOrCounts: string | Record<string, number> = '1024x1024'
): number | null {
	let pricing: RasterGenPricing | undefined;
	for (const provider of providersState.providers) {
		for (const model of provider.raster_generation_models ?? []) {
			if (model.value === rasterModelName && model.pricing) {
				pricing = model.pricing;
				break;
			}
		}
		if (pricing) break;
	}

	if (!pricing) {
		for (const catalog of Object.values(dynamicModelsState)) {
			for (const model of catalog.rasterModels) {
				if (model.value === rasterModelName && model.pricing) {
					pricing = model.pricing;
					break;
				}
			}
			if (pricing) break;
		}
	}

	if (!pricing) return null;

	const qualityPricing = pricing[quality];
	if (!qualityPricing) return null;

	if (typeof sizeOrCounts === 'string') {
		return qualityPricing[sizeOrCounts] ?? null;
	}

	const entries = Object.entries(sizeOrCounts).filter(([, count]) => count > 0);
	if (entries.length === 0) {
		return qualityPricing['1024x1024'] ?? null;
	}

	let weightedTotal = 0;
	let totalRasters = 0;
	for (const [size, count] of entries) {
		const unitPrice = qualityPricing[size] ?? qualityPricing['1024x1024'] ?? 0;
		weightedTotal += unitPrice * count;
		totalRasters += count;
	}
	return totalRasters > 0 ? weightedTotal / totalRasters : (qualityPricing['1024x1024'] ?? null);
}

export interface CostBreakdown {
	textInputCost: number;
	textOutputCost: number;
	rasterGenCost: number;
	totalCost: number;
}

export function calculateCost(
	estimatedPromptTokens: number,
	estimatedCompletionTokens: number,
	tasksWithRasterInput: number,
	tasksWithRasterOutput: number,
	inputPer1M: number,
	outputPer1M: number,
	rasterInputTokensPerRaster: number,
	rasterGenPricePerRaster: number
): CostBreakdown {
	const totalInputTokens =
		estimatedPromptTokens + tasksWithRasterInput * rasterInputTokensPerRaster;
	const textInputCost = (totalInputTokens / 1_000_000) * inputPer1M;
	const textOutputCost = (estimatedCompletionTokens / 1_000_000) * outputPer1M;
	const rasterGenCost = tasksWithRasterOutput * rasterGenPricePerRaster;
	return {
		textInputCost,
		textOutputCost,
		rasterGenCost,
		totalCost: textInputCost + textOutputCost + rasterGenCost
	};
}

export type { ModelPricing };
