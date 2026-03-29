import type {
	FacetBin,
	RubricScoreFacetModel,
	RubricScoreFacetRow
} from '$lib/rubricScoreFacetData';

/** Default chart scale: plot targets, cell bounds, and gap (fonts/margins derive from cell size). */
const FACET_DEFAULT = {
	targetPlotW: 1120,
	targetPlotH: 640,
	minCell: 36,
	maxCell: 102,
	rubricGap: 8
} as const;

/** Stacked bar width as a fraction of each feature slot (centered). */
const STACKED_BAR_WIDTH_IN_SLOT = 0.85;

/** Horizontal gap between rubric panel mini-charts (wider than generic facet rubricGap). */
const STACKED_RUBRIC_PANEL_GAP_DEFAULT = 30;

/** Vertical gap between Human band and VLM band in merged stacked bars. */
const STACKED_HUMAN_VLM_BAND_GAP = 30;

export interface SvgHeatmapCell {
	x: number;
	y: number;
	w: number;
	h: number;
	fill: string;
	stroke: string;
	textMain: string;
	textSub: string;
}

export interface SvgRubricXGroup {
	rubric: string;
	x0: number;
	width: number;
	rubricIndex: number;
	scores: { cx: number; label: string }[];
	/** Stacked bars: rubric header uses same series hue as bars in that column. */
	titleFill?: string;
}

export interface SvgDimYBlock {
	dimensionValue: string;
	displayDim: string;
	yCenter: number;
	yHuman: number;
	yVlm: number;
	rowH: number;
	/** Per-score row labels on the sub-axis (inner heatmap transpose). */
	scoreRowTicks?: { y: number; label: string }[];
	/** Palette index for heatmapColorBy === 'feature' when blocks are duplicated per band. */
	featurePaletteIndex?: number;
	/** Stacked inner transpose: omit left score ticks on VLM band. */
	stackedShowLeftScoreTicks?: boolean;
}

/** One rotated label per stacked Human or VLM matrix (outer Y-axis column). */
export interface SvgStackedBandAxisLabel {
	y: number;
	text: string;
	isHuman: boolean;
}

export interface FacetChartSpec {
	width: number;
	height: number;
	plotX0: number;
	plotY0: number;
	plotX1: number;
	plotY1: number;
	/** Rows are rubrics (true) vs features (false). */
	transposed: boolean;
	/** Rotated Y-axis title text */
	yAxisLabel: string;
	/** Caption under the plot */
	footerCaption: string;
	/** Per-tile layout: score rows × Human/VLM columns */
	heatmapInnerTranspose: boolean;
	/** Right-aligned dimension value labels */
	dimLabelX: number;
	/** Centered Human / VLM sub-axis labels */
	subAxisLabelX: number;
	dimensionTitle: string;
	cells: SvgHeatmapCell[];
	rubricGroups: SvgRubricXGroup[];
	dimBlocks: SvgDimYBlock[];
	axisMajor: string;
	axisMinor: string;
	labelMain: string;
	labelMuted: string;
	plotBackground: string;
	/** Typography + header/footer Y (px), derived from cell size */
	fontSizeYAxisTitle: number;
	fontSizeDimValue: number;
	fontSizeHumanVlm: number;
	fontSizeRubric: number;
	fontSizeScoreTick: number;
	fontSizeCellMain: number;
	fontSizeCellSub: number;
	fontSizeFooter: number;
	yRubricTitle: number;
	yScoreTick: number;
	yFooterCaption: number;
	xYAxisTitle: number;
	strokeAxis: number;
	strokeCell: number;
	evaluatorSlice: 'both' | 'human' | 'vlm';
	/** Single chart: Human matrix, rubricGap, VLM matrix (no second header). */
	stackedHumanVlm?: boolean;
	/** X center for once-per-band Human / VLM-Judge (between dimension title and row labels). */
	xStackedBandAxisLabelX?: number;
	/** Exactly two entries when stackedHumanVlm: band vertical centers. */
	stackedBandAxisLabels?: SvgStackedBandAxisLabel[];
}

export interface SvgStackedBarSegment {
	x: number;
	y: number;
	w: number;
	h: number;
	fill: string;
	score: number;
	pct: number | null;
	count: number;
	/** Contrasting color for in-bar % label. */
	labelFill: string;
}

export interface SvgStackedBarCell {
	barX: number;
	barY: number;
	barW: number;
	barH: number;
	segments: SvgStackedBarSegment[];
	stroke: string;
}

export interface FacetStackedBarSpec {
	width: number;
	height: number;
	plotX0: number;
	plotX1: number;
	/** Human evaluator band (top). */
	humanBandY0: number;
	humanBandY1: number;
	/** VLM evaluator band (bottom). */
	vlmBandY0: number;
	vlmBandY1: number;
	yAxisLabel: string;
	footerCaption: string;
	dimLabelX: number;
	subAxisLabelX: number;
	dimensionTitle: string;
	rubricGroups: SvgRubricXGroup[];
	dimBlocks: SvgDimYBlock[];
	barCells: SvgStackedBarCell[];
	/** Score indices present in the model (0 … max) for the legend. */
	legendScores: number[];
	/** Example swatch per score (ramp on first palette color; matches rubric- or feature-hue semantics in caption). */
	legendScoreFills: string[];
	axisMajor: string;
	axisMinor: string;
	labelMain: string;
	labelMuted: string;
	plotBackground: string;
	fontSizeYAxisTitle: number;
	fontSizeDimValue: number;
	fontSizeHumanVlm: number;
	fontSizeRubric: number;
	fontSizeScoreTick: number;
	fontSizeCellMain: number;
	fontSizeCellSub: number;
	fontSizeFooter: number;
	yRubricTitle: number;
	yScoreTick: number;
	yFooterCaption: number;
	/** Rotated “Score share (%)” column (left of evaluator titles). */
	xScoreShareTitle: number;
	yScoreShareTitle: number;
	/** Rotated Human / VLM labels (left of tick numbers). */
	xEvaluatorBandTitle: number;
	humanBandTitle: string;
	vlmBandTitle: string;
	strokeAxis: number;
	strokeCell: number;
	transposed: boolean;
	/** Feature names below the bottom x-axis only (angled); not between Human/VLM bands. */
	bottomFeatureLabels: Array<{ x: number; y: number; text: string }>;
}

function parseHex(hex: string): [number, number, number] {
	const h = hex.replace(/^#/, '');
	const full =
		h.length === 3
			? h
					.split('')
					.map((c) => c + c)
					.join('')
			: h;
	const n = parseInt(full, 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
	r /= 255;
	g /= 255;
	b /= 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	let h = 0;
	let s = 0;
	const d = max - min;
	if (d !== 0) {
		s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
		switch (max) {
			case r:
				h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
				break;
			case g:
				h = ((b - r) / d + 2) / 6;
				break;
			default:
				h = ((r - g) / d + 4) / 6;
		}
	}
	return { h: h * 360, s: s * 100, l: l * 100 };
}

/** Base hues for Human vs VLM row fills when `humanVlmCellColors` is enabled. */
export const HEATMAP_HUMAN_BASE_HEX = '#10b981';
export const HEATMAP_VLM_BASE_HEX = '#6366f1';

export function rowPctFill(baseHex: string, pct: number | null, isDark: boolean): string {
	if (pct == null) return isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.04)';
	const t = Math.max(0, Math.min(1, pct / 100));
	const [r, g, b] = parseHex(baseHex);
	const { h } = rgbToHsl(r, g, b);
	const sMin = isDark ? 20 : 14;
	const sMax = isDark ? 58 : 52;
	const s = sMin + (sMax - sMin) * (0.2 + 0.8 * t);
	const lMin = isDark ? 16 : 88;
	const lMax = isDark ? 30 : 52;
	const l = lMin + (lMax - lMin) * t;
	return `hsla(${h.toFixed(1)},${s.toFixed(1)}%,${l.toFixed(1)}%,${isDark ? 0.95 : 0.97})`;
}

/**
 * Stacked composition bars: fixed hue from `baseHex` (rubric or feature palette), lightness/saturation ramp
 * by discrete score index so score 0 … max read as a single-hue scale.
 */
function stackedScoreRampFill(
	baseHex: string,
	scoreIndex: number,
	maxScoreIndex: number,
	isDark: boolean
): { fill: string; labelFill: string } {
	let h: number;
	try {
		const [r, g, b] = parseHex(baseHex);
		({ h } = rgbToHsl(r, g, b));
	} catch {
		return {
			fill: isDark ? 'rgba(148,163,184,0.45)' : 'rgba(100,116,139,0.35)',
			labelFill: isDark ? '#f8fafc' : '#020617'
		};
	}
	const denom = Math.max(1, maxScoreIndex);
	const t = scoreIndex / denom;

	let l: number;
	let s: number;
	let alpha: number;
	if (isDark) {
		const lLo = 24;
		const lHi = 60;
		l = lLo + (lHi - lLo) * t;
		const sLo = 30;
		const sHi = 70;
		s = sLo + (sHi - sLo) * t;
		alpha = 0.94;
	} else {
		const lLo = 93;
		const lHi = 36;
		l = lLo + (lHi - lLo) * t;
		const sLo = 16;
		const sHi = 58;
		s = sLo + (sHi - sLo) * t;
		alpha = 0.98;
	}
	const fill = `hsla(${h.toFixed(1)},${s.toFixed(1)}%,${l.toFixed(1)}%,${alpha})`;
	const labelFill = l > 51 ? '#020617' : '#f8fafc';
	return { fill, labelFill };
}

function truncateDim(s: string, max = 28): string {
	if (s.length <= max) return s;
	return `${s.slice(0, max - 1)}…`;
}

/** Longest rendered inner-Y string length (same truncation as stacked dimBlocks). */
function maxStackedInnerYLabelDisplayChars(
	model: RubricScoreFacetModel,
	marginLeftDim: number,
	transposed: boolean
): number {
	const lim = Math.max(24, Math.floor(marginLeftDim / 5.2));
	let m = 4;
	if (transposed) {
		for (const r of model.rubrics) {
			m = Math.max(m, truncateDim(r, lim).length);
		}
	} else {
		for (const row of model.rows) {
			m = Math.max(m, truncateDim(row.dimensionValue, lim).length);
		}
	}
	return m;
}

/** Y for score bin `bi` so lowest score sits at the bottom of the band (SVG y grows downward). */
function innerTransposeScoreRowY(
	y0: number,
	binIndex: number,
	nBins: number,
	cellH: number
): number {
	return y0 + (nBins - 1 - binIndex) * cellH;
}

export interface BuildFacetChartOpts {
	/** Fixed cell width (px). Omit to size from `targetPlotWidth` and bin count. */
	cellW?: number;
	/** Fixed cell height (px). Omit to size from `targetPlotHeight` and row count. */
	cellH?: number;
	rubricGap?: number;
	marginLeftDim?: number;
	marginLeftSub?: number;
	marginTop?: number;
	marginBottom?: number;
	marginRight?: number;
	/** Target inner plot width used to derive `cellW` (default ~1120). */
	targetPlotWidth?: number;
	/** Target inner plot height used to derive `cellH` (default ~640). */
	targetPlotHeight?: number;
	minCellW?: number;
	maxCellW?: number;
	minCellH?: number;
	maxCellH?: number;
	/** Cell fill hue: column rubric (default) vs dimension row (feature). */
	heatmapColorBy?: 'rubric' | 'feature';
	/** Swap axes: rows = rubrics (Human/VLM each), columns = features × score. */
	transpose?: boolean;
	/** Use fixed Human / VLM base colors for all cells (ignores rubric/feature hue). */
	humanVlmCellColors?: boolean;
	/** Within each rubric tile: rows = score bins, columns = Human | VLM (facet order unchanged). */
	heatmapInnerTranspose?: boolean;
	/** `both`: Human and VLM in one chart. `human` / `vlm`: single evaluator (slice only; not used with stack). */
	evaluatorSlice?: 'both' | 'human' | 'vlm';
	/** One facet: Human rows (no inter-row gap), rubric column gap, VLM rows (no inter-row gap). */
	stackHumanVlmBands?: boolean;
	/** Left-side rotated titles on merged stacked-bar chart. */
	stackedHumanBandTitle?: string;
	stackedVlmBandTitle?: string;
}

function evaluatorSliceOf(o: BuildFacetChartOpts): 'both' | 'human' | 'vlm' {
	return o.evaluatorSlice ?? 'both';
}

function resolveCellSizes(
	firstRow: RubricScoreFacetRow,
	nDimRows: number,
	o: BuildFacetChartOpts
): { cellW: number; cellH: number; rubricGap: number } {
	const slice = evaluatorSliceOf(o);
	const totalBins = firstRow.cells.reduce((s, c) => s + c.bins.length, 0);
	const nRubrics = firstRow.cells.length;
	const nGaps = Math.max(0, nRubrics - 1);
	const nDataRows = nDimRows * (slice === 'both' ? 2 : 1);

	const targetPlotW = o.targetPlotWidth ?? FACET_DEFAULT.targetPlotW;
	const targetPlotH = o.targetPlotHeight ?? FACET_DEFAULT.targetPlotH;
	const minW = o.minCellW ?? FACET_DEFAULT.minCell;
	const maxW = o.maxCellW ?? FACET_DEFAULT.maxCell;
	const minH = o.minCellH ?? FACET_DEFAULT.minCell;
	const maxH = o.maxCellH ?? FACET_DEFAULT.maxCell;
	const minSide = Math.max(minW, minH);
	const maxSide = Math.min(maxW, maxH);

	let rubricGap = o.rubricGap ?? FACET_DEFAULT.rubricGap;

	const square = (side: number) => {
		const s = Math.round(Math.max(minSide, Math.min(maxSide, side)));
		return { cellW: s, cellH: s };
	};

	if (o.cellW != null && o.cellH != null) {
		const s = Math.min(o.cellW, o.cellH);
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(s * 0.14)));
		return { ...square(s), rubricGap };
	}
	if (o.cellW != null) {
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(o.cellW * 0.14)));
		return { ...square(o.cellW), rubricGap };
	}
	if (o.cellH != null) {
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(o.cellH * 0.14)));
		return { ...square(o.cellH), rubricGap };
	}

	let cellWFromW: number;
	{
		const gapPass = rubricGap;
		let w = (targetPlotW - nGaps * gapPass) / Math.max(1, totalBins);
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(Math.max(w, minW) * 0.14)));
		w = (targetPlotW - nGaps * rubricGap) / Math.max(1, totalBins);
		cellWFromW = Math.round(Math.max(minW, Math.min(maxW, w)));
	}
	const cellHFromH = Math.round(Math.max(minH, Math.min(maxH, targetPlotH / Math.max(1, nDataRows))));
	const side = Math.min(cellWFromW, cellHFromH);
	return { ...square(side), rubricGap };
}

