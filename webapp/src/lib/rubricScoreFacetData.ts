import type { AnalysisResult, ScoringRubrics } from '#lib/stores.svelte.js';
import {
	type EvaluatorScoreContext,
	manualRubricSamples,
	vlmRubricSamples
} from '#lib/analysisEvaluatorScores.js';

export interface FacetBin {
	score: number;
	manualCount: number;
	vlmCount: number;
	/** null when no manual samples in this facet */
	humanPct: number | null;
	/** null when no VLM samples in this facet */
	vlmPct: number | null;
}

export interface RubricScoreFacetCell {
	rubric: string;
	rubricIndex: number;
	maxScore: number;
	bins: FacetBin[];
}

export interface RubricScoreFacetRow {
	dimensionValue: string;
	cells: RubricScoreFacetCell[];
}

export interface RubricScoreFacetModel {
	rubrics: string[];
	rows: RubricScoreFacetRow[];
}

function maxTotalScoreForKeyword(
	catalog: ScoringRubrics | null,
	results: AnalysisResult[],
	keyword: string
): number {
	if (!catalog) return 3;
	const taskTypes = new Set(results.map((r) => r.task_type || 'qa'));
	let m = 0;
	for (const tt of taskTypes) {
		const list = catalog[tt];
		if (!list) continue;
		for (const q of list) {
			if (q.keyword === keyword && q.total_score > m) m = q.total_score;
		}
	}
	return m > 0 ? m : 3;
}

/**
 * Raw manual responses + VLM scores per score bin, per (dimension × rubric) facet.
 * Uses the same evaluator filters and mean/all mode as the main Analysis charts.
 */
export interface BuildRubricScoreFacetDataOpts {
	compareDimensionValues?: (a: string, b: string) => number;
	/** Rows render top-to-bottom; set true so ascending numeric order reads bottom-to-top. */
	reverseDimensionRows?: boolean;
}

export function buildRubricScoreFacetData(
	results: AnalysisResult[],
	rubrics: string[],
	getDimensionValue: (r: AnalysisResult) => string,
	ctx: EvaluatorScoreContext,
	opts: BuildRubricScoreFacetDataOpts = {}
): RubricScoreFacetModel | null {
	if (rubrics.length === 0 || results.length === 0) return null;

	const cmp = opts.compareDimensionValues ?? ((a, b) => a.localeCompare(b));
	const dimensionValues = [...new Set(results.map((r) => getDimensionValue(r)))].sort(cmp);

	const rows: RubricScoreFacetRow[] = [];

	for (const dimensionValue of dimensionValues) {
		const bucket = results.filter((r) => getDimensionValue(r) === dimensionValue);
		const cells: RubricScoreFacetCell[] = [];

		for (let ri = 0; ri < rubrics.length; ri++) {
			const rubric = rubrics[ri];
			const maxScore = maxTotalScoreForKeyword(ctx.catalog, results, rubric);
			const nBins = maxScore + 1;
			const manualCounts = new Array<number>(nBins).fill(0);
			const vlmCounts = new Array<number>(nBins).fill(0);

			for (const r of bucket) {
				for (const s of manualRubricSamples(r, rubric, ctx)) {
					const b = Math.round(Number(s));
					if (b >= 0 && b <= maxScore) manualCounts[b] += 1;
				}
				for (const s of vlmRubricSamples(r, rubric, ctx)) {
					const b = Math.round(Number(s));
					if (b >= 0 && b <= maxScore) vlmCounts[b] += 1;
				}
			}

			const totalManual = manualCounts.reduce((s, v) => s + v, 0);
			const totalVlm = vlmCounts.reduce((s, v) => s + v, 0);

			const bins: FacetBin[] = [];
			for (let s = 0; s < nBins; s++) {
				bins.push({
					score: s,
					manualCount: manualCounts[s],
					vlmCount: vlmCounts[s],
					humanPct: totalManual > 0 ? (manualCounts[s] / totalManual) * 100 : null,
					vlmPct: totalVlm > 0 ? (vlmCounts[s] / totalVlm) * 100 : null
				});
			}

			cells.push({ rubric, rubricIndex: ri, maxScore, bins });
		}

		const hasAnyEval = cells.some((cell) =>
			cell.bins.some((b) => b.manualCount > 0 || b.vlmCount > 0)
		);
		if (!hasAnyEval) continue;

		rows.push({ dimensionValue, cells });
	}

	if (opts.reverseDimensionRows) rows.reverse();

	return { rubrics, rows };
}
