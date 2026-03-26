/**
 * Inter-rater agreement statistics for ordinal rating data.
 *
 * Implements Krippendorff's alpha (ordinal), quadratic weighted Cohen's kappa,
 * and Mean Absolute Difference (MAD).
 */

export interface DimensionAgreement {
	coefficient: number;
	coefficientName: string;
	mad: number;
	pairwiseMad: number[][] | null;
}

export interface AgreementResult {
	dimensions: string[];
	participantIds: string[];
	numRaters: number;
	commonItems: number;
	perDimension: Record<string, DimensionAgreement>;
}

type RatingsMap = Record<string, Record<string, Record<string, number>>>;

/**
 * Krippendorff's alpha with ordinal distance metric.
 * @param data - matrix[items][coders], null for missing values
 * @param values - sorted array of all possible ordinal values
 */
export function krippendorffsAlphaOrdinal(
	data: (number | null)[][],
	values: number[]
): number {
	const V = values.length;
	const valIdx = new Map<number, number>();
	for (let i = 0; i < V; i++) valIdx.set(values[i], i);

	// Build coincidence matrix
	const o: number[][] = Array.from({ length: V }, () => new Float64Array(V) as unknown as number[]);

	for (const row of data) {
		const coded = row.filter((v): v is number => v !== null);
		const m = coded.length;
		if (m < 2) continue;

		for (let i = 0; i < m; i++) {
			for (let j = 0; j < m; j++) {
				if (i === j) continue;
				const ci = valIdx.get(coded[i])!;
				const cj = valIdx.get(coded[j])!;
				o[ci][cj] += 1 / (m - 1);
			}
		}
	}

	// Marginals
	const n_v = new Float64Array(V);
	for (let c = 0; c < V; c++) {
		for (let k = 0; k < V; k++) {
			n_v[c] += o[c][k];
		}
	}
	let n = 0;
	for (let c = 0; c < V; c++) n += n_v[c];

	if (n < 2) return NaN;

	// Ordinal distance: delta_sq(c, k) = (sum_{g=min(c,k)}^{max(c,k)} n_g - (n_c + n_k)/2)^2
	const delta_sq: number[][] = Array.from({ length: V }, () => new Float64Array(V) as unknown as number[]);
	for (let c = 0; c < V; c++) {
		for (let k = c; k < V; k++) {
			let cumSum = 0;
			for (let g = c; g <= k; g++) cumSum += n_v[g];
			const d = cumSum - (n_v[c] + n_v[k]) / 2;
			delta_sq[c][k] = d * d;
			delta_sq[k][c] = d * d;
		}
	}

	// Observed disagreement
	let Do = 0;
	for (let c = 0; c < V; c++) {
		for (let k = 0; k < V; k++) {
			Do += o[c][k] * delta_sq[c][k];
		}
	}
	Do /= n;

	// Expected disagreement
	let De = 0;
	for (let c = 0; c < V; c++) {
		for (let k = 0; k < V; k++) {
			De += n_v[c] * n_v[k] * delta_sq[c][k];
		}
	}
	De /= n * (n - 1);

	if (De === 0) return 1;
	return 1 - Do / De;
}

/**
 * Quadratic weighted Cohen's kappa for two raters.
 * @param ratings1 - scores from rater 1
 * @param ratings2 - scores from rater 2 (same length, aligned)
 * @param values - sorted array of all possible ordinal values
 */
export function cohensKappaQuadraticWeighted(
	ratings1: number[],
	ratings2: number[],
	values: number[]
): number {
	const N = ratings1.length;
	if (N === 0) return NaN;

	const V = values.length;
	const valIdx = new Map<number, number>();
	for (let i = 0; i < V; i++) valIdx.set(values[i], i);

	const range = values[V - 1] - values[0];
	if (range === 0) return 1;
	const rangeSq = range * range;

	// Observed frequency matrix
	const O: number[][] = Array.from({ length: V }, () => new Float64Array(V) as unknown as number[]);
	for (let n = 0; n < N; n++) {
		const i = valIdx.get(ratings1[n]);
		const j = valIdx.get(ratings2[n]);
		if (i !== undefined && j !== undefined) O[i][j]++;
	}

	// Row and column marginals
	const rowSum = new Float64Array(V);
	const colSum = new Float64Array(V);
	for (let i = 0; i < V; i++) {
		for (let j = 0; j < V; j++) {
			rowSum[i] += O[i][j];
			colSum[j] += O[i][j];
		}
	}

	// Weighted observed and expected
	let wO = 0;
	let wE = 0;
	for (let i = 0; i < V; i++) {
		for (let j = 0; j < V; j++) {
			const w = (values[i] - values[j]) ** 2 / rangeSq;
			wO += w * O[i][j];
			wE += w * (rowSum[i] * colSum[j]) / N;
		}
	}

	if (wE === 0) return 1;
	return 1 - wO / wE;
}

/**
 * Mean Absolute Difference between two aligned rating vectors.
 */
export function meanAbsoluteDifference(
	ratings1: number[],
	ratings2: number[]
): number {
	const N = Math.min(ratings1.length, ratings2.length);
	if (N === 0) return NaN;
	let sum = 0;
	for (let i = 0; i < N; i++) {
		sum += Math.abs(ratings1[i] - ratings2[i]);
	}
	return sum / N;
}