/** Stacked bars: one horizontal row of rubric panels; each panel has one bar per feature (dimension value). */
function resolveCellSizesStackedBarRubricPanels(
	model: RubricScoreFacetModel,
	o: BuildFacetChartOpts,
	bandCount: number
): {
	cellH: number;
	slotW: number;
	panelInnerW: number;
	panelGap: number;
	featureGap: number;
} {
	const nPanels = Math.max(1, model.rubrics.length);
	const nFeatures = Math.max(1, model.rows.length);

	const targetPlotW = o.targetPlotWidth ?? FACET_DEFAULT.targetPlotW;
	const targetPlotH = o.targetPlotHeight ?? FACET_DEFAULT.targetPlotH;
	const minW = o.minCellW ?? FACET_DEFAULT.minCell;
	const maxW = o.maxCellW ?? FACET_DEFAULT.maxCell;
	const minH = o.minCellH ?? FACET_DEFAULT.minCell;
	const maxH = o.maxCellH ?? FACET_DEFAULT.maxCell;

	const panelGap = o.rubricGap ?? STACKED_RUBRIC_PANEL_GAP_DEFAULT;
	const panelInnerW = Math.max(
		1,
		Math.floor((targetPlotW - (nPanels - 1) * panelGap) / nPanels)
	);

	const featureGap = Math.max(0, Math.min(3, Math.round(panelGap * 0.18)));
	let slotW = Math.floor((panelInnerW - (nFeatures - 1) * featureGap) / nFeatures);
	const slotMin = Math.max(3, Math.round(minW * 0.22));
	slotW = Math.max(slotMin, Math.min(maxW, slotW));
	while (nFeatures * slotW + (nFeatures - 1) * featureGap > panelInnerW && slotW > slotMin) {
		slotW -= 1;
	}

	const cellH = Math.round(
		Math.max(minH, Math.min(maxH, (targetPlotH * 0.92) / Math.max(1, bandCount)))
	);

	return { cellH, slotW, panelInnerW, panelGap, featureGap };
}

function emptyStackedBarFill(isDark: boolean): string {
	return isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.04)';
}

function buildStackedBarSegmentsForBins(
	bins: FacetBin[],
	barX: number,
	barY: number,
	barW: number,
	barH: number,
	rubricOrFeatureBaseHex: string,
	isDark: boolean,
	getPct: (b: FacetBin) => number | null,
	getCount: (b: FacetBin) => number
): SvgStackedBarSegment[] {
	const emptyFill = emptyStackedBarFill(isDark);
	const hasAny = bins.some((b) => getPct(b) != null);
	if (!hasAny) {
		return [
			{
				x: barX,
				y: barY,
				w: barW,
				h: barH,
				fill: emptyFill,
				score: -1,
				pct: null,
				count: 0,
				labelFill: isDark ? '#94a3b8' : '#64748b'
			}
		];
	}

	const heights = bins.map((b) => {
		const p = getPct(b);
		if (p == null) return 0;
		return Math.max(0, (p / 100) * barH);
	});
	let sumH = heights.reduce((a, v) => a + v, 0);
	const drift = barH - sumH;
	if (heights.length > 0 && Math.abs(drift) > 0.02) {
		heights[heights.length - 1] = (heights[heights.length - 1] ?? 0) + drift;
	}

	const maxScoreIndex = Math.max(0, bins.length - 1);
	const segments: SvgStackedBarSegment[] = [];
	let yBottom = barY + barH;
	for (let bi = 0; bi < bins.length; bi++) {
		const b = bins[bi]!;
		let h = heights[bi] ?? 0;
		const p = getPct(b);
		if (p != null && p > 0 && h < 0.35) h = 0.35;
		yBottom -= h;
		if (h < 0.01) continue;
		const { fill, labelFill } = stackedScoreRampFill(
			rubricOrFeatureBaseHex,
			b.score,
			maxScoreIndex,
			isDark
		);
		segments.push({
			x: barX,
			y: yBottom,
			w: barW,
			h,
			fill,
			score: b.score,
			pct: p,
			count: getCount(b),
			labelFill
		});
	}
	return segments;
}

/** Each rubric group is 2 columns (Human | VLM); Y bands stack score rows per feature. */
function resolveCellSizesInnerHeatmapTranspose(
	model: RubricScoreFacetModel,
	firstRow: RubricScoreFacetRow,
	o: BuildFacetChartOpts
): { cellW: number; cellH: number; rubricGap: number } {
	const slice = evaluatorSliceOf(o);
	const nRubrics = firstRow.cells.length;
	const nFeatures = model.rows.length;
	const nGaps = Math.max(0, nRubrics - 1);
	const widthSlots = (slice === 'both' ? 2 : 1) * nRubrics;
	const sumMaxBins = model.rows.reduce(
		(acc, row) => acc + Math.max(...row.cells.map((c) => c.bins.length)),
		0
	);

	const targetPlotW = o.targetPlotWidth ?? FACET_DEFAULT.targetPlotW;
	const targetPlotH = o.targetPlotHeight ?? FACET_DEFAULT.targetPlotH;
	const minW = o.minCellW ?? FACET_DEFAULT.minCell;
	const maxW = o.maxCellW ?? FACET_DEFAULT.maxCell;
	const minH = o.minCellH ?? FACET_DEFAULT.minCell;
	const maxH = o.maxCellH ?? FACET_DEFAULT.maxCell;
	const minSide = Math.max(minW, minH);
	const maxSide = Math.min(maxW, maxH);

	let rubricGap = o.rubricGap ?? FACET_DEFAULT.rubricGap;

	const square = (side: number) => {
		const s = Math.round(Math.max(minSide, Math.min(maxSide, side)));
		return { cellW: s, cellH: s };
	};

	if (o.cellW != null && o.cellH != null) {
		const s = Math.min(o.cellW, o.cellH);
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(s * 0.14)));
		return { ...square(s), rubricGap };
	}
	if (o.cellW != null) {
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(o.cellW * 0.14)));
		return { ...square(o.cellW), rubricGap };
	}
	if (o.cellH != null) {
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(o.cellH * 0.14)));
		return { ...square(o.cellH), rubricGap };
	}

	let rowBlockGap = Math.max(6, Math.round(minH * 0.16));
	let cellHFloat = (targetPlotH - Math.max(0, nFeatures - 1) * rowBlockGap) / Math.max(1, sumMaxBins);
	rowBlockGap = Math.max(6, Math.round(Math.min(cellHFloat * 0.16, rubricGap * 0.95)));
	cellHFloat = (targetPlotH - Math.max(0, nFeatures - 1) * rowBlockGap) / Math.max(1, sumMaxBins);

	let cellWFromW: number;
	{
		const gapPass = rubricGap;
		let w = (targetPlotW - nGaps * gapPass) / Math.max(1, widthSlots);
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(Math.max(w, minW) * 0.14)));
		w = (targetPlotW - nGaps * rubricGap) / Math.max(1, widthSlots);
		cellWFromW = Math.round(Math.max(minW, Math.min(maxW, w)));
	}
	const cellHFromH = Math.round(Math.max(minH, Math.min(maxH, cellHFloat)));
	const side = Math.min(cellWFromW, cellHFromH);
	return { ...square(side), rubricGap };
}

/** X = features (column groups), each rubric row sums bins across features. */
function resolveCellSizesTransposed(model: RubricScoreFacetModel, o: BuildFacetChartOpts): {
	cellW: number;
	cellH: number;
	rubricGap: number;
} {
	const slice = evaluatorSliceOf(o);
	const nRubrics = model.rubrics.length;
	const nFeatures = model.rows.length;
	let maxBinSpan = 0;
	for (let ri = 0; ri < nRubrics; ri++) {
		let s = 0;
		for (const row of model.rows) {
			let maxBinsInCol = 0;
			for (let ri2 = 0; ri2 < nRubrics; ri2++) {
				maxBinsInCol = Math.max(maxBinsInCol, row.cells[ri2].bins.length);
			}
			s += maxBinsInCol;
		}
		maxBinSpan = Math.max(maxBinSpan, s);
	}
	const totalBins = maxBinSpan;
	const nColumnGroups = nFeatures;
	const nGaps = Math.max(0, nColumnGroups - 1);
	const nDataRows = nRubrics * (slice === 'both' ? 2 : 1);

	const targetPlotW = o.targetPlotWidth ?? FACET_DEFAULT.targetPlotW;
	const targetPlotH = o.targetPlotHeight ?? FACET_DEFAULT.targetPlotH;
	const minW = o.minCellW ?? FACET_DEFAULT.minCell;
	const maxW = o.maxCellW ?? FACET_DEFAULT.maxCell;
	const minH = o.minCellH ?? FACET_DEFAULT.minCell;
	const maxH = o.maxCellH ?? FACET_DEFAULT.maxCell;
	const minSide = Math.max(minW, minH);
	const maxSide = Math.min(maxW, maxH);

	let rubricGap = o.rubricGap ?? FACET_DEFAULT.rubricGap;

	const square = (side: number) => {
		const s = Math.round(Math.max(minSide, Math.min(maxSide, side)));
		return { cellW: s, cellH: s };
	};

	if (o.cellW != null && o.cellH != null) {
		const s = Math.min(o.cellW, o.cellH);
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(s * 0.14)));
		return { ...square(s), rubricGap };
	}
	if (o.cellW != null) {
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(o.cellW * 0.14)));
		return { ...square(o.cellW), rubricGap };
	}
	if (o.cellH != null) {
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(o.cellH * 0.14)));
		return { ...square(o.cellH), rubricGap };
	}

	let cellWFromW: number;
	{
		const gapPass = rubricGap;
		let w = (targetPlotW - nGaps * gapPass) / Math.max(1, totalBins);
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(Math.max(w, minW) * 0.14)));
		w = (targetPlotW - nGaps * rubricGap) / Math.max(1, totalBins);
		cellWFromW = Math.round(Math.max(minW, Math.min(maxW, w)));
	}
	const cellHFromH = Math.round(Math.max(minH, Math.min(maxH, targetPlotH / Math.max(1, nDataRows))));
	const side = Math.min(cellWFromW, cellHFromH);
	return { ...square(side), rubricGap };
}

/** Facet transposed + inner transpose: X = feature columns with Human|VLM; Y = score rows per rubric band. */
function resolveCellSizesTransposedInner(model: RubricScoreFacetModel, o: BuildFacetChartOpts): {
	cellW: number;
	cellH: number;
	rubricGap: number;
} {
	const slice = evaluatorSliceOf(o);
	const nRubrics = model.rubrics.length;
	const nFeatures = model.rows.length;
	const nGapsX = Math.max(0, nFeatures - 1);
	const widthSlots = (slice === 'both' ? 2 : 1) * nFeatures;
	let sumMaxBins = 0;
	for (let ri = 0; ri < nRubrics; ri++) {
		sumMaxBins += Math.max(...model.rows.map((row) => row.cells[ri].bins.length));
	}
	const nRowGaps = Math.max(0, nRubrics - 1);

	const targetPlotW = o.targetPlotWidth ?? FACET_DEFAULT.targetPlotW;
	const targetPlotH = o.targetPlotHeight ?? FACET_DEFAULT.targetPlotH;
	const minW = o.minCellW ?? FACET_DEFAULT.minCell;
	const maxW = o.maxCellW ?? FACET_DEFAULT.maxCell;
	const minH = o.minCellH ?? FACET_DEFAULT.minCell;
	const maxH = o.maxCellH ?? FACET_DEFAULT.maxCell;
	const minSide = Math.max(minW, minH);
	const maxSide = Math.min(maxW, maxH);

	let rubricGap = o.rubricGap ?? FACET_DEFAULT.rubricGap;

	const square = (side: number) => {
		const s = Math.round(Math.max(minSide, Math.min(maxSide, side)));
		return { cellW: s, cellH: s };
	};

	if (o.cellW != null && o.cellH != null) {
		const s = Math.min(o.cellW, o.cellH);
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(s * 0.14)));
		return { ...square(s), rubricGap };
	}
	if (o.cellW != null) {
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(o.cellW * 0.14)));
		return { ...square(o.cellW), rubricGap };
	}
	if (o.cellH != null) {
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(o.cellH * 0.14)));
		return { ...square(o.cellH), rubricGap };
	}

	let rowBlockGap = Math.max(6, Math.round(minH * 0.16));
	let cellHFloat =
		(targetPlotH - nRowGaps * rowBlockGap) / Math.max(1, sumMaxBins);
	rowBlockGap = Math.max(6, Math.round(Math.min(cellHFloat * 0.16, rubricGap * 0.95)));
	cellHFloat =
		(targetPlotH - nRowGaps * rowBlockGap) / Math.max(1, sumMaxBins);

	let cellWFromW: number;
	{
		const gapPass = rubricGap;
		let w = (targetPlotW - nGapsX * gapPass) / Math.max(1, widthSlots);
		rubricGap = o.rubricGap ?? Math.max(5, Math.min(28, Math.round(Math.max(w, minW) * 0.14)));
		w = (targetPlotW - nGapsX * rubricGap) / Math.max(1, widthSlots);
		cellWFromW = Math.round(Math.max(minW, Math.min(maxW, w)));
	}
	const cellHFromH = Math.round(Math.max(minH, Math.min(maxH, cellHFloat)));
	const side = Math.min(cellWFromW, cellHFromH);
	return { ...square(side), rubricGap };
}

