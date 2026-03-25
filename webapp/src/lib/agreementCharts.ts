import type { AgreementResult } from '$lib/agreement';
import type { EChartsOption } from 'echarts';

export type AgreementChartColors = {
	textPrimary: string;
	textMuted: string;
};

/** ECharts visualMap gradient for pairwise MAD heatmaps: low (blue) → high (red). */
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
export function buildAgreementHeatmapOption(
	agreement: AgreementResult,
	activeDim: string | null,
	colors: AgreementChartColors,
	compact = false
): EChartsOption | null {
	if (agreement.numRaters <= 2 || !activeDim) return null;
	const dimData = agreement.perDimension[activeDim];
	if (!dimData?.pairwiseMad) return null;

	const pIds = agreement.participantIds;
	const labels = pIds.map((id) => (id.length > 10 ? id.slice(0, 10) + '..' : id));
	const cc = colors;
	const axisFs = compact ? 8 : 10;
	const cellLabelFs = compact ? 9 : 11;
	const grid = compact
		? { left: 44, right: 4, top: 6, bottom: 62 }
		: { left: 100, right: 40, top: 10, bottom: 80 };

	const data: [number, number, number | string][] = [];
	let maxVal = 0;
	for (let i = 0; i < pIds.length; i++) {
		for (let j = 0; j < pIds.length; j++) {
			if (i === j) {
				data.push([i, j, '-']);
			} else {
				const v = dimData.pairwiseMad[i][j];
				data.push([i, j, Math.round(v * 1000) / 1000]);
				if (v > maxVal) maxVal = v;
			}
		}
	}

	return {
		backgroundColor: 'transparent',
		tooltip: {
			formatter(params: unknown) {
				const p = params as { data: [number, number, number | string] };
				if (p.data[2] === '-') return `${pIds[p.data[0]]}<br/>Self`;
				return `${pIds[p.data[0]]} vs ${pIds[p.data[1]]}<br/>MAD: <b>${p.data[2]}</b>`;
			}
		},
		grid,
		xAxis: {
			type: 'category',
			data: labels,
			axisLabel: { rotate: 45, fontSize: axisFs, color: cc.textMuted },
			splitArea: { show: false }
		},
		yAxis: {
			type: 'category',
			data: labels,
			axisLabel: { fontSize: axisFs, color: cc.textMuted },
			splitArea: { show: false }
		},
		visualMap: {
			min: 0,
			max: Math.max(maxVal, 0.5),
			calculable: true,
			orient: 'horizontal',
			left: 'center',
			bottom: 0,
			inRange: { color: [...AGREEMENT_PAIRWISE_MAD_HEATMAP_COLORS] },
			textStyle: { color: cc.textMuted, fontSize: compact ? 9 : 10 }
		},
		series: [
			{
				type: 'heatmap',
				data: data.filter((d) => d[2] !== '-'),
				label: {
					show: true,
					fontSize: cellLabelFs,
					color: cc.textPrimary,
					formatter(params: unknown) {
						const p = params as { data: [number, number, number] };
						return p.data[2].toFixed(2);
					}
				},
				emphasis: { itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0, 0, 0, 0.5)' } }
			}
		]
	} satisfies EChartsOption;
}
