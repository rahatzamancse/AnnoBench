/**
 * Pricing utilities that read model pricing from the providers state
 * (loaded from GET /providers). For unknown models the user enters
 * custom prices in the cost confirmation modal.
 */

import { providersState, type ModelPricing, type ImageGenPricing } from './stores.svelte';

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
	return null;
}

/**
 * Look up per-image generation pricing by image-generation model/quality/size.
 * If sizeCounts is provided, returns a weighted average per-image cost.
 */
export function getImageGenPricing(
	imageModelName: string,
	quality: string = 'high',
	sizeOrCounts: string | Record<string, number> = '1024x1024'
): number | null {
	let pricing: ImageGenPricing | undefined;
	for (const provider of providersState.providers) {
		for (const model of provider.image_generation_models ?? []) {
			if (model.value === imageModelName && model.pricing) {
				pricing = model.pricing;
				break;
			}
		}
		if (pricing) break;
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
	let totalImages = 0;
	for (const [size, count] of entries) {
		const unitPrice = qualityPricing[size] ?? qualityPricing['1024x1024'] ?? 0;
		weightedTotal += unitPrice * count;
		totalImages += count;
	}
	return totalImages > 0 ? weightedTotal / totalImages : (qualityPricing['1024x1024'] ?? null);
}

export interface CostBreakdown {
	textInputCost: number;
	textOutputCost: number;
	imageGenCost: number;
	totalCost: number;
}

export function calculateCost(
	estimatedPromptTokens: number,
	estimatedCompletionTokens: number,
	tasksWithImageInput: number,
	tasksWithImageOutput: number,
	inputPer1M: number,
	outputPer1M: number,
	imageInputTokensPerImage: number,
	imageGenPricePerImage: number
): CostBreakdown {
	const totalInputTokens = estimatedPromptTokens + tasksWithImageInput * imageInputTokensPerImage;
	const textInputCost = (totalInputTokens / 1_000_000) * inputPer1M;
	const textOutputCost = (estimatedCompletionTokens / 1_000_000) * outputPer1M;
	const imageGenCost = tasksWithImageOutput * imageGenPricePerImage;
	return {
		textInputCost,
		textOutputCost,
		imageGenCost,
		totalCost: textInputCost + textOutputCost + imageGenCost
	};
}

export type { ModelPricing };