function resolveMarginsAndTypography(
	model: RubricScoreFacetModel,
	cellW: number,
	cellH: number,
	o: BuildFacetChartOpts,
	transpose: boolean
): {
	marginLeftDim: number;
	marginLeftSub: number;
	marginTop: number;
	marginBottom: number;
	marginRight: number;
	fontSizeYAxisTitle: number;
	fontSizeDimValue: number;
	fontSizeHumanVlm: number;
	fontSizeRubric: number;
	fontSizeScoreTick: number;
	fontSizeCellMain: number;
	fontSizeCellSub: number;
	fontSizeFooter: number;
	yRubricTitle: number;
	yScoreTick: number;
	xYAxisTitle: number;
	strokeAxis: number;
	strokeCell: number;
} {
	const maxRawDimLen = transpose
		? Math.max(8, ...model.rubrics.map((r) => Math.min(r.length, 56)))
		: Math.max(8, ...model.rows.map((r) => Math.min(r.dimensionValue.length, 56)));
	const marginLeftDim =
		o.marginLeftDim ??
		Math.min(300, Math.max(152, Math.round(96 + maxRawDimLen * 5.8)));
	const marginLeftSub =
		o.marginLeftSub ?? Math.max(46, Math.round(cellH * 0.54));

	const fontSizeRubric = Math.max(13, Math.min(24, Math.round(11 + cellW * 0.1)));
	const fontSizeScoreTick = Math.max(11, Math.min(19, Math.round(9 + cellW * 0.085)));
	const padTop = 14;
	const yRubricTitle = padTop + fontSizeRubric * 0.78;
	const yScoreTick = yRubricTitle + fontSizeRubric * 0.58 + 12;
	const marginTop = o.marginTop ?? Math.round(yScoreTick + 14);

	const fontSizeFooter = Math.max(12, Math.min(19, Math.round(11 + cellW * 0.065)));
	const marginBottom = o.marginBottom ?? Math.round(fontSizeFooter + 52);
	const fontSizeYAxisTitle = Math.max(12, Math.min(17, Math.round(11 + cellH * 0.085)));
	const fontSizeDimValue = Math.max(11, Math.min(18, Math.round(10 + cellH * 0.095)));
	const fontSizeHumanVlm = Math.max(10, Math.min(15, Math.round(8 + cellH * 0.078)));
	const fontSizeCellMain = Math.max(9, Math.min(18, Math.round(cellH * 0.31)));
	const fontSizeCellSub = Math.max(9, Math.min(16, Math.round(cellH * 0.28)));

	const marginRight = o.marginRight ?? Math.max(22, Math.round(cellW * 0.38));
	const xYAxisTitle = Math.max(10, Math.round(12 + fontSizeYAxisTitle * 0.22));
	const strokeAxis = Math.max(1.1, Math.min(2.75, cellW * 0.038));
	const strokeCell = Math.max(0.85, Math.min(1.85, cellW * 0.032));

	return {
		marginLeftDim,
		marginLeftSub,
		marginTop,
		marginBottom,
		marginRight,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		xYAxisTitle,
		strokeAxis,
		strokeCell
	};
}

function emptyFacetSpec(dimensionTitle: string, isDark: boolean): FacetChartSpec {
	return {
		width: 520,
		height: 260,
		plotX0: 0,
		plotY0: 0,
		plotX1: 0,
		plotY1: 0,
		transposed: false,
		yAxisLabel: dimensionTitle,
		footerCaption: 'Rubric → score',
		heatmapInnerTranspose: false,
		dimLabelX: 0,
		subAxisLabelX: 0,
		dimensionTitle,
		cells: [],
		rubricGroups: [],
		dimBlocks: [],
		axisMajor: isDark ? '#e2e8f0' : '#0f172a',
		axisMinor: isDark ? '#94a3b8' : '#64748b',
		labelMain: isDark ? '#f1f5f9' : '#020617',
		labelMuted: isDark ? '#94a3b8' : '#475569',
		plotBackground: isDark ? '#0b1220' : '#f8fafc',
		fontSizeYAxisTitle: 13,
		fontSizeDimValue: 12,
		fontSizeHumanVlm: 10,
		fontSizeRubric: 14,
		fontSizeScoreTick: 12,
		fontSizeCellMain: 12,
		fontSizeCellSub: 10,
		fontSizeFooter: 13,
		yRubricTitle: 22,
		yScoreTick: 42,
		yFooterCaption: 236,
		xYAxisTitle: 12,
		strokeAxis: 1.5,
		strokeCell: 1.05,
		evaluatorSlice: 'both',
		stackedHumanVlm: false,
		xStackedBandAxisLabelX: undefined,
		stackedBandAxisLabels: undefined
	};
}

function buildInnerHeatmapTransposeFacetSpec(
	model: RubricScoreFacetModel,
	rubricColors: string[],
	isDark: boolean,
	dimensionTitle: string,
	opts: BuildFacetChartOpts,
	heatmapColorBy: 'rubric' | 'feature',
	humanVlmCellColors: boolean
): FacetChartSpec {
	const sl = evaluatorSliceOf(opts);
	const firstRow = model.rows[0]!;
	const { cellW, cellH, rubricGap } = resolveCellSizesInnerHeatmapTranspose(model, firstRow, opts);
	const lay = resolveMarginsAndTypography(model, cellW, cellH, opts, false);
	const {
		marginLeftDim,
		marginLeftSub,
		marginTop,
		marginBottom,
		marginRight,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		xYAxisTitle,
		strokeAxis,
		strokeCell
	} = lay;

	const rowBlockGap = Math.max(6, Math.round(Math.min(cellH * 0.16, rubricGap * 0.95)));
	const maxBinsPerFeature = model.rows.map((row) =>
		Math.max(...row.cells.map((c) => c.bins.length))
	);

	const yBandTop: number[] = [];
	let yCursor = marginTop;
	for (let di = 0; di < model.rows.length; di++) {
		yBandTop[di] = yCursor;
		yCursor += maxBinsPerFeature[di]! * cellH;
		if (di < model.rows.length - 1) yCursor += rowBlockGap;
	}

	const plotX0 = marginLeftDim + marginLeftSub;
	const dimLabelX = marginLeftDim - 6;
	const subAxisLabelX = plotX0 - marginLeftSub / 2;
	let xCursor = plotX0;
	const rubricGroups: SvgRubricXGroup[] = [];

	for (const c of firstRow.cells) {
		const gw = (sl === 'both' ? 2 : 1) * cellW;
		const scores =
			sl === 'both'
				? [
						{ cx: xCursor + 0.5 * cellW, label: 'Human' },
						{ cx: xCursor + 1.5 * cellW, label: 'VLM' }
					]
				: [{ cx: xCursor + 0.5 * cellW, label: sl === 'human' ? 'Human' : 'VLM' }];
		rubricGroups.push({
			rubric: c.rubric,
			x0: xCursor,
			width: gw,
			rubricIndex: c.rubricIndex,
			scores
		});
		xCursor += gw + rubricGap;
	}

	const plotX1 = xCursor - rubricGap;
	const width = Math.max(plotX1 + marginRight, 420);
	const plotY0 = marginTop;
	const plotY1 = yCursor;
	const footerGapBelowAxis = Math.round(18 + fontSizeFooter * 0.32);
	const yFooterCaption = plotY1 + footerGapBelowAxis + fontSizeFooter * 0.78;
	const height = Math.max(plotY1 + marginBottom, Math.ceil(yFooterCaption + fontSizeFooter * 0.5 + 12));

	const axisMajor = isDark ? '#cbd5e1' : '#334155';
	const axisMinor = isDark ? '#64748b' : '#64748b';
	const labelMain = isDark ? '#f8fafc' : '#020617';
	const labelMuted = isDark ? '#94a3b8' : '#475569';
	const plotBackground = isDark ? '#0b1220' : '#f8fafc';
	const strokeGrid = isDark ? 'rgba(248,250,252,0.12)' : 'rgba(15,23,42,0.14)';

	const cells: SvgHeatmapCell[] = [];

	const innerFooter =
		sl === 'both'
			? 'Score (rows) · Human / VLM (columns)'
			: sl === 'human'
				? 'Score (rows) · Human'
				: 'Score (rows) · VLM-Judge';

	for (let di = 0; di < model.rows.length; di++) {
		const r = model.rows[di];
		const y0 = yBandTop[di]!;

		for (let ci = 0; ci < r.cells.length; ci++) {
			const cell = r.cells[ci];
			const g = rubricGroups[ci];
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[di % rubricColors.length]
					: rubricColors[cell.rubricIndex % rubricColors.length];

			const nBins = cell.bins.length;
			for (let bi = 0; bi < nBins; bi++) {
				const b = cell.bins[bi];
				const y = innerTransposeScoreRowY(y0, bi, nBins, cellH);
				const xHuman = g.x0;
				const xVlm = g.x0 + cellW;

				const pushCell = (
					x: number,
					pct: number | null,
					countLine: string,
					baseHex: string
				) => {
					const fill = rowPctFill(baseHex, pct, isDark);
					cells.push({
						x,
						y,
						w: cellW,
						h: cellH,
						fill,
						stroke: strokeGrid,
						textMain: pct == null ? '—' : `${pct.toFixed(0)}%`,
						textSub: countLine
					});
				};

				const hHex = humanVlmCellColors ? HEATMAP_HUMAN_BASE_HEX : baseHue;
				const vHex = humanVlmCellColors ? HEATMAP_VLM_BASE_HEX : baseHue;
				if (sl === 'both') {
					pushCell(xHuman, b.humanPct, String(b.manualCount), hHex);
					pushCell(xVlm, b.vlmPct, String(b.vlmCount), vHex);
				} else if (sl === 'human') {
					pushCell(xHuman, b.humanPct, String(b.manualCount), hHex);
				} else {
					pushCell(xHuman, b.vlmPct, String(b.vlmCount), vHex);
				}
			}
		}
	}

	const dimBlocks: SvgDimYBlock[] = model.rows.map((r, di) => {
		const maxBins = maxBinsPerFeature[di]!;
		const y0 = yBandTop[di]!;
		const refCell = r.cells.reduce(
			(best, c) => (c.bins.length > best.bins.length ? c : best),
			r.cells[0]!
		);
		const refBins = refCell.bins;
		const scoreRowTicks: { y: number; label: string }[] = [];
		for (let bi = 0; bi < maxBins; bi++) {
			const label = refBins[bi] != null ? String(refBins[bi]!.score) : String(bi);
			scoreRowTicks.push({
				y: innerTransposeScoreRowY(y0, bi, maxBins, cellH) + cellH / 2,
				label
			});
		}
		return {
			dimensionValue: r.dimensionValue,
			displayDim: truncateDim(r.dimensionValue, Math.max(24, Math.floor(marginLeftDim / 5.2))),
			yCenter: y0 + (maxBins * cellH) / 2,
			yHuman: y0 + cellH / 2,
			yVlm: y0 + Math.max(0, maxBins - 1) * cellH + cellH / 2,
			rowH: cellH,
			scoreRowTicks
		};
	});

	return {
		width,
		height,
		plotX0,
		plotY0,
		plotX1,
		plotY1,
		transposed: false,
		yAxisLabel: dimensionTitle,
		footerCaption: innerFooter,
		heatmapInnerTranspose: true,
		dimLabelX,
		subAxisLabelX,
		dimensionTitle,
		cells,
		rubricGroups,
		dimBlocks,
		axisMajor,
		axisMinor,
		labelMain,
		labelMuted,
		plotBackground,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		yFooterCaption,
		xYAxisTitle,
		strokeAxis,
		strokeCell,
		evaluatorSlice: sl,
		stackedHumanVlm: false,
		xStackedBandAxisLabelX: undefined,
		stackedBandAxisLabels: undefined
	};
}

