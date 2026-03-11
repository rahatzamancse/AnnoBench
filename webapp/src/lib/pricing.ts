/**
 * Batch API pricing (per 1M tokens) for OpenAI, Anthropic Claude, and Google Gemini.
 * All prices reflect the 50% batch API discount applied by each provider.
 * Sources: platform.openai.com, docs.anthropic.com, ai.google.dev (Mar 2026).
 * For unknown models the user enters custom prices in the modal.
 */

export interface ModelPricing {
	/** Cost per 1M input tokens (USD) — batch API rate */
	input_per_1m: number;
	/** Cost per 1M output tokens (USD) — batch API rate */
	output_per_1m: number;
	/**
	 * Approximate token count when a 1024x1024 image is sent as vision input.
	 * A value of 0 means the model does not support vision.
	 */
	image_input_tokens: number;
}

/** Batch API token pricing for known models (50% of standard). Key = model id prefix. */
const MODEL_PRICING: Record<string, ModelPricing> = {
	// OpenAI (Batch API — 50% of standard)
	'gpt-5.2': { input_per_1m: 0.875, output_per_1m: 7.0, image_input_tokens: 765 },
	'gpt-5': { input_per_1m: 0.625, output_per_1m: 5.0, image_input_tokens: 765 },
	'gpt-5-mini': { input_per_1m: 0.125, output_per_1m: 1.0, image_input_tokens: 765 },
	'gpt-5-nano': { input_per_1m: 0.025, output_per_1m: 0.2, image_input_tokens: 765 },
	'o3': { input_per_1m: 1.0, output_per_1m: 4.0, image_input_tokens: 765 },
	'o4-mini': { input_per_1m: 0.55, output_per_1m: 2.2, image_input_tokens: 765 },
	'gpt-4.1': { input_per_1m: 1.0, output_per_1m: 4.0, image_input_tokens: 765 },
	'gpt-4.1-mini': { input_per_1m: 0.2, output_per_1m: 0.8, image_input_tokens: 1659 },
	'gpt-4.1-nano': { input_per_1m: 0.05, output_per_1m: 0.2, image_input_tokens: 2519 },
	'gpt-4o': { input_per_1m: 1.25, output_per_1m: 5.0, image_input_tokens: 765 },
	'gpt-4o-mini': { input_per_1m: 0.075, output_per_1m: 0.3, image_input_tokens: 25501 },

	// Anthropic Claude (Batch API — 50% of standard)
	'claude-opus-4': { input_per_1m: 7.5, output_per_1m: 37.5, image_input_tokens: 1000 },
	'claude-sonnet-4': { input_per_1m: 1.5, output_per_1m: 7.5, image_input_tokens: 1000 },
	'claude-3.7-sonnet': { input_per_1m: 1.5, output_per_1m: 7.5, image_input_tokens: 1000 },
	'claude-3.5-sonnet': { input_per_1m: 1.5, output_per_1m: 7.5, image_input_tokens: 1000 },
	'claude-3-opus': { input_per_1m: 7.5, output_per_1m: 37.5, image_input_tokens: 1000 },
	'claude-3-haiku': { input_per_1m: 0.125, output_per_1m: 0.625, image_input_tokens: 1000 },

	// Google Gemini (Batch API — 50% of standard)
	'gemini-2.5-pro': { input_per_1m: 0.625, output_per_1m: 5.0, image_input_tokens: 258 },
	'gemini-2.5-flash': { input_per_1m: 0.15, output_per_1m: 1.25, image_input_tokens: 258 },
	'gemini-2.0-flash': { input_per_1m: 0.05, output_per_1m: 0.20, image_input_tokens: 258 },
	'gemini-1.5-pro': { input_per_1m: 0.625, output_per_1m: 2.5, image_input_tokens: 258 },
	'gemini-1.5-flash': { input_per_1m: 0.0375, output_per_1m: 0.15, image_input_tokens: 258 }
};

