import type { AnalysisResult, ScoringRubrics } from '#lib/stores.svelte.js';

export type EvaluatorSampleMode = 'mean' | 'all';

export interface EvaluatorScoreContext {
	catalog: ScoringRubrics | null;
	filterEvaluators: string[];
	filterVlmJudges: string[];
	sampleMode: EvaluatorSampleMode;
}

function kwByIdForTaskType(
	catalog: ScoringRubrics | null,
	taskType: string
): Record<string, string> {
	const kwById: Record<string, string> = {};
	const rubric = catalog?.[taskType];
	if (rubric) {
		for (const q of rubric) {
			kwById[q.keyword.toLowerCase().replace(/ /g, '_')] = q.keyword;
		}
	}
	return kwById;
}

/** Participant IDs on this row that pass the manual filter (empty filter = all keys). */
export function effectiveManualPids(r: AnalysisResult, filterEvaluators: string[]): string[] {
	const evals = r.manual_evaluations;
	if (!evals || Object.keys(evals).length === 0) return [];
	const keys = Object.keys(evals);
	if (filterEvaluators.length === 0) return keys;
	return keys.filter((pid) => filterEvaluators.includes(pid));
}

/** VLM evaluations on this row whose judge passes the filter (empty filter = all). */
export function effectiveVlmEvaluations(
	r: AnalysisResult,
	filterVlmJudges: string[]
): NonNullable<AnalysisResult['vlm_evaluations']> {
	const evs = r.vlm_evaluations ?? [];
	if (filterVlmJudges.length === 0) return evs;
	return evs.filter((e) => filterVlmJudges.includes(e.judge_model.model_name));
}

function meanSafe(values: number[]): number | null {
	if (values.length === 0) return null;
	return values.reduce((s, v) => s + v, 0) / values.length;
}

/** Mean score for one manual evaluator on one rubric (that participant's responses for that keyword). */
export function manualRubricMeanForPid(
	r: AnalysisResult,
	rubric: string,
	pid: string,
	catalog: ScoringRubrics | null
): number | null {
	const taskType = r.task_type ?? 'qa';
	const kwById = kwByIdForTaskType(catalog, taskType);
	return manualRubricValueForPidInternal(r, rubric, pid, kwById);
}

function manualRubricValueForPidInternal(
	r: AnalysisResult,
	rubric: string,
	pid: string,
	kwById: Record<string, string>
): number | null {
	const participantEval = r.manual_evaluations?.[pid];
	const responses = participantEval?.manual_evaluation_results?.responses;
	if (!responses || !Array.isArray(responses)) return null;
	const vals: number[] = [];
	for (const resp of responses) {
		const kw = kwById[resp.question_id] ?? resp.question_id;
		if (kw !== rubric || resp.value == null) continue;
		const n = Number(resp.value);
		if (Number.isFinite(n)) vals.push(n);
	}
	return meanSafe(vals);
}

/** Samples for one rubric on one result (manual), after evaluator filter and mean/all mode. */
export function manualRubricSamples(
	r: AnalysisResult,
	rubric: string,
	ctx: EvaluatorScoreContext
): number[] {
	const taskType = r.task_type ?? 'qa';
	const kwById = kwByIdForTaskType(ctx.catalog, taskType);
	const pids = effectiveManualPids(r, ctx.filterEvaluators);
	const perEvaluator: number[] = [];
	for (const pid of pids) {
		const v = manualRubricValueForPidInternal(r, rubric, pid, kwById);
		if (v != null && Number.isFinite(v)) perEvaluator.push(v);
	}
	if (perEvaluator.length === 0) return [];
	if (ctx.sampleMode === 'all') return perEvaluator;
	const m = meanSafe(perEvaluator);
	return m != null ? [m] : [];
}

/** Samples for one rubric on one result (VLM), after judge filter and mean/all mode. */
export function vlmRubricSamples(
	r: AnalysisResult,
	rubric: string,
	ctx: EvaluatorScoreContext
): number[] {
	const evs = effectiveVlmEvaluations(r, ctx.filterVlmJudges);
	const vals: number[] = [];
	for (const ev of evs) {
		const raw = ev.scores?.[rubric];
		if (raw == null) continue;
		const n = Number(raw);
		if (Number.isFinite(n)) vals.push(n);
	}
	if (vals.length === 0) return [];
	if (ctx.sampleMode === 'all') return vals;
	const m = meanSafe(vals);
	return m != null ? [m] : [];
}

/** Mean VLM score for rubric across evaluations from a given judge model on this row (after judge filter). */
export function vlmRubricMeanForJudge(
	r: AnalysisResult,
	rubric: string,
	judgeModel: string,
	filterVlmJudges: string[]
): number | null {
	const evs = effectiveVlmEvaluations(r, filterVlmJudges).filter(
		(e) => e.judge_model.model_name === judgeModel
	);
	const vals: number[] = [];
	for (const ev of evs) {
		const raw = ev.scores?.[rubric];
		if (raw == null) continue;
		const n = Number(raw);
		if (Number.isFinite(n)) vals.push(n);
	}
	return meanSafe(vals);
}

export function resultHasManualRubricSample(
	r: AnalysisResult,
	rubric: string,
	ctx: EvaluatorScoreContext
): boolean {
	return manualRubricSamples(r, rubric, ctx).length > 0;
}

export function resultHasVlmRubricSample(
	r: AnalysisResult,
	rubric: string,
	ctx: EvaluatorScoreContext
): boolean {
	return vlmRubricSamples(r, rubric, ctx).length > 0;
}

export function resultIsScorableManual(
	r: AnalysisResult,
	rubrics: string[],
	ctx: EvaluatorScoreContext
): boolean {
	return rubrics.some((kw) => resultHasManualRubricSample(r, kw, ctx));
}

export function resultIsScorableVlm(
	r: AnalysisResult,
	rubrics: string[],
	ctx: EvaluatorScoreContext
): boolean {
	return rubrics.some((kw) => resultHasVlmRubricSample(r, kw, ctx));
}

function meanArr(arr: number[]): number {
	if (arr.length === 0) return 0;
	return arr.reduce((s, v) => s + v, 0) / arr.length;
}

/**
 * Flatten rubric samples across results. When aggregateByModel, one value per benchmark model_name
 * (mean of all samples from that model in the bucket).
 */
export function collectRubricSamples(
	results: AnalysisResult[],
	rubric: string,
	side: 'manual' | 'vlm',
	aggregateByModel: boolean,
	ctx: EvaluatorScoreContext
): number[] {
	const take = (r: AnalysisResult) =>
		side === 'manual' ? manualRubricSamples(r, rubric, ctx) : vlmRubricSamples(r, rubric, ctx);

	if (!aggregateByModel) {
		const out: number[] = [];
		for (const r of results) out.push(...take(r));
		return out;
	}
	const byModel = new Map<string, number[]>();
	for (const r of results) {
		const samples = take(r);
		if (samples.length === 0) continue;
		const m = r.model_name;
		if (!byModel.has(m)) byModel.set(m, []);
		byModel.get(m)!.push(...samples);
	}
	return [...byModel.values()].map((arr) => meanArr(arr));
}