function buildTransposedFacetInnerTransposeSpec(
	model: RubricScoreFacetModel,
	rubricColors: string[],
	isDark: boolean,
	dimensionTitle: string,
	opts: BuildFacetChartOpts,
	heatmapColorBy: 'rubric' | 'feature',
	humanVlmCellColors: boolean
): FacetChartSpec {
	const sl = evaluatorSliceOf(opts);
	const { cellW, cellH, rubricGap } = resolveCellSizesTransposedInner(model, opts);
	const lay = resolveMarginsAndTypography(model, cellW, cellH, opts, true);
	const {
		marginLeftDim,
		marginLeftSub,
		marginTop,
		marginBottom,
		marginRight,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		xYAxisTitle,
		strokeAxis,
		strokeCell
	} = lay;

	const nRubrics = model.rubrics.length;
	const nFeatures = model.rows.length;
	const rowBlockGap = Math.max(6, Math.round(Math.min(cellH * 0.16, rubricGap * 0.95)));

	const maxBinsPerRubric = model.rubrics.map((_, ri) =>
		Math.max(...model.rows.map((row) => row.cells[ri].bins.length))
	);

	const yBandTop: number[] = [];
	let yCursor = marginTop;
	for (let ri = 0; ri < nRubrics; ri++) {
		yBandTop[ri] = yCursor;
		yCursor += maxBinsPerRubric[ri]! * cellH;
		if (ri < nRubrics - 1) yCursor += rowBlockGap;
	}

	const plotX0 = marginLeftDim + marginLeftSub;
	const dimLabelX = marginLeftDim - 6;
	const subAxisLabelX = plotX0 - marginLeftSub / 2;
	let xCursor = plotX0;
	const rubricGroups: SvgRubricXGroup[] = [];

	for (let j = 0; j < nFeatures; j++) {
		const gw = (sl === 'both' ? 2 : 1) * cellW;
		const scores =
			sl === 'both'
				? [
						{ cx: xCursor + 0.5 * cellW, label: 'Human' },
						{ cx: xCursor + 1.5 * cellW, label: 'VLM' }
					]
				: [{ cx: xCursor + 0.5 * cellW, label: sl === 'human' ? 'Human' : 'VLM' }];
		rubricGroups.push({
			rubric: model.rows[j].dimensionValue,
			x0: xCursor,
			width: gw,
			rubricIndex: j,
			scores
		});
		xCursor += gw + rubricGap;
	}

	const plotX1 = xCursor - rubricGap;
	const width = Math.max(plotX1 + marginRight, 420);
	const plotY0 = marginTop;
	const plotY1 = yCursor;
	const footerGapBelowAxis = Math.round(18 + fontSizeFooter * 0.32);
	const yFooterCaption = plotY1 + footerGapBelowAxis + fontSizeFooter * 0.78;
	const height = Math.max(plotY1 + marginBottom, Math.ceil(yFooterCaption + fontSizeFooter * 0.5 + 12));

	const axisMajor = isDark ? '#cbd5e1' : '#334155';
	const axisMinor = isDark ? '#64748b' : '#64748b';
	const labelMain = isDark ? '#f8fafc' : '#020617';
	const labelMuted = isDark ? '#94a3b8' : '#475569';
	const plotBackground = isDark ? '#0b1220' : '#f8fafc';
	const strokeGrid = isDark ? 'rgba(248,250,252,0.12)' : 'rgba(15,23,42,0.14)';

	const cells: SvgHeatmapCell[] = [];

	const innerTransFooter =
		sl === 'both'
			? `Score (rows) · Human / VLM · ${dimensionTitle}`
			: sl === 'human'
				? `Score (rows) · Human · ${dimensionTitle}`
				: `Score (rows) · VLM-Judge · ${dimensionTitle}`;

	for (let ri = 0; ri < nRubrics; ri++) {
		const y0 = yBandTop[ri]!;
		for (let j = 0; j < nFeatures; j++) {
			const cell = model.rows[j].cells[ri];
			const g = rubricGroups[j]!;
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[j % rubricColors.length]
					: rubricColors[ri % rubricColors.length];
			const baseHexHuman = humanVlmCellColors ? HEATMAP_HUMAN_BASE_HEX : baseHue;
			const baseHexVlm = humanVlmCellColors ? HEATMAP_VLM_BASE_HEX : baseHue;

			const nBins = cell.bins.length;
			for (let bi = 0; bi < nBins; bi++) {
				const b = cell.bins[bi];
				const y = innerTransposeScoreRowY(y0, bi, nBins, cellH);
				const xHuman = g.x0;
				const xVlm = g.x0 + cellW;

				const pushCell = (
					x: number,
					pct: number | null,
					countLine: string,
					baseHex: string
				) => {
					const fill = rowPctFill(baseHex, pct, isDark);
					cells.push({
						x,
						y,
						w: cellW,
						h: cellH,
						fill,
						stroke: strokeGrid,
						textMain: pct == null ? '—' : `${pct.toFixed(0)}%`,
						textSub: countLine
					});
				};

				if (sl === 'both') {
					pushCell(xHuman, b.humanPct, String(b.manualCount), baseHexHuman);
					pushCell(xVlm, b.vlmPct, String(b.vlmCount), baseHexVlm);
				} else if (sl === 'human') {
					pushCell(xHuman, b.humanPct, String(b.manualCount), baseHexHuman);
				} else {
					pushCell(xHuman, b.vlmPct, String(b.vlmCount), baseHexVlm);
				}
			}
		}
	}

	const dimBlocks: SvgDimYBlock[] = model.rubrics.map((name, ri) => {
		const maxBins = maxBinsPerRubric[ri]!;
		const y0 = yBandTop[ri]!;
		const refRow = model.rows.reduce(
			(best, row) =>
				row.cells[ri].bins.length > best.cells[ri].bins.length ? row : best,
			model.rows[0]!
		);
		const refBins = refRow.cells[ri].bins;
		const scoreRowTicks: { y: number; label: string }[] = [];
		for (let bi = 0; bi < maxBins; bi++) {
			const label = refBins[bi] != null ? String(refBins[bi]!.score) : String(bi);
			scoreRowTicks.push({
				y: innerTransposeScoreRowY(y0, bi, maxBins, cellH) + cellH / 2,
				label
			});
		}
		return {
			dimensionValue: name,
			displayDim: truncateDim(name, Math.max(24, Math.floor(marginLeftDim / 5.2))),
			yCenter: y0 + (maxBins * cellH) / 2,
			yHuman: y0 + cellH / 2,
			yVlm: y0 + Math.max(0, maxBins - 1) * cellH + cellH / 2,
			rowH: cellH,
			scoreRowTicks
		};
	});

	return {
		width,
		height,
		plotX0,
		plotY0,
		plotX1,
		plotY1,
		transposed: true,
		yAxisLabel: 'Rubric',
		footerCaption: innerTransFooter,
		heatmapInnerTranspose: true,
		dimLabelX,
		subAxisLabelX,
		dimensionTitle,
		cells,
		rubricGroups,
		dimBlocks,
		axisMajor,
		axisMinor,
		labelMain,
		labelMuted,
		plotBackground,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		yFooterCaption,
		xYAxisTitle,
		strokeAxis,
		strokeCell,
		evaluatorSlice: sl,
		stackedHumanVlm: false,
		xStackedBandAxisLabelX: undefined,
		stackedBandAxisLabels: undefined
	};
}

function buildTransposedFacetSpec(
	model: RubricScoreFacetModel,
	rubricColors: string[],
	isDark: boolean,
	dimensionTitle: string,
	opts: BuildFacetChartOpts,
	heatmapColorBy: 'rubric' | 'feature',
	humanVlmCellColors: boolean
): FacetChartSpec {
	const sl = evaluatorSliceOf(opts);
	if (opts.heatmapInnerTranspose) {
		return buildTransposedFacetInnerTransposeSpec(
			model,
			rubricColors,
			isDark,
			dimensionTitle,
			opts,
			heatmapColorBy,
			humanVlmCellColors
		);
	}

	const { cellW, cellH, rubricGap } = resolveCellSizesTransposed(model, opts);
	const lay = resolveMarginsAndTypography(model, cellW, cellH, opts, true);
	const {
		marginLeftDim,
		marginLeftSub,
		marginTop,
		marginBottom,
		marginRight,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		xYAxisTitle,
		strokeAxis,
		strokeCell
	} = lay;

	const nRubrics = model.rubrics.length;
	const rowBlockGap = Math.max(6, Math.round(Math.min(cellH * 0.16, rubricGap * 0.95)));

	const yByRubricIdx = new Map<number, { yH: number; yV: number }>();
	let yCursor = marginTop;
	for (let ri = 0; ri < nRubrics; ri++) {
		const yH = yCursor;
		if (sl === 'both') {
			yCursor += cellH;
			const yV = yCursor;
			yCursor += cellH;
			yByRubricIdx.set(ri, { yH, yV });
		} else {
			yByRubricIdx.set(ri, { yH, yV: yH });
			yCursor += cellH;
		}
		if (ri < nRubrics - 1) yCursor += rowBlockGap;
	}

	const plotX0 = marginLeftDim + marginLeftSub;
	const dimLabelX = marginLeftDim - 6;
	const subAxisLabelX = plotX0 - marginLeftSub / 2;
	let xCursor = plotX0;
	const rubricGroups: SvgRubricXGroup[] = [];

	for (let j = 0; j < model.rows.length; j++) {
		const row = model.rows[j];
		let maxBins = 0;
		let refRi = 0;
		for (let ri = 0; ri < nRubrics; ri++) {
			const nb = row.cells[ri].bins.length;
			if (nb > maxBins) {
				maxBins = nb;
				refRi = ri;
			}
		}
		const refCell = row.cells[refRi];
		const gw = maxBins * cellW;
		const scores = refCell.bins.map((b, i) => ({
			cx: xCursor + (i + 0.5) * cellW,
			label: String(b.score)
		}));
		rubricGroups.push({
			rubric: row.dimensionValue,
			x0: xCursor,
			width: gw,
			rubricIndex: j,
			scores
		});
		xCursor += gw + rubricGap;
	}

	const plotX1 = xCursor - rubricGap;
	const width = Math.max(plotX1 + marginRight, 420);
	const plotY0 = marginTop;
	const plotY1 = yCursor;
	const footerGapBelowAxis = Math.round(18 + fontSizeFooter * 0.32);
	const yFooterCaption = plotY1 + footerGapBelowAxis + fontSizeFooter * 0.78;
	const height = Math.max(plotY1 + marginBottom, Math.ceil(yFooterCaption + fontSizeFooter * 0.5 + 12));

	const axisMajor = isDark ? '#cbd5e1' : '#334155';
	const axisMinor = isDark ? '#64748b' : '#64748b';
	const labelMain = isDark ? '#f8fafc' : '#020617';
	const labelMuted = isDark ? '#94a3b8' : '#475569';
	const plotBackground = isDark ? '#0b1220' : '#f8fafc';
	const strokeGrid = isDark ? 'rgba(248,250,252,0.12)' : 'rgba(15,23,42,0.14)';

	const cells: SvgHeatmapCell[] = [];

	const transFooter =
		sl === 'both'
			? `${dimensionTitle} → score`
			: sl === 'human'
				? `${dimensionTitle} → score · Human`
				: `${dimensionTitle} → score · VLM-Judge`;

	for (let ri = 0; ri < nRubrics; ri++) {
		const pos = yByRubricIdx.get(ri)!;
		const yH = pos.yH;
		const yV = pos.yV;
		for (let j = 0; j < model.rows.length; j++) {
			const cell = model.rows[j].cells[ri];
			const g = rubricGroups[j];
			for (let bi = 0; bi < cell.bins.length; bi++) {
				const b = cell.bins[bi];
				const x = g.x0 + bi * cellW;

				const baseHue =
					heatmapColorBy === 'feature'
						? rubricColors[j % rubricColors.length]
						: rubricColors[ri % rubricColors.length];
				const baseHexHuman = humanVlmCellColors ? HEATMAP_HUMAN_BASE_HEX : baseHue;
				const baseHexVlm = humanVlmCellColors ? HEATMAP_VLM_BASE_HEX : baseHue;

				const pushCell = (
					y: number,
					pct: number | null,
					countLine: string,
					baseHex: string
				) => {
					const fill = rowPctFill(baseHex, pct, isDark);
					cells.push({
						x,
						y,
						w: cellW,
						h: cellH,
						fill,
						stroke: strokeGrid,
						textMain: pct == null ? '—' : `${pct.toFixed(0)}%`,
						textSub: countLine
					});
				};

				if (sl === 'both') {
					pushCell(yH, b.humanPct, String(b.manualCount), baseHexHuman);
					pushCell(yV, b.vlmPct, String(b.vlmCount), baseHexVlm);
				} else if (sl === 'human') {
					pushCell(yH, b.humanPct, String(b.manualCount), baseHexHuman);
				} else {
					pushCell(yH, b.vlmPct, String(b.vlmCount), baseHexVlm);
				}
			}
		}
	}

	const dimBlocks: SvgDimYBlock[] = model.rubrics.map((name, ri) => {
		const pos = yByRubricIdx.get(ri)!;
		const yH = pos.yH;
		const yV = pos.yV;
		return {
			dimensionValue: name,
			displayDim: truncateDim(name, Math.max(24, Math.floor(marginLeftDim / 5.2))),
			yCenter:
				sl === 'both' ? (yH + yV + cellH) / 2 : yH + cellH / 2,
			yHuman: yH + cellH / 2,
			yVlm: sl === 'both' ? yV + cellH / 2 : yH + cellH / 2,
			rowH: cellH
		};
	});

	return {
		width,
		height,
		plotX0,
		plotY0,
		plotX1,
		plotY1,
		transposed: true,
		yAxisLabel: 'Rubric',
		footerCaption: transFooter,
		heatmapInnerTranspose: false,
		dimLabelX,
		subAxisLabelX,
		dimensionTitle,
		cells,
		rubricGroups,
		dimBlocks,
		axisMajor,
		axisMinor,
		labelMain,
		labelMuted,
		plotBackground,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		yFooterCaption,
		xYAxisTitle,
		strokeAxis,
		strokeCell,
		evaluatorSlice: sl,
		stackedHumanVlm: false,
		xStackedBandAxisLabelX: undefined,
		stackedBandAxisLabels: undefined
	};
}

/** Stacked layout: tuck feature labels toward the heatmap (tighter gutter than default marginLeftSub). */
function stackedPlotLayout(
	marginLeftDim: number,
	marginLeftSub: number,
	xYAxisTitle: number,
	maxInnerLabelDisplayChars: number
): {
	plotX0: number;
	dimLabelX: number;
	subAxisLabelX: number;
	xStackedBandAxisLabelX: number;
} {
	const stackedSub = Math.max(22, Math.round(marginLeftSub * 0.44));
	const plotX0 = marginLeftDim + stackedSub;
	const subAxisLabelX = plotX0 - stackedSub / 2;
	/** Right-align feature names toward the heatmap; stay left of inner score ticks when present. */
	const dimLabelX = Math.min(
		Math.max(marginLeftDim - 6, plotX0 - 10),
		subAxisLabelX - 6
	);
	/** ~px per character; same order of magnitude as marginLeftDim heuristic in resolveMargins. */
	const INNER_Y_LABEL_CHAR_PX = 5.85;
	const estFeatureLeft = dimLabelX - Math.round(maxInnerLabelDisplayChars * INNER_Y_LABEL_CHAR_PX);
	const centeredBetweenOuterAndFeature = Math.round((xYAxisTitle + estFeatureLeft) / 2);
	const withClearance = Math.min(centeredBetweenOuterAndFeature, estFeatureLeft - 10);
	const xStackedBandAxisLabelX = Math.max(xYAxisTitle + 4, withClearance);
	return { plotX0, dimLabelX, subAxisLabelX, xStackedBandAxisLabelX };
}

