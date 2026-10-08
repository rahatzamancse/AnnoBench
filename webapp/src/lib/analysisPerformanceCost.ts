import { collectRubricSamples, type EvaluatorScoreContext } from '#lib/analysisEvaluatorScores.js';
import { getModelPricing } from '#lib/pricing.js';
import type { AnalysisResult, ModelPricing } from '#lib/stores.svelte.js';

export const ANNOTATION_RUBRICS = [
	'Precise',
	'Visible',
	'Relevant',
	'Preservant',
	'Consistent'
] as const;

export type AnnotationRubric = (typeof ANNOTATION_RUBRICS)[number];
export type PerformanceScoreSource = 'manual' | 'vlm';

export interface RubricPerformanceSummary {
	score: number;
	sampleCount: number;
}

export interface ModelPerformancePrice {
	modelName: string;
	inputPricePer1M: number;
	outputPricePer1M: number;
	averagePricePer1M: number;
	rubrics: Partial<Record<AnnotationRubric, RubricPerformanceSummary>>;
}

export interface PerformancePriceData {
	models: ModelPerformancePrice[];
	unpricedModels: string[];
}

export type ModelPricingLookup = (modelName: string) => ModelPricing | null;

function mean(values: number[]): number {
	return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function validPrice(value: number): boolean {
	return Number.isFinite(value) && value >= 0;
}

export function buildPerformancePriceData(
	results: AnalysisResult[],
	source: PerformanceScoreSource,
	context: EvaluatorScoreContext,
	lookupPricing: ModelPricingLookup = getModelPricing
): PerformancePriceData {
	const resultsByModel = new Map<string, AnalysisResult[]>();
	for (const result of results) {
		if (result.task_type !== 'annotation') continue;
		const modelResults = resultsByModel.get(result.model_name);
		if (modelResults) modelResults.push(result);
		else resultsByModel.set(result.model_name, [result]);
	}

	const models: ModelPerformancePrice[] = [];
	const unpricedModels: string[] = [];

	for (const [modelName, modelResults] of [...resultsByModel].sort(([a], [b]) =>
		a.localeCompare(b)
	)) {
		const pricing = lookupPricing(modelName);
		if (!pricing || !validPrice(pricing.input_per_1m) || !validPrice(pricing.output_per_1m)) {
			unpricedModels.push(modelName);
			continue;
		}

		const rubrics: Partial<Record<AnnotationRubric, RubricPerformanceSummary>> = {};
		for (const rubric of ANNOTATION_RUBRICS) {
			const samples = collectRubricSamples(modelResults, rubric, source, false, context);
			if (samples.length === 0) continue;
			rubrics[rubric] = {
				score: mean(samples),
				sampleCount: samples.length
			};
		}

		models.push({
			modelName,
			inputPricePer1M: pricing.input_per_1m,
			outputPricePer1M: pricing.output_per_1m,
			averagePricePer1M: (pricing.input_per_1m + pricing.output_per_1m) / 2,
			rubrics
		});
	}

	return { models, unpricedModels };
}
