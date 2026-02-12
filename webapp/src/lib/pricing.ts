/**
 * OpenAI pricing data (Standard tier, per 1M tokens).
 * Source: https://platform.openai.com/docs/pricing (verified Feb 2026)
 *
 * For non-OpenAI providers the user enters custom prices in the modal.
 */

export interface ModelPricing {
	/** Cost per 1M input tokens (USD) */
	input_per_1m: number;
	/** Cost per 1M output tokens (USD) */
	output_per_1m: number;
	/**
	 * Approximate token count when a 1024x1024 image is sent as vision input.
	 * - gpt-4o / gpt-4.1: 765 tokens (4 tiles x 170 + 85 base)
	 * - gpt-4o-mini: 25501 tokens (4 tiles x 5667 + 2833 base)
	 * - gpt-4.1-mini: 1659 tokens (1024 patches x 1.62 multiplier)
	 * - gpt-4.1-nano: 2519 tokens (1024 patches x 2.46 multiplier)
	 * A value of 0 means the model does not support vision.
	 */
	image_input_tokens: number;
}

/**
 * Text-token pricing for known OpenAI chat models (Standard tier).
 * Image inputs via vision are tokenized and billed at these text-token rates.
 */
export const OPENAI_PRICING: Record<string, ModelPricing> = {
	'gpt-4o': { input_per_1m: 2.5, output_per_1m: 10.0, image_input_tokens: 765 },
	'gpt-4o-mini': { input_per_1m: 0.15, output_per_1m: 0.6, image_input_tokens: 25501 },
	'gpt-4-turbo': { input_per_1m: 10.0, output_per_1m: 30.0, image_input_tokens: 765 },
	'gpt-4.1': { input_per_1m: 2.0, output_per_1m: 8.0, image_input_tokens: 765 },
	'gpt-4.1-mini': { input_per_1m: 0.4, output_per_1m: 1.6, image_input_tokens: 1659 },
	'gpt-4.1-nano': { input_per_1m: 0.1, output_per_1m: 0.4, image_input_tokens: 2519 }
};

/**
 * Per-image pricing for OpenAI's standalone Images API (1024x1024, medium/standard quality).
 * Used when calling `images.generate()` or `images.edit()`.
 */
export const OPENAI_IMAGE_GEN_PRICING: Record<string, number> = {
	'gpt-image-1': 0.042, // medium quality 1024x1024
	'dall-e-3': 0.04, // standard quality 1024x1024
	'dall-e-2': 0.02 // standard quality 1024x1024
};

/**
 * Look up text-token pricing for a model name. Uses prefix matching so that
 * dated snapshots like "gpt-4o-2024-08-06" still resolve to "gpt-4o".
 */
export function getModelPricing(modelName: string): ModelPricing | null {
	// Exact match first
	if (OPENAI_PRICING[modelName]) return OPENAI_PRICING[modelName];

	// Prefix match (longest prefix wins)
	const candidates = Object.keys(OPENAI_PRICING)
		.filter((key) => modelName.startsWith(key))
		.sort((a, b) => b.length - a.length);

	return candidates.length > 0 ? OPENAI_PRICING[candidates[0]] : null;
}

/**
 * Look up per-image generation pricing by image-generation model name.
 */
export function getImageGenPricing(imageModelName: string): number | null {
	if (OPENAI_IMAGE_GEN_PRICING[imageModelName] !== undefined) {
		return OPENAI_IMAGE_GEN_PRICING[imageModelName];
	}
	return null;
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