function buildStackedDefaultFacetSpec(
	model: RubricScoreFacetModel,
	rubricColors: string[],
	isDark: boolean,
	dimensionTitle: string,
	opts: BuildFacetChartOpts,
	heatmapColorBy: 'rubric' | 'feature',
	humanVlmCellColors: boolean
): FacetChartSpec {
	const n = model.rows.length;
	const firstRow = model.rows[0]!;
	const tg = opts.rubricGap ?? FACET_DEFAULT.rubricGap;
	const targetPlotH = opts.targetPlotHeight ?? FACET_DEFAULT.targetPlotH;
	const halfH = (targetPlotH - tg) / 2;
	const { cellW, cellH, rubricGap } = resolveCellSizes(firstRow, n, {
		...opts,
		evaluatorSlice: 'human',
		targetPlotHeight: halfH
	});
	const lay = resolveMarginsAndTypography(model, cellW, cellH, opts, false);
	const {
		marginLeftDim: mld,
		marginLeftSub,
		marginTop,
		marginBottom,
		marginRight,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		xYAxisTitle,
		strokeAxis,
		strokeCell
	} = lay;
	const { plotX0, dimLabelX, subAxisLabelX, xStackedBandAxisLabelX } = stackedPlotLayout(
		mld,
		marginLeftSub,
		xYAxisTitle,
		maxStackedInnerYLabelDisplayChars(model, mld, false)
	);

	let xCursor = plotX0;
	const rubricGroups: SvgRubricXGroup[] = [];
	for (const c of firstRow.cells) {
		const nBins = c.bins.length;
		const gw = nBins * cellW;
		const scores = c.bins.map((b, i) => ({
			cx: xCursor + (i + 0.5) * cellW,
			label: String(b.score)
		}));
		rubricGroups.push({
			rubric: c.rubric,
			x0: xCursor,
			width: gw,
			rubricIndex: c.rubricIndex,
			scores
		});
		xCursor += gw + rubricGap;
	}
	const plotX1 = xCursor - rubricGap;
	const width = Math.max(plotX1 + marginRight, 420);

	let yCursor = marginTop;
	const yHuman: number[] = [];
	for (let di = 0; di < n; di++) {
		yHuman.push(yCursor);
		yCursor += cellH;
	}
	yCursor += rubricGap;
	const yVlm: number[] = [];
	for (let di = 0; di < n; di++) {
		yVlm.push(yCursor);
		yCursor += cellH;
	}
	const plotY0 = marginTop;
	const plotY1 = yCursor;
	const yMidHuman = (yHuman[0]! + yHuman[n - 1]! + cellH) / 2;
	const yMidVlm = (yVlm[0]! + yVlm[n - 1]! + cellH) / 2;
	const footerGapBelowAxis = Math.round(18 + fontSizeFooter * 0.32);
	const yFooterCaption = plotY1 + footerGapBelowAxis + fontSizeFooter * 0.78;
	const height = Math.max(plotY1 + marginBottom, Math.ceil(yFooterCaption + fontSizeFooter * 0.5 + 12));

	const axisMajor = isDark ? '#cbd5e1' : '#334155';
	const axisMinor = isDark ? '#64748b' : '#64748b';
	const labelMain = isDark ? '#f8fafc' : '#020617';
	const labelMuted = isDark ? '#94a3b8' : '#475569';
	const plotBackground = isDark ? '#0b1220' : '#f8fafc';
	const strokeGrid = isDark ? 'rgba(248,250,252,0.12)' : 'rgba(15,23,42,0.14)';

	const cells: SvgHeatmapCell[] = [];
	const pushCell = (
		x: number,
		y: number,
		pct: number | null,
		countLine: string,
		baseHex: string
	) => {
		const fill = rowPctFill(baseHex, pct, isDark);
		cells.push({
			x,
			y,
			w: cellW,
			h: cellH,
			fill,
			stroke: strokeGrid,
			textMain: pct == null ? '—' : `${pct.toFixed(0)}%`,
			textSub: countLine
		});
	};

	for (let di = 0; di < n; di++) {
		const r = model.rows[di];
		const yH = yHuman[di]!;
		for (let ci = 0; ci < r.cells.length; ci++) {
			const cell = r.cells[ci];
			const g = rubricGroups[ci];
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[di % rubricColors.length]
					: rubricColors[cell.rubricIndex % rubricColors.length];
			const hHex = humanVlmCellColors ? HEATMAP_HUMAN_BASE_HEX : baseHue;
			for (let bi = 0; bi < cell.bins.length; bi++) {
				const b = cell.bins[bi];
				pushCell(g.x0 + bi * cellW, yH, b.humanPct, String(b.manualCount), hHex);
			}
		}
	}
	for (let di = 0; di < n; di++) {
		const r = model.rows[di];
		const yV = yVlm[di]!;
		for (let ci = 0; ci < r.cells.length; ci++) {
			const cell = r.cells[ci];
			const g = rubricGroups[ci];
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[di % rubricColors.length]
					: rubricColors[cell.rubricIndex % rubricColors.length];
			const vHex = humanVlmCellColors ? HEATMAP_VLM_BASE_HEX : baseHue;
			for (let bi = 0; bi < cell.bins.length; bi++) {
				const b = cell.bins[bi];
				pushCell(g.x0 + bi * cellW, yV, b.vlmPct, String(b.vlmCount), vHex);
			}
		}
	}

	const dimBlocks: SvgDimYBlock[] = [];
	const trunc = (s: string) => truncateDim(s, Math.max(24, Math.floor(mld / 5.2)));
	for (let di = 0; di < n; di++) {
		const r = model.rows[di];
		dimBlocks.push({
			dimensionValue: `${r.dimensionValue}\0human`,
			displayDim: trunc(r.dimensionValue),
			yCenter: yHuman[di]! + cellH / 2,
			yHuman: yHuman[di]! + cellH / 2,
			yVlm: yHuman[di]! + cellH / 2,
			rowH: cellH,
			featurePaletteIndex: di
		});
	}
	for (let di = 0; di < n; di++) {
		const r = model.rows[di];
		dimBlocks.push({
			dimensionValue: `${r.dimensionValue}\0vlm`,
			displayDim: trunc(r.dimensionValue),
			yCenter: yVlm[di]! + cellH / 2,
			yHuman: yVlm[di]! + cellH / 2,
			yVlm: yVlm[di]! + cellH / 2,
			rowH: cellH,
			featurePaletteIndex: di
		});
	}

	return {
		width,
		height,
		plotX0,
		plotY0,
		plotX1,
		plotY1,
		transposed: false,
		yAxisLabel: dimensionTitle,
		footerCaption: 'Rubric → score · Human (top) / VLM-Judge (bottom)',
		heatmapInnerTranspose: false,
		dimLabelX,
		subAxisLabelX,
		dimensionTitle,
		cells,
		rubricGroups,
		dimBlocks,
		axisMajor,
		axisMinor,
		labelMain,
		labelMuted,
		plotBackground,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		yFooterCaption,
		xYAxisTitle,
		strokeAxis,
		strokeCell,
		evaluatorSlice: 'both',
		stackedHumanVlm: true,
		xStackedBandAxisLabelX,
		stackedBandAxisLabels: [
			{ y: yMidHuman, text: 'Human', isHuman: true },
			{ y: yMidVlm, text: 'VLM-Judge', isHuman: false }
		]
	};
}

function buildStackedInnerTransposeFacetSpec(
	model: RubricScoreFacetModel,
	rubricColors: string[],
	isDark: boolean,
	dimensionTitle: string,
	opts: BuildFacetChartOpts,
	heatmapColorBy: 'rubric' | 'feature',
	humanVlmCellColors: boolean
): FacetChartSpec {
	const firstRow = model.rows[0]!;
	const nRubrics = firstRow.cells.length;
	const nFeatures = model.rows.length;
	const nGaps = Math.max(0, nRubrics - 1);
	const tg = opts.rubricGap ?? FACET_DEFAULT.rubricGap;
	const targetPlotW = opts.targetPlotWidth ?? FACET_DEFAULT.targetPlotW;
	const targetPlotH = opts.targetPlotHeight ?? FACET_DEFAULT.targetPlotH;
	const minW = opts.minCellW ?? FACET_DEFAULT.minCell;
	const maxW = opts.maxCellW ?? FACET_DEFAULT.maxCell;
	const minH = opts.minCellH ?? FACET_DEFAULT.minCell;
	const maxH = opts.maxCellH ?? FACET_DEFAULT.maxCell;
	const minSide = Math.max(minW, minH);
	const maxSide = Math.min(maxW, maxH);

	let rubricGap = opts.rubricGap ?? FACET_DEFAULT.rubricGap;
	const sumBinsHuman = model.rows.reduce(
		(acc, row) => acc + Math.max(...row.cells.map((c) => c.bins.length)),
		0
	);
	const S2 = sumBinsHuman * 2;
	let cellHFloat = (targetPlotH - tg) / Math.max(1, S2);
	let cellWFromW: number;
	{
		let w = (targetPlotW - nGaps * rubricGap) / Math.max(1, nRubrics);
		rubricGap = opts.rubricGap ?? Math.max(5, Math.min(28, Math.round(Math.max(w, minW) * 0.14)));
		w = (targetPlotW - nGaps * rubricGap) / Math.max(1, nRubrics);
		cellWFromW = Math.round(Math.max(minW, Math.min(maxW, w)));
	}
	const cellHFromH = Math.round(Math.max(minH, Math.min(maxH, cellHFloat)));
	const side = Math.min(cellWFromW, cellHFromH);
	const cellW = Math.round(Math.max(minSide, Math.min(maxSide, side)));
	const cellH = cellW;

	const lay = resolveMarginsAndTypography(model, cellW, cellH, opts, false);
	const {
		marginLeftDim: mld,
		marginLeftSub,
		marginTop,
		marginBottom,
		marginRight,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		xYAxisTitle,
		strokeAxis,
		strokeCell
	} = lay;
	const { plotX0, dimLabelX, subAxisLabelX, xStackedBandAxisLabelX } = stackedPlotLayout(
		mld,
		marginLeftSub,
		xYAxisTitle,
		maxStackedInnerYLabelDisplayChars(model, mld, false)
	);

	const maxBinsPerFeature = model.rows.map((row) =>
		Math.max(...row.cells.map((c) => c.bins.length))
	);

	let yCursor = marginTop;
	const yHumanTop: number[] = [];
	for (let di = 0; di < nFeatures; di++) {
		yHumanTop[di] = yCursor;
		yCursor += maxBinsPerFeature[di]! * cellH;
	}
	yCursor += rubricGap;
	const yVlmTop: number[] = [];
	for (let di = 0; di < nFeatures; di++) {
		yVlmTop[di] = yCursor;
		yCursor += maxBinsPerFeature[di]! * cellH;
	}
	const lastFi = nFeatures - 1;
	const yMidHuman =
		(yHumanTop[0]! + yHumanTop[lastFi]! + maxBinsPerFeature[lastFi]! * cellH) / 2;
	const yMidVlm =
		(yVlmTop[0]! + yVlmTop[lastFi]! + maxBinsPerFeature[lastFi]! * cellH) / 2;

	let xCursor = plotX0;
	const rubricGroups: SvgRubricXGroup[] = [];
	for (const c of firstRow.cells) {
		const gw = cellW;
		const scores = [{ cx: xCursor + 0.5 * cellW, label: 'Human' }];
		rubricGroups.push({
			rubric: c.rubric,
			x0: xCursor,
			width: gw,
			rubricIndex: c.rubricIndex,
			scores
		});
		xCursor += gw + rubricGap;
	}
	const plotX1 = xCursor - rubricGap;
	const width = Math.max(plotX1 + marginRight, 420);
	const plotY0 = marginTop;
	const plotY1 = yCursor;
	const footerGapBelowAxis = Math.round(18 + fontSizeFooter * 0.32);
	const yFooterCaption = plotY1 + footerGapBelowAxis + fontSizeFooter * 0.78;
	const height = Math.max(plotY1 + marginBottom, Math.ceil(yFooterCaption + fontSizeFooter * 0.5 + 12));

	const axisMajor = isDark ? '#cbd5e1' : '#334155';
	const axisMinor = isDark ? '#64748b' : '#64748b';
	const labelMain = isDark ? '#f8fafc' : '#020617';
	const labelMuted = isDark ? '#94a3b8' : '#475569';
	const plotBackground = isDark ? '#0b1220' : '#f8fafc';
	const strokeGrid = isDark ? 'rgba(248,250,252,0.12)' : 'rgba(15,23,42,0.14)';

	const cells: SvgHeatmapCell[] = [];
	const pushCell = (
		x: number,
		y: number,
		pct: number | null,
		countLine: string,
		baseHex: string
	) => {
		const fill = rowPctFill(baseHex, pct, isDark);
		cells.push({
			x,
			y,
			w: cellW,
			h: cellH,
			fill,
			stroke: strokeGrid,
			textMain: pct == null ? '—' : `${pct.toFixed(0)}%`,
			textSub: countLine
		});
	};

	for (let di = 0; di < nFeatures; di++) {
		const r = model.rows[di];
		const y0 = yHumanTop[di]!;
		for (let ci = 0; ci < r.cells.length; ci++) {
			const cell = r.cells[ci];
			const g = rubricGroups[ci];
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[di % rubricColors.length]
					: rubricColors[cell.rubricIndex % rubricColors.length];
			const hHex = humanVlmCellColors ? HEATMAP_HUMAN_BASE_HEX : baseHue;
			const nBins = cell.bins.length;
			for (let bi = 0; bi < nBins; bi++) {
				const b = cell.bins[bi];
				const y = innerTransposeScoreRowY(y0, bi, nBins, cellH);
				pushCell(g.x0, y, b.humanPct, String(b.manualCount), hHex);
			}
		}
	}
	for (let di = 0; di < nFeatures; di++) {
		const r = model.rows[di];
		const y0 = yVlmTop[di]!;
		for (let ci = 0; ci < r.cells.length; ci++) {
			const cell = r.cells[ci];
			const g = rubricGroups[ci];
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[di % rubricColors.length]
					: rubricColors[cell.rubricIndex % rubricColors.length];
			const vHex = humanVlmCellColors ? HEATMAP_VLM_BASE_HEX : baseHue;
			const nBins = cell.bins.length;
			for (let bi = 0; bi < nBins; bi++) {
				const b = cell.bins[bi];
				const y = innerTransposeScoreRowY(y0, bi, nBins, cellH);
				pushCell(g.x0, y, b.vlmPct, String(b.vlmCount), vHex);
			}
		}
	}

	const trunc = (s: string) => truncateDim(s, Math.max(24, Math.floor(mld / 5.2)));
	const dimBlocks: SvgDimYBlock[] = [];
	for (let di = 0; di < nFeatures; di++) {
		const r = model.rows[di];
		const maxBins = maxBinsPerFeature[di]!;
		const y0 = yHumanTop[di]!;
		const refCell = r.cells.reduce(
			(best, c) => (c.bins.length > best.bins.length ? c : best),
			r.cells[0]!
		);
		const refBins = refCell.bins;
		const scoreRowTicks: { y: number; label: string }[] = [];
		for (let bi = 0; bi < maxBins; bi++) {
			const label = refBins[bi] != null ? String(refBins[bi]!.score) : String(bi);
			scoreRowTicks.push({
				y: innerTransposeScoreRowY(y0, bi, maxBins, cellH) + cellH / 2,
				label
			});
		}
		dimBlocks.push({
			dimensionValue: `${r.dimensionValue}\0human`,
			displayDim: trunc(r.dimensionValue),
			yCenter: y0 + (maxBins * cellH) / 2,
			yHuman: y0 + cellH / 2,
			yVlm: y0 + Math.max(0, maxBins - 1) * cellH + cellH / 2,
			rowH: cellH,
			scoreRowTicks,
			featurePaletteIndex: di,
			stackedShowLeftScoreTicks: true
		});
	}
	for (let di = 0; di < nFeatures; di++) {
		const r = model.rows[di];
		const maxBins = maxBinsPerFeature[di]!;
		const y0 = yVlmTop[di]!;
		dimBlocks.push({
			dimensionValue: `${r.dimensionValue}\0vlm`,
			displayDim: trunc(r.dimensionValue),
			yCenter: y0 + (maxBins * cellH) / 2,
			yHuman: y0 + cellH / 2,
			yVlm: y0 + Math.max(0, maxBins - 1) * cellH + cellH / 2,
			rowH: cellH,
			featurePaletteIndex: di,
			stackedShowLeftScoreTicks: false
		});
	}

	return {
		width,
		height,
		plotX0,
		plotY0,
		plotX1,
		plotY1,
		transposed: false,
		yAxisLabel: dimensionTitle,
		footerCaption: 'Score (rows) · Human (top) / VLM-Judge (bottom)',
		heatmapInnerTranspose: true,
		dimLabelX,
		subAxisLabelX,
		dimensionTitle,
		cells,
		rubricGroups,
		dimBlocks,
		axisMajor,
		axisMinor,
		labelMain,
		labelMuted,
		plotBackground,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		yFooterCaption,
		xYAxisTitle,
		strokeAxis,
		strokeCell,
		evaluatorSlice: 'both',
		stackedHumanVlm: true,
		xStackedBandAxisLabelX,
		stackedBandAxisLabels: [
			{ y: yMidHuman, text: 'Human', isHuman: true },
			{ y: yMidVlm, text: 'VLM-Judge', isHuman: false }
		]
	};
}