/**
 * Compute inter-rater agreement statistics from participant ratings.
 *
 * @param participantRatings - { participantId: { trialId: { dimension: score } } }
 * @param values - sorted ordinal scale values, e.g. [0, 1, 2, 3]
 */
export function computeAgreementStats(
	participantRatings: RatingsMap,
	values: number[] = [0, 1, 2, 3]
): AgreementResult | null {
	const pIds = Object.keys(participantRatings);
	if (pIds.length < 2) return null;

	// Collect all trial IDs and dimensions
	const trialRaterCount = new Map<string, number>();
	const allDimensions = new Set<string>();

	for (const pid of pIds) {
		for (const [trialId, dims] of Object.entries(participantRatings[pid])) {
			trialRaterCount.set(trialId, (trialRaterCount.get(trialId) ?? 0) + 1);
			for (const dim of Object.keys(dims)) allDimensions.add(dim);
		}
	}

	// Only items rated by at least 2 raters
	const commonTrials = [...trialRaterCount.entries()]
		.filter(([, count]) => count >= 2)
		.map(([id]) => id);

	if (commonTrials.length === 0) return null;

	const dimensions = [...allDimensions].sort();
	const perDimension: Record<string, DimensionAgreement> = {};

	for (const dim of dimensions) {
		if (pIds.length === 2) {
			// Cohen's kappa path
			const r1: number[] = [];
			const r2: number[] = [];
			for (const trialId of commonTrials) {
				const v1 = participantRatings[pIds[0]]?.[trialId]?.[dim];
				const v2 = participantRatings[pIds[1]]?.[trialId]?.[dim];
				if (v1 !== undefined && v2 !== undefined) {
					r1.push(v1);
					r2.push(v2);
				}
			}
			perDimension[dim] = {
				coefficient: r1.length >= 2 ? cohensKappaQuadraticWeighted(r1, r2, values) : NaN,
				coefficientName: "Cohen's \u03BA (weighted)",
				mad: meanAbsoluteDifference(r1, r2),
				pairwiseMad: null
			};
		} else {
			// Krippendorff path + pairwise MAD
			const matrix: (number | null)[][] = [];
			for (const trialId of commonTrials) {
				const row: (number | null)[] = [];
				for (const pid of pIds) {
					const v = participantRatings[pid]?.[trialId]?.[dim];
					row.push(v !== undefined ? v : null);
				}
				matrix.push(row);
			}

			const pairwiseMad: number[][] = Array.from({ length: pIds.length }, () =>
				new Array(pIds.length).fill(0)
			);
			let madSum = 0;
			let madCount = 0;

			for (let a = 0; a < pIds.length; a++) {
				for (let b = a + 1; b < pIds.length; b++) {
					const ra: number[] = [];
					const rb: number[] = [];
					for (const trialId of commonTrials) {
						const va = participantRatings[pIds[a]]?.[trialId]?.[dim];
						const vb = participantRatings[pIds[b]]?.[trialId]?.[dim];
						if (va !== undefined && vb !== undefined) {
							ra.push(va);
							rb.push(vb);
						}
					}
					const mad = meanAbsoluteDifference(ra, rb);
					pairwiseMad[a][b] = mad;
					pairwiseMad[b][a] = mad;
					if (!isNaN(mad)) {
						madSum += mad;
						madCount++;
					}
				}
			}

			perDimension[dim] = {
				coefficient: krippendorffsAlphaOrdinal(matrix, values),
				coefficientName: "Krippendorff's \u03B1 (ordinal)",
				mad: madCount > 0 ? madSum / madCount : NaN,
				pairwiseMad
			};
		}
	}

	return {
		dimensions,
		participantIds: pIds,
		numRaters: pIds.length,
		commonItems: commonTrials.length,
		perDimension
	};
}

/** Minimal shape for aggregating VLM judge scores per benchmark result row. */
export interface VlmEvalLike {
	judge_model: { model_name: string };
	scores: Record<string, number>;
}

export interface ResultRowForVlmAgreement {
	dataset_id: string;
	chart_id: string;
	task_id: string;
	model_name: string;
	vlm_evaluations?: VlmEvalLike[];
}

/**
 * Build rater → item → dimension scores for inter-VLM agreement.
 * Only includes result rows where at least two distinct judge models produced scores.
 */
export function buildVlmJudgeRatingsFromResults(
	results: ResultRowForVlmAgreement[],
	judgeAllowlist?: string[]
): Record<string, Record<string, Record<string, number>>> {
	const ratings: Record<string, Record<string, Record<string, number>>> = {};
	const allow =
		judgeAllowlist && judgeAllowlist.length > 0 ? new Set(judgeAllowlist) : null;
	for (const r of results) {
		const evs = (r.vlm_evaluations ?? []).filter(
			(e) => !allow || allow.has(e.judge_model.model_name)
		);
		const judges = new Set(evs.map((e) => e.judge_model.model_name));
		if (judges.size < 2) continue;
		const itemKey = `${r.dataset_id}/${r.chart_id}/${r.task_id}/${r.model_name}`;
		for (const ev of evs) {
			const j = ev.judge_model.model_name;
			const dimScores: Record<string, number> = {};
			for (const [k, v] of Object.entries(ev.scores)) {
				if (typeof v === 'number' && Number.isFinite(v)) dimScores[k] = v;
			}
			if (Object.keys(dimScores).length === 0) continue;
			if (!ratings[j]) ratings[j] = {};
			ratings[j][itemKey] = dimScores;
		}
	}
	return ratings;
}
