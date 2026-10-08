import type { AgreementResult } from '#lib/agreement.js';
import type { ChartTheme, HeatmapChartSpec } from '#lib/d3/chartTypes.js';

/** Gradient for pairwise MAD heatmaps: low (blue) → high (red). */
export const AGREEMENT_PAIRWISE_MAD_HEATMAP_COLORS = [
	'#1e3a8a',
	'#2563eb',
	'#93c5fd',
	'#fca5a5',
	'#b91c1c'
] as const;

export function agreementCoefficientClass(val: number): string {
	if (isNaN(val)) return 'text-[var(--text-muted)]';
	if (val >= 0.8) return 'text-green-400';
	if (val >= 0.667) return 'text-yellow-400';
	return 'text-red-400';
}

export function agreementMadClass(val: number): string {
	if (isNaN(val)) return 'text-[var(--text-muted)]';
	if (val <= 0.3) return 'text-green-400';
	if (val <= 0.6) return 'text-yellow-400';
	return 'text-red-400';
}

/**
 * Pairwise MAD heatmap for >2 raters (Krippendorff path).
 */
export function buildAgreementHeatmapSpec(
	agreement: AgreementResult,
	activeDim: string | null,
	theme: ChartTheme,
	compact = false
): HeatmapChartSpec | null {
	if (agreement.numRaters <= 2 || !activeDim) return null;
	const dimData = agreement.perDimension[activeDim];
	const pairwise = dimData?.pairwiseMad;
	if (!pairwise) return null;

	const pIds = agreement.participantIds;
	const labels = pIds.map((id) => (id.length > 10 ? id.slice(0, 10) + '..' : id));
	const margins = compact
		? { left: 44, right: 4, top: 6, bottom: 62 }
		: { left: 100, right: 40, top: 10, bottom: 80 };
	const axisFs = compact ? 8 : 10;
	const cellLabelFs = compact ? 9 : 11;
	const vmFs = compact ? 9 : 10;

	let maxVal = 0;
	const matrix: (number | null)[][] = pIds.map((_, i) =>
		pIds.map((_, j) => {
			if (i === j) return null;
			const v = pairwise[i]![j]!;
			if (v > maxVal) maxVal = v;
			return Math.round(v * 1000) / 1000;
		})
	);

	return {
		kind: 'heatmap',
		rowIds: [...pIds],
		colIds: [...pIds],
		rowLabels: labels,
		colLabels: labels,
		matrix,
		valueMax: Math.max(maxVal, 0.5),
		colors: AGREEMENT_PAIRWISE_MAD_HEATMAP_COLORS,
		theme,
		margins,
		axisLabelFontSize: axisFs,
		cellLabelFontSize: cellLabelFs,
		visualMapFontSize: vmFs
	};
}