function buildStackedTransposedFacetSpec(
	model: RubricScoreFacetModel,
	rubricColors: string[],
	isDark: boolean,
	dimensionTitle: string,
	opts: BuildFacetChartOpts,
	heatmapColorBy: 'rubric' | 'feature',
	humanVlmCellColors: boolean
): FacetChartSpec {
	const nRubrics = model.rubrics.length;
	const tg = opts.rubricGap ?? FACET_DEFAULT.rubricGap;
	const halfH = ((opts.targetPlotHeight ?? FACET_DEFAULT.targetPlotH) - tg) / 2;
	const { cellW, cellH, rubricGap } = resolveCellSizesTransposed(model, {
		...opts,
		evaluatorSlice: 'human',
		targetPlotHeight: halfH
	});
	const lay = resolveMarginsAndTypography(model, cellW, cellH, opts, true);
	const {
		marginLeftDim: mld,
		marginLeftSub,
		marginTop,
		marginBottom,
		marginRight,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		xYAxisTitle,
		strokeAxis,
		strokeCell
	} = lay;
	const { plotX0, dimLabelX, subAxisLabelX, xStackedBandAxisLabelX } = stackedPlotLayout(
		mld,
		marginLeftSub,
		xYAxisTitle,
		maxStackedInnerYLabelDisplayChars(model, mld, true)
	);

	const yHuman: number[] = [];
	let yCursor = marginTop;
	for (let ri = 0; ri < nRubrics; ri++) {
		yHuman.push(yCursor);
		yCursor += cellH;
	}
	yCursor += rubricGap;
	const yVlm: number[] = [];
	for (let ri = 0; ri < nRubrics; ri++) {
		yVlm.push(yCursor);
		yCursor += cellH;
	}
	const lastRi = nRubrics - 1;
	const yMidHuman = (yHuman[0]! + yHuman[lastRi]! + cellH) / 2;
	const yMidVlm = (yVlm[0]! + yVlm[lastRi]! + cellH) / 2;

	let xCursor = plotX0;
	const rubricGroups: SvgRubricXGroup[] = [];
	for (let j = 0; j < model.rows.length; j++) {
		const row = model.rows[j];
		let maxBins = 0;
		let refRi = 0;
		for (let ri = 0; ri < nRubrics; ri++) {
			const nb = row.cells[ri].bins.length;
			if (nb > maxBins) {
				maxBins = nb;
				refRi = ri;
			}
		}
		const refCell = row.cells[refRi];
		const gw = maxBins * cellW;
		const scores = refCell.bins.map((b, i) => ({
			cx: xCursor + (i + 0.5) * cellW,
			label: String(b.score)
		}));
		rubricGroups.push({
			rubric: row.dimensionValue,
			x0: xCursor,
			width: gw,
			rubricIndex: j,
			scores
		});
		xCursor += gw + rubricGap;
	}
	const plotX1 = xCursor - rubricGap;
	const width = Math.max(plotX1 + marginRight, 420);
	const plotY0 = marginTop;
	const plotY1 = yCursor;
	const footerGapBelowAxis = Math.round(18 + fontSizeFooter * 0.32);
	const yFooterCaption = plotY1 + footerGapBelowAxis + fontSizeFooter * 0.78;
	const height = Math.max(plotY1 + marginBottom, Math.ceil(yFooterCaption + fontSizeFooter * 0.5 + 12));

	const axisMajor = isDark ? '#cbd5e1' : '#334155';
	const axisMinor = isDark ? '#64748b' : '#64748b';
	const labelMain = isDark ? '#f8fafc' : '#020617';
	const labelMuted = isDark ? '#94a3b8' : '#475569';
	const plotBackground = isDark ? '#0b1220' : '#f8fafc';
	const strokeGrid = isDark ? 'rgba(248,250,252,0.12)' : 'rgba(15,23,42,0.14)';

	const cells: SvgHeatmapCell[] = [];
	const pushCell = (
		x: number,
		y: number,
		pct: number | null,
		countLine: string,
		baseHex: string
	) => {
		const fill = rowPctFill(baseHex, pct, isDark);
		cells.push({
			x,
			y,
			w: cellW,
			h: cellH,
			fill,
			stroke: strokeGrid,
			textMain: pct == null ? '—' : `${pct.toFixed(0)}%`,
			textSub: countLine
		});
	};

	for (let ri = 0; ri < nRubrics; ri++) {
		const yH = yHuman[ri]!;
		for (let j = 0; j < model.rows.length; j++) {
			const cell = model.rows[j].cells[ri];
			const g = rubricGroups[j];
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[j % rubricColors.length]
					: rubricColors[ri % rubricColors.length];
			const hHex = humanVlmCellColors ? HEATMAP_HUMAN_BASE_HEX : baseHue;
			for (let bi = 0; bi < cell.bins.length; bi++) {
				const b = cell.bins[bi];
				pushCell(g.x0 + bi * cellW, yH, b.humanPct, String(b.manualCount), hHex);
			}
		}
	}
	for (let ri = 0; ri < nRubrics; ri++) {
		const yV = yVlm[ri]!;
		for (let j = 0; j < model.rows.length; j++) {
			const cell = model.rows[j].cells[ri];
			const g = rubricGroups[j];
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[j % rubricColors.length]
					: rubricColors[ri % rubricColors.length];
			const vHex = humanVlmCellColors ? HEATMAP_VLM_BASE_HEX : baseHue;
			for (let bi = 0; bi < cell.bins.length; bi++) {
				const b = cell.bins[bi];
				pushCell(g.x0 + bi * cellW, yV, b.vlmPct, String(b.vlmCount), vHex);
			}
		}
	}

	const trunc = (name: string) => truncateDim(name, Math.max(24, Math.floor(mld / 5.2)));
	const dimBlocks: SvgDimYBlock[] = [];
	for (let ri = 0; ri < nRubrics; ri++) {
		const name = model.rubrics[ri]!;
		dimBlocks.push({
			dimensionValue: `${name}\0human`,
			displayDim: trunc(name),
			yCenter: yHuman[ri]! + cellH / 2,
			yHuman: yHuman[ri]! + cellH / 2,
			yVlm: yHuman[ri]! + cellH / 2,
			rowH: cellH,
			featurePaletteIndex: ri
		});
	}
	for (let ri = 0; ri < nRubrics; ri++) {
		const name = model.rubrics[ri]!;
		dimBlocks.push({
			dimensionValue: `${name}\0vlm`,
			displayDim: trunc(name),
			yCenter: yVlm[ri]! + cellH / 2,
			yHuman: yVlm[ri]! + cellH / 2,
			yVlm: yVlm[ri]! + cellH / 2,
			rowH: cellH,
			featurePaletteIndex: ri
		});
	}

	return {
		width,
		height,
		plotX0,
		plotY0,
		plotX1,
		plotY1,
		transposed: true,
		yAxisLabel: 'Rubric',
		footerCaption: `${dimensionTitle} → score · Human (top) / VLM-Judge (bottom)`,
		heatmapInnerTranspose: false,
		dimLabelX,
		subAxisLabelX,
		dimensionTitle,
		cells,
		rubricGroups,
		dimBlocks,
		axisMajor,
		axisMinor,
		labelMain,
		labelMuted,
		plotBackground,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		yFooterCaption,
		xYAxisTitle,
		strokeAxis,
		strokeCell,
		evaluatorSlice: 'both',
		stackedHumanVlm: true,
		xStackedBandAxisLabelX,
		stackedBandAxisLabels: [
			{ y: yMidHuman, text: 'Human', isHuman: true },
			{ y: yMidVlm, text: 'VLM-Judge', isHuman: false }
		]
	};
}

