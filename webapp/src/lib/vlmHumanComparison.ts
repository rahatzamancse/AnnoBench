/**
 * Compare VLM-Judge scores to human (manual mean) scores per paired item.
 */

function mean(values: number[]): number {
	if (values.length === 0) return NaN;
	return values.reduce((s, v) => s + v, 0) / values.length;
}

/** 1-based average ranks; ties share the mean of their rank positions. */
export function averageRanks(values: number[]): number[] {
	const n = values.length;
	const idx = values.map((v, i) => ({ v, i }));
	idx.sort((a, b) => a.v - b.v);
	const ranks = new Array<number>(n);
	let j = 0;
	while (j < n) {
		let k = j;
		while (k < n && idx[k].v === idx[j].v) k++;
		const avgRank = (j + k + 1) / 2;
		for (let t = j; t < k; t++) {
			ranks[idx[t].i] = avgRank;
		}
		j = k;
	}
	return ranks;
}

export function pearsonCorrelation(x: number[], y: number[]): number {
	const n = x.length;
	if (n < 2 || y.length !== n) return NaN;
	const mx = mean(x);
	const my = mean(y);
	let num = 0;
	let dx = 0;
	let dy = 0;
	for (let i = 0; i < n; i++) {
		const ax = x[i] - mx;
		const ay = y[i] - my;
		num += ax * ay;
		dx += ax * ax;
		dy += ay * ay;
	}
	const den = Math.sqrt(dx * dy);
	if (den === 0) return NaN;
	return num / den;
}

export function spearmanRho(h: number[], v: number[]): number {
	if (h.length !== v.length || h.length < 2) return NaN;
	const rh = averageRanks(h);
	const rv = averageRanks(v);
	return pearsonCorrelation(rh, rv);
}

export function metricsForPairs(pairs: { h: number; v: number }[]): {
	n: number;
	spearman: number;
	mae: number;
	bias: number;
} {
	const n = pairs.length;
	if (n === 0) {
		return { n: 0, spearman: NaN, mae: NaN, bias: NaN };
	}
	const h = pairs.map((p) => p.h);
	const v = pairs.map((p) => p.v);
	let absSum = 0;
	let biasSum = 0;
	for (const p of pairs) {
		absSum += Math.abs(p.v - p.h);
		biasSum += p.v - p.h;
	}
	return {
		n,
		spearman: n >= 2 ? spearmanRho(h, v) : NaN,
		mae: absSum / n,
		bias: biasSum / n
	};
}

export type VlmManualMetricRow = {
	rank: number;
	judgeModel: string;
	spearman: number;
	mae: number;
	bias: number;
	n: number;
};

/** Sort by MAE asc, Spearman desc (NaN last), then |bias| asc. */
export function compareVlmManualRows(
	a: Pick<VlmManualMetricRow, 'mae' | 'spearman' | 'bias'>,
	b: Pick<VlmManualMetricRow, 'mae' | 'spearman' | 'bias'>
): number {
	if (a.mae !== b.mae) return a.mae - b.mae;
	const sa = isNaN(a.spearman) ? -Infinity : a.spearman;
	const sb = isNaN(b.spearman) ? -Infinity : b.spearman;
	if (sb !== sa) return sb - sa;
	return Math.abs(a.bias) - Math.abs(b.bias);
}

export function rankVlmManualRows(
	rows: Omit<VlmManualMetricRow, 'rank'>[]
): VlmManualMetricRow[] {
	const sorted = [...rows].sort(compareVlmManualRows);
	return sorted.map((row, i) => ({ ...row, rank: i + 1 }));
}
