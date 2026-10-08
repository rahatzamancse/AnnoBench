<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import {
		Loader2,
		Check,
		BarChart3,
		Eye,
		ChevronDown,
		ChevronRight,
		Play,
		Download,
		Layers,
		Users
	} from '@lucide/svelte';
	import FilterSelection from '#lib/components/FilterSelection.svelte';
	import { taskKey, taskResultKeyFromResult } from '#lib/utils.js';
	import { goto } from '$app/navigation';
	import {
		analysisState,
		loadAnalysisResults,
		loadProviders,
		loadScoringRubrics,
		loadDatasets,
		loadTasksPreview,
		loadRunsList,
		runsState,
		setAnalysisTaskTransfer,
		themeState,
		type AnalysisResult,
		type PreviewTaskItem,
		scoringRubricsState
	} from '#lib/stores.svelte.js';
	import D3Chart from '#lib/components/D3Chart.svelte';
	import type {
		BoxCellSpec,
		BoxplotChartSpec,
		ChartSpec,
		ScatterChartSpec,
		ViolinCellSpec,
		ViolinChartSpec
	} from '#lib/d3/chartTypes.js';
	import {
		DIMENSION_LABELS,
		compareChartDescriptionLevelKey,
		type DimensionKey
	} from '#lib/constants.js';
	import {
		buildVlmJudgeRatingsFromResults,
		computeAgreementStats,
		type AgreementResult
	} from '#lib/agreement.js';
	import AgreementMetricsSection from '#lib/components/AgreementMetricsSection.svelte';
	import VlmJudgeVsManualSection from '#lib/components/VlmJudgeVsManualSection.svelte';
	import {
		metricsForPairs,
		rankVlmManualRows,
		type VlmManualMetricRow
	} from '#lib/vlmHumanComparison.js';
	import { buildRubricScoreFacetData } from '#lib/rubricScoreFacetData.js';
	import RubricScoreFacetHeatmaps from '#lib/components/RubricScoreFacetHeatmaps.svelte';
	import RubricScoreFacetStackedBars from '#lib/components/RubricScoreFacetStackedBars.svelte';
	import {
		type EvaluatorScoreContext,
		collectRubricSamples,
		effectiveManualPids,
		manualRubricMeanForPid,
		manualRubricSamples,
		vlmRubricMeanForJudge,
		vlmRubricSamples,
		resultIsScorableManual,
		resultIsScorableVlm
	} from '#lib/analysisEvaluatorScores.js';
	import {
		ANNOTATION_RUBRICS,
		buildPerformancePriceData,
		type PerformanceScoreSource
	} from '#lib/analysisPerformanceCost.js';

	// ── Theme-aware chart colors (canvas can't use CSS variables) ────
	const isDark = $derived(themeState.value === 'dark');
	const chartTheme = $derived({
		textPrimary: isDark ? '#f8fafc' : '#020617',
		textSecondary: isDark ? 'rgba(248,250,252,0.88)' : '#0f172a',
		textMuted: isDark ? 'rgba(248,250,252,0.62)' : '#475569',
		gridLine: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
		axisLine: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
		tooltipBg: isDark ? 'rgba(15,15,25,0.95)' : 'rgba(255,255,255,0.97)',
		tooltipBorder: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
		tooltipText: isDark ? '#e2e8f0' : '#1e293b',
		axisPointerShadow: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)'
	});

	// ── Filter state (evaluator-specific, not in shared FilterSelection) ─
	let filterEvaluators = $state<string[]>([]);
	let filterVlmJudges = $state<string[]>([]);
	let evaluatorSampleMode = $state<'mean' | 'all'>('all');

	// ── Bound state from FilterSelection component ────────────────────
	let runFilteredResults = $state<AnalysisResult[]>([]);
	let selectedResults = $state<AnalysisResult[]>([]);
	let selectedRunIds = $state<Set<string>>(new Set());
	let selectionMode = $state<'all' | 'manual'>('all');

	// ── Viz dimension selector ────────────────────────────────────────
	let selectedDimension = $state<DimensionKey>('input_output');
	let dimensionImpactColorBy = $state<'rubric' | 'feature'>('rubric');
	let modelCompHeatmapColorBy = $state<'rubric' | 'feature'>('rubric');
	let performanceCostSource = $state<PerformanceScoreSource>('manual');

	const dimensionCategoryCompare = $derived.by((): ((a: string, b: string) => number) =>
		selectedDimension === 'description_level'
			? compareChartDescriptionLevelKey
			: (a, b) => a.localeCompare(b)
	);

	// ── Aggregation mode toggle ──────────────────────────────────────
	let aggregateByModel = $state(false);
	let includeRenderErrors = $state(true);

	function hasRenderingError(r: AnalysisResult): boolean {
		const ore = r.output_render_error;
		if (ore != null && String(ore).trim().length > 0) return true;
		const ire = r.input_render_errors;
		if (ire && typeof ire === 'object') {
			for (const v of Object.values(ire)) {
				if (v != null && String(v).trim().length > 0) return true;
			}
		}
		return false;
	}

	// ── Collapsible sections ──────────────────────────────────────────
	let selectEvaluatorsExpanded = $state(true);

	// ── Unique evaluator values from results (analysis-specific) ──────
	const allDatasetIds = $derived(
		[...new Set(analysisState.results.map((r) => r.dataset_id))].sort()
	);

	const allEvaluatorIds = $derived.by(() => {
		const ids = new SvelteSet<string>();
		for (const r of analysisState.results) {
			if (r.manual_evaluations) {
				for (const pid of Object.keys(r.manual_evaluations)) ids.add(pid);
			}
		}
		return [...ids].sort();
	});

	function resultKey(r: AnalysisResult): string {
		return taskResultKeyFromResult(r);
	}

	function descLevelKey(r: AnalysisResult): string {
		if (!r.chart_description_levels || r.chart_description_levels.length === 0) return 'none';
		return `level ${r.chart_description_levels.length}`;
	}

	// ── Aggregation results (excludes render errors when toggled off) ─
	const aggregationResults = $derived.by(() => {
		if (includeRenderErrors) return selectedResults;
		return selectedResults.filter((r) => !hasRenderingError(r));
	});

	const evaluatorScoreContext = $derived<EvaluatorScoreContext>({
		catalog: scoringRubricsState.rubrics,
		filterEvaluators,
		filterVlmJudges,
		sampleMode: evaluatorSampleMode
	});

	const vlmChartSubtitle = $derived.by(() => {
		const n = filterVlmJudges.length;
		const scope = n === 0 ? 'all judges' : `${n} selected`;
		const mode = evaluatorSampleMode === 'mean' ? 'mean/result' : 'all scores';
		return `${scope}, ${mode}`;
	});

	// ── Split selected results into four sections ───────────────────
	const manualVlmResults = $derived(
		selectedResults.filter(
			(r) => r.score_source === 'manual' && r.vlm_evaluations && r.vlm_evaluations.length > 0
		)
	);
	const manualResults = $derived(selectedResults.filter((r) => r.score_source === 'manual'));
	const vlmResults = $derived(
		selectedResults.filter((r) => r.vlm_evaluations && r.vlm_evaluations.length > 0)
	);
	const otherResults = $derived(
		selectedResults.filter(
			(r) => r.score_source !== 'manual' && (!r.vlm_evaluations || r.vlm_evaluations.length === 0)
		)
	);

	// ── All tasks from datasets (for tasks-with/without-results view) ─
	let allTasks = $state<PreviewTaskItem[]>([]);
	let allTasksLoading = $state(false);

	const selectedTaskKeys = $derived.by(() => {
		const keys = new SvelteSet<string>();
		for (const r of selectedResults) {
			keys.add(taskKey(r.dataset_id, r.chart_id, r.task_id));
		}
		return keys;
	});

	const tasksWithResults = $derived.by(() => {
		const seen = new SvelteSet<string>();
		const tasks: { dataset_id: string; chart_id: string; task_id: string; resultCount: number }[] =
			[];
		for (const r of selectedResults) {
			const k = taskKey(r.dataset_id, r.chart_id, r.task_id);
			if (!seen.has(k)) {
				seen.add(k);
				tasks.push({
					dataset_id: r.dataset_id,
					chart_id: r.chart_id,
					task_id: r.task_id,
					resultCount: selectedResults.filter(
						(s) =>
							s.dataset_id === r.dataset_id && s.chart_id === r.chart_id && s.task_id === r.task_id
					).length
				});
			}
		}
		return tasks;
	});

	const selectedDatasetIds = $derived(new Set(selectedResults.map((r) => r.dataset_id)));

	const tasksWithoutResults = $derived.by(() => {
		return allTasks.filter(
			(t) =>
				selectedDatasetIds.has(t.dataset_id) &&
				!selectedTaskKeys.has(taskKey(t.dataset_id, t.chart_id, t.task_id))
		);
	});

	async function loadAllTasks() {
		const dsIds = allDatasetIds;
		if (dsIds.length === 0) return;
		allTasksLoading = true;
		try {
			allTasks = await loadTasksPreview(dsIds);
		} finally {
			allTasksLoading = false;
		}
	}

	// ── Collapsible group state ──────────────────────────────────────
	let expandedGroups = $state<Set<string>>(new Set());

	function toggleGroup(key: string) {
		const next = new SvelteSet(expandedGroups);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		expandedGroups = next;
	}

	// ── Grouping: tasks with/without results → dataset → chart ───────
	type TaskItem = { dataset_id: string; chart_id: string; task_id: string; resultCount?: number };
	interface TaskChartGroup {
		chart_id: string;
		tasks: TaskItem[];
		resultCount: number;
	}
	interface TaskDatasetGroup {
		dataset_id: string;
		charts: TaskChartGroup[];
		taskCount: number;
		resultCount: number;
	}

	function groupTasksByDatasetChart(items: TaskItem[]): TaskDatasetGroup[] {
		const dsMap = new SvelteMap<string, Map<string, TaskItem[]>>();
		for (const t of items) {
			if (!dsMap.has(t.dataset_id)) dsMap.set(t.dataset_id, new SvelteMap());
			const chartMap = dsMap.get(t.dataset_id)!;
			if (!chartMap.has(t.chart_id)) chartMap.set(t.chart_id, []);
			chartMap.get(t.chart_id)!.push(t);
		}
		return [...dsMap.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([dsId, chartMap]) => {
				const charts = [...chartMap.entries()]
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([cid, tasks]) => {
						const sorted = tasks.sort((a, b) => a.task_id.localeCompare(b.task_id));
						return {
							chart_id: cid,
							tasks: sorted,
							resultCount: sorted.reduce((s, t) => s + (t.resultCount ?? 0), 0)
						};
					});
				return {
					dataset_id: dsId,
					taskCount: charts.reduce((s, c) => s + c.tasks.length, 0),
					resultCount: charts.reduce((s, c) => s + c.resultCount, 0),
					charts
				};
			});
	}

	const tasksWithResultsGrouped = $derived(groupTasksByDatasetChart(tasksWithResults));
	const tasksWithoutResultsGrouped = $derived(
		groupTasksByDatasetChart(
			tasksWithoutResults.map((t) => ({
				dataset_id: t.dataset_id,
				chart_id: t.chart_id,
				task_id: t.task_id
			}))
		)
	);

	// ── Grouping: results → dataset → chart → task ───────────────────
	interface ResultTaskGroup {
		task_id: string;
		results: AnalysisResult[];
	}
	interface ResultChartGroup {
		chart_id: string;
		tasks: ResultTaskGroup[];
		resultCount: number;
	}
	interface ResultDatasetGroup {
		dataset_id: string;
		charts: ResultChartGroup[];
		resultCount: number;
	}

	function groupResultsByDatasetChartTask(results: AnalysisResult[]): ResultDatasetGroup[] {
		const dsMap = new SvelteMap<string, Map<string, Map<string, AnalysisResult[]>>>();
		for (const r of results) {
			if (!dsMap.has(r.dataset_id)) dsMap.set(r.dataset_id, new SvelteMap());
			const chartMap = dsMap.get(r.dataset_id)!;
			if (!chartMap.has(r.chart_id)) chartMap.set(r.chart_id, new SvelteMap());
			const taskMap = chartMap.get(r.chart_id)!;
			if (!taskMap.has(r.task_id)) taskMap.set(r.task_id, []);
			taskMap.get(r.task_id)!.push(r);
		}
		return [...dsMap.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([dsId, chartMap]) => ({
				dataset_id: dsId,
				resultCount: results.filter((r) => r.dataset_id === dsId).length,
				charts: [...chartMap.entries()]
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([cid, taskMap]) => ({
						chart_id: cid,
						resultCount: [...taskMap.values()].reduce((s, v) => s + v.length, 0),
						tasks: [...taskMap.entries()]
							.sort(([a], [b]) => a.localeCompare(b))
							.map(([tid, res]) => ({ task_id: tid, results: res }))
					}))
			}));
	}

	const manualGrouped = $derived(groupResultsByDatasetChartTask(manualResults));
	const otherGrouped = $derived(groupResultsByDatasetChartTask(otherResults));

	// ── Grouping: VLM results → judge model → dataset → chart → task ─
	interface VlmJudgeGroup {
		model: string;
		datasets: ResultDatasetGroup[];
		resultCount: number;
	}

	const vlmGrouped = $derived.by((): VlmJudgeGroup[] => {
		const modelMap = new SvelteMap<string, AnalysisResult[]>();
		for (const r of vlmResults) {
			for (const ev of r.vlm_evaluations ?? []) {
				const model = ev.judge_model.model_name;
				if (!modelMap.has(model)) modelMap.set(model, []);
				modelMap.get(model)!.push(r);
			}
		}
		return [...modelMap.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([model, results]) => {
				const unique = [...new Map(results.map((r) => [resultKey(r), r])).values()];
				return {
					model,
					resultCount: unique.length,
					datasets: groupResultsByDatasetChartTask(unique)
				};
			});
	});

	// ── VLM judge models in aggregation set (charts / Select Evaluators chips) ─
	const availableVlmJudges = $derived.by(() => {
		const judges = new SvelteSet<string>();
		for (const r of aggregationResults) {
			for (const ev of r.vlm_evaluations ?? []) {
				judges.add(ev.judge_model.model_name);
			}
		}
		return [...judges].sort();
	});

	const manualVlmGrouped = $derived(groupResultsByDatasetChartTask(manualVlmResults));

	// ── Rubric keywords (derived from backend scoring rubrics) ──────
	function getRubricsForResults(results: AnalysisResult[]): string[] {
		const taskTypes = new Set(results.map((r) => r.task_type).filter(Boolean));
		const rubrics: string[] = [];
		const seen = new SvelteSet<string>();
		for (const tt of taskTypes) {
			const rubric = scoringRubricsState.rubrics?.[tt];
			if (rubric) {
				for (const q of rubric) {
					if (!seen.has(q.keyword)) {
						seen.add(q.keyword);
						rubrics.push(q.keyword);
					}
				}
			}
		}
		return rubrics;
	}

	function getMaxScoreForResults(results: AnalysisResult[]): number {
		const taskTypes = new Set(results.map((r) => r.task_type).filter(Boolean));
		let maxScore = 0;
		for (const tt of taskTypes) {
			const rubric = scoringRubricsState.rubrics?.[tt];
			if (rubric) {
				for (const q of rubric) {
					if (q.total_score > maxScore) maxScore = q.total_score;
				}
			}
		}
		return maxScore || 10;
	}

	// ── Statistics helpers ─────────────────────────────────────────────
	function mean(arr: number[]): number {
		if (arr.length === 0) return 0;
		return arr.reduce((s, v) => s + v, 0) / arr.length;
	}

	function std(arr: number[]): number {
		if (arr.length <= 1) return 0;
		const m = mean(arr);
		return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1));
	}

	function ci95(arr: number[]): number {
		if (arr.length <= 1) return 0;
		return 1.96 * (std(arr) / Math.sqrt(arr.length));
	}

	function median(arr: number[]): number {
		if (arr.length === 0) return 0;
		const sorted = [...arr].sort((a, b) => a - b);
		const mid = Math.floor(sorted.length / 2);
		return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
	}

	function gaussianKDE(
		values: number[],
		nSamples = 50,
		minBound?: number,
		maxBound?: number
	): { y: number; d: number }[] {
		if (values.length === 0) return [];
		const n = values.length;
		const s = std(values);
		const h = s > 0 ? 1.06 * s * Math.pow(n, -0.2) : 0.5;
		const dataLo = Math.min(...values);
		const dataHi = Math.max(...values);
		const pad = (dataHi - dataLo) * 0.1 || 0.3;
		const lo = minBound !== undefined ? Math.max(minBound, dataLo - pad) : dataLo - pad;
		const hi = maxBound !== undefined ? Math.min(maxBound, dataHi + pad) : dataHi + pad;
		const range = hi - lo || 1;
		const taperZone = range * 0.08;
		const result: { y: number; d: number }[] = [];
		for (let i = 0; i <= nSamples; i++) {
			const y = lo + (range * i) / nSamples;
			let sum = 0;
			for (const v of values) {
				const u = (y - v) / h;
				sum += Math.exp(-0.5 * u * u);
			}
			let d = sum / (n * h * Math.sqrt(2 * Math.PI));
			if (taperZone > 0) {
				const distFromLo = y - lo;
				const distFromHi = hi - y;
				if (distFromLo < taperZone) d *= 0.5 * (1 - Math.cos((Math.PI * distFromLo) / taperZone));
				if (distFromHi < taperZone) d *= 0.5 * (1 - Math.cos((Math.PI * distFromHi) / taperZone));
			}
			result.push({ y, d });
		}
		return result;
	}

	function quartiles(values: number[]): {
		q1: number;
		q2: number;
		q3: number;
		min: number;
		max: number;
		wLo: number;
		wHi: number;
		outliers: number[];
	} {
		if (values.length === 0)
			return { q1: 0, q2: 0, q3: 0, min: 0, max: 0, wLo: 0, wHi: 0, outliers: [] };
		const sorted = [...values].sort((a, b) => a - b);
		const n = sorted.length;
		const q = (p: number) => {
			const pos = p * (n - 1);
			const lo = Math.floor(pos);
			const hi = Math.ceil(pos);
			return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
		};
		const q1 = q(0.25);
		const q2 = q(0.5);
		const q3 = q(0.75);
		const iqr = q3 - q1;
		const wLo = Math.max(sorted[0], q1 - 1.5 * iqr);
		const wHi = Math.min(sorted[n - 1], q3 + 1.5 * iqr);
		const outliers = sorted.filter((v) => v < wLo || v > wHi);
		return { q1, q2, q3, min: sorted[0], max: sorted[n - 1], wLo, wHi, outliers };
	}

	// ── Viz 1: Dimension Impact ───────────────────────────────────────
	function getDimensionValue(r: AnalysisResult, dim: DimensionKey): string {
		switch (dim) {
			case 'input_types':
				return r.inputs_used.slice().sort().join('+') || 'unknown';
			case 'output_type':
				return r.output_type || 'unknown';
			case 'input_output':
				return `[${r.inputs_used.slice().sort().join('+')}]->${r.output_type || '?'}`;
			case 'prompt_level':
				return r.prompt_level || 'unknown';
			case 'description_level':
				return descLevelKey(r);
		}
	}

	// Observable / d3-scale-chromatic style — shared categorical palette (rubrics, features, heatmap)
	const CHART_SERIES_COLORS = [
		'#4269d0',
		'#eeb217',
		'#ff725c',
		'#6cc5b0',
		'#3ba951',

		'#7c3aed',
		'#0891b2',
		'#db2777',
		'#ca8a04',
		'#059669'
	];

	// ── Generic chart builder helpers ─────────────────────────────────
	function emptyChartSpec(message: string): ChartSpec {
		return { kind: 'empty', message, theme: chartTheme };
	}

	const performancePriceData = $derived.by(() =>
		buildPerformancePriceData(aggregationResults, performanceCostSource, evaluatorScoreContext)
	);

	const performanceCostSpecs = $derived.by(() => {
		const modelColors = new Map(
			performancePriceData.models.map((model, index) => [
				model.modelName,
				CHART_SERIES_COLORS[index % CHART_SERIES_COLORS.length]!
			])
		);

		return ANNOTATION_RUBRICS.map((rubric): { rubric: string; spec: ChartSpec } => {
			const points = performancePriceData.models.flatMap((model) => {
				const summary = model.rubrics[rubric];
				if (!summary) return [];
				return [
					{
						id: model.modelName,
						label: model.modelName,
						x: model.averagePricePer1M,
						y: summary.score,
						color: modelColors.get(model.modelName)!,
						inputPricePer1M: model.inputPricePer1M,
						outputPricePer1M: model.outputPricePer1M,
						sampleCount: summary.sampleCount
					}
				];
			});

			if (points.length === 0) {
				return {
					rubric,
					spec: emptyChartSpec(`No ${performanceCostSource} scores with published pricing`)
				};
			}

			const spec: ScatterChartSpec = {
				kind: 'scatter',
				points,
				xAxisLabel: 'Average published price (USD / 1M tokens)',
				yAxisLabel: 'Rubric score (0–3)',
				yMin: 0,
				yMax: 3,
				theme: chartTheme
			};
			return { rubric, spec };
		});
	});

	function buildDimensionImpactSpec(
		results: AnalysisResult[],
		side: 'manual' | 'vlm',
		ctx: EvaluatorScoreContext,
		emptyMsg: string,
		colorBy: 'rubric' | 'feature'
	): ChartSpec {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartSpec(emptyMsg);

		const scorableResults = results.filter((r) =>
			side === 'manual'
				? resultIsScorableManual(r, rubrics, ctx)
				: resultIsScorableVlm(r, rubrics, ctx)
		);
		if (scorableResults.length === 0) return emptyChartSpec(emptyMsg);

		const dimRaw = [
			...new Set(scorableResults.map((r) => getDimensionValue(r, selectedDimension)))
		];
		const dimValues = [...dimRaw].sort(dimensionCategoryCompare);
		if (dimValues.length === 0) return emptyChartSpec('No dimension values found');

		const maxScore = getMaxScoreForResults(scorableResults);
		const byFeature = colorBy === 'feature';

		const barSeries: {
			name: string;
			color: string;
			values: number[];
			errorLow: number[];
			errorHigh: number[];
			counts: number[];
		}[] = [];

		if (!byFeature) {
			for (let ri = 0; ri < rubrics.length; ri++) {
				const rubric = rubrics[ri]!;
				const barData: number[] = [];
				const errorLow: number[] = [];
				const errorHigh: number[] = [];
				const counts: number[] = [];

				for (let di = 0; di < dimValues.length; di++) {
					const dimVal = dimValues[di]!;
					const dimResults = scorableResults.filter(
						(r) => getDimensionValue(r, selectedDimension) === dimVal
					);
					const dataPoints = collectRubricSamples(dimResults, rubric, side, aggregateByModel, ctx);
					counts.push(dataPoints.length);
					const avg = mean(dataPoints);
					const err = ci95(dataPoints);
					barData.push(Number(avg.toFixed(2)));
					errorLow.push(Number(Math.max(0, avg - err).toFixed(2)));
					errorHigh.push(Number(Math.min(maxScore, avg + err).toFixed(2)));
				}

				barSeries.push({
					name: rubric,
					color: CHART_SERIES_COLORS[ri % CHART_SERIES_COLORS.length],
					values: barData,
					errorLow,
					errorHigh,
					counts
				});
			}
		} else {
			for (let di = 0; di < dimValues.length; di++) {
				const dimVal = dimValues[di]!;
				const barData: number[] = [];
				const errorLow: number[] = [];
				const errorHigh: number[] = [];
				const counts: number[] = [];

				for (let ri = 0; ri < rubrics.length; ri++) {
					const rubric = rubrics[ri]!;
					const dimResults = scorableResults.filter(
						(r) => getDimensionValue(r, selectedDimension) === dimVal
					);
					const dataPoints = collectRubricSamples(dimResults, rubric, side, aggregateByModel, ctx);
					counts.push(dataPoints.length);
					const avg = mean(dataPoints);
					const err = ci95(dataPoints);
					barData.push(Number(avg.toFixed(2)));
					errorLow.push(Number(Math.max(0, avg - err).toFixed(2)));
					errorHigh.push(Number(Math.min(maxScore, avg + err).toFixed(2)));
				}

				barSeries.push({
					name: dimVal,
					color: CHART_SERIES_COLORS[di % CHART_SERIES_COLORS.length],
					values: barData,
					errorLow,
					errorHigh,
					counts
				});
			}
		}

		const categories = byFeature ? rubrics : dimValues;
		const xAxisName = byFeature ? 'Rubric' : DIMENSION_LABELS[selectedDimension];
		const rotateX = categories.some((v) => v.length > 12);

		return {
			kind: 'groupedBar',
			categories,
			series: barSeries,
			xAxisName,
			yMax: maxScore,
			yAxisLabel: `Score (0-${maxScore})`,
			theme: chartTheme,
			rotateX
		};
	}

	function buildModelComparisonSpec(
		results: AnalysisResult[],
		side: 'manual' | 'vlm',
		ctx: EvaluatorScoreContext,
		emptyMsg: string
	): ChartSpec {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartSpec(emptyMsg);

		const scorableResults = results.filter((r) =>
			side === 'manual'
				? resultIsScorableManual(r, rubrics, ctx)
				: resultIsScorableVlm(r, rubrics, ctx)
		);
		if (scorableResults.length === 0) return emptyChartSpec(emptyMsg);

		const modelNames = [...new Set(scorableResults.map((r) => r.model_name))].sort();
		if (modelNames.length === 0) return emptyChartSpec('No models found');

		const maxScore = getMaxScoreForResults(scorableResults);

		const barSeries: {
			name: string;
			color: string;
			values: number[];
			errorLow: number[];
			errorHigh: number[];
			counts: number[];
		}[] = [];

		for (let ri = 0; ri < rubrics.length; ri++) {
			const rubric = rubrics[ri]!;
			const barData: number[] = [];
			const errorLow: number[] = [];
			const errorHigh: number[] = [];
			const counts: number[] = [];

			for (let mi = 0; mi < modelNames.length; mi++) {
				const model = modelNames[mi]!;
				const modelResults = scorableResults.filter((r) => r.model_name === model);
				const scores = collectRubricSamples(modelResults, rubric, side, false, ctx);
				counts.push(scores.length);
				const avg = mean(scores);
				const err = ci95(scores);
				barData.push(Number(avg.toFixed(2)));
				errorLow.push(Number(Math.max(0, avg - err).toFixed(2)));
				errorHigh.push(Number(Math.min(maxScore, avg + err).toFixed(2)));
			}

			barSeries.push({
				name: rubric,
				color: CHART_SERIES_COLORS[ri % CHART_SERIES_COLORS.length],
				values: barData,
				errorLow,
				errorHigh,
				counts
			});
		}

		const rotateX = modelNames.some((v) => v.length > 15);

		return {
			kind: 'groupedBar',
			categories: modelNames,
			series: barSeries,
			xAxisName: 'Model',
			yMax: maxScore,
			yAxisLabel: `Score (0-${maxScore})`,
			theme: chartTheme,
			rotateX,
			labelRotate: rotateX ? 20 : 0
		};
	}

	// ── Generic violin chart builder ─────────────────────────────────
	function buildViolinSpec(
		results: AnalysisResult[],
		side: 'manual' | 'vlm',
		ctx: EvaluatorScoreContext,
		categoryExtractor: (r: AnalysisResult) => string,
		categoryAxisName: string,
		emptyMsg: string,
		impactEncoding: 'rubric' | 'feature' = 'rubric',
		categoryCompare?: (a: string, b: string) => number
	): ChartSpec {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartSpec(emptyMsg);

		const scorableResults = results.filter((r) =>
			side === 'manual'
				? resultIsScorableManual(r, rubrics, ctx)
				: resultIsScorableVlm(r, rubrics, ctx)
		);
		if (scorableResults.length === 0) return emptyChartSpec(emptyMsg);

		const cmp = categoryCompare ?? ((a: string, b: string) => a.localeCompare(b));
		const categories = [...new Set(scorableResults.map(categoryExtractor))].sort(cmp);
		if (categories.length === 0) return emptyChartSpec('No categories found');

		const featureOnX = impactEncoding === 'feature';
		const xCats = featureOnX ? rubrics : categories;
		const nSeries = featureOnX ? categories.length : rubrics.length;

		const maxScore = getMaxScoreForResults(scorableResults);

		const violinProfiles = new SvelteMap<
			string,
			{ kde: { y: number; d: number }[]; med: number; avg: number; s: number; n: number }
		>();
		const maxDensityPerSeries = new SvelteMap<number, number>();

		for (let xi = 0; xi < xCats.length; xi++) {
			for (let si = 0; si < nSeries; si++) {
				const rubric = featureOnX ? rubrics[xi] : rubrics[si];
				const cat = featureOnX ? categories[si] : categories[xi];
				const catResults = scorableResults.filter((r) => categoryExtractor(r) === cat);
				const scores = collectRubricSamples(catResults, rubric, side, aggregateByModel, ctx);

				const kde = scores.length >= 2 ? gaussianKDE(scores, 50, 0, maxScore) : [];
				const profile = {
					kde,
					med: median(scores),
					avg: mean(scores),
					s: std(scores),
					n: scores.length
				};
				violinProfiles.set(`${xi}:${si}`, profile);

				let maxD = maxDensityPerSeries.get(si) ?? 0;
				for (const pt of kde) {
					if (pt.d > maxD) maxD = pt.d;
				}
				maxDensityPerSeries.set(si, maxD);
			}
		}

		for (let xi = 0; xi < xCats.length; xi++) {
			for (let si = 0; si < nSeries; si++) {
				const maxD = maxDensityPerSeries.get(si) ?? 1;
				if (maxD > 0) {
					const profile = violinProfiles.get(`${xi}:${si}`);
					if (profile) {
						for (const pt of profile.kde) {
							pt.d /= maxD;
						}
					}
				}
			}
		}

		const cells: ViolinCellSpec[] = [];
		for (let xi = 0; xi < xCats.length; xi++) {
			for (let si = 0; si < nSeries; si++) {
				const profile = violinProfiles.get(`${xi}:${si}`)!;
				cells.push({
					xi,
					si,
					kde: profile.kde.map((pt) => ({ y: pt.y, d: pt.d })),
					med: profile.med,
					avg: profile.avg,
					s: profile.s,
					n: profile.n
				});
			}
		}

		const seriesLabels = Array.from({ length: nSeries }, (_, si) =>
			featureOnX ? categories[si]! : rubrics[si]!
		);
		const seriesColors = Array.from(
			{ length: nSeries },
			(_, si) => CHART_SERIES_COLORS[si % CHART_SERIES_COLORS.length]
		);

		const rotateX = xCats.some((v) => v.length > 12);
		const spec: ViolinChartSpec = {
			kind: 'violin',
			xCats,
			seriesLabels,
			seriesColors,
			cells,
			xAxisName: featureOnX ? 'Rubric' : categoryAxisName,
			yMax: maxScore,
			yAxisLabel: `Score (0-${maxScore})`,
			theme: chartTheme,
			rotateX
		};
		if (rotateX) spec.labelRotate = 30;
		return spec;
	}

	// ── Generic boxplot chart builder ────────────────────────────────
	function buildBoxplotSpec(
		results: AnalysisResult[],
		side: 'manual' | 'vlm',
		ctx: EvaluatorScoreContext,
		categoryExtractor: (r: AnalysisResult) => string,
		categoryAxisName: string,
		emptyMsg: string,
		impactEncoding: 'rubric' | 'feature' = 'rubric',
		categoryCompare?: (a: string, b: string) => number
	): ChartSpec {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartSpec(emptyMsg);

		const scorableResults = results.filter((r) =>
			side === 'manual'
				? resultIsScorableManual(r, rubrics, ctx)
				: resultIsScorableVlm(r, rubrics, ctx)
		);
		if (scorableResults.length === 0) return emptyChartSpec(emptyMsg);

		const cmp = categoryCompare ?? ((a: string, b: string) => a.localeCompare(b));
		const categories = [...new Set(scorableResults.map(categoryExtractor))].sort(cmp);
		if (categories.length === 0) return emptyChartSpec('No categories found');

		const featureOnX = impactEncoding === 'feature';
		const xCats = featureOnX ? rubrics : categories;
		const nSeries = featureOnX ? categories.length : rubrics.length;

		const maxScore = getMaxScoreForResults(scorableResults);

		const boxStats = new SvelteMap<
			string,
			ReturnType<typeof quartiles> & { n: number; avg: number }
		>();

		for (let xi = 0; xi < xCats.length; xi++) {
			for (let si = 0; si < nSeries; si++) {
				const rubric = featureOnX ? rubrics[xi] : rubrics[si];
				const cat = featureOnX ? categories[si] : categories[xi];
				const catResults = scorableResults.filter((r) => categoryExtractor(r) === cat);
				const scores = collectRubricSamples(catResults, rubric, side, aggregateByModel, ctx);

				const q = quartiles(scores);
				boxStats.set(`${xi}:${si}`, { ...q, n: scores.length, avg: mean(scores) });
			}
		}

		const cells: BoxCellSpec[] = [];
		for (let xi = 0; xi < xCats.length; xi++) {
			for (let si = 0; si < nSeries; si++) {
				const stat = boxStats.get(`${xi}:${si}`)!;
				cells.push({
					xi,
					si,
					n: stat.n,
					avg: stat.avg,
					q1: stat.q1,
					q2: stat.q2,
					q3: stat.q3,
					wLo: stat.wLo,
					wHi: stat.wHi,
					outliers: stat.outliers
				});
			}
		}

		const seriesLabels = Array.from({ length: nSeries }, (_, si) =>
			featureOnX ? categories[si]! : rubrics[si]!
		);
		const seriesColors = Array.from(
			{ length: nSeries },
			(_, si) => CHART_SERIES_COLORS[si % CHART_SERIES_COLORS.length]
		);

		const rotateX = xCats.some((v) => v.length > 12);
		const spec: BoxplotChartSpec = {
			kind: 'boxplot',
			xCats,
			seriesLabels,
			seriesColors,
			cells,
			xAxisName: featureOnX ? 'Rubric' : categoryAxisName,
			yMax: maxScore,
			yAxisLabel: `Score (0-${maxScore})`,
			theme: chartTheme,
			rotateX
		};
		if (rotateX) spec.labelRotate = 30;
		return spec;
	}

	// ── Viz 1: Dimension Impact (Manual + VLM side by side) ──────────
	const dimImpactManualSpec = $derived.by((): ChartSpec =>
		buildDimensionImpactSpec(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			'No results with manual evaluation',
			dimensionImpactColorBy
		)
	);
	const dimImpactVlmSpec = $derived.by((): ChartSpec =>
		buildDimensionImpactSpec(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			'No VLM-Judge scores for current evaluator selection',
			dimensionImpactColorBy
		)
	);

	// ── Viz 2: Model Comparison (Manual + VLM side by side) ──────────
	const modelCompManualSpec = $derived.by((): ChartSpec =>
		buildModelComparisonSpec(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			'No results with manual evaluation'
		)
	);
	const modelCompVlmSpec = $derived.by((): ChartSpec =>
		buildModelComparisonSpec(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			'No VLM-Judge scores for current evaluator selection'
		)
	);

	// ── Violin: Dimension Impact (Manual + VLM side by side) ─────────
	const dimImpactManualViolinSpec = $derived.by((): ChartSpec =>
		buildViolinSpec(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			(r) => getDimensionValue(r, selectedDimension),
			DIMENSION_LABELS[selectedDimension],
			'No results with manual evaluation',
			dimensionImpactColorBy,
			dimensionCategoryCompare
		)
	);
	const dimImpactVlmViolinSpec = $derived.by((): ChartSpec =>
		buildViolinSpec(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			(r) => getDimensionValue(r, selectedDimension),
			DIMENSION_LABELS[selectedDimension],
			'No VLM-Judge scores for current evaluator selection',
			dimensionImpactColorBy,
			dimensionCategoryCompare
		)
	);

	// ── Violin: Model Comparison (Manual + VLM side by side) ─────────
	const modelCompManualViolinSpec = $derived.by((): ChartSpec =>
		buildViolinSpec(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			(r) => r.model_name,
			'Model',
			'No results with manual evaluation'
		)
	);
	const modelCompVlmViolinSpec = $derived.by((): ChartSpec =>
		buildViolinSpec(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			(r) => r.model_name,
			'Model',
			'No VLM-Judge scores for current evaluator selection'
		)
	);

	// ── Boxplot: Dimension Impact (Manual + VLM side by side) ────────
	const dimImpactManualBoxplotSpec = $derived.by((): ChartSpec =>
		buildBoxplotSpec(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			(r) => getDimensionValue(r, selectedDimension),
			DIMENSION_LABELS[selectedDimension],
			'No results with manual evaluation',
			dimensionImpactColorBy,
			dimensionCategoryCompare
		)
	);
	const dimImpactVlmBoxplotSpec = $derived.by((): ChartSpec =>
		buildBoxplotSpec(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			(r) => getDimensionValue(r, selectedDimension),
			DIMENSION_LABELS[selectedDimension],
			'No VLM-Judge scores for current evaluator selection',
			dimensionImpactColorBy,
			dimensionCategoryCompare
		)
	);

	const rubricScoreFacetModel = $derived.by(() => {
		const rubrics = getRubricsForResults(aggregationResults);
		return buildRubricScoreFacetData(
			aggregationResults,
			rubrics,
			(r) => getDimensionValue(r, selectedDimension),
			evaluatorScoreContext,
			{
				compareDimensionValues: dimensionCategoryCompare,
				reverseDimensionRows: selectedDimension === 'description_level'
			}
		);
	});

	const modelScoreFacetModel = $derived.by(() => {
		const rubrics = getRubricsForResults(aggregationResults);
		return buildRubricScoreFacetData(
			aggregationResults,
			rubrics,
			(r) => r.model_name,
			evaluatorScoreContext
		);
	});

	// ── Boxplot: Model Comparison (Manual + VLM side by side) ────────
	const modelCompManualBoxplotSpec = $derived.by((): ChartSpec =>
		buildBoxplotSpec(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			(r) => r.model_name,
			'Model',
			'No results with manual evaluation'
		)
	);
	const modelCompVlmBoxplotSpec = $derived.by((): ChartSpec =>
		buildBoxplotSpec(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			(r) => r.model_name,
			'Model',
			'No VLM-Judge scores for current evaluator selection'
		)
	);

	// ── Inter-Rater Agreement (Manual Evaluations) ──────────────────
	const manualAgreement = $derived.by((): AgreementResult | null => {
		const resultsWithEvals = aggregationResults.filter(
			(r) => r.manual_evaluations && Object.keys(r.manual_evaluations).length >= 2
		);
		if (resultsWithEvals.length === 0) return null;

		const taskTypes = new Set(resultsWithEvals.map((r) => r.task_type).filter(Boolean));
		const kwById: Record<string, string> = {};
		for (const tt of taskTypes) {
			const rubric = scoringRubricsState.rubrics?.[tt];
			if (rubric) {
				for (const q of rubric) kwById[q.keyword.toLowerCase().replace(/ /g, '_')] = q.keyword;
			}
		}

		const ratings: Record<string, Record<string, Record<string, number>>> = {};

		for (const r of resultsWithEvals) {
			const itemKey = `${r.dataset_id}/${r.chart_id}/${r.task_id}/${r.model_name}`;
			for (const [pid, evalData] of Object.entries(r.manual_evaluations)) {
				if (filterEvaluators.length > 0 && !filterEvaluators.includes(pid)) continue;
				const responses = evalData.manual_evaluation_results?.responses;
				if (!responses || !Array.isArray(responses)) continue;

				if (!ratings[pid]) ratings[pid] = {};
				const dimScores: Record<string, number> = {};
				for (const resp of responses) {
					if (resp.value == null) continue;
					const kw = kwById[resp.question_id] ?? resp.question_id;
					dimScores[kw] = Number(resp.value);
				}
				if (Object.keys(dimScores).length > 0) {
					ratings[pid][itemKey] = dimScores;
				}
			}
		}

		const participantIds = Object.keys(ratings);
		if (participantIds.length < 2) return null;

		return computeAgreementStats(ratings);
	});

	const vlmAgreement = $derived.by((): AgreementResult | null => {
		const ratings = buildVlmJudgeRatingsFromResults(
			aggregationResults,
			filterVlmJudges.length > 0 ? filterVlmJudges : undefined
		);
		if (Object.keys(ratings).length < 2) return null;
		const maxScore = getMaxScoreForResults(aggregationResults);
		const values = Array.from({ length: Math.max(maxScore, 3) + 1 }, (_, i) => i);
		return computeAgreementStats(ratings, values);
	});

	const vlmVsManualRubrics = $derived.by((): { name: string; rows: VlmManualMetricRow[] }[] => {
		const base = evaluatorScoreContext;
		/** Manual side: always mean across selected evaluators per result (ignores Mean/All scores toggle). */
		const manualMeanCtx: EvaluatorScoreContext = {
			catalog: base.catalog,
			filterEvaluators: base.filterEvaluators,
			filterVlmJudges: base.filterVlmJudges,
			sampleMode: 'mean'
		};

		const judgeSet = new SvelteSet<string>();
		for (const r of aggregationResults) {
			for (const ev of r.vlm_evaluations ?? []) {
				const j = ev.judge_model.model_name;
				if (filterVlmJudges.length === 0 || filterVlmJudges.includes(j)) judgeSet.add(j);
			}
		}
		const judgeList = [...judgeSet].sort();
		if (judgeList.length === 0) return [];

		const rubricNames = getRubricsForResults(aggregationResults);
		const blocks: { name: string; rows: VlmManualMetricRow[] }[] = [];

		for (const rubric of rubricNames) {
			const rowDrafts: Omit<VlmManualMetricRow, 'rank'>[] = [];
			for (const j of judgeList) {
				const pairs: { h: number; v: number }[] = [];
				for (const r of aggregationResults) {
					const hs = manualRubricSamples(r, rubric, manualMeanCtx);
					if (hs.length === 0) continue;
					const h = hs[0]!;
					const v = vlmRubricMeanForJudge(r, rubric, j, filterVlmJudges);
					if (v == null || !Number.isFinite(v)) continue;
					pairs.push({ h, v });
				}
				if (pairs.length === 0) continue;
				const m = metricsForPairs(pairs);
				rowDrafts.push({
					judgeModel: j,
					spearman: m.spearman,
					mae: m.mae,
					bias: m.bias,
					n: m.n
				});
			}
			if (rowDrafts.length > 0) {
				blocks.push({ name: rubric, rows: rankVlmManualRows(rowDrafts) });
			}
		}

		return blocks;
	});

	const vlmVsManualSectionTitle = 'VLM-Judge vs manual mean (per rubric)';
	const vlmVsManualSectionDesc =
		'Human scores are always the mean across selected manual evaluators per benchmark row. Each row is one VLM-Judge model; rank reflects alignment with that manual mean (lower MAE and higher Spearman are better). The Mean per result / All scores toggle applies only to the charts above, not this table.';

	function toggleFilter<T>(arr: T[], value: T): T[] {
		return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
	}

	function loadInBenchmark(results: AnalysisResult[]) {
		if (results.length === 0) return;
		const datasetIds = [...new Set(results.map((r) => r.dataset_id))];
		const keys = new Set(results.map((r) => taskKey(r.dataset_id, r.chart_id, r.task_id)));
		setAnalysisTaskTransfer({ datasetIds, taskKeys: keys });
		goto('/benchmark');
	}

	function loadTasksInBenchmark(
		tasks: { dataset_id: string; chart_id: string; task_id: string }[]
	) {
		if (tasks.length === 0) return;
		const datasetIds = [...new Set(tasks.map((t) => t.dataset_id))];
		const keys = new Set(tasks.map((t) => taskKey(t.dataset_id, t.chart_id, t.task_id)));
		setAnalysisTaskTransfer({ datasetIds, taskKeys: keys });
		goto('/benchmark');
	}

	function escapeCsvCell(value: unknown): string {
		const str = value == null ? '' : String(value);
		if (str.includes(',') || str.includes('"') || str.includes('\n')) {
			return `"${str.replace(/"/g, '""')}"`;
		}
		return str;
	}

	function csvSafeHeaderPart(s: string): string {
		return s.replace(/[^a-zA-Z0-9._-]+/g, '_');
	}

	function exportCsv() {
		if (aggregationResults.length === 0) return;

		const rubrics = getRubricsForResults(aggregationResults);
		const ctx: EvaluatorScoreContext = {
			catalog: scoringRubricsState.rubrics,
			filterEvaluators,
			filterVlmJudges,
			sampleMode: evaluatorSampleMode
		};

		const fixedHeaders = [
			'run_id',
			'model_name',
			'dataset_id',
			'chart_id',
			'task_id',
			'task_type',
			'inputs_used',
			'output_type',
			'prompt_level',
			'description_level',
			'score_source',
			'status'
		];

		const manualPidsUnion = [
			...new Set(aggregationResults.flatMap((r) => effectiveManualPids(r, filterEvaluators)))
		].sort();
		const vlmJudgesUnion = [
			...new Set(
				aggregationResults.flatMap((r) =>
					(r.vlm_evaluations ?? [])
						.map((e) => e.judge_model.model_name)
						.filter((j) => filterVlmJudges.length === 0 || filterVlmJudges.includes(j))
				)
			)
		].sort();

		let scoreHeaders: string[];
		if (evaluatorSampleMode === 'mean') {
			scoreHeaders = [
				...rubrics.map((k) => `manual_mean_${csvSafeHeaderPart(k)}`),
				...rubrics.map((k) => `vlm_mean_${csvSafeHeaderPart(k)}`)
			];
		} else {
			scoreHeaders = [
				...manualPidsUnion.flatMap((pid) =>
					rubrics.map((k) => `manual_${csvSafeHeaderPart(pid)}_${csvSafeHeaderPart(k)}`)
				),
				...vlmJudgesUnion.flatMap((j) =>
					rubrics.map((k) => `vlm_${csvSafeHeaderPart(j)}_${csvSafeHeaderPart(k)}`)
				)
			];
		}

		const headers = [...fixedHeaders, ...scoreHeaders];
		const rows: string[][] = [headers];

		for (const r of aggregationResults) {
			const fixed = [
				r.run_id != null && String(r.run_id).length > 0 ? String(r.run_id) : '',
				r.model_name,
				r.dataset_id,
				r.chart_id,
				r.task_id,
				r.task_type ?? '',
				r.inputs_used.join('+'),
				r.output_type ?? '',
				r.prompt_level ?? '',
				descLevelKey(r),
				r.score_source ?? '',
				r.status ?? ''
			];

			const scoreCols: string[] = [];
			if (evaluatorSampleMode === 'mean') {
				for (const k of rubrics) {
					const s = manualRubricSamples(r, k, ctx);
					scoreCols.push(s[0] != null ? s[0]!.toFixed(3) : '');
				}
				for (const k of rubrics) {
					const s = vlmRubricSamples(r, k, ctx);
					scoreCols.push(s[0] != null ? s[0]!.toFixed(3) : '');
				}
			} else {
				const cat = scoringRubricsState.rubrics;
				for (const pid of manualPidsUnion) {
					for (const k of rubrics) {
						const v = manualRubricMeanForPid(r, k, pid, cat);
						scoreCols.push(v != null ? v.toFixed(3) : '');
					}
				}
				for (const j of vlmJudgesUnion) {
					for (const k of rubrics) {
						const v = vlmRubricMeanForJudge(r, k, j, filterVlmJudges);
						scoreCols.push(v != null ? v.toFixed(3) : '');
					}
				}
			}

			rows.push([...fixed, ...scoreCols]);
		}

		const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `analysis_results_${aggregationResults.length}.csv`;
		a.click();
		URL.revokeObjectURL(url);
	}

	onMount(async () => {
		loadScoringRubrics();
		loadDatasets();
		loadRunsList();
		loadProviders();
		await loadAnalysisResults();
		await loadAllTasks();
	});