function buildStackedTransposedInnerFacetSpec(
	model: RubricScoreFacetModel,
	rubricColors: string[],
	isDark: boolean,
	dimensionTitle: string,
	opts: BuildFacetChartOpts,
	heatmapColorBy: 'rubric' | 'feature',
	humanVlmCellColors: boolean
): FacetChartSpec {
	const nRubrics = model.rubrics.length;
	const nFeatures = model.rows.length;
	const nGapsX = Math.max(0, nFeatures - 1);
	const tg = opts.rubricGap ?? FACET_DEFAULT.rubricGap;
	const targetPlotW = opts.targetPlotWidth ?? FACET_DEFAULT.targetPlotW;
	const targetPlotH = opts.targetPlotHeight ?? FACET_DEFAULT.targetPlotH;
	const minW = opts.minCellW ?? FACET_DEFAULT.minCell;
	const maxW = opts.maxCellW ?? FACET_DEFAULT.maxCell;
	const minH = opts.minCellH ?? FACET_DEFAULT.minCell;
	const maxH = opts.maxCellH ?? FACET_DEFAULT.maxCell;
	const minSide = Math.max(minW, minH);
	const maxSide = Math.min(maxW, maxH);

	let rubricGap = opts.rubricGap ?? FACET_DEFAULT.rubricGap;
	let sumMaxBins = 0;
	for (let ri = 0; ri < nRubrics; ri++) {
		sumMaxBins += Math.max(...model.rows.map((row) => row.cells[ri].bins.length));
	}
	const S2 = sumMaxBins * 2;
	let cellHFloat = (targetPlotH - tg) / Math.max(1, S2);
	let cellWFromW: number;
	{
		let w = (targetPlotW - nGapsX * rubricGap) / Math.max(1, nFeatures);
		rubricGap = opts.rubricGap ?? Math.max(5, Math.min(28, Math.round(Math.max(w, minW) * 0.14)));
		w = (targetPlotW - nGapsX * rubricGap) / Math.max(1, nFeatures);
		cellWFromW = Math.round(Math.max(minW, Math.min(maxW, w)));
	}
	const cellHFromH = Math.round(Math.max(minH, Math.min(maxH, cellHFloat)));
	const side = Math.min(cellWFromW, cellHFromH);
	const cellW = Math.round(Math.max(minSide, Math.min(maxSide, side)));
	const cellH = cellW;

	const lay = resolveMarginsAndTypography(model, cellW, cellH, opts, true);
	const {
		marginLeftDim: mld,
		marginLeftSub,
		marginTop,
		marginBottom,
		marginRight,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		xYAxisTitle,
		strokeAxis,
		strokeCell
	} = lay;
	const { plotX0, dimLabelX, subAxisLabelX, xStackedBandAxisLabelX } = stackedPlotLayout(
		mld,
		marginLeftSub,
		xYAxisTitle,
		maxStackedInnerYLabelDisplayChars(model, mld, true)
	);

	const maxBinsPerRubric = model.rubrics.map((_, ri) =>
		Math.max(...model.rows.map((row) => row.cells[ri].bins.length))
	);

	let yCursor = marginTop;
	const yHumanTop: number[] = [];
	for (let ri = 0; ri < nRubrics; ri++) {
		yHumanTop[ri] = yCursor;
		yCursor += maxBinsPerRubric[ri]! * cellH;
	}
	yCursor += rubricGap;
	const yVlmTop: number[] = [];
	for (let ri = 0; ri < nRubrics; ri++) {
		yVlmTop[ri] = yCursor;
		yCursor += maxBinsPerRubric[ri]! * cellH;
	}
	const lastRiT = nRubrics - 1;
	const yMidHuman =
		(yHumanTop[0]! + yHumanTop[lastRiT]! + maxBinsPerRubric[lastRiT]! * cellH) / 2;
	const yMidVlm =
		(yVlmTop[0]! + yVlmTop[lastRiT]! + maxBinsPerRubric[lastRiT]! * cellH) / 2;

	let xCursor = plotX0;
	const rubricGroups: SvgRubricXGroup[] = [];
	for (let j = 0; j < nFeatures; j++) {
		const gw = cellW;
		const scores = [{ cx: xCursor + 0.5 * cellW, label: 'Human' }];
		rubricGroups.push({
			rubric: model.rows[j].dimensionValue,
			x0: xCursor,
			width: gw,
			rubricIndex: j,
			scores
		});
		xCursor += gw + rubricGap;
	}
	const plotX1 = xCursor - rubricGap;
	const width = Math.max(plotX1 + marginRight, 420);
	const plotY0 = marginTop;
	const plotY1 = yCursor;
	const footerGapBelowAxis = Math.round(18 + fontSizeFooter * 0.32);
	const yFooterCaption = plotY1 + footerGapBelowAxis + fontSizeFooter * 0.78;
	const height = Math.max(plotY1 + marginBottom, Math.ceil(yFooterCaption + fontSizeFooter * 0.5 + 12));

	const axisMajor = isDark ? '#cbd5e1' : '#334155';
	const axisMinor = isDark ? '#64748b' : '#64748b';
	const labelMain = isDark ? '#f8fafc' : '#020617';
	const labelMuted = isDark ? '#94a3b8' : '#475569';
	const plotBackground = isDark ? '#0b1220' : '#f8fafc';
	const strokeGrid = isDark ? 'rgba(248,250,252,0.12)' : 'rgba(15,23,42,0.14)';

	const cells: SvgHeatmapCell[] = [];
	const pushCell = (
		x: number,
		y: number,
		pct: number | null,
		countLine: string,
		baseHex: string
	) => {
		const fill = rowPctFill(baseHex, pct, isDark);
		cells.push({
			x,
			y,
			w: cellW,
			h: cellH,
			fill,
			stroke: strokeGrid,
			textMain: pct == null ? '—' : `${pct.toFixed(0)}%`,
			textSub: countLine
		});
	};

	for (let ri = 0; ri < nRubrics; ri++) {
		const y0 = yHumanTop[ri]!;
		for (let j = 0; j < nFeatures; j++) {
			const cell = model.rows[j].cells[ri];
			const g = rubricGroups[j]!;
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[j % rubricColors.length]
					: rubricColors[ri % rubricColors.length];
			const hHex = humanVlmCellColors ? HEATMAP_HUMAN_BASE_HEX : baseHue;
			const nBins = cell.bins.length;
			for (let bi = 0; bi < nBins; bi++) {
				const b = cell.bins[bi];
				const y = innerTransposeScoreRowY(y0, bi, nBins, cellH);
				pushCell(g.x0, y, b.humanPct, String(b.manualCount), hHex);
			}
		}
	}
	for (let ri = 0; ri < nRubrics; ri++) {
		const y0 = yVlmTop[ri]!;
		for (let j = 0; j < nFeatures; j++) {
			const cell = model.rows[j].cells[ri];
			const g = rubricGroups[j]!;
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[j % rubricColors.length]
					: rubricColors[ri % rubricColors.length];
			const vHex = humanVlmCellColors ? HEATMAP_VLM_BASE_HEX : baseHue;
			const nBins = cell.bins.length;
			for (let bi = 0; bi < nBins; bi++) {
				const b = cell.bins[bi];
				const y = innerTransposeScoreRowY(y0, bi, nBins, cellH);
				pushCell(g.x0, y, b.vlmPct, String(b.vlmCount), vHex);
			}
		}
	}

	const trunc = (name: string) => truncateDim(name, Math.max(24, Math.floor(mld / 5.2)));
	const dimBlocks: SvgDimYBlock[] = [];
	for (let ri = 0; ri < nRubrics; ri++) {
		const name = model.rubrics[ri]!;
		const maxBins = maxBinsPerRubric[ri]!;
		const y0 = yHumanTop[ri]!;
		const refRow = model.rows.reduce(
			(best, row) =>
				row.cells[ri].bins.length > best.cells[ri].bins.length ? row : best,
			model.rows[0]!
		);
		const refBins = refRow.cells[ri].bins;
		const scoreRowTicks: { y: number; label: string }[] = [];
		for (let bi = 0; bi < maxBins; bi++) {
			const label = refBins[bi] != null ? String(refBins[bi]!.score) : String(bi);
			scoreRowTicks.push({
				y: innerTransposeScoreRowY(y0, bi, maxBins, cellH) + cellH / 2,
				label
			});
		}
		dimBlocks.push({
			dimensionValue: `${name}\0human`,
			displayDim: trunc(name),
			yCenter: y0 + (maxBins * cellH) / 2,
			yHuman: y0 + cellH / 2,
			yVlm: y0 + Math.max(0, maxBins - 1) * cellH + cellH / 2,
			rowH: cellH,
			scoreRowTicks,
			featurePaletteIndex: ri,
			stackedShowLeftScoreTicks: true
		});
	}
	for (let ri = 0; ri < nRubrics; ri++) {
		const name = model.rubrics[ri]!;
		const maxBins = maxBinsPerRubric[ri]!;
		const y0 = yVlmTop[ri]!;
		dimBlocks.push({
			dimensionValue: `${name}\0vlm`,
			displayDim: trunc(name),
			yCenter: y0 + (maxBins * cellH) / 2,
			yHuman: y0 + cellH / 2,
			yVlm: y0 + Math.max(0, maxBins - 1) * cellH + cellH / 2,
			rowH: cellH,
			featurePaletteIndex: ri,
			stackedShowLeftScoreTicks: false
		});
	}

	return {
		width,
		height,
		plotX0,
		plotY0,
		plotX1,
		plotY1,
		transposed: true,
		yAxisLabel: 'Rubric',
		footerCaption: `Score (rows) · Human (top) / VLM-Judge (bottom) · ${dimensionTitle}`,
		heatmapInnerTranspose: true,
		dimLabelX,
		subAxisLabelX,
		dimensionTitle,
		cells,
		rubricGroups,
		dimBlocks,
		axisMajor,
		axisMinor,
		labelMain,
		labelMuted,
		plotBackground,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		yFooterCaption,
		xYAxisTitle,
		strokeAxis,
		strokeCell,
		evaluatorSlice: 'both',
		stackedHumanVlm: true,
		xStackedBandAxisLabelX,
		stackedBandAxisLabels: [
			{ y: yMidHuman, text: 'Human', isHuman: true },
			{ y: yMidVlm, text: 'VLM-Judge', isHuman: false }
		]
	};
}

export function buildFacetChartSpec(
	model: RubricScoreFacetModel,
	rubricColors: string[],
	isDark: boolean,
	dimensionTitle: string,
	opts: BuildFacetChartOpts = {}
): FacetChartSpec {
	const heatmapColorBy = opts.heatmapColorBy ?? 'rubric';
	const transpose = opts.transpose ?? false;
	const humanVlmCellColors = opts.humanVlmCellColors ?? false;
	const heatmapInnerTranspose = opts.heatmapInnerTranspose ?? false;
	const sl = evaluatorSliceOf(opts);
	const firstRow = model.rows[0];
	if (!firstRow) {
		return emptyFacetSpec(dimensionTitle, isDark);
	}

	if (opts.stackHumanVlmBands) {
		if (transpose) {
			if (heatmapInnerTranspose) {
				return buildStackedTransposedInnerFacetSpec(
					model,
					rubricColors,
					isDark,
					dimensionTitle,
					opts,
					heatmapColorBy,
					humanVlmCellColors
				);
			}
			return buildStackedTransposedFacetSpec(
				model,
				rubricColors,
				isDark,
				dimensionTitle,
				opts,
				heatmapColorBy,
				humanVlmCellColors
			);
		}
		if (heatmapInnerTranspose) {
			return buildStackedInnerTransposeFacetSpec(
				model,
				rubricColors,
				isDark,
				dimensionTitle,
				opts,
				heatmapColorBy,
				humanVlmCellColors
			);
		}
		return buildStackedDefaultFacetSpec(
			model,
			rubricColors,
			isDark,
			dimensionTitle,
			opts,
			heatmapColorBy,
			humanVlmCellColors
		);
	}

	if (transpose) {
		return buildTransposedFacetSpec(
			model,
			rubricColors,
			isDark,
			dimensionTitle,
			opts,
			heatmapColorBy,
			humanVlmCellColors
		);
	}

	if (heatmapInnerTranspose) {
		return buildInnerHeatmapTransposeFacetSpec(
			model,
			rubricColors,
			isDark,
			dimensionTitle,
			opts,
			heatmapColorBy,
			humanVlmCellColors
		);
	}

	const { cellW, cellH, rubricGap } = resolveCellSizes(firstRow, model.rows.length, opts);
	const lay = resolveMarginsAndTypography(model, cellW, cellH, opts, false);
	const {
		marginLeftDim,
		marginLeftSub,
		marginTop,
		marginBottom,
		marginRight,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		xYAxisTitle,
		strokeAxis,
		strokeCell
	} = lay;

	const rowBlockGap = Math.max(6, Math.round(Math.min(cellH * 0.16, rubricGap * 0.95)));

	const yByRowId = new Map<string, number>();
	let yCursor = marginTop;
	for (let di = 0; di < model.rows.length; di++) {
		const r = model.rows[di];
		if (sl === 'both') {
			const idH = `h:${r.dimensionValue}`;
			const idV = `v:${r.dimensionValue}`;
			yByRowId.set(idH, yCursor);
			yCursor += cellH;
			yByRowId.set(idV, yCursor);
			yCursor += cellH;
		} else {
			yByRowId.set(`row:${r.dimensionValue}`, yCursor);
			yCursor += cellH;
		}
		if (di < model.rows.length - 1) yCursor += rowBlockGap;
	}
	const rowY = (id: string) => yByRowId.get(id) ?? marginTop;

	const plotX0 = marginLeftDim + marginLeftSub;
	const dimLabelX = marginLeftDim - 6;
	const subAxisLabelX = plotX0 - marginLeftSub / 2;
	let xCursor = plotX0;
	const rubricGroups: SvgRubricXGroup[] = [];

	for (const c of firstRow.cells) {
		const nBins = c.bins.length;
		const gw = nBins * cellW;
		const scores = c.bins.map((b, i) => ({
			cx: xCursor + (i + 0.5) * cellW,
			label: String(b.score)
		}));
		rubricGroups.push({
			rubric: c.rubric,
			x0: xCursor,
			width: gw,
			rubricIndex: c.rubricIndex,
			scores
		});
		xCursor += gw + rubricGap;
	}

	const plotX1 = xCursor - rubricGap;
	const width = Math.max(plotX1 + marginRight, 420);
	const plotY0 = marginTop;
	const plotY1 = yCursor;
	const footerGapBelowAxis = Math.round(18 + fontSizeFooter * 0.32);
	const yFooterCaption = plotY1 + footerGapBelowAxis + fontSizeFooter * 0.78;
	const height = Math.max(plotY1 + marginBottom, Math.ceil(yFooterCaption + fontSizeFooter * 0.5 + 12));

	const axisMajor = isDark ? '#cbd5e1' : '#334155';
	const axisMinor = isDark ? '#64748b' : '#64748b';
	const labelMain = isDark ? '#f8fafc' : '#020617';
	const labelMuted = isDark ? '#94a3b8' : '#475569';
	const plotBackground = isDark ? '#0b1220' : '#f8fafc';

	const strokeGrid = isDark ? 'rgba(248,250,252,0.12)' : 'rgba(15,23,42,0.14)';

	const cells: SvgHeatmapCell[] = [];

	const defaultFooter =
		sl === 'both'
			? 'Rubric → score'
			: sl === 'human'
				? 'Rubric → score · Human'
				: 'Rubric → score · VLM-Judge';

	for (let di = 0; di < model.rows.length; di++) {
		const r = model.rows[di];
		const idH = `h:${r.dimensionValue}`;
		const idV = `v:${r.dimensionValue}`;
		const idRow = `row:${r.dimensionValue}`;
		const yH = sl === 'both' ? rowY(idH) : rowY(idRow);
		const yV = sl === 'both' ? rowY(idV) : rowY(idRow);

		for (let ci = 0; ci < r.cells.length; ci++) {
			const cell = r.cells[ci];
			const g = rubricGroups[ci];
			const baseHue =
				heatmapColorBy === 'feature'
					? rubricColors[di % rubricColors.length]
					: rubricColors[cell.rubricIndex % rubricColors.length];

			for (let bi = 0; bi < cell.bins.length; bi++) {
				const b = cell.bins[bi];
				const x = g.x0 + bi * cellW;

				const pushCell = (
					y: number,
					pct: number | null,
					countLine: string,
					baseHex: string
				) => {
					const fill = rowPctFill(baseHex, pct, isDark);
					cells.push({
						x,
						y,
						w: cellW,
						h: cellH,
						fill,
						stroke: strokeGrid,
						textMain: pct == null ? '—' : `${pct.toFixed(0)}%`,
						textSub: countLine
					});
				};

				const hHex = humanVlmCellColors ? HEATMAP_HUMAN_BASE_HEX : baseHue;
				const vHex = humanVlmCellColors ? HEATMAP_VLM_BASE_HEX : baseHue;
				if (sl === 'both') {
					pushCell(yH, b.humanPct, String(b.manualCount), hHex);
					pushCell(yV, b.vlmPct, String(b.vlmCount), vHex);
				} else if (sl === 'human') {
					pushCell(yH, b.humanPct, String(b.manualCount), hHex);
				} else {
					pushCell(yH, b.vlmPct, String(b.vlmCount), vHex);
				}
			}
		}
	}

	const dimBlocks: SvgDimYBlock[] = model.rows.map((r) => {
		const idH = `h:${r.dimensionValue}`;
		const idV = `v:${r.dimensionValue}`;
		const idRow = `row:${r.dimensionValue}`;
		const yH = sl === 'both' ? rowY(idH) : rowY(idRow);
		const yV = sl === 'both' ? rowY(idV) : rowY(idRow);
		return {
			dimensionValue: r.dimensionValue,
			displayDim: truncateDim(r.dimensionValue, Math.max(24, Math.floor(marginLeftDim / 5.2))),
			yCenter: sl === 'both' ? (yH + yV + cellH) / 2 : yH + cellH / 2,
			yHuman: yH + cellH / 2,
			yVlm: sl === 'both' ? yV + cellH / 2 : yH + cellH / 2,
			rowH: cellH
		};
	});

	return {
		width,
		height,
		plotX0,
		plotY0,
		plotX1,
		plotY1,
		transposed: false,
		yAxisLabel: dimensionTitle,
		footerCaption: defaultFooter,
		heatmapInnerTranspose: false,
		dimLabelX,
		subAxisLabelX,
		dimensionTitle,
		cells,
		rubricGroups,
		dimBlocks,
		axisMajor,
		axisMinor,
		labelMain,
		labelMuted,
		plotBackground,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		yFooterCaption,
		xYAxisTitle,
		strokeAxis,
		strokeCell,
		evaluatorSlice: sl,
		stackedHumanVlm: false,
		xStackedBandAxisLabelX: undefined,
		stackedBandAxisLabels: undefined
	};
}

