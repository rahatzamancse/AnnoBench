export type ChartTheme = {
	textPrimary: string;
	textSecondary: string;
	textMuted: string;
	gridLine: string;
	axisLine: string;
	tooltipBg: string;
	tooltipBorder: string;
	tooltipText: string;
	axisPointerShadow: string;
};

export type EmptyChartSpec = {
	kind: 'empty';
	message: string;
	theme: ChartTheme;
};

export type GroupedBarSeriesSpec = {
	name: string;
	color: string;
	values: number[];
	errorLow: number[];
	errorHigh: number[];
	counts: number[];
};

export type GroupedBarChartSpec = {
	kind: 'groupedBar';
	categories: string[];
	series: GroupedBarSeriesSpec[];
	xAxisName: string;
	yMax: number;
	yAxisLabel: string;
	theme: ChartTheme;
	/** When true, x tick labels use labelRotate (default 30). */
	rotateX: boolean;
	/** Degrees for x tick labels; defaults to 30 if rotateX else 0. */
	labelRotate?: number;
	/** When false, axis tooltip omits per-series sample counts. Default true. */
	tooltipShowN?: boolean;
};

export type KdePoint = { y: number; d: number };

export type ViolinCellSpec = {
	xi: number;
	si: number;
	kde: KdePoint[];
	med: number;
	avg: number;
	s: number;
	n: number;
};

export type ViolinChartSpec = {
	kind: 'violin';
	xCats: string[];
	/** parallel to si index */
	seriesLabels: string[];
	seriesColors: string[];
	cells: ViolinCellSpec[];
	xAxisName: string;
	yMax: number;
	yAxisLabel: string;
	theme: ChartTheme;
	rotateX: boolean;
	labelRotate?: number;
};

export type BoxCellSpec = {
	xi: number;
	si: number;
	n: number;
	avg: number;
	q1: number;
	q2: number;
	q3: number;
	wLo: number;
	wHi: number;
	outliers: number[];
};

export type BoxplotChartSpec = {
	kind: 'boxplot';
	xCats: string[];
	seriesLabels: string[];
	seriesColors: string[];
	cells: BoxCellSpec[];
	xAxisName: string;
	yMax: number;
	yAxisLabel: string;
	theme: ChartTheme;
	rotateX: boolean;
	labelRotate?: number;
};

export type ScatterPointSpec = {
	id: string;
	label: string;
	x: number;
	y: number;
	color: string;
	inputPricePer1M: number;
	outputPricePer1M: number;
	sampleCount: number;
};

export type ScatterChartSpec = {
	kind: 'scatter';
	points: ScatterPointSpec[];
	xAxisLabel: string;
	yAxisLabel: string;
	yMin: number;
	yMax: number;
	theme: ChartTheme;
};

export type ChartMargins = { top: number; right: number; bottom: number; left: number };

export type HeatmapChartSpec = {
	kind: 'heatmap';
	rowIds: string[];
	colIds: string[];
	/** truncated tick labels */
	rowLabels: string[];
	colLabels: string[];
	/** [row][col] number or null (diagonal / missing) */
	matrix: (number | null)[][];
	valueMax: number;
	colors: readonly string[];
	theme: ChartTheme;
	margins: ChartMargins;
	axisLabelFontSize: number;
	cellLabelFontSize: number;
	visualMapFontSize: number;
};

export type ChartSpec =
	| EmptyChartSpec
	| GroupedBarChartSpec
	| ViolinChartSpec
	| BoxplotChartSpec
	| ScatterChartSpec
	| HeatmapChartSpec;
