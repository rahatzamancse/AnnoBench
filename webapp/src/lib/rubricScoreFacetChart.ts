import type { RubricScoreFacetModel, RubricScoreFacetRow } from '$lib/rubricScoreFacetData';

/** Default chart scale: plot targets, cell bounds, and gap (fonts/margins derive from cell size). */
const FACET_DEFAULT = {
	targetPlotW: 1120,
	targetPlotH: 640,
	minCell: 36,
	maxCell: 102,
	rubricGap: 8
} as const;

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
}

export interface SvgDimYBlock {
	dimensionValue: string;
	displayDim: string;
	yCenter: number;
	yHuman: number;
	yVlm: number;
	rowH: number;
}

export interface FacetChartSpec {
	width: number;
	height: number;
	plotX0: number;
	plotY0: number;
	plotX1: number;
	plotY1: number;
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

function truncateDim(s: string, max = 28): string {
	if (s.length <= max) return s;
	return `${s.slice(0, max - 1)}…`;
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
}

function resolveCellSizes(
	firstRow: RubricScoreFacetRow,
	nDimRows: number,
	o: BuildFacetChartOpts
): { cellW: number; cellH: number; rubricGap: number } {
	const totalBins = firstRow.cells.reduce((s, c) => s + c.bins.length, 0);
	const nRubrics = firstRow.cells.length;
	const nGaps = Math.max(0, nRubrics - 1);
	const nDataRows = nDimRows * 2;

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

function resolveMarginsAndTypography(
	model: RubricScoreFacetModel,
	cellW: number,
	cellH: number,
	o: BuildFacetChartOpts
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
	const maxRawDimLen = Math.max(
		8,
		...model.rows.map((r) => Math.min(r.dimensionValue.length, 56))
	);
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
		strokeCell: 1.05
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
	const firstRow = model.rows[0];
	if (!firstRow) {
		return emptyFacetSpec(dimensionTitle, isDark);
	}

	const { cellW, cellH, rubricGap } = resolveCellSizes(firstRow, model.rows.length, opts);
	const lay = resolveMarginsAndTypography(model, cellW, cellH, opts);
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
		const idH = `h:${r.dimensionValue}`;
		const idV = `v:${r.dimensionValue}`;
		yByRowId.set(idH, yCursor);
		yCursor += cellH;
		yByRowId.set(idV, yCursor);
		yCursor += cellH;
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

	for (let di = 0; di < model.rows.length; di++) {
		const r = model.rows[di];
		const idH = `h:${r.dimensionValue}`;
		const idV = `v:${r.dimensionValue}`;
		const yH = rowY(idH);
		const yV = rowY(idV);

		for (let ci = 0; ci < r.cells.length; ci++) {
			const cell = r.cells[ci];
			const g = rubricGroups[ci];
			const baseHex =
				heatmapColorBy === 'feature'
					? rubricColors[di % rubricColors.length]
					: rubricColors[cell.rubricIndex % rubricColors.length];

			for (let bi = 0; bi < cell.bins.length; bi++) {
				const b = cell.bins[bi];
				const x = g.x0 + bi * cellW;

				const pushCell = (y: number, pct: number | null, countLine: string) => {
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

				pushCell(yH, b.humanPct, String(b.manualCount));
				pushCell(yV, b.vlmPct, String(b.vlmCount));
			}
		}
	}

	const dimBlocks: SvgDimYBlock[] = model.rows.map((r) => {
		const idH = `h:${r.dimensionValue}`;
		const idV = `v:${r.dimensionValue}`;
		const yH = rowY(idH);
		const yV = rowY(idV);
		return {
			dimensionValue: r.dimensionValue,
			displayDim: truncateDim(r.dimensionValue, Math.max(24, Math.floor(marginLeftDim / 5.2))),
			yCenter: (yH + yV + cellH) / 2,
			yHuman: yH + cellH / 2,
			yVlm: yV + cellH / 2,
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
		strokeCell
	};
}