function emptyFacetStackedBarSpec(dimensionTitle: string, isDark: boolean): FacetStackedBarSpec {
	return {
		width: 520,
		height: 260,
		plotX0: 0,
		plotX1: 0,
		humanBandY0: 0,
		humanBandY1: 0,
		vlmBandY0: 0,
		vlmBandY1: 0,
		yAxisLabel: 'Score share (%)',
		footerCaption: 'Rubric panels · stacked bars',
		dimLabelX: 0,
		subAxisLabelX: 0,
		dimensionTitle,
		rubricGroups: [],
		dimBlocks: [],
		barCells: [],
		legendScores: [],
		legendScoreFills: [],
		axisMajor: isDark ? '#e2e8f0' : '#0f172a',
		axisMinor: isDark ? '#94a3b8' : '#64748b',
		labelMain: isDark ? '#f1f5f9' : '#020617',
		labelMuted: isDark ? '#94a3b8' : '#475569',
		plotBackground: isDark ? '#0b1220' : '#f8fafc',
		fontSizeYAxisTitle: 13,
		fontSizeDimValue: 12,
		fontSizeHumanVlm: 10,
		fontSizeRubric: 14,
		fontSizeScoreTick: 12,
		fontSizeCellMain: 12,
		fontSizeCellSub: 10,
		fontSizeFooter: 13,
		yRubricTitle: 22,
		yScoreTick: 42,
		yFooterCaption: 236,
		xScoreShareTitle: 12,
		yScoreShareTitle: 120,
		xEvaluatorBandTitle: 32,
		humanBandTitle: 'Human (manual)',
		vlmBandTitle: 'VLM-Judge',
		strokeAxis: 1.5,
		strokeCell: 1.05,
		transposed: false,
		bottomFeatureLabels: []
	};
}

/**
 * Faceted 100% stacked bars: **one row of rubric panels**, **Human band above VLM band**. Within each
 * panel and band, **one bar per feature** (`dimensionTitle` value).
 */
export function buildFacetStackedBarSpec(
	model: RubricScoreFacetModel,
	rubricColors: string[],
	isDark: boolean,
	dimensionTitle: string,
	opts: BuildFacetChartOpts = {}
): FacetStackedBarSpec {
	if (model.rows.length === 0 || model.rubrics.length === 0) {
		return emptyFacetStackedBarSpec(dimensionTitle, isDark);
	}

	const bandGap = STACKED_HUMAN_VLM_BAND_GAP;
	const { cellH, slotW, panelInnerW, panelGap, featureGap } = resolveCellSizesStackedBarRubricPanels(
		model,
		{ ...opts, maxCellH: opts.maxCellH ?? 220 },
		2
	);
	const barW = Math.max(4, Math.round(slotW * STACKED_BAR_WIDTH_IN_SLOT));

	const fontSizeFooterEst = Math.max(12, Math.min(19, Math.round(11 + cellH * 0.065)));
	const fontSizeDimValueEst = Math.max(11, Math.min(18, Math.round(10 + cellH * 0.095)));
	const lay = resolveMarginsAndTypography(model, slotW, cellH, {
		...opts,
		marginLeftDim: 80,
		marginLeftSub: 8,
		marginBottom: Math.max(
			104,
			Math.round(56 + fontSizeFooterEst + fontSizeDimValueEst * 3.85)
		)
	}, false);

	const {
		marginLeftDim,
		marginLeftSub,
		marginBottom,
		marginRight,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		strokeAxis,
		strokeCell
	} = lay;

	const marginTop = Math.round(yRubricTitle + fontSizeRubric * 0.62 + 7);

	const humanBandY0 = marginTop;
	const humanBandY1 = humanBandY0 + cellH;
	const vlmBandY0 = humanBandY1 + bandGap;
	const vlmBandY1 = vlmBandY0 + cellH;

	const plotX0 = marginLeftDim + marginLeftSub;
	const dimLabelX = marginLeftDim - 6;
	const subAxisLabelX = plotX0 - marginLeftSub / 2;
	const xScoreShareTitle = 12;
	const xEvaluatorBandTitle = Math.max(28, Math.round(plotX0 - 26));
	const yScoreShareTitle = (humanBandY0 + vlmBandY1) / 2;

	const nRubrics = model.rubrics.length;
	const nFeatures = model.rows.length;
	const contentW = nFeatures * slotW + (nFeatures - 1) * featureGap;

	const rubricGroups: SvgRubricXGroup[] = [];
	const barCells: SvgStackedBarCell[] = [];

	let xPanel = plotX0;
	const axisMajor = isDark ? '#cbd5e1' : '#334155';
	const axisMinor = isDark ? '#64748b' : '#64748b';
	const labelMain = isDark ? '#f8fafc' : '#020617';
	const labelMuted = isDark ? '#94a3b8' : '#475569';
	const plotBackground = isDark ? '#0b1220' : '#f8fafc';
	const strokeGrid = isDark ? 'rgba(248,250,252,0.12)' : 'rgba(15,23,42,0.14)';

	const colorBy = opts.heatmapColorBy ?? 'rubric';
	const nPal = Math.max(1, rubricColors.length);

	function pushBarsForBand(barY: number, human: boolean) {
		for (let ri = 0; ri < nRubrics; ri++) {
			const g = rubricGroups[ri]!;
			const xPad = Math.max(0, (panelInnerW - contentW) / 2);
			for (let fi = 0; fi < nFeatures; fi++) {
				const row = model.rows[fi]!;
				const cell = row.cells[ri]!;
				const slotX = g.x0 + xPad + fi * (slotW + featureGap);
				const barX = slotX + (slotW - barW) / 2;
				const baseHex =
					colorBy === 'feature'
						? rubricColors[fi % nPal]!
						: rubricColors[ri % nPal]!;
				const segs = human
					? buildStackedBarSegmentsForBins(
							cell.bins,
							barX,
							barY,
							barW,
							cellH,
							baseHex,
							isDark,
							(b) => b.humanPct,
							(b) => b.manualCount
						)
					: buildStackedBarSegmentsForBins(
							cell.bins,
							barX,
							barY,
							barW,
							cellH,
							baseHex,
							isDark,
							(b) => b.vlmPct,
							(b) => b.vlmCount
						);
				barCells.push({
					barX,
					barY,
					barW,
					barH: cellH,
					segments: segs,
					stroke: strokeGrid
				});
			}
		}
	}

	let maxBins = 0;
	for (const row of model.rows) {
		for (const c of row.cells) {
			maxBins = Math.max(maxBins, c.bins.length);
		}
	}
	const maxScTitle = Math.max(0, maxBins - 1);
	/** Match the stacked segment for rubric score 3 (clamp if scale is shorter). */
	const RUBRIC_HEADER_SCORE = 3;
	const titleScoreIndex = Math.min(RUBRIC_HEADER_SCORE, maxScTitle);

	for (let ri = 0; ri < nRubrics; ri++) {
		const titleFill = stackedScoreRampFill(
			rubricColors[ri % nPal]!,
			titleScoreIndex,
			maxScTitle,
			isDark
		).fill;
		rubricGroups.push({
			rubric: model.rubrics[ri]!,
			x0: xPanel,
			width: panelInnerW,
			rubricIndex: ri,
			scores: [],
			titleFill
		});
		xPanel += panelInnerW + panelGap;
	}

	pushBarsForBand(humanBandY0, true);
	pushBarsForBand(vlmBandY0, false);

	const lastG = rubricGroups[nRubrics - 1]!;
	const plotX1 = lastG.x0 + lastG.width;
	const width = Math.max(plotX1 + marginRight, 420);

	const featureLabelY = vlmBandY1 + 12;
	const bottomFeatureLabels: Array<{ x: number; y: number; text: string }> = [];
	for (let ri = 0; ri < nRubrics; ri++) {
		const g = rubricGroups[ri]!;
		const xPad = Math.max(0, (panelInnerW - contentW) / 2);
		for (let fi = 0; fi < nFeatures; fi++) {
			const row = model.rows[fi]!;
			const cx = g.x0 + xPad + fi * (slotW + featureGap) + slotW / 2;
			bottomFeatureLabels.push({
				x: cx,
				y: featureLabelY,
				text: truncateDim(row.dimensionValue, Math.max(10, Math.floor(slotW / 5.2)))
			});
		}
	}

	const labelBandDepth = Math.round(38 + fontSizeDimValue * 3.35);
	const footerGapBelowLabels = Math.round(10 + fontSizeFooter * 0.35);
	const yFooterCaption = featureLabelY + labelBandDepth + footerGapBelowLabels + fontSizeFooter * 0.72;
	const height = Math.max(
		vlmBandY1 + marginBottom,
		Math.ceil(yFooterCaption + fontSizeFooter * 0.62 + 14)
	);

	const legendScores = Array.from({ length: maxBins }, (_, i) => i);
	const legendHueHex = rubricColors[0] ?? '#64748b';
	const maxLegendSc = Math.max(0, legendScores.length - 1);
	const legendScoreFills = legendScores.map((sc) =>
		stackedScoreRampFill(legendHueHex, sc, maxLegendSc, isDark).fill
	);

	const humanBandTitle = opts.stackedHumanBandTitle ?? 'Human (manual)';
	const vlmBandTitle = opts.stackedVlmBandTitle ?? 'VLM-Judge';
	const hueHint =
		colorBy === 'feature'
			? 'Hue = feature · lighter→darker = score ramp within hue'
			: 'Hue = rubric · lighter→darker = score ramp within hue';
	const defaultFooter = `100% score composition · ${hueHint} · Human (top) · VLM-Judge (bottom)`;

	const dimBlocks: SvgDimYBlock[] = [];

	return {
		width,
		height,
		plotX0,
		plotX1,
		humanBandY0,
		humanBandY1,
		vlmBandY0,
		vlmBandY1,
		yAxisLabel: 'Score share (%)',
		footerCaption: defaultFooter,
		dimLabelX,
		subAxisLabelX,
		dimensionTitle,
		rubricGroups,
		dimBlocks,
		barCells,
		legendScores,
		legendScoreFills,
		axisMajor,
		axisMinor,
		labelMain,
		labelMuted,
		plotBackground,
		fontSizeYAxisTitle,
		fontSizeDimValue,
		fontSizeHumanVlm,
		fontSizeRubric,
		fontSizeScoreTick,
		fontSizeCellMain,
		fontSizeCellSub,
		fontSizeFooter,
		yRubricTitle,
		yScoreTick,
		yFooterCaption,
		xScoreShareTitle,
		yScoreShareTitle,
		xEvaluatorBandTitle,
		humanBandTitle,
		vlmBandTitle,
		strokeAxis,
		strokeCell,
		transposed: false,
		bottomFeatureLabels
	};
}