</script>

<div class="space-y-4">
	<!-- Header -->
	<div class="flex items-center justify-between gap-4">
		<div class="min-w-0">
			<h1 class="text-2xl leading-tight font-bold text-[var(--text-primary)]">Analysis</h1>
			<p class="mt-0.5 text-sm leading-snug text-[var(--text-muted)]">
				Visualize model performance across all benchmark results
			</p>
		</div>
		{#if analysisState.loading}
			<div class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
				<Loader2 class="h-4 w-4 animate-spin" />
				Loading results{runsState.runs.length > 0
					? ` from ${runsState.runs.length} run${runsState.runs.length !== 1 ? 's' : ''}`
					: ''}...
			</div>
		{:else}
			<div class="text-sm text-[var(--text-muted)]">
				{analysisState.results.length} total results · {selectedResults.length} selected
			</div>
		{/if}
	</div>

	{#if analysisState.error}
		<div class="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
			{analysisState.error}
		</div>
	{/if}

	{#if analysisState.loading}
		<!-- ═══ Full-page loading skeleton ═══ -->
		<div class="animate-in space-y-4">
			<!-- Loading hero -->
			<div
				class="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-8 py-16 text-center"
			>
				<div
					class="skeleton-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-[var(--color-aurora-cyan)]/[0.03] to-transparent"
				></div>
				<div class="relative">
					<div
						class="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--color-aurora-cyan)]/10 ring-1 ring-[var(--color-aurora-cyan)]/20"
					>
						<Loader2 class="h-8 w-8 animate-spin text-[var(--color-aurora-cyan)]" />
					</div>
					<h2 class="text-lg font-semibold text-[var(--text-primary)]">Loading Analysis Data</h2>
					<p class="mx-auto mt-2 max-w-md text-sm text-[var(--text-muted)]">
						{#if runsState.runs.length > 0}
							Processing <span class="font-medium text-[var(--color-aurora-cyan)]"
								>{runsState.runs.length}</span
							>
							benchmark run{runsState.runs.length !== 1 ? 's' : ''}
							with
							<span class="font-medium text-[var(--color-aurora-cyan)]"
								>{runsState.runs.reduce((s, r) => s + r.total_tasks, 0)}</span
							> total tasks. This may take a moment for large result sets.
						{:else}
							Fetching benchmark runs and aggregating results across all tasks...
						{/if}
					</p>
					{#if runsState.runs.length > 0}
						<div class="mx-auto mt-5 flex max-w-xs flex-wrap justify-center gap-1.5">
							{#each runsState.runs.slice(0, 6) as run, i (run.run_id)}
								<span
									class="inline-flex items-center rounded-md px-2 py-1 text-[10px] font-medium opacity-0 ring-1 ring-inset"
									style="background: var(--color-aurora-cyan)08; color: var(--color-aurora-cyan); ring-color: var(--color-aurora-cyan)25; animation: fadeInUp 0.4s ease-out {0.2 +
										i * 0.1}s forwards;"
								>
									{run.model_name}
								</span>
							{/each}
							{#if runsState.runs.length > 6}
								<span
									class="inline-flex items-center rounded-md px-2 py-1 text-[10px] text-[var(--text-muted)] opacity-0"
									style="animation: fadeInUp 0.4s ease-out 0.8s forwards;"
								>
									+{runsState.runs.length - 6} more
								</span>
							{/if}
						</div>
					{/if}
				</div>
			</div>

			<!-- Skeleton: Filters section -->
			<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
				<div class="mb-5 flex items-center gap-3">
					<div class="skeleton-pulse h-4 w-4 rounded bg-[var(--text-muted)]/10"></div>
					<div class="skeleton-pulse h-4 w-28 rounded bg-[var(--text-muted)]/10"></div>
					<div class="skeleton-pulse h-5 w-16 rounded-full bg-[var(--text-muted)]/8"></div>
				</div>
				<div class="space-y-4">
					{#each [1, 2, 3] as _, row (row)}
						<div>
							<div
								class="skeleton-pulse mb-2 h-3 w-20 rounded bg-[var(--text-muted)]/8"
								style="animation-delay: {row * 150}ms"
							></div>
							<div class="flex flex-wrap gap-1.5">
								{#each Array(4 + row * 2) as _, j (j)}
									<div
										class="skeleton-pulse h-7 rounded-md bg-[var(--text-muted)]/6"
										style="width: {48 + Math.sin(row * 3 + j * 7) * 24}px; animation-delay: {row *
											150 +
											j * 50}ms"
									></div>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</div>

			<!-- Skeleton: Task coverage grid -->
			<div class="grid gap-4 md:grid-cols-2">
				{#each [1, 2] as box (box)}
					<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
						<div class="mb-3 flex items-center gap-2">
							<div class="skeleton-pulse h-7 w-7 rounded-lg bg-[var(--text-muted)]/10"></div>
							<div class="flex-1 space-y-1.5">
								<div
									class="skeleton-pulse h-4 w-32 rounded bg-[var(--text-muted)]/10"
									style="animation-delay: {box * 100}ms"
								></div>
								<div
									class="skeleton-pulse h-3 w-48 rounded bg-[var(--text-muted)]/6"
									style="animation-delay: {box * 100 + 50}ms"
								></div>
							</div>
						</div>
						<div
							class="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2"
						>
							{#each [1, 2, 3] as line (line)}
								<div class="flex items-center gap-2 px-2 py-1.5">
									<div
										class="skeleton-pulse h-3 w-3 rounded bg-[var(--text-muted)]/8"
										style="animation-delay: {box * 100 + line * 80}ms"
									></div>
									<div
										class="skeleton-pulse h-3 rounded bg-[var(--text-muted)]/8"
										style="width: {60 + line * 20}px; animation-delay: {box * 100 + line * 80}ms"
									></div>
									<div
										class="skeleton-pulse ml-auto h-3 w-20 rounded bg-[var(--text-muted)]/6"
										style="animation-delay: {box * 100 + line * 80 + 30}ms"
									></div>
								</div>
							{/each}
						</div>
					</div>
				{/each}
			</div>

			<!-- Skeleton: Charts area -->
			<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
				<div class="mb-4 space-y-2">
					<div class="skeleton-pulse h-5 w-40 rounded bg-[var(--text-muted)]/10"></div>
					<div
						class="skeleton-pulse h-3 w-72 rounded bg-[var(--text-muted)]/6"
						style="animation-delay: 100ms"
					></div>
				</div>
				<div class="grid gap-4 md:grid-cols-2">
					{#each [1, 2] as chart (chart)}
						<div class="space-y-2">
							<div
								class="skeleton-pulse mx-auto h-3 w-28 rounded bg-[var(--text-muted)]/8"
								style="animation-delay: {chart * 120}ms"
							></div>
							<div
								class="flex h-[320px] items-end gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6"
							>
								{#each Array(7) as _, bar (bar)}
									<div
										class="skeleton-pulse flex-1 rounded-t bg-[var(--text-muted)]/6"
										style="height: {20 +
											Math.sin(chart * 5 + bar * 2.5) * 30 +
											30}%; animation-delay: {chart * 120 + bar * 60}ms"
									></div>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</div>
		</div>
	{/if}

	{#if !analysisState.loading && analysisState.results.length > 0}
		<!-- ══════════════════════════════════════════════════════════════ -->
		<!-- Section A: Filters & Selection                               -->
		<!-- ══════════════════════════════════════════════════════════════ -->
		<FilterSelection
			results={analysisState.results}
			runs={runsState.runs}
			runsLoading={runsState.loading}
			runsError={runsState.error}
			bind:runFilteredResults
			bind:selectedResults
			bind:selectedRunIds
			bind:selectionMode
		/>
		<!-- ══════════════════════════════════════════════════════════════ -->
		<!-- Task Coverage (grouped: dataset → chart)                     -->
		<!-- ══════════════════════════════════════════════════════════════ -->
		<div class="grid gap-4 md:grid-cols-2">
			<!-- Tasks with results -->
			<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
				<div class="mb-3 flex items-center gap-2">
					<div
						class="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-aurora-green)]/15"
					>
						<Check class="h-4 w-4 text-[var(--color-aurora-green)]" />
					</div>
					<div class="flex-1">
						<h3 class="text-sm font-semibold text-[var(--text-primary)]">Tasks with Results</h3>
						<p class="text-xs text-[var(--text-muted)]">
							{tasksWithResults.length} unique tasks across {tasksWithResultsGrouped.length} dataset(s)
						</p>
					</div>
					{#if tasksWithResults.length > 0}
						<button
							onclick={() => loadTasksInBenchmark(tasksWithResults)}
							class="flex shrink-0 items-center gap-1 rounded-lg border border-[var(--color-aurora-green)]/30 bg-[var(--color-aurora-green)]/10 px-2.5 py-1 text-[10px] font-medium text-[var(--color-aurora-green)] transition-colors hover:bg-[var(--color-aurora-green)]/20"
						>
							<Play class="h-2.5 w-2.5" />
							Load in Benchmark
						</button>
					{/if}
				</div>
				{#if tasksWithResultsGrouped.length > 0}
					<div
						class="max-h-64 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5"
					>
						{#each tasksWithResultsGrouped as dsGroup (dsGroup.dataset_id)}
							{@const dsKey = `twr:${dsGroup.dataset_id}`}
							<button
								onclick={() => toggleGroup(dsKey)}
								class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
							>
								{#if expandedGroups.has(dsKey)}<ChevronDown
										class="h-3 w-3 shrink-0 text-[var(--text-muted)]"
									/>{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
								<span class="font-medium text-[var(--color-aurora-green)]"
									>{dsGroup.dataset_id}</span
								>
								<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
									>{dsGroup.taskCount} tasks · {dsGroup.charts.length} charts · {dsGroup.resultCount}
									results</span
								>
							</button>
							{#if expandedGroups.has(dsKey)}
								<div class="ml-4 space-y-0.5">
									{#each dsGroup.charts as chartGroup (chartGroup.chart_id)}
										{@const cKey = `twr:${dsGroup.dataset_id}:${chartGroup.chart_id}`}
										<button
											onclick={() => toggleGroup(cKey)}
											class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]"
										>
											{#if expandedGroups.has(cKey)}<ChevronDown
													class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
												/>{:else}<ChevronRight
													class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
												/>{/if}
											<span class="text-[var(--text-primary)]">{chartGroup.chart_id}</span>
											<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
												>{chartGroup.tasks.length} tasks · {chartGroup.resultCount} results</span
											>
										</button>
										{#if expandedGroups.has(cKey)}
											<div class="ml-6 space-y-0.5">
												{#each chartGroup.tasks as t (t.task_id)}
													<div
														class="flex items-center justify-between rounded px-2 py-0.5 text-[11px]"
													>
														<span class="text-[var(--text-secondary)]">{t.task_id}</span>
														<span
															class="rounded-full bg-[var(--color-aurora-green)]/10 px-1.5 py-0.5 text-[9px] text-[var(--color-aurora-green)]"
															>{t.resultCount} result{(t.resultCount ?? 0) !== 1 ? 's' : ''}</span
														>
													</div>
												{/each}
											</div>
										{/if}
									{/each}
								</div>
							{/if}
						{/each}
					</div>
				{:else}
					<p class="text-xs text-[var(--text-muted)] italic">
						No tasks with results in current selection
					</p>
				{/if}
			</div>

			<!-- Tasks without results -->
			<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
				<div class="mb-3 flex items-center gap-2">
					<div
						class="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--text-muted)]/10"
					>
						<BarChart3 class="h-4 w-4 text-[var(--text-muted)]" />
					</div>
					<div class="flex-1">
						<h3 class="text-sm font-semibold text-[var(--text-primary)]">Tasks without Results</h3>
						<p class="text-xs text-[var(--text-muted)]">
							{#if allTasksLoading}Loading...{:else}{tasksWithoutResults.length} tasks across {tasksWithoutResultsGrouped.length}
								dataset(s){/if}
						</p>
					</div>
					{#if tasksWithoutResults.length > 0}
						<button
							onclick={() => loadTasksInBenchmark(tasksWithoutResults)}
							class="flex shrink-0 items-center gap-1 rounded-lg border border-[var(--text-muted)]/30 bg-[var(--text-muted)]/10 px-2.5 py-1 text-[10px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--text-muted)]/20"
						>
							<Play class="h-2.5 w-2.5" />
							Load in Benchmark
						</button>
					{/if}
				</div>
				{#if allTasksLoading}
					<div class="flex items-center justify-center py-4">
						<Loader2 class="h-4 w-4 animate-spin text-[var(--text-muted)]" />
					</div>
				{:else if tasksWithoutResultsGrouped.length > 0}
					<div
						class="max-h-64 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5"
					>
						{#each tasksWithoutResultsGrouped as dsGroup (dsGroup.dataset_id)}
							{@const dsKey = `twor:${dsGroup.dataset_id}`}
							<button
								onclick={() => toggleGroup(dsKey)}
								class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
							>
								{#if expandedGroups.has(dsKey)}<ChevronDown
										class="h-3 w-3 shrink-0 text-[var(--text-muted)]"
									/>{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
								<span class="font-medium text-[var(--text-muted)]">{dsGroup.dataset_id}</span>
								<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
									>{dsGroup.taskCount} tasks · {dsGroup.charts.length} charts</span
								>
							</button>
							{#if expandedGroups.has(dsKey)}
								<div class="ml-4 space-y-0.5">
									{#each dsGroup.charts as chartGroup (chartGroup.chart_id)}
										{@const cKey = `twor:${dsGroup.dataset_id}:${chartGroup.chart_id}`}
										<button
											onclick={() => toggleGroup(cKey)}
											class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]"
										>
											{#if expandedGroups.has(cKey)}<ChevronDown
													class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
												/>{:else}<ChevronRight
													class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
												/>{/if}
											<span class="text-[var(--text-primary)]">{chartGroup.chart_id}</span>
											<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
												>{chartGroup.tasks.length} tasks</span
											>
										</button>
										{#if expandedGroups.has(cKey)}
											<div class="ml-6 space-y-0.5">
												{#each chartGroup.tasks as t (t.task_id)}
													<div class="rounded px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
														{t.task_id}
													</div>
												{/each}
											</div>
										{/if}
									{/each}
								</div>
							{/if}
						{/each}
					</div>
				{:else}
					<p class="text-xs text-[var(--text-muted)] italic">All tasks have results</p>
				{/if}
			</div>
		</div>

		<!-- ══════════════════════════════════════════════════════════════ -->
		<!-- Section B: Selected Results Summary (grouped + collapsible)  -->
		<!-- ══════════════════════════════════════════════════════════════ -->
		{#if selectedResults.length > 0}
			<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
				<!-- ── Manual + VLM-Judge (dataset → chart → task) ────────── -->
				<div
					class="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
				>
					<div class="mb-3 flex items-center gap-2">
						<div
							class="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/15"
						>
							<Layers class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
						</div>
						<div class="flex-1">
							<h3 class="text-sm font-semibold text-[var(--text-primary)]">Manual + VLM-Judge</h3>
							<p class="text-xs text-[var(--text-muted)]">{manualVlmResults.length} results</p>
						</div>
						{#if manualVlmResults.length > 0}
							<button
								onclick={() => loadInBenchmark(manualVlmResults)}
								class="flex shrink-0 items-center gap-1 rounded-lg border border-[var(--color-aurora-cyan)]/30 bg-[var(--color-aurora-cyan)]/10 px-2.5 py-1 text-[10px] font-medium text-[var(--color-aurora-cyan)] transition-colors hover:bg-[var(--color-aurora-cyan)]/20"
							>
								<Play class="h-2.5 w-2.5" />
								Load in Benchmark
							</button>
						{/if}
					</div>
					{#if manualVlmGrouped.length > 0}
						<div
							class="max-h-56 flex-1 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5"
						>
							{#each manualVlmGrouped as dsGroup (dsGroup.dataset_id)}
								{@const dsKey = `mv:${dsGroup.dataset_id}`}
								<button
									onclick={() => toggleGroup(dsKey)}
									class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
								>
									{#if expandedGroups.has(dsKey)}<ChevronDown
											class="h-3 w-3 shrink-0 text-[var(--text-muted)]"
										/>{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
									<span class="font-medium text-[var(--color-aurora-cyan)]"
										>{dsGroup.dataset_id}</span
									>
									<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
										>{dsGroup.charts.length} charts · {dsGroup.resultCount} results</span
									>
								</button>
								{#if expandedGroups.has(dsKey)}
									<div class="ml-4 space-y-0.5">
										{#each dsGroup.charts as cGroup (cGroup.chart_id)}
											{@const cKey = `mv:${dsGroup.dataset_id}:${cGroup.chart_id}`}
											<button
												onclick={() => toggleGroup(cKey)}
												class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]"
											>
												{#if expandedGroups.has(cKey)}<ChevronDown
														class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
													/>{:else}<ChevronRight
														class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
													/>{/if}
												<span class="text-[var(--text-primary)]">{cGroup.chart_id}</span>
												<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
													>{cGroup.tasks.length} tasks · {cGroup.resultCount} results</span
												>
											</button>
											{#if expandedGroups.has(cKey)}
												<div class="ml-5 space-y-0.5">
													{#each cGroup.tasks as tGroup (tGroup.task_id)}
														<div class="rounded px-2 py-0.5 text-[11px]">
															<div class="flex items-center justify-between">
																<span class="text-[var(--text-secondary)]">{tGroup.task_id}</span>
																<span class="text-[9px] text-[var(--text-muted)]"
																	>{tGroup.results.length} result{tGroup.results.length !== 1
																		? 's'
																		: ''}</span
																>
															</div>
															{#each tGroup.results as r (resultKey(r))}
																<div class="mt-0.5 ml-2 text-[10px] text-[var(--text-muted)]">
																	{r.model_name}
																</div>
															{/each}
														</div>
													{/each}
												</div>
											{/if}
										{/each}
									</div>
								{/if}
							{/each}
						</div>
					{:else}
						<p class="text-xs text-[var(--text-muted)] italic">
							No results with both manual and VLM-Judge scores
						</p>
					{/if}
				</div>

				<!-- ── Manual Evaluation (dataset → chart → task) ────────── -->
				<div
					class="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
				>
					<div class="mb-3 flex items-center gap-2">
						<div class="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15">
							<Check class="h-4 w-4 text-emerald-400" />
						</div>
						<div class="flex-1">
							<h3 class="text-sm font-semibold text-[var(--text-primary)]">Manual Evaluation</h3>
							<p class="text-xs text-[var(--text-muted)]">{manualResults.length} results</p>
						</div>
						{#if manualResults.length > 0}
							<button
								onclick={() => loadInBenchmark(manualResults)}
								class="flex shrink-0 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-400 transition-colors hover:bg-emerald-500/20"
							>
								<Play class="h-2.5 w-2.5" />
								Load in Benchmark
							</button>
						{/if}
					</div>
					{#if manualGrouped.length > 0}
						<div
							class="max-h-56 flex-1 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5"
						>
							{#each manualGrouped as dsGroup (dsGroup.dataset_id)}
								{@const dsKey = `man:${dsGroup.dataset_id}`}
								<button
									onclick={() => toggleGroup(dsKey)}
									class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
								>
									{#if expandedGroups.has(dsKey)}<ChevronDown
											class="h-3 w-3 shrink-0 text-[var(--text-muted)]"
										/>{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
									<span class="font-medium text-emerald-400">{dsGroup.dataset_id}</span>
									<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
										>{dsGroup.charts.length} charts · {dsGroup.resultCount} results</span
									>
								</button>
								{#if expandedGroups.has(dsKey)}
									<div class="ml-4 space-y-0.5">
										{#each dsGroup.charts as cGroup (cGroup.chart_id)}
											{@const cKey = `man:${dsGroup.dataset_id}:${cGroup.chart_id}`}
											<button
												onclick={() => toggleGroup(cKey)}
												class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]"
											>
												{#if expandedGroups.has(cKey)}<ChevronDown
														class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
													/>{:else}<ChevronRight
														class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
													/>{/if}
												<span class="text-[var(--text-primary)]">{cGroup.chart_id}</span>
												<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
													>{cGroup.tasks.length} tasks · {cGroup.resultCount} results</span
												>
											</button>
											{#if expandedGroups.has(cKey)}
												<div class="ml-5 space-y-0.5">
													{#each cGroup.tasks as tGroup (tGroup.task_id)}
														<div class="rounded px-2 py-0.5 text-[11px]">
															<div class="flex items-center justify-between">
																<span class="text-[var(--text-secondary)]">{tGroup.task_id}</span>
																<span class="text-[9px] text-[var(--text-muted)]"
																	>{tGroup.results.length} result{tGroup.results.length !== 1
																		? 's'
																		: ''}</span
																>
															</div>
															{#each tGroup.results as r (resultKey(r))}
																<div class="mt-0.5 ml-2 text-[10px] text-[var(--text-muted)]">
																	{r.model_name}
																</div>
															{/each}
														</div>
													{/each}
												</div>
											{/if}
										{/each}
									</div>
								{/if}
							{/each}
						</div>
					{:else}
						<p class="text-xs text-[var(--text-muted)] italic">No results with manual scores</p>
					{/if}
				</div>

				<!-- ── VLM-Judge (judge model → dataset → chart → task) ──── -->
				<div
					class="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
				>
					<div class="mb-3 flex items-center gap-2">
						<div class="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15">
							<Eye class="h-4 w-4 text-indigo-400" />
						</div>
						<div class="flex-1">
							<h3 class="text-sm font-semibold text-[var(--text-primary)]">VLM-Judge</h3>
							<p class="text-xs text-[var(--text-muted)]">
								{vlmResults.length} results · {availableVlmJudges.length} judge(s)
							</p>
						</div>
						{#if vlmResults.length > 0}
							<button
								onclick={() => loadInBenchmark(vlmResults)}
								class="flex shrink-0 items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[10px] font-medium text-indigo-400 transition-colors hover:bg-indigo-500/20"
							>
								<Play class="h-2.5 w-2.5" />
								Load in Benchmark
							</button>
						{/if}
					</div>
					{#if vlmGrouped.length > 0}
						<div
							class="max-h-56 flex-1 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5"
						>
							{#each vlmGrouped as judgeGroup (judgeGroup.model)}
								{@const mKey = `vlm:${judgeGroup.model}`}
								<button
									onclick={() => toggleGroup(mKey)}
									class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
								>
									{#if expandedGroups.has(mKey)}<ChevronDown
											class="h-3 w-3 shrink-0 text-[var(--text-muted)]"
										/>{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
									<span class="font-medium text-indigo-400">{judgeGroup.model}</span>
									<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
										>{judgeGroup.datasets.length} datasets · {judgeGroup.resultCount} results</span
									>
								</button>
								{#if expandedGroups.has(mKey)}
									<div class="ml-4 space-y-0.5">
										{#each judgeGroup.datasets as dsGroup (dsGroup.dataset_id)}
											{@const dsKey = `vlm:${judgeGroup.model}:${dsGroup.dataset_id}`}
											<button
												onclick={() => toggleGroup(dsKey)}
												class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]"
											>
												{#if expandedGroups.has(dsKey)}<ChevronDown
														class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
													/>{:else}<ChevronRight
														class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
													/>{/if}
												<span class="text-[var(--text-primary)]">{dsGroup.dataset_id}</span>
												<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
													>{dsGroup.charts.length} charts · {dsGroup.resultCount} results</span
												>
											</button>
											{#if expandedGroups.has(dsKey)}
												<div class="ml-4 space-y-0.5">
													{#each dsGroup.charts as cGroup (cGroup.chart_id)}
														{@const cKey = `vlm:${judgeGroup.model}:${dsGroup.dataset_id}:${cGroup.chart_id}`}
														<button
															onclick={() => toggleGroup(cKey)}
															class="flex w-full items-center gap-1.5 rounded-md px-2 py-0.5 text-left text-[11px] hover:bg-[var(--bg-hover)]"
														>
															{#if expandedGroups.has(cKey)}<ChevronDown
																	class="h-2 w-2 shrink-0 text-[var(--text-muted)]"
																/>{:else}<ChevronRight
																	class="h-2 w-2 shrink-0 text-[var(--text-muted)]"
																/>{/if}
															<span class="text-[var(--text-secondary)]">{cGroup.chart_id}</span>
															<span class="ml-auto shrink-0 text-[9px] text-[var(--text-muted)]"
																>{cGroup.tasks.length} tasks · {cGroup.resultCount} results</span
															>
														</button>
														{#if expandedGroups.has(cKey)}
															<div class="ml-5 space-y-0.5">
																{#each cGroup.tasks as tGroup (tGroup.task_id)}
																	<div
																		class="flex items-center justify-between rounded px-2 py-0.5 text-[10px]"
																	>
																		<div>
																			<span class="text-[var(--text-secondary)]"
																				>{tGroup.task_id}</span
																			>
																			{#each tGroup.results as r (resultKey(r))}
																				<span class="ml-1 text-[var(--text-muted)]"
																					>({r.model_name})</span
																				>
																			{/each}
																		</div>
																		<span class="shrink-0 text-[9px] text-[var(--text-muted)]"
																			>{tGroup.results.length}</span
																		>
																	</div>
																{/each}
															</div>
														{/if}
													{/each}
												</div>
											{/if}
										{/each}
									</div>
								{/if}
							{/each}
						</div>
					{:else}
						<p class="text-xs text-[var(--text-muted)] italic">No results with VLM-Judge scores</p>
					{/if}
				</div>

				<!-- ── No Score Present (dataset → chart → task) ─────────── -->
				<div
					class="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
				>
					<div class="mb-3 flex items-center gap-2">
						<div class="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15">
							<BarChart3 class="h-4 w-4 text-amber-400" />
						</div>
						<div class="flex-1">
							<h3 class="text-sm font-semibold text-[var(--text-primary)]">No Score Present</h3>
							<p class="text-xs text-[var(--text-muted)]">{otherResults.length} results</p>
						</div>
						{#if otherResults.length > 0}
							<button
								onclick={() => loadInBenchmark(otherResults)}
								class="flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-medium text-amber-400 transition-colors hover:bg-amber-500/20"
							>
								<Play class="h-2.5 w-2.5" />
								Load in Benchmark
							</button>
						{/if}
					</div>
					{#if otherGrouped.length > 0}
						<div
							class="max-h-56 flex-1 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5"
						>
							{#each otherGrouped as dsGroup (dsGroup.dataset_id)}
								{@const dsKey = `ns:${dsGroup.dataset_id}`}
								<button
									onclick={() => toggleGroup(dsKey)}
									class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
								>
									{#if expandedGroups.has(dsKey)}<ChevronDown
											class="h-3 w-3 shrink-0 text-[var(--text-muted)]"
										/>{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
									<span class="font-medium text-amber-400">{dsGroup.dataset_id}</span>
									<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
										>{dsGroup.charts.length} charts · {dsGroup.resultCount} results</span
									>
								</button>
								{#if expandedGroups.has(dsKey)}
									<div class="ml-4 space-y-0.5">
										{#each dsGroup.charts as cGroup (cGroup.chart_id)}
											{@const cKey = `ns:${dsGroup.dataset_id}:${cGroup.chart_id}`}
											<button
												onclick={() => toggleGroup(cKey)}
												class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]"
											>
												{#if expandedGroups.has(cKey)}<ChevronDown
														class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
													/>{:else}<ChevronRight
														class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]"
													/>{/if}
												<span class="text-[var(--text-primary)]">{cGroup.chart_id}</span>
												<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]"
													>{cGroup.tasks.length} tasks · {cGroup.resultCount} results</span
												>
											</button>
											{#if expandedGroups.has(cKey)}
												<div class="ml-5 space-y-0.5">
													{#each cGroup.tasks as tGroup (tGroup.task_id)}
														<div class="rounded px-2 py-0.5 text-[11px]">
															<div class="flex items-center justify-between">
																<span class="text-[var(--text-secondary)]">{tGroup.task_id}</span>
																<span class="text-[9px] text-[var(--text-muted)]"
																	>{tGroup.results.length} result{tGroup.results.length !== 1
																		? 's'
																		: ''}</span
																>
															</div>
															{#each tGroup.results as r (resultKey(r))}
																<div class="mt-0.5 ml-2 text-[10px] text-[var(--text-muted)]">
																	{r.model_name}
																</div>
															{/each}
														</div>
													{/each}
												</div>
											{/if}
										{/each}
									</div>
								{/if}
							{/each}
						</div>
					{:else}
						<p class="text-xs text-[var(--text-muted)] italic">No results without scores</p>
					{/if}
				</div>
			</div>

			<!-- ══════════════════════════════════════════════════════════════ -->
			<!-- Section C: Visualizations                                    -->
			<!-- ══════════════════════════════════════════════════════════════ -->
			<div class="space-y-4">
				<!-- Export CSV -->
				<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
					<div class="flex items-center justify-between">
						<div class="flex items-center gap-3">
							<div
								class="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/15"
							>
								<Download class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
							</div>
							<div>
								<h2 class="text-sm font-semibold text-[var(--text-primary)]">
									Export Results as CSV
								</h2>
								<p class="text-xs text-[var(--text-muted)]">
									{aggregationResults.length} row{aggregationResults.length !== 1 ? 's' : ''} (same set
									as score charts
									{#if !includeRenderErrors && selectedResults.length !== aggregationResults.length}
										; {selectedResults.length - aggregationResults.length} render-error row{selectedResults.length -
											aggregationResults.length !==
										1
											? 's'
											: ''} excluded
									{/if})
								</p>
							</div>
						</div>
						<button
							onclick={exportCsv}
							disabled={aggregationResults.length === 0}
							class="flex items-center gap-1.5 rounded-lg border border-[var(--color-aurora-cyan)]/30 bg-[var(--color-aurora-cyan)]/10 px-3.5 py-1.5 text-xs font-medium text-[var(--color-aurora-cyan)] transition-colors hover:bg-[var(--color-aurora-cyan)]/20 disabled:cursor-not-allowed disabled:opacity-40"
						>
							<Download class="h-3.5 w-3.5" />
							Download CSV
						</button>
					</div>
				</div>

				<!-- Select Evaluators (manual + VLM-Judge; drives charts, agreement filter, CSV) -->
				<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
					<button
						type="button"
						onclick={() => (selectEvaluatorsExpanded = !selectEvaluatorsExpanded)}
						class="flex w-full items-center justify-between px-6 py-4"
					>
						<div class="flex items-center gap-2">
							<Users class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
							<h2 class="text-sm font-semibold text-[var(--text-primary)]">Select Evaluators</h2>
						</div>
						{#if selectEvaluatorsExpanded}
							<ChevronDown class="h-4 w-4 text-[var(--text-muted)]" />
						{:else}
							<ChevronRight class="h-4 w-4 text-[var(--text-muted)]" />
						{/if}
					</button>
					{#if selectEvaluatorsExpanded}
						<div class="space-y-5 border-t border-[var(--border-subtle)] px-6 py-5">
							<div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
								<div class="min-w-0 flex-1">
									<p
										class="text-[11px] font-medium tracking-wider text-[var(--text-muted)] uppercase"
									>
										Manual &amp; VLM sample mode
									</p>
									<p class="mt-1 text-xs text-[var(--text-muted)]">
										<span class="font-medium text-[var(--text-secondary)]">Mean per result</span>
										collapses selected manual evaluators and VLM judges to one scalar per rubric per row.
										<span class="font-medium text-[var(--text-secondary)]">All scores</span> uses every
										included evaluation as its own sample.
									</p>
								</div>
								<div
									class="flex shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5"
								>
									<button
										type="button"
										onclick={() => (evaluatorSampleMode = 'mean')}
										class="rounded-md px-3 py-1.5 text-xs font-medium transition-all
											{evaluatorSampleMode === 'mean'
											? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
											: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
									>
										Mean per result
									</button>
									<button
										type="button"
										onclick={() => (evaluatorSampleMode = 'all')}
										class="rounded-md px-3 py-1.5 text-xs font-medium transition-all
											{evaluatorSampleMode === 'all'
											? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
											: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
									>
										All scores
									</button>
								</div>
							</div>

							{#if allEvaluatorIds.length > 0}
								<div>
									<div class="mb-2 flex items-center justify-between">
										<h3
											class="text-xs font-medium tracking-wider text-[var(--text-muted)] uppercase"
										>
											Manual evaluators
										</h3>
										<div class="flex gap-2">
											<button
												type="button"
												onclick={() => (filterEvaluators = [...allEvaluatorIds])}
												class="text-[10px] text-[var(--color-aurora-cyan)] hover:underline"
											>
												All
											</button>
											<button
												type="button"
												onclick={() => (filterEvaluators = [])}
												class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
											>
												Clear
											</button>
										</div>
									</div>
									<div class="flex flex-wrap gap-1.5">
										{#each allEvaluatorIds as eid (eid)}
											{@const active = filterEvaluators.includes(eid)}
											<button
												type="button"
												onclick={() => (filterEvaluators = toggleFilter(filterEvaluators, eid))}
												class="rounded-md border px-2.5 py-1 font-mono text-xs transition-all
													{active
													? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
													: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
											>
												{eid.length > 12 ? eid.slice(0, 12) + '...' : eid}
											</button>
										{/each}
									</div>
								</div>
							{/if}

							{#if availableVlmJudges.length > 0}
								<div>
									<div class="mb-2 flex items-center justify-between">
										<h3
											class="text-xs font-medium tracking-wider text-[var(--text-muted)] uppercase"
										>
											VLM-Judge models
										</h3>
										<div class="flex gap-2">
											<button
												type="button"
												onclick={() => (filterVlmJudges = [...availableVlmJudges])}
												class="text-[10px] text-[var(--color-aurora-cyan)] hover:underline"
											>
												All
											</button>
											<button
												type="button"
												onclick={() => (filterVlmJudges = [])}
												class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
											>
												Clear
											</button>
										</div>
									</div>
									<div class="flex flex-wrap gap-1.5">
										{#each availableVlmJudges as judge (judge)}
											{@const active = filterVlmJudges.includes(judge)}
											<button
												type="button"
												onclick={() => (filterVlmJudges = toggleFilter(filterVlmJudges, judge))}
												class="max-w-full truncate rounded-md border px-2.5 py-1 text-left text-xs transition-all
													{active
													? 'border-indigo-500/50 bg-indigo-500/10 text-indigo-400'
													: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
												title={judge}
											>
												{judge.length > 28 ? judge.slice(0, 28) + '...' : judge}
											</button>
										{/each}
									</div>
								</div>
							{/if}
						</div>
					{/if}
				</div>

				{#if manualAgreement}
					<AgreementMetricsSection
						title="Inter-Rater Agreement"
						agreement={manualAgreement}
						{chartTheme}
						heatmapExportFilename="inter-rater-agreement-heatmap"
					/>
				{/if}
				{#if vlmAgreement}
					<AgreementMetricsSection
						title="Inter-VLM Agreement"
						agreement={vlmAgreement}
						{chartTheme}
						raterPlural="VLM judges"
						heatmapExportFilename="inter-vlm-agreement-heatmap"
					/>
				{/if}

				<VlmJudgeVsManualSection
					rubrics={vlmVsManualRubrics}
					title={vlmVsManualSectionTitle}
					description={vlmVsManualSectionDesc}
				/>

				<!-- Aggregation: score level + render-error rows -->
				<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
					<h3 class="text-sm font-semibold text-[var(--text-primary)]">Score Aggregation</h3>
					<div class="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
						<div class="min-w-0 flex-1">
							<p class="text-[11px] font-medium tracking-wider text-[var(--text-muted)] uppercase">
								How scores combine
							</p>
							<p class="mt-1 text-xs text-[var(--text-muted)]">
								{aggregateByModel
									? 'Per-model means: scores are averaged within each model first, then distributions are over model-level means'
									: 'Raw scores: every individual (task \u00D7 model \u00D7 config) score is used directly'}
							</p>
						</div>
						<div
							class="flex shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5"
						>
							<button
								onclick={() => (aggregateByModel = true)}
								class="rounded-md px-3 py-1.5 text-xs font-medium transition-all
									{aggregateByModel
									? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
							>
								Mean-of-model-means
							</button>
							<button
								onclick={() => (aggregateByModel = false)}
								class="rounded-md px-3 py-1.5 text-xs font-medium transition-all
									{!aggregateByModel
									? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
							>
								Raw scores
							</button>
						</div>
					</div>
					<div
						class="mt-4 flex flex-col gap-4 border-t border-[var(--border-subtle)] pt-4 lg:flex-row lg:items-start lg:justify-between"
					>
						<div class="min-w-0 flex-1">
							<p class="text-[11px] font-medium tracking-wider text-[var(--text-muted)] uppercase">
								Rendering errors
							</p>
							<p class="mt-1 text-xs text-[var(--text-muted)]">
								{includeRenderErrors
									? 'Rows with output or input render failures stay in charts, agreement, VLM vs manual, and CSV.'
									: 'Rows with a non-empty output_render_error or any input_render_errors entry are dropped from charts, agreement, VLM vs manual, and CSV.'}
							</p>
						</div>
						<div
							class="flex shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5"
						>
							<button
								onclick={() => (includeRenderErrors = true)}
								class="rounded-md px-3 py-1.5 text-xs font-medium transition-all
									{includeRenderErrors
									? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
							>
								Include errors
							</button>
							<button
								onclick={() => (includeRenderErrors = false)}
								class="rounded-md px-3 py-1.5 text-xs font-medium transition-all
									{!includeRenderErrors
									? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
							>
								Exclude errors
							</button>
						</div>
					</div>
				</div>

				<!-- Chart 1: Dimension Impact -->
				<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
					<div class="mb-4 flex flex-col gap-3">
						<div class="flex items-start justify-between gap-4">
							<div class="min-w-0 flex-1">
								<h2 class="text-base font-semibold text-[var(--text-primary)]">Dimension Impact</h2>
								<p class="text-xs text-[var(--text-muted)]">
									{aggregateByModel
										? 'Mean-of-model-means per rubric with 95% CI across models'
										: 'Mean of all raw scores per rubric with 95% CI across individual results'}
									{#if !includeRenderErrors}
										<span> (render-error rows excluded)</span>
									{/if}
								</p>
							</div>
							<div class="flex shrink-0 flex-wrap items-center justify-end gap-2 pt-0.5">
								<span class="text-xs font-medium text-[var(--text-muted)]">Color by</span>
								<button
									type="button"
									onclick={() => (dimensionImpactColorBy = 'rubric')}
									class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-all
										{dimensionImpactColorBy === 'rubric'
										? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)] shadow-[var(--color-aurora-cyan)]/10 shadow-sm'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]'}"
								>
									Rubric
								</button>
								<button
									type="button"
									onclick={() => (dimensionImpactColorBy = 'feature')}
									class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-all
										{dimensionImpactColorBy === 'feature'
										? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)] shadow-[var(--color-aurora-cyan)]/10 shadow-sm'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]'}"
								>
									Feature
								</button>
							</div>
						</div>
						<div class="flex flex-wrap gap-1.5">
							{#each Object.entries(DIMENSION_LABELS) as [key, label] (key)}
								{@const active = selectedDimension === key}
								<button
									onclick={() => (selectedDimension = key as DimensionKey)}
									class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-all
										{active
										? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)] shadow-[var(--color-aurora-cyan)]/10 shadow-sm'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]'}"
								>
									{label}
								</button>
							{/each}
						</div>
					</div>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">
								Manual Evaluation
							</h3>
							<D3Chart
								spec={dimImpactManualSpec}
								height="420px"
								exportFilename="dimension-impact-manual"
							/>
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">
								VLM-Judge · {vlmChartSubtitle}
							</h3>
							<D3Chart
								spec={dimImpactVlmSpec}
								height="420px"
								exportFilename="dimension-impact-vlm"
							/>
						</div>
					</div>
					<h3 class="mt-6 mb-2 text-center text-xs font-medium text-[var(--text-muted)]">
						Score Distribution (Violin)
					</h3>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">
								Manual Evaluation
							</h3>
							<D3Chart
								spec={dimImpactManualViolinSpec}
								height="420px"
								exportFilename="dimension-impact-manual-violin"
							/>
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">
								VLM-Judge · {vlmChartSubtitle}
							</h3>
							<D3Chart
								spec={dimImpactVlmViolinSpec}
								height="420px"
								exportFilename="dimension-impact-vlm-violin"
							/>
						</div>
					</div>
					<h3 class="mt-6 mb-2 text-center text-xs font-medium text-[var(--text-muted)]">
						Score Distribution (Box Plot)
					</h3>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">
								Manual Evaluation
							</h3>
							<D3Chart
								spec={dimImpactManualBoxplotSpec}
								height="420px"
								exportFilename="dimension-impact-manual-boxplot"
							/>
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">
								VLM-Judge · {vlmChartSubtitle}
							</h3>
							<D3Chart
								spec={dimImpactVlmBoxplotSpec}
								height="420px"
								exportFilename="dimension-impact-vlm-boxplot"
							/>
						</div>
					</div>
					<div class="mt-8 flex justify-center border-t border-[var(--border-subtle)] pt-8">
						<RubricScoreFacetHeatmaps
							model={rubricScoreFacetModel}
							rubricColors={CHART_SERIES_COLORS}
							heatmapColorBy={dimensionImpactColorBy}
							{isDark}
							dimensionTitle={DIMENSION_LABELS[selectedDimension]}
							exportFilename={`rubric-facet-heatmap-${selectedDimension}`}
						/>
					</div>
					<div class="mt-8 border-t border-[var(--border-subtle)] pt-8">
						<h3 class="mb-2 text-center text-xs font-medium text-[var(--text-muted)]">
							Score composition (stacked bars)
						</h3>
						<RubricScoreFacetStackedBars
							model={rubricScoreFacetModel}
							rubricColors={CHART_SERIES_COLORS}
							heatmapColorBy={dimensionImpactColorBy}
							{isDark}
							dimensionTitle={DIMENSION_LABELS[selectedDimension]}
							exportFilename={`rubric-facet-stacked-${selectedDimension}`}
							vlmBandTitle={`VLM-Judge · ${vlmChartSubtitle}`}
						/>
					</div>
				</div>

				<!-- Performance vs published token price -->
				<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
					<div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
						<div class="min-w-0 flex-1">
							<h2 class="text-base font-semibold text-[var(--text-primary)]">
								Rubric Performance vs Token Price
							</h2>
							<p class="mt-1 max-w-3xl text-xs text-[var(--text-muted)]">
								The x-axis is the unweighted average of the current published input and output token
								rates. It does not use observed token counts.
							</p>
						</div>
						<div
							class="flex shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5"
						>
							<button
								type="button"
								onclick={() => (performanceCostSource = 'manual')}
								aria-pressed={performanceCostSource === 'manual'}
								class="rounded-md px-3 py-1.5 text-xs font-medium transition-all
									{performanceCostSource === 'manual'
									? 'bg-emerald-500/15 text-emerald-400 shadow-sm'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
							>
								Manual Evaluation
							</button>
							<button
								type="button"
								onclick={() => (performanceCostSource = 'vlm')}
								aria-pressed={performanceCostSource === 'vlm'}
								class="rounded-md px-3 py-1.5 text-xs font-medium transition-all
									{performanceCostSource === 'vlm'
									? 'bg-indigo-500/15 text-indigo-400 shadow-sm'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
							>
								VLM-Judge
							</button>
						</div>
					</div>

					{#if performancePriceData.unpricedModels.length > 0}
						<div
							class="mb-4 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-400"
						>
							<span class="font-medium">No published pricing:</span>
							{performancePriceData.unpricedModels.join(', ')}
						</div>
					{/if}

					<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
						{#each performanceCostSpecs as chart (chart.rubric)}
							<div class="min-w-0">
								<h3 class="mb-1 text-center text-xs font-semibold text-[var(--text-secondary)]">
									{chart.rubric}
								</h3>
								<D3Chart
									spec={chart.spec}
									height="340px"
									exportFilename={`performance-cost-${performanceCostSource}-${chart.rubric.toLowerCase()}`}
								/>
							</div>
						{/each}
					</div>
				</div>

				<!-- Chart 2: Model Comparison -->
				<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
					<div class="mb-4">
						<h2 class="text-base font-semibold text-[var(--text-primary)]">
							Model Performance Comparison
						</h2>
						<p class="text-xs text-[var(--text-muted)]">
							Per-model rubric scores with 95% CI across tasks
							{#if !includeRenderErrors}
								<span> (render-error rows excluded)</span>
							{/if}
						</p>
					</div>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">
								Manual Evaluation
							</h3>
							<D3Chart
								spec={modelCompManualSpec}
								height="420px"
								exportFilename="model-comparison-manual"
							/>
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">
								VLM-Judge · {vlmChartSubtitle}
							</h3>
							<D3Chart
								spec={modelCompVlmSpec}
								height="420px"
								exportFilename="model-comparison-vlm"
							/>
						</div>
					</div>
					<h3 class="mt-6 mb-2 text-center text-xs font-medium text-[var(--text-muted)]">
						Score Distribution (Violin)
					</h3>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">
								Manual Evaluation
							</h3>
							<D3Chart
								spec={modelCompManualViolinSpec}
								height="420px"
								exportFilename="model-comparison-manual-violin"
							/>
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">
								VLM-Judge · {vlmChartSubtitle}
							</h3>
							<D3Chart
								spec={modelCompVlmViolinSpec}
								height="420px"
								exportFilename="model-comparison-vlm-violin"
							/>
						</div>
					</div>
					<h3 class="mt-6 mb-2 text-center text-xs font-medium text-[var(--text-muted)]">
						Score Distribution (Box Plot)
					</h3>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">
								Manual Evaluation
							</h3>
							<D3Chart
								spec={modelCompManualBoxplotSpec}
								height="420px"
								exportFilename="model-comparison-manual-boxplot"
							/>
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">
								VLM-Judge · {vlmChartSubtitle}
							</h3>
							<D3Chart
								spec={modelCompVlmBoxplotSpec}
								height="420px"
								exportFilename="model-comparison-vlm-boxplot"
							/>
						</div>
					</div>
					<div class="mt-8 border-t border-[var(--border-subtle)] pt-8">
						<div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
							<div class="min-w-0">
								<h3 class="text-center text-xs font-medium text-[var(--text-muted)] sm:text-left">
									Rubric score distribution by model (Human vs VLM-Judge)
								</h3>
							</div>
							<div class="flex shrink-0 flex-wrap items-center justify-center gap-2 sm:justify-end">
								<span class="text-xs font-medium text-[var(--text-muted)]">Color by</span>
								<button
									type="button"
									onclick={() => (modelCompHeatmapColorBy = 'rubric')}
									class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-all
										{modelCompHeatmapColorBy === 'rubric'
										? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)] shadow-[var(--color-aurora-cyan)]/10 shadow-sm'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]'}"
								>
									Rubric
								</button>
								<button
									type="button"
									onclick={() => (modelCompHeatmapColorBy = 'feature')}
									class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-all
										{modelCompHeatmapColorBy === 'feature'
										? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)] shadow-[var(--color-aurora-cyan)]/10 shadow-sm'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]'}"
								>
									Feature
								</button>
							</div>
						</div>
						<div class="flex justify-center">
							<RubricScoreFacetHeatmaps
								model={modelScoreFacetModel}
								rubricColors={CHART_SERIES_COLORS}
								heatmapColorBy={modelCompHeatmapColorBy}
								{isDark}
								dimensionTitle="Model"
								exportFilename="model-performance-rubric-facet-heatmap"
							/>
						</div>
					</div>
					<div class="mt-8 border-t border-[var(--border-subtle)] pt-8">
						<h3 class="mb-2 text-center text-xs font-medium text-[var(--text-muted)]">
							Score composition (stacked bars)
						</h3>
						<RubricScoreFacetStackedBars
							model={modelScoreFacetModel}
							rubricColors={CHART_SERIES_COLORS}
							heatmapColorBy={modelCompHeatmapColorBy}
							{isDark}
							dimensionTitle="Model"
							exportFilename="model-performance-rubric-facet-stacked"
							vlmBandTitle={`VLM-Judge · ${vlmChartSubtitle}`}
						/>
					</div>
				</div>
			</div>
		{:else if !analysisState.loading}
			<div
				class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center"
			>
				<BarChart3 class="mx-auto h-10 w-10 text-[var(--text-muted)] opacity-40" />
				<p class="mt-3 text-sm text-[var(--text-muted)]">
					No results selected. Adjust filters or switch to manual selection.
				</p>
			</div>
		{/if}
	{:else if !analysisState.loading && analysisState.results.length === 0}
		<div
			class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center"
		>
			<BarChart3 class="mx-auto h-10 w-10 text-[var(--text-muted)] opacity-40" />
			<p class="mt-3 text-sm text-[var(--text-muted)]">
				No benchmark results found. Run some benchmarks first.
			</p>
		</div>
	{/if}
</div>