/**
 * Per-image pricing for OpenAI image generation.
 * Prices vary by model, quality, and output size.
 */
export const OPENAI_IMAGE_GEN_PRICING: Record<
	string,
	Record<'low' | 'medium' | 'high', Record<'1024x1024' | '1024x1536' | '1536x1024', number>>
> = {
	'gpt-image-1.5': {
		low: { '1024x1024': 0.009, '1024x1536': 0.013, '1536x1024': 0.013 },
		medium: { '1024x1024': 0.034, '1024x1536': 0.05, '1536x1024': 0.05 },
		high: { '1024x1024': 0.133, '1024x1536': 0.2, '1536x1024': 0.2 }
	},
	'gpt-image-latest': {
		low: { '1024x1024': 0.009, '1024x1536': 0.013, '1536x1024': 0.013 },
		medium: { '1024x1024': 0.034, '1024x1536': 0.05, '1536x1024': 0.05 },
		high: { '1024x1024': 0.133, '1024x1536': 0.2, '1536x1024': 0.2 }
	},
	'gpt-image-1': {
		low: { '1024x1024': 0.011, '1024x1536': 0.016, '1536x1024': 0.016 },
		medium: { '1024x1024': 0.042, '1024x1536': 0.063, '1536x1024': 0.063 },
		high: { '1024x1024': 0.167, '1024x1536': 0.25, '1536x1024': 0.25 }
	},
	'gpt-image-1-mini': {
		low: { '1024x1024': 0.005, '1024x1536': 0.006, '1536x1024': 0.006 },
		medium: { '1024x1024': 0.011, '1024x1536': 0.015, '1536x1024': 0.015 },
		high: { '1024x1024': 0.036, '1024x1536': 0.052, '1536x1024': 0.052 }
	}
};

/**
 * Look up text-token pricing for a model name. Uses prefix matching so that
 * dated snapshots like "gpt-4o-2024-08-06" or "claude-sonnet-4-20250514" resolve correctly.
 */
export function getModelPricing(modelName: string): ModelPricing | null {
	if (MODEL_PRICING[modelName]) return MODEL_PRICING[modelName];

	const candidates = Object.keys(MODEL_PRICING)
		.filter((key) => modelName.startsWith(key))
		.sort((a, b) => b.length - a.length);

	return candidates.length > 0 ? MODEL_PRICING[candidates[0]] : null;
}

/**
 * Look up per-image generation pricing by image-generation model/quality/size.
 * If sizeCounts is provided, returns a weighted average per-image cost.
 */
export function getImageGenPricing(
	imageModelName: string,
	quality: 'low' | 'medium' | 'high' = 'high',
	sizeOrCounts: '1024x1024' | '1024x1536' | '1536x1024' | Record<string, number> = '1024x1024'
): number | null {
	const modelPricing = OPENAI_IMAGE_GEN_PRICING[imageModelName];
	if (!modelPricing) {
		return null;
	}
	const qualityPricing = modelPricing[quality];

	if (typeof sizeOrCounts === 'string') {
		return qualityPricing[sizeOrCounts] ?? null;
	}

	const entries = Object.entries(sizeOrCounts).filter(([, count]) => count > 0);
	if (entries.length === 0) {
		return qualityPricing['1024x1024'];
	}

	let weightedTotal = 0;
	let totalImages = 0;
	for (const [size, count] of entries) {
		const typedSize = size as '1024x1024' | '1024x1536' | '1536x1024';
		const unitPrice = qualityPricing[typedSize] ?? qualityPricing['1024x1024'];
		weightedTotal += unitPrice * count;
		totalImages += count;
	}
	return totalImages > 0 ? weightedTotal / totalImages : qualityPricing['1024x1024'];
}

export interface CostBreakdown {
	textInputCost: number;
	textOutputCost: number;
	imageGenCost: number;
	totalCost: number;
}

/**
 * Calculate a full cost breakdown from an estimate and pricing info.
 */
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
