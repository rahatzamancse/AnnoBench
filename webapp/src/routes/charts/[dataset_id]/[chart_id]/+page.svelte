<script lang="ts">
	import { page } from '$app/state';
	import {
		ArrowLeft,
		Image,
		Code,
		FileBraces,
		Sparkles,
		FileQuestionMark,
		ChevronLeft,
		ChevronRight,
		Target,
		Gauge,
		FileOutput,
		Eye,
		EyeOff,
		History,
		Loader2,
		Clock,
		BarChart3,
		Users
	} from 'lucide-svelte';
	import { API_BASE, datasetApiBase, getTagColor, getTagLabel, groupTagsByPrefix, lightbox, formatSeconds, formatTimestamp, getCodeLanguage } from '$lib/utils';
	import {
		chartsState,
		datasetsState,
		loadCharts,
		selectDataset,
		submitManualEvaluation,
		deleteManualEvaluation,
		loadAnalysisResults,
		analysisState,
		themeState,
		hydrateResultsWithInputCode,
		type TaskInfo,
		type TaskResult,
		type ManualEvaluationResponse,
		type ChartDescriptionEntry,
		type AnalysisResult,
		scoringRubricsState,
		loadScoringRubrics,
		configState,
		loadConfig,
		participantState,
		initParticipantId
	} from '$lib/stores.svelte';
	import CodeViewer from '$lib/components/CodeViewer.svelte';
	import ChartRenderer from '$lib/components/ChartRenderer.svelte';
	import TaskResultRow from '$lib/components/TaskResultRow.svelte';
	import ManualEvaluator from '$lib/components/ManualEvaluator.svelte';
	import EChart from '$lib/components/EChart.svelte';
	import type { EChartsOption } from 'echarts';
	import { DIMENSION_LABELS, type DimensionKey } from '$lib/constants';

	let datasetId = $derived(page.params.dataset_id ?? '');
	let chartId = $derived(page.params.chart_id ?? '');
	let chartApiBase = $derived(datasetId ? datasetApiBase(datasetId) : '');
	let chartData = $state<{
		chart_id: string;
		metadata: Record<string, unknown>;
		formats: Record<string, { type: string; content?: string; url?: string; path?: string }>;
	} | null>(null);
	let tasks = $state<TaskInfo[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let selectedFormat = $state<string | null>(null);
	let showPreview = $state(true);

	// Run history: past runs that included this chart
	type HistoryRun = {
		run_id: string;
		model_info: { model_name?: string; [key: string]: unknown };
		benchmark_config: Record<string, unknown>;
		timestamp: string;
		duration_seconds: number;
		dataset_id?: string | null;
		task_results: TaskResult[];
	};
	let historyRuns = $state<HistoryRun[]>([]);
	let historyLoading = $state(false);
	let historyError = $state<string | null>(null);
	let manualEvalTask = $state<TaskResult | null>(null);
	let manualEvalModelInfo = $state<Record<string, unknown> | null>(null);
	let manualEvalBenchmarkConfig = $state<Record<string, unknown> | null>(null);
	let manualEvalRunId = $state('');
	let submittingManualEval = $state<string | null>(null);

	// Formats that can be rendered as charts
	const renderableFormats = ['svg', 'vegalite', 'vega', 'd3', 'ggplot2'] as const;
	type RenderableFormat = (typeof renderableFormats)[number];

	function isRenderable(format: string): format is RenderableFormat {
		return renderableFormats.includes(format as RenderableFormat);
	}

	initParticipantId();
	loadScoringRubrics();
	loadConfig();

	// Sync global state when datasetId from URL changes (ChartRenderer uses datasetsState)
	$effect(() => {
		if (datasetId) {
			selectDataset(datasetId);
		}
	});

	// Load chart data when chartApiBase and chartId are available
	$effect(() => {
		if (chartApiBase && chartId) {
			loadChartData();
		}
	});

	// Ensure chart list is available for previous/next navigation.
	$effect(() => {
		if (datasetId && chartsState.charts.length === 0 && !chartsState.loading) {
			loadCharts();
		}
	});

	// Load run history for this chart when chartId and datasetId are available
	$effect(() => {
		if (chartId && datasetId) {
			loadHistoryRuns();
		}
	});

	async function loadHistoryRuns() {
		if (!chartId || !datasetId) return;
		historyLoading = true;
		historyError = null;
		try {
			const response = await fetch(
				`${API_BASE}/benchmark/runs/by-chart?chart_id=${encodeURIComponent(chartId)}&dataset_id=${encodeURIComponent(datasetId)}&limit=50`
			);
			if (!response.ok) throw new Error('Failed to load run history');
			const data = await response.json();
			const runs: HistoryRun[] = data.runs ?? [];
			for (const run of runs) {
				run.task_results = await hydrateResultsWithInputCode(run.task_results);
			}
			historyRuns = runs;
		} catch (e) {
			historyError = e instanceof Error ? e.message : 'Unknown error';
			historyRuns = [];
		} finally {
			historyLoading = false;
		}
	}

	function openManualEval(
		result: TaskResult,
		modelInfo: Record<string, unknown>,
		benchmarkConfig: Record<string, unknown>,
		runId = ''
	) {
		manualEvalTask = result;
		manualEvalModelInfo = modelInfo;
		manualEvalBenchmarkConfig = benchmarkConfig;
		manualEvalRunId = runId;
	}

	function closeManualEvalModal() {
		manualEvalTask = null;
		manualEvalModelInfo = null;
		manualEvalBenchmarkConfig = null;
		manualEvalRunId = '';
	}

	async function handleManualEvalSubmit(
		result: TaskResult,
		modelInfo: Record<string, unknown>,
		benchmarkConfig: Record<string, unknown>,
		responses: ManualEvaluationResponse[],
		notes?: string
	) {
		const key = `${result.chart_id}-${result.task_id}`;
		submittingManualEval = key;
		try {
			const submitResult = await submitManualEvaluation(
				manualEvalRunId,
				result.dataset_id ?? datasetId ?? 'unknown',
				result.chart_id,
				result.task_id,
				modelInfo,
				benchmarkConfig,
				participantState.participantId,
				responses,
				undefined,
				notes
			);
			if (submitResult.success) {
				closeManualEvalModal();
				await loadHistoryRuns();
				await loadChartResults();
			}
		} finally {
			submittingManualEval = null;
		}
	}

	async function handleDeleteManualEval(
		result: TaskResult,
		modelInfo: Record<string, unknown>,
		benchmarkConfig: Record<string, unknown>,
		runId = ''
	) {
		if (!participantState.participantId) return;
		const res = await deleteManualEvaluation(
			runId,
			result.dataset_id ?? datasetId ?? 'unknown',
			result.chart_id,
			result.task_id,
			modelInfo,
			benchmarkConfig,
			participantState.participantId
		);
		if (res.success) {
			await loadHistoryRuns();
			await loadChartResults();
		}
	}

	async function loadChartData() {
		if (!chartApiBase || !chartId) return;
		loading = true;
		error = null;

		try {
			const [chartResponse, tasksResponse] = await Promise.all([
				fetch(`${chartApiBase}/charts/${chartId}`),
				fetch(`${chartApiBase}/charts/${chartId}/tasks`)
			]);

			if (!chartResponse.ok) throw new Error('Failed to load chart');
			if (!tasksResponse.ok) throw new Error('Failed to load tasks');

			chartData = await chartResponse.json();
			tasks = await tasksResponse.json();

			// Select first format
			if (chartData && Object.keys(chartData.formats).length > 0) {
				selectedFormat = Object.keys(chartData.formats)[0];
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Unknown error';
		} finally {
			loading = false;
		}
	}

	function getFormatIcon(format: string) {
		switch (format) {
			case 'raster':
				return Image;
			case 'svg':
			case 'd3':
			case 'ggplot2':
				return Code;
			case 'vegalite':
			case 'vega':
				return FileBraces;
			default:
				return FileBraces;
		}
	}

	let selectedTaskTags = $state<Set<string>>(new Set());

	function toggleTaskTag(tag: string) {
		const next = new Set(selectedTaskTags);
		if (next.has(tag)) next.delete(tag);
		else next.add(tag);
		selectedTaskTags = next;
	}

	function clearTaskTags() {
		selectedTaskTags = new Set();
	}

	const allTaskTags = $derived.by(() => {
		const s = new Set<string>();
		for (const t of tasks) {
			for (const tag of t.tags ?? []) s.add(tag);
		}
		return [...s];
	});
	const taskTagGroups = $derived(groupTagsByPrefix(allTaskTags));

	function taskMatchesTags(task: TaskInfo): boolean {
		if (selectedTaskTags.size === 0) return true;
		const taskTags = new Set(task.tags ?? []);
		for (const tag of selectedTaskTags) {
			if (!taskTags.has(tag)) return false;
		}
		return true;
	}

	const qaTasks = $derived(tasks.filter(t => t.task_type !== 'annotation' && taskMatchesTags(t)));
	const annotationTasks = $derived(tasks.filter(t => t.task_type === 'annotation' && taskMatchesTags(t)));
	const totalFiltered = $derived(qaTasks.length + annotationTasks.length);

	const DESC_LEVEL_COLORS = [
		'var(--color-aurora-cyan)',
		'var(--color-aurora-green)',
		'var(--color-aurora-amber)',
		'var(--color-aurora-purple)'
	];

	function descLevelColor(_level: string, index: number): string {
		return DESC_LEVEL_COLORS[index % DESC_LEVEL_COLORS.length] ?? 'rgb(255 255 255 / 0.5)';
	}

	const chartDescriptions = $derived(
		(chartData?.metadata?.chart_descriptions ?? []) as ChartDescriptionEntry[]
	);

	const orderedChartIds = $derived(chartsState.charts.map((chart) => chart.chart_id));
	const currentChartIndex = $derived(orderedChartIds.indexOf(chartId));
	const previousChartId = $derived(
		currentChartIndex > 0 ? orderedChartIds[currentChartIndex - 1] : null
	);
	const nextChartId = $derived(
		currentChartIndex >= 0 && currentChartIndex < orderedChartIds.length - 1
			? orderedChartIds[currentChartIndex + 1]
			: null
	);

	// ── Analysis: load results for visualizations ────────────────────
	$effect(() => {
		if (chartId && datasetId && analysisState.results.length === 0 && !analysisState.loading) {
			loadAnalysisResults();
		}
	});

	const chartAnalysisResults = $derived(
		analysisState.results.filter((r) => r.chart_id === chartId && r.dataset_id === datasetId)
	);

	// ── Theme-aware chart colors ─────────────────────────────────────
	const isDark = $derived(themeState.value === 'dark');
	const chartColorPalette = $derived({
		textPrimary: isDark ? '#e2e8f0' : '#1e293b',
		textSecondary: isDark ? 'rgba(255,255,255,0.75)' : '#475569',
		textMuted: isDark ? 'rgba(255,255,255,0.45)' : '#94a3b8',
		gridLine: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
		axisLine: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
		tooltipBg: isDark ? 'rgba(15,15,25,0.95)' : 'rgba(255,255,255,0.97)',
		tooltipBorder: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
		tooltipText: isDark ? '#e2e8f0' : '#1e293b'
	});

	// ── Dimension & VLM selector ─────────────────────────────────────
	let selectedDimension = $state<DimensionKey>('input_output');
	let selectedVlmJudge = $state<string>('');

	const RUBRIC_COLORS = ['#4269d0', '#efb118', '#ff725c', '#6cc5b0', '#3ca951'];

	// ── Statistics ────────────────────────────────────────────────────
	function mean(arr: number[]): number {
		if (arr.length === 0) return 0;
		return arr.reduce((s, v) => s + v, 0) / arr.length;
	}

	function stddev(arr: number[]): number {
		if (arr.length <= 1) return 0;
		const m = mean(arr);
		return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1));
	}

	function ci95(arr: number[]): number {
		if (arr.length <= 1) return 0;
		return 1.96 * (stddev(arr) / Math.sqrt(arr.length));
	}

	// ── Score extractors ─────────────────────────────────────────────
	function getManualScores(r: AnalysisResult): Record<string, number> | null {
		const evals = r.manual_evaluations;
		if (!evals || Object.keys(evals).length === 0) return null;
		const taskType = r.task_type ?? 'qa';
		const rubric = scoringRubricsState.rubrics?.[taskType];
		const kwById: Record<string, string> = {};
		if (rubric) {
			for (const q of rubric) kwById[q.keyword.toLowerCase().replace(/ /g, '_')] = q.keyword;
		}
		const sums: Record<string, number> = {};
		const counts: Record<string, number> = {};
		for (const participantEval of Object.values(evals)) {
			const responses = participantEval.manual_evaluation_results?.responses;
			if (!responses || !Array.isArray(responses)) continue;
			for (const resp of responses) {
				const kw = kwById[resp.question_id] ?? resp.question_id;
				if (resp.value != null) {
					sums[kw] = (sums[kw] ?? 0) + Number(resp.value);
					counts[kw] = (counts[kw] ?? 0) + 1;
				}
			}
		}
		const scores: Record<string, number> = {};
		for (const kw of Object.keys(sums)) {
			scores[kw] = sums[kw] / counts[kw];
		}
		return Object.keys(scores).length > 0 ? scores : null;
	}

	function getVlmScores(r: AnalysisResult, vlmJudgeModel: string): Record<string, number> | null {
		if (!r.vlm_evaluations || r.vlm_evaluations.length === 0) return null;
		if (!vlmJudgeModel) return r.vlm_evaluations[r.vlm_evaluations.length - 1].scores;
		const ev = r.vlm_evaluations.find((e) => e.judge_model.model_name === vlmJudgeModel);
		return ev?.scores ?? null;
	}

	function getRubricsForResults(results: AnalysisResult[]): string[] {
		const taskTypes = new Set(results.map((r) => r.task_type).filter(Boolean));
		const rubrics: string[] = [];
		const seen = new Set<string>();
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

	function descLevelKey(r: AnalysisResult): string {
		if (!r.chart_description_levels || r.chart_description_levels.length === 0) return 'none';
		return `level ${r.chart_description_levels.length}`;
	}

	function getDimensionValue(r: AnalysisResult, dim: DimensionKey): string {
		switch (dim) {
			case 'input_types': return r.inputs_used.slice().sort().join('+') || 'unknown';
			case 'output_type': return r.output_type || 'unknown';
			case 'input_output': return `[${r.inputs_used.slice().sort().join('+')}]->${r.output_type || '?'}`;
			case 'prompt_level': return r.prompt_level || 'unknown';
			case 'description_level': return descLevelKey(r);
		}
	}

	// ── Available VLM judges for this chart ──────────────────────────
	const chartVlmJudges = $derived.by(() => {
		const judges = new Set<string>();
		for (const r of chartAnalysisResults) {
			for (const ev of r.vlm_evaluations ?? []) judges.add(ev.judge_model.model_name);
		}
		return [...judges].sort();
	});

	// ── Chart builders ───────────────────────────────────────────────
	type ScoreExtractor = (r: AnalysisResult) => Record<string, number> | null;

	function emptyChartOption(message: string): EChartsOption {
		return {
			backgroundColor: 'transparent',
			title: {
				text: message,
				left: 'center',
				top: 'center',
				textStyle: { color: chartColorPalette.textMuted, fontSize: 14, fontWeight: 'normal' }
			}
		};
	}

	function buildDimensionImpactOption(
		results: AnalysisResult[],
		scoreExtractor: ScoreExtractor,
		emptyMsg: string
	): EChartsOption {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartOption(emptyMsg);
		const dimValues = [...new Set(results.map((r) => getDimensionValue(r, selectedDimension)))].sort();
		if (dimValues.length === 0) return emptyChartOption('No dimension values found');
		const scorableResults = results.filter((r) => scoreExtractor(r) !== null);
		if (scorableResults.length === 0) return emptyChartOption(emptyMsg);
		const maxScore = getMaxScoreForResults(scorableResults);
		const modelNames = [...new Set(scorableResults.map((r) => r.model_name))];
		const series: EChartsOption['series'] = [];
		const errorSeries: EChartsOption['series'] = [];
		const barCatGap = 0.3;
		const barGapRatio = 0;
		for (let ri = 0; ri < rubrics.length; ri++) {
			const rubric = rubrics[ri];
			const barData: number[] = [];
			const errorLow: number[] = [];
			const errorHigh: number[] = [];
			for (const dimVal of dimValues) {
				const modelMeans: number[] = [];
				for (const model of modelNames) {
					const scores = scorableResults
						.filter((r) => r.model_name === model && getDimensionValue(r, selectedDimension) === dimVal)
						.map((r) => scoreExtractor(r)?.[rubric])
						.filter((s): s is number => s !== undefined && s !== null);
					if (scores.length > 0) modelMeans.push(mean(scores));
				}
				const avg = mean(modelMeans);
				const err = ci95(modelMeans);
				barData.push(Number(avg.toFixed(2)));
				errorLow.push(Number(Math.max(0, avg - err).toFixed(2)));
				errorHigh.push(Number(Math.min(maxScore, avg + err).toFixed(2)));
			}
			const color = RUBRIC_COLORS[ri % RUBRIC_COLORS.length];
			series.push({
				name: rubric,
				type: 'bar',
				data: barData,
				barGap: `${barGapRatio * 100}%`,
				barCategoryGap: `${barCatGap * 100}%`,
				itemStyle: { color, borderRadius: [3, 3, 0, 0], opacity: 0.85 },
				emphasis: { focus: 'series', itemStyle: { opacity: 1 } }
			});
			const errorBarData = dimValues.map((_, i) => [i, errorLow[i], errorHigh[i]]);
			const barCount = rubrics.length;
			const seriesIdx = ri;
			errorSeries.push({
				name: `${rubric} CI`,
				type: 'custom',
				renderItem: (_params: unknown, api: any) => {
					const xValue = api.value(0);
					const low = api.value(1);
					const high = api.value(2);
					const bandWidth = api.size([1, 0])[0];
					const usable = bandWidth * (1 - barCatGap);
					const barWidth = usable / barCount;
					const cx = api.coord([xValue, 0])[0] - usable / 2 + (seriesIdx + 0.5) * barWidth;
					const highY = api.coord([0, high])[1];
					const lowY = api.coord([0, low])[1];
					const capW = Math.min(barWidth * 0.3, 6);
					const ciColor = RUBRIC_COLORS[seriesIdx % RUBRIC_COLORS.length];
					return {
						type: 'group',
						children: [
							{ type: 'line', shape: { x1: cx, y1: highY, x2: cx, y2: lowY }, style: { stroke: ciColor, lineWidth: 1.5, opacity: 0.7 } },
							{ type: 'line', shape: { x1: cx - capW, y1: highY, x2: cx + capW, y2: highY }, style: { stroke: ciColor, lineWidth: 2, opacity: 0.7 } },
							{ type: 'line', shape: { x1: cx - capW, y1: lowY, x2: cx + capW, y2: lowY }, style: { stroke: ciColor, lineWidth: 2, opacity: 0.7 } }
						]
					};
				},
				data: errorBarData,
				z: 10,
				silent: true
			});
		}
		const cc = chartColorPalette;
		return {
			backgroundColor: 'transparent',
			tooltip: {
				trigger: 'axis',
				axisPointer: { type: 'shadow', shadowStyle: { color: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' } },
				backgroundColor: cc.tooltipBg,
				borderColor: cc.tooltipBorder,
				textStyle: { color: cc.tooltipText, fontSize: 12 },
				formatter: (params: any) => {
					if (!Array.isArray(params)) return '';
					const barParams = params.filter((p: any) => p.seriesType === 'bar');
					if (barParams.length === 0) return '';
					let html = `<strong style="color:${cc.textPrimary}">${barParams[0].axisValueLabel}</strong><br/>`;
					for (const p of barParams) html += `${p.marker} <span style="color:${cc.textSecondary}">${p.seriesName}:</span> <strong style="color:${cc.textPrimary}">${p.value.toFixed(2)}</strong><br/>`;
					return html;
				}
			},
			legend: {
				data: rubrics,
				textStyle: { color: cc.textSecondary, fontSize: 12 },
				top: 4, itemGap: 16, itemWidth: 14, itemHeight: 10
			},
			grid: { top: 60, bottom: 80, left: 65, right: 30, containLabel: false },
			xAxis: {
				type: 'category',
				data: dimValues,
				axisLabel: { color: cc.textMuted, fontSize: 11, rotate: dimValues.some((v) => v.length > 12) ? 30 : 0 },
				axisLine: { lineStyle: { color: cc.axisLine } },
				axisTick: { lineStyle: { color: cc.axisLine } },
				name: DIMENSION_LABELS[selectedDimension],
				nameLocation: 'middle',
				nameGap: 50,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 }
			},
			yAxis: {
				type: 'value', min: 0, max: maxScore,
				name: `Score (0-${maxScore})`,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 },
				axisLabel: { color: cc.textMuted, fontSize: 11 },
				axisLine: { show: false }, axisTick: { show: false },
				splitLine: { lineStyle: { color: cc.gridLine, width: 1, type: 'dashed' } }
			},
			animationDuration: 600,
			animationEasing: 'cubicOut',
			series: [...(series as any[]), ...(errorSeries as any[])]
		};
	}

	function buildModelComparisonOption(
		results: AnalysisResult[],
		scoreExtractor: ScoreExtractor,
		emptyMsg: string
	): EChartsOption {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartOption(emptyMsg);
		const scorableResults = results.filter((r) => scoreExtractor(r) !== null);
		if (scorableResults.length === 0) return emptyChartOption(emptyMsg);
		const modelNames = [...new Set(scorableResults.map((r) => r.model_name))].sort();
		if (modelNames.length === 0) return emptyChartOption('No models found');
		const maxScore = getMaxScoreForResults(scorableResults);
		const series: EChartsOption['series'] = [];
		const errorSeries: EChartsOption['series'] = [];
		const barCatGap = 0.3;
		const barGapRatio = 0;
		for (let ri = 0; ri < rubrics.length; ri++) {
			const rubric = rubrics[ri];
			const barData: number[] = [];
			const errorLow: number[] = [];
			const errorHigh: number[] = [];
			for (const model of modelNames) {
				const scores = scorableResults
					.filter((r) => r.model_name === model)
					.map((r) => scoreExtractor(r)?.[rubric])
					.filter((s): s is number => s !== undefined && s !== null);
				const avg = mean(scores);
				const err = ci95(scores);
				barData.push(Number(avg.toFixed(2)));
				errorLow.push(Number(Math.max(0, avg - err).toFixed(2)));
				errorHigh.push(Number(Math.min(maxScore, avg + err).toFixed(2)));
			}
			const color = RUBRIC_COLORS[ri % RUBRIC_COLORS.length];
			series.push({
				name: rubric,
				type: 'bar',
				data: barData,
				barGap: `${barGapRatio * 100}%`,
				barCategoryGap: `${barCatGap * 100}%`,
				itemStyle: { color, borderRadius: [3, 3, 0, 0], opacity: 0.85 },
				emphasis: { focus: 'series', itemStyle: { opacity: 1 } }
			});
			const errorBarData = modelNames.map((_, i) => [i, errorLow[i], errorHigh[i]]);
			const barCount = rubrics.length;
			const seriesIdx = ri;
			errorSeries.push({
				name: `${rubric} CI`,
				type: 'custom',
				renderItem: (_params: unknown, api: any) => {
					const xValue = api.value(0);
					const low = api.value(1);
					const high = api.value(2);
					const bandWidth = api.size([1, 0])[0];
					const usable = bandWidth * (1 - barCatGap);
					const barWidth = usable / barCount;
					const cx = api.coord([xValue, 0])[0] - usable / 2 + (seriesIdx + 0.5) * barWidth;
					const highY = api.coord([0, high])[1];
					const lowY = api.coord([0, low])[1];
					const capW = Math.min(barWidth * 0.3, 6);
					const ciColor = RUBRIC_COLORS[seriesIdx % RUBRIC_COLORS.length];
					return {
						type: 'group',
						children: [
							{ type: 'line', shape: { x1: cx, y1: highY, x2: cx, y2: lowY }, style: { stroke: ciColor, lineWidth: 1.5, opacity: 0.7 } },
							{ type: 'line', shape: { x1: cx - capW, y1: highY, x2: cx + capW, y2: highY }, style: { stroke: ciColor, lineWidth: 2, opacity: 0.7 } },
							{ type: 'line', shape: { x1: cx - capW, y1: lowY, x2: cx + capW, y2: lowY }, style: { stroke: ciColor, lineWidth: 2, opacity: 0.7 } }
						]
					};
				},
				data: errorBarData,
				z: 10,
				silent: true
			});
		}
		const cc = chartColorPalette;
		return {
			backgroundColor: 'transparent',
			tooltip: {
				trigger: 'axis',
				axisPointer: { type: 'shadow', shadowStyle: { color: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' } },
				backgroundColor: cc.tooltipBg,
				borderColor: cc.tooltipBorder,
				textStyle: { color: cc.tooltipText, fontSize: 12 },
				formatter: (params: any) => {
					if (!Array.isArray(params)) return '';
					const barParams = params.filter((p: any) => p.seriesType === 'bar');
					if (barParams.length === 0) return '';
					let html = `<strong style="color:${cc.textPrimary}">${barParams[0].axisValueLabel}</strong><br/>`;
					for (const p of barParams) html += `${p.marker} <span style="color:${cc.textSecondary}">${p.seriesName}:</span> <strong style="color:${cc.textPrimary}">${p.value.toFixed(2)}</strong><br/>`;
					return html;
				}
			},
			legend: {
				data: rubrics,
				textStyle: { color: cc.textSecondary, fontSize: 12 },
				top: 4, itemGap: 16, itemWidth: 14, itemHeight: 10
			},
			grid: { top: 60, bottom: 80, left: 65, right: 30, containLabel: false },
			xAxis: {
				type: 'category',
				data: modelNames,
				axisLabel: { color: cc.textMuted, fontSize: 11, rotate: modelNames.some((v) => v.length > 15) ? 20 : 0 },
				axisLine: { lineStyle: { color: cc.axisLine } },
				axisTick: { lineStyle: { color: cc.axisLine } },
				name: 'Model',
				nameLocation: 'middle',
				nameGap: 50,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 }
			},
			yAxis: {
				type: 'value', min: 0, max: maxScore,
				name: `Score (0-${maxScore})`,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 },
				axisLabel: { color: cc.textMuted, fontSize: 11 },
				axisLine: { show: false }, axisTick: { show: false },
				splitLine: { lineStyle: { color: cc.gridLine, width: 1, type: 'dashed' } }
			},
			animationDuration: 600,
			animationEasing: 'cubicOut',
			series: [...(series as any[]), ...(errorSeries as any[])]
		};
	}

	// ── Chart options for this chart ─────────────────────────────────
	const dimImpactManualOption = $derived.by((): EChartsOption =>
		buildDimensionImpactOption(chartAnalysisResults, getManualScores, 'No manual evaluations for this chart')
	);
	const dimImpactVlmOption = $derived.by((): EChartsOption =>
		buildDimensionImpactOption(chartAnalysisResults, (r) => getVlmScores(r, selectedVlmJudge), 'No VLM-Judge evaluations for this chart')
	);
	const modelCompManualOption = $derived.by((): EChartsOption =>
		buildModelComparisonOption(chartAnalysisResults, getManualScores, 'No manual evaluations for this chart')
	);
	const modelCompVlmOption = $derived.by((): EChartsOption =>
		buildModelComparisonOption(chartAnalysisResults, (r) => getVlmScores(r, selectedVlmJudge), 'No VLM-Judge evaluations for this chart')
	);

	// ── All results for this chart (loaded directly from results files) ──
	type ChartResultEntry = TaskResult & {
		model_name: string;
		model_info: Record<string, unknown>;
		benchmark_config: Record<string, unknown>;
		run_id?: string;
	};
	let chartResults = $state<ChartResultEntry[]>([]);
	let chartResultsLoading = $state(false);

	$effect(() => {
		if (chartId && datasetId) {
			loadChartResults();
		}
	});

	async function loadChartResults() {
		if (!chartId || !datasetId) return;
		chartResultsLoading = true;
		try {
			const res = await fetch(
				`${API_BASE}/benchmark/results/by-chart?dataset_id=${encodeURIComponent(datasetId)}&chart_id=${encodeURIComponent(chartId)}`
			);
			if (!res.ok) throw new Error('Failed to load chart results');
			const data = await res.json();
			const raw = (data.results ?? []) as ChartResultEntry[];
			chartResults = (await hydrateResultsWithInputCode(raw)) as ChartResultEntry[];
		} catch {
			chartResults = [];
		} finally {
			chartResultsLoading = false;
		}
	}

	interface TaskResultGroup { task_id: string; task_type: string; entries: ChartResultEntry[] }

	const allResultsByTask = $derived.by((): TaskResultGroup[] => {
		const taskMap = new Map<string, TaskResultGroup>();
		for (const entry of chartResults) {
			const tid = entry.task_id;
			if (!taskMap.has(tid)) {
				taskMap.set(tid, { task_id: tid, task_type: entry.task_type, entries: [] });
			}
			taskMap.get(tid)!.entries.push(entry);
		}
		for (const group of taskMap.values()) {
			group.entries.sort((a, b) => a.model_name.localeCompare(b.model_name));
		}
		return [...taskMap.values()].sort((a, b) => a.task_id.localeCompare(b.task_id));
	});

	const totalResultCount = $derived(chartResults.length);
</script>

<div class="space-y-6">
	<!-- Breadcrumb -->
	<div class="flex items-center justify-between gap-4 text-sm text-[var(--text-muted)] flex-wrap">
		<div class="flex items-center gap-2">
			<a href="/charts/{datasetId}" class="flex items-center gap-1 hover:text-[var(--text-primary)]">
				<ArrowLeft class="h-4 w-4" />
				Charts
			</a>
			<ChevronRight class="h-4 w-4" />
			<span class="text-[var(--text-primary)]">{chartId}</span>
		</div>
		<div class="flex items-center gap-2">
			{#if previousChartId}
				<a
					href="/charts/{datasetId}/{previousChartId}"
					class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)]/80 transition-colors hover:border-[var(--color-aurora-cyan)]/30 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
					aria-label="Previous chart"
				>
					<ChevronLeft class="h-4 w-4" />
					Previous
				</a>
			{:else}
				<span
					class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)]/35 cursor-not-allowed"
					aria-disabled="true"
				>
					<ChevronLeft class="h-4 w-4" />
					Previous
				</span>
			{/if}

			{#if currentChartIndex >= 0}
				<span class="text-xs text-[var(--text-primary)]/50">
					{currentChartIndex + 1} / {orderedChartIds.length}
				</span>
			{/if}

			{#if nextChartId}
				<a
					href="/charts/{datasetId}/{nextChartId}"
					class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)]/80 transition-colors hover:border-[var(--color-aurora-cyan)]/30 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
					aria-label="Next chart"
				>
					Next
					<ChevronRight class="h-4 w-4" />
				</a>
			{:else}
				<span
					class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)]/35 cursor-not-allowed"
					aria-disabled="true"
				>
					Next
					<ChevronRight class="h-4 w-4" />
				</span>
			{/if}
		</div>
	</div>

	{#if loading}
		<div class="glass animate-shimmer h-96 rounded-xl"></div>
	{:else if error}
		<div class="glass rounded-xl p-8 text-center">
			<p class="text-red-400">{error}</p>
			<button
				onclick={() => loadChartData()}
				class="mt-4 rounded-lg bg-[var(--bg-hover)] px-4 py-2 text-[var(--text-primary)] hover:bg-[var(--bg-input)]"
			>
				Retry
			</button>
		</div>
	{:else if chartData}
		<!-- Chart Header -->
		<div class="glass rounded-xl p-6 flex gap-6">
			<!-- Thumbnail -->
			<div class="hidden sm:block shrink-0">
				<div class="w-48 h-32 rounded-lg overflow-hidden bg-[var(--bg-elevated)]">
					<img
						src="{chartApiBase}/charts/{chartId}/file/thumbnail.png"
						alt={chartId}
						class="w-full h-full object-contain bg-white rounded"
						use:lightbox
						onerror={(e) => {
							const img = e.target as HTMLImageElement;
							if (!img.dataset.fallback) {
								img.dataset.fallback = '1';
								img.src = `${chartApiBase}/charts/${chartId}/file/render.png`;
							}
						}}
					/>
				</div>
			</div>
			<!-- Info -->
			<div class="flex-1 flex items-start justify-between gap-4">
				<div>
					<h1 class="text-2xl font-bold text-[var(--text-primary)]">{chartData.chart_id}</h1>
					<p class="mt-1 text-[var(--text-muted)]">
						{chartData.metadata.description || 'No description'}
					</p>
					<div class="mt-3 flex flex-wrap items-center gap-3">
						<span class="rounded-full bg-[var(--color-aurora-cyan)]/20 px-3 py-1 text-sm text-[var(--color-aurora-cyan)]">
							{String(chartData.metadata.chart_type || 'unknown').split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
						</span>
						<span class="text-sm text-[var(--text-muted)]">
							{Object.keys(chartData.formats).length} formats available
						</span>
						<span class="text-sm text-[var(--text-muted)]">
							{tasks.length} tasks
						</span>
					</div>
				</div>
				<div class="shrink-0">
					<a
						href="/benchmark?dataset={datasetId}&chart={chartId}"
						class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-105"
					>
						Run Benchmark
						<ChevronRight class="h-4 w-4" />
					</a>
				</div>
			</div>
		</div>

		<!-- Chart Descriptions -->
		{#if chartDescriptions.length > 0}
			<div class="glass rounded-xl p-6 space-y-4">
				<h2 class="text-lg font-semibold text-[var(--text-primary)]">Chart Descriptions</h2>
				<div class="grid gap-3">
					{#each chartDescriptions as desc, i}
						{@const color = descLevelColor(desc.level, i)}
						<div class="rounded-lg border p-4" style="border-color: {color}20; background: {color}08">
							<span
								class="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider mb-2"
								style="background: {color}18; color: {color}"
							>
								{desc.level}
							</span>
							<p class="text-sm leading-relaxed text-[var(--text-primary)]/80">{desc.text}</p>
						</div>
					{/each}
				</div>
			</div>
		{/if}

		<!-- Format Viewer (Full Width) -->
		<div class="space-y-4">
			<!-- Format Tabs -->
			<div class="flex flex-wrap gap-2">
				{#each Object.keys(chartData.formats) as format}
					{@const Icon = getFormatIcon(format)}
					<button
						onclick={() => (selectedFormat = format)}
						class="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all
							{selectedFormat === format
							? 'bg-[var(--color-aurora-cyan)]/20 text-[var(--color-aurora-cyan)]'
							: 'bg-[var(--bg-input)] text-[var(--text-primary)]/60 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}"
					>
						<Icon class="h-4 w-4" />
						{format}
					</button>
				{/each}
			</div>

<!-- Format Content -->
		{#if selectedFormat && chartData.formats[selectedFormat]}
			{@const formatData = chartData.formats[selectedFormat]}
			
			{#if formatData.type === 'image'}
				<!-- Raster image - just show the image -->
				<div class="glass overflow-hidden rounded-xl">
					<div class="bg-[var(--bg-elevated)] p-4">
						<img
							src="{chartApiBase}/charts/{chartId}/file/render.png"
							alt={chartId}
							class="mx-auto max-h-[500px] object-contain bg-white rounded"
							use:lightbox
						/>
					</div>
				</div>
			{:else if formatData.content && isRenderable(selectedFormat)}
				<!-- Renderable formats - show preview toggle and both views -->
				<div class="space-y-4">
					<!-- Preview Toggle -->
					<div class="flex items-center justify-end">
						<button
							onclick={() => (showPreview = !showPreview)}
							class="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-all
								{showPreview
								? 'bg-[var(--color-aurora-green)]/20 text-[var(--color-aurora-green)]'
								: 'bg-[var(--bg-input)] text-[var(--text-primary)]/60 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}"
						>
							{#if showPreview}
								<Eye class="h-4 w-4" />
								Preview On
							{:else}
								<EyeOff class="h-4 w-4" />
								Preview Off
							{/if}
						</button>
					</div>

					<!-- Chart Preview -->
					{#if showPreview}
						<div class="glass overflow-hidden rounded-xl">
							<div class="border-b border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2">
								<span class="text-xs font-medium uppercase tracking-wider text-[var(--text-primary)]/50">
									Rendered Preview
								</span>
							</div>
							{#key selectedFormat}
								<ChartRenderer
									format={selectedFormat as RenderableFormat}
									chartId={chartId}
								/>
							{/key}
						</div>
					{/if}

					<!-- Code View -->
					<div class="glass overflow-hidden rounded-xl">
						<div class="border-b border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2">
							<span class="text-xs font-medium uppercase tracking-wider text-[var(--text-primary)]/50">
								Source Code
							</span>
						</div>
						{#key selectedFormat}
							<CodeViewer 
								content={formatData.content} 
								language={getCodeLanguage(selectedFormat, configState.config?.format_metadata)}
							/>
						{/key}
					</div>
				</div>
			{:else if formatData.content}
				<!-- Non-renderable text formats - just show code -->
				<div class="glass overflow-hidden rounded-xl">
					{#key selectedFormat}
						<CodeViewer 
							content={formatData.content} 
							language={getCodeLanguage(selectedFormat, configState.config?.format_metadata)}
						/>
					{/key}
				</div>
			{/if}
		{/if}
		</div>

		<!-- Tasks Section -->
		<div class="space-y-6">
			<div class="flex items-center justify-between">
				<h2 class="text-xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
					<Target class="h-5 w-5 text-[var(--color-aurora-purple)]" />
					Tasks
					{#if selectedTaskTags.size > 0}
						<span class="text-base font-normal text-[var(--text-muted)]">({totalFiltered} of {tasks.length})</span>
					{:else}
						<span class="text-base font-normal text-[var(--text-muted)]">({tasks.length})</span>
					{/if}
				</h2>
				<div class="flex items-center gap-4 text-sm text-[var(--text-muted)]">
					<span class="flex items-center gap-1">
						<FileQuestionMark class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
						{qaTasks.length} Q&A
					</span>
					<span class="flex items-center gap-1">
						<Sparkles class="h-4 w-4 text-[var(--color-aurora-purple)]" />
						{annotationTasks.length} Annotation
					</span>
				</div>
			</div>

			<!-- Tag Filters (from task tags, grouped by prefix) -->
			{#if taskTagGroups.length > 0}
				<div class="glass rounded-lg p-3 space-y-2">
					<div class="flex items-center justify-between">
						<span class="text-xs font-medium text-[var(--text-primary)]/50 uppercase tracking-wider">Filter by Tags</span>
						{#if selectedTaskTags.size > 0}
							<button
								onclick={clearTaskTags}
								class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
							>Clear ({selectedTaskTags.size})</button>
						{/if}
					</div>
					{#each taskTagGroups as { groupLabel, tags }}
						<div class="flex flex-wrap items-center gap-2">
							<span class="text-[11px] text-[var(--text-muted)] w-24 shrink-0">{groupLabel}</span>
							{#each tags as tag}
								<button
									onclick={() => toggleTaskTag(tag)}
									class="rounded-full px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer {selectedTaskTags.has(tag) ? 'ring-1 ring-[var(--border-strong)]' : ''}"
									style="background: {getTagColor(tag)}{selectedTaskTags.has(tag) ? '30' : '12'}; color: {getTagColor(tag)}; opacity: {selectedTaskTags.has(tag) ? 1 : 0.7}"
								>
									{getTagLabel(tag)}
								</button>
							{/each}
						</div>
					{/each}
				</div>
			{/if}

			<!-- Q&A Tasks -->
			{#if qaTasks.length > 0}
				<div class="space-y-3">
					<h3 class="text-sm font-medium text-[var(--text-primary)]/60 flex items-center gap-2">
						<FileQuestionMark class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
						Q&A Tasks
					</h3>
					<div class="grid gap-4 md:grid-cols-2">
						{#each qaTasks as task}
							<div class="glass rounded-xl p-5 space-y-4">
								<!-- Task Header -->
								<div class="flex items-start justify-between">
									<div class="flex items-center gap-2">
										<FileQuestionMark class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
										<span class="font-semibold text-[var(--text-primary)]">{task.task_id}</span>
									</div>
									<div class="flex flex-wrap items-center gap-1">
										{#each groupTagsByPrefix(task.tags ?? []) as group}
											{#each group.tags as tag}
												<span
													class="rounded-full px-2 py-0.5 text-[11px] font-medium"
													style="background: {getTagColor(tag)}18; color: {getTagColor(tag)}; border: 1px solid {getTagColor(tag)}30"
												>
													{getTagLabel(tag)}
												</span>
											{/each}
										{/each}
									</div>
								</div>

								<!-- Description -->
								<p class="text-sm text-[var(--text-primary)]/60">{task.description}</p>

								<!-- Prompts -->
								<div class="rounded-lg bg-[var(--bg-input)] p-3">
									<p class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)] mb-2">Prompts</p>
									{#each task.prompts as promptEntry}
										<div class="mb-2 last:mb-0">
											<span class="inline-block rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1">{promptEntry.level}</span>
											<p class="text-sm text-[var(--text-primary)]/80">{promptEntry.text}</p>
										</div>
									{/each}
								</div>

								<!-- Expected Answers -->
								{#if task.expected_answers && task.expected_answers.length > 0}
									<div>
										<p class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)] mb-2">Expected Answers</p>
										<div class="flex flex-wrap gap-2">
											{#each task.expected_answers as answer}
												<span class="rounded-lg bg-[var(--color-aurora-green)]/10 px-3 py-1.5 text-sm text-[var(--color-aurora-green)] font-mono">
													{answer}
												</span>
											{/each}
										</div>
									</div>
								{/if}

								<!-- Evaluation Method & Output Format -->
								<div class="flex items-center justify-between text-xs text-[var(--text-muted)] pt-2 border-t border-[var(--border-strong)]">
									<div class="flex items-center gap-2">
										<Gauge class="h-3.5 w-3.5" />
										<span>Evaluation: {task.evaluation_method}</span>
									</div>
									{#if task.output_format}
										<span class="flex items-center gap-1.5 rounded-full bg-[var(--color-aurora-cyan)]/15 px-2.5 py-1 text-xs font-medium text-[var(--color-aurora-cyan)]">
											<FileOutput class="h-3 w-3" />
											{task.output_format}
										</span>
									{/if}
								</div>
							</div>
						{/each}
					</div>
				</div>
			{/if}

			<!-- Annotation Tasks -->
			{#if annotationTasks.length > 0}
				<div class="space-y-3">
					<h3 class="text-sm font-medium text-[var(--text-primary)]/60 flex items-center gap-2">
						<Sparkles class="h-4 w-4 text-[var(--color-aurora-purple)]" />
						Annotation Tasks
					</h3>
					<div class="grid gap-4 md:grid-cols-2">
						{#each annotationTasks as task}
							<div class="glass rounded-xl p-5 space-y-4">
								<!-- Task Header -->
								<div class="flex items-start justify-between">
									<div class="flex items-center gap-2">
										<Sparkles class="h-5 w-5 text-[var(--color-aurora-purple)]" />
										<span class="font-semibold text-[var(--text-primary)]">{task.task_id}</span>
									</div>
									<div class="flex flex-wrap items-center gap-1">
										{#each groupTagsByPrefix(task.tags ?? []) as group}
											{#each group.tags as tag}
												<span
													class="rounded-full px-2 py-0.5 text-[11px] font-medium"
													style="background: {getTagColor(tag)}18; color: {getTagColor(tag)}; border: 1px solid {getTagColor(tag)}30"
												>
													{getTagLabel(tag)}
												</span>
											{/each}
										{/each}
									</div>
								</div>

								<!-- Description -->
								<p class="text-sm text-[var(--text-primary)]/60">{task.description}</p>

								<!-- Prompts -->
								<div class="rounded-lg bg-[var(--bg-input)] p-3">
									<p class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)] mb-2">Prompts</p>
									{#each task.prompts as promptEntry}
										<div class="mb-2 last:mb-0">
											<span class="inline-block rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1">{promptEntry.level}</span>
											<p class="text-sm text-[var(--text-primary)]/80">{promptEntry.text}</p>
										</div>
									{/each}
								</div>

								<!-- Expected Annotations -->
								{#if task.expected_annotations && task.expected_annotations.length > 0}
									<div>
										<p class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)] mb-2">Expected Annotations</p>
										<div class="flex flex-wrap gap-2">
											{#each task.expected_annotations as type}
												<span class="rounded-lg bg-[var(--color-aurora-purple)]/10 px-3 py-1.5 text-sm text-[var(--color-aurora-purple)]">
													{type}
												</span>
											{/each}
										</div>
									</div>
								{/if}

								<!-- Evaluation Method & Output Format -->
								<div class="flex items-center justify-between text-xs text-[var(--text-muted)] pt-2 border-t border-[var(--border-strong)]">
									<div class="flex items-center gap-2">
										<Gauge class="h-3.5 w-3.5" />
										<span>Evaluation: {task.evaluation_method}</span>
									</div>
									{#if task.output_format}
										<span class="flex items-center gap-1.5 rounded-full bg-[var(--color-aurora-purple)]/15 px-2.5 py-1 text-xs font-medium text-[var(--color-aurora-purple)]">
											<FileOutput class="h-3 w-3" />
											{task.output_format}
										</span>
									{/if}
								</div>
							</div>
						{/each}
					</div>
				</div>
			{/if}
		</div>

		<!-- ══════════════════════════════════════════════════════════════ -->
		<!-- Performance Analysis (Dimension Impact + Model Comparison)   -->
		<!-- ══════════════════════════════════════════════════════════════ -->
		{#if chartAnalysisResults.length > 0}
			<div class="space-y-6">
				<div class="flex items-center justify-between">
					<h2 class="text-xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
						<BarChart3 class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
						Performance Analysis
					</h2>
					<span class="text-sm text-[var(--text-muted)]">
						{chartAnalysisResults.length} result{chartAnalysisResults.length !== 1 ? 's' : ''} across {new Set(chartAnalysisResults.map(r => r.model_name)).size} model(s)
					</span>
				</div>

				{#if chartVlmJudges.length > 0}
					<div class="flex items-center gap-3">
						<label for="chart-vlm-judge" class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">VLM Judge</label>
						<select
							id="chart-vlm-judge"
							bind:value={selectedVlmJudge}
							class="rounded-md border border-[var(--border-strong)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--color-aurora-cyan)]/50"
						>
							<option value="">Latest available</option>
							{#each chartVlmJudges as judge}
								<option value={judge}>{judge}</option>
							{/each}
						</select>
					</div>
				{/if}

				<!-- Dimension Impact -->
				<div class="glass rounded-xl p-6">
					<div class="mb-4 flex flex-col gap-3">
						<div class="flex items-center justify-between">
							<div>
								<h3 class="text-base font-semibold text-[var(--text-primary)]">Dimension Impact</h3>
								<p class="text-xs text-[var(--text-muted)]">
									Mean-of-model-means per rubric with 95% CI across models
								</p>
							</div>
							<span class="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">X-axis</span>
						</div>
						<div class="flex flex-wrap gap-1.5">
							{#each Object.entries(DIMENSION_LABELS) as [key, label]}
								{@const active = selectedDimension === key}
								<button
									onclick={() => (selectedDimension = key as DimensionKey)}
									class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-all
										{active
										? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)] shadow-sm shadow-[var(--color-aurora-cyan)]/10'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]'}"
								>
									{label}
								</button>
							{/each}
						</div>
					</div>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h4 class="mb-2 text-center text-xs font-semibold text-emerald-400">Manual Evaluation</h4>
							<EChart option={dimImpactManualOption} height="380px" />
						</div>
						<div>
							<h4 class="mb-2 text-center text-xs font-semibold text-indigo-400">VLM-Judge{selectedVlmJudge ? `: ${selectedVlmJudge}` : ' (latest)'}</h4>
							<EChart option={dimImpactVlmOption} height="380px" />
						</div>
					</div>
				</div>

				<!-- Model Performance Comparison -->
				<div class="glass rounded-xl p-6">
					<div class="mb-4">
						<h3 class="text-base font-semibold text-[var(--text-primary)]">Model Performance Comparison</h3>
						<p class="text-xs text-[var(--text-muted)]">
							Per-model rubric scores with 95% CI across tasks
						</p>
					</div>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h4 class="mb-2 text-center text-xs font-semibold text-emerald-400">Manual Evaluation</h4>
							<EChart option={modelCompManualOption} height="380px" />
						</div>
						<div>
							<h4 class="mb-2 text-center text-xs font-semibold text-indigo-400">VLM-Judge{selectedVlmJudge ? `: ${selectedVlmJudge}` : ' (latest)'}</h4>
							<EChart option={modelCompVlmOption} height="380px" />
						</div>
					</div>
				</div>
			</div>
		{:else if !analysisState.loading && historyRuns.length > 0}
			<div class="glass rounded-xl p-8 text-center text-[var(--text-muted)]">
				<BarChart3 class="h-10 w-10 mx-auto mb-3 opacity-40" />
				<p class="text-sm">No analysis data available for this chart yet</p>
			</div>
		{/if}

		<!-- ══════════════════════════════════════════════════════════════ -->
		<!-- All Results (grouped by task, detailed TaskResultRow)        -->
		<!-- ══════════════════════════════════════════════════════════════ -->
		{#if chartResultsLoading}
			<div class="flex items-center justify-center py-8">
				<Loader2 class="h-6 w-6 animate-spin text-[var(--text-muted)]" />
			</div>
		{:else if allResultsByTask.length > 0}
			<div class="space-y-6">
				<div class="flex items-center justify-between">
					<h2 class="text-xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
						<Users class="h-5 w-5 text-[var(--color-aurora-green)]" />
						All Results
					</h2>
					<span class="text-sm text-[var(--text-muted)]">
						{totalResultCount} result{totalResultCount !== 1 ? 's' : ''} across {allResultsByTask.length} task(s)
					</span>
				</div>

				<div class="space-y-4">
					{#each allResultsByTask as group (group.task_id)}
						<div class="glass rounded-xl overflow-hidden">
							<!-- Task group header -->
							<div class="border-b border-[var(--border-strong)] px-5 py-3 flex items-center justify-between gap-4">
								<div class="flex items-center gap-3">
									{#if group.task_type === 'annotation'}
										<Sparkles class="h-4 w-4 text-[var(--color-aurora-purple)]" />
									{:else}
										<FileQuestionMark class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
									{/if}
									<span class="font-semibold text-[var(--text-primary)]">{group.task_id}</span>
									<span class="rounded-full bg-[var(--bg-hover)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
										{group.task_type}
									</span>
								</div>
								<span class="text-xs text-[var(--text-muted)]">
									{group.entries.length} result{group.entries.length !== 1 ? 's' : ''} from {new Set(group.entries.map(r => r.model_name)).size} model(s)
								</span>
							</div>

							<!-- Results for this task -->
							<div class="divide-y divide-[var(--border-subtle)]">
								{#each group.entries as entry, i (`${entry.model_name}::${(entry.inputs_used ?? []).join('+')}::${entry.output_type ?? ''}::${i}`)}
									<div>
										<div class="flex items-center gap-3 px-5 py-2 bg-[var(--bg-input)]/50 flex-wrap">
											<span class="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-medium bg-blue-500/15 text-blue-400 ring-1 ring-inset ring-blue-500/25">
												{entry.model_name}
											</span>
											<span class="inline-flex items-center gap-1 rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
												<span class="text-[var(--text-primary)]/30">in:</span>
												<span class="text-[var(--color-aurora-cyan)]">{(entry.inputs_used ?? []).join(', ')}</span>
											</span>
											{#if entry.output_type}
												<span class="inline-flex items-center gap-1 rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
													<span class="text-[var(--text-primary)]/30">out:</span>
													<span class="text-[var(--color-aurora-purple)]">{entry.output_type}</span>
												</span>
											{/if}
											{#if entry.benchmark_config?.prompt_level}
												<span class="inline-flex items-center gap-1 rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
													<span class="text-[var(--text-primary)]/30">prompt:</span>
													<span class="text-[var(--color-aurora-amber)]">{entry.benchmark_config.prompt_level}</span>
												</span>
											{/if}
											{#if entry.duration_seconds}
												<span class="text-[10px] text-[var(--text-muted)]">{entry.duration_seconds.toFixed(1)}s</span>
											{/if}
										</div>
										<TaskResultRow
											result={entry}
											runId={entry.run_id ?? ''}
											chartApiBase={chartApiBase}
											showChartId={false}
											onOpenManualEval={(r) =>
												openManualEval(r, entry.model_info, entry.benchmark_config, entry.run_id ?? '')}
											onDeleteManualEval={(r) =>
												handleDeleteManualEval(
													r,
													entry.model_info,
													entry.benchmark_config,
													entry.run_id ?? ''
												)}
											onSaveGodModeEval={async (r, pid, responses) => {
												await submitManualEvaluation(
													entry.run_id ?? '',
													r.dataset_id ?? datasetId,
													r.chart_id,
													r.task_id,
													entry.model_info,
													entry.benchmark_config,
													pid,
													responses
												);
												await loadChartResults();
											}}
										/>
									</div>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</div>
		{/if}

		<!-- Run history: results from past runs that included this chart -->
		<div class="space-y-6">
			<div class="flex items-center justify-between">
				<h2 class="text-xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
					<History class="h-5 w-5 text-[var(--color-aurora-purple)]" />
					Run history
				</h2>
				<button
					onclick={() => loadHistoryRuns()}
					disabled={historyLoading}
					class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50"
				>
					Refresh
				</button>
			</div>
			<p class="text-sm text-[var(--text-muted)]">Results from past runs that included this chart.</p>

			{#if historyLoading}
				<div class="flex items-center justify-center py-8">
					<Loader2 class="h-6 w-6 animate-spin text-[var(--text-muted)]" />
				</div>
			{:else if historyError}
				<div class="rounded-lg bg-red-500/10 p-4 text-sm text-red-400">
					{historyError}
					<button
						onclick={() => loadHistoryRuns()}
						class="ml-3 rounded-lg bg-[var(--bg-hover)] px-3 py-1 text-[var(--text-primary)] hover:bg-[var(--bg-input)]"
					>
						Retry
					</button>
				</div>
			{:else if historyRuns.length === 0}
				<div class="glass rounded-xl p-8 text-center text-[var(--text-muted)]">
					<History class="h-12 w-12 mx-auto mb-3 opacity-50" />
					<p>No past run results for this chart</p>
					<p class="text-sm mt-1">Run a benchmark that includes this chart to see results here</p>
				</div>
			{:else}
				<div class="space-y-6">
					{#each historyRuns as run (run.run_id)}
						<div class="glass rounded-xl overflow-hidden">
							<div class="border-b border-[var(--border-strong)] p-4 flex items-center justify-between gap-4 flex-wrap">
								<div class="flex items-center gap-3">
									<span class="font-mono text-sm text-[var(--text-primary)]/60">{run.run_id}</span>
									<span class="text-[var(--text-primary)] font-medium">
										{run.model_info?.model_name ?? 'Unknown'}
										{#if run.dataset_id}
											<span class="font-normal text-[var(--text-muted)]">
												· {datasetsState.datasets.find((d) => d.dataset_id === run.dataset_id)?.name ?? run.dataset_id}
											</span>
										{/if}
									</span>
								</div>
								<div class="flex items-center gap-4 text-sm text-[var(--text-muted)]">
									<span class="flex items-center gap-1">
										<Clock class="h-4 w-4" />
										{formatTimestamp(run.timestamp)}
									</span>
									<span>{formatSeconds(run.duration_seconds)}</span>
									<span>{run.task_results.length} task(s)</span>
									<a
										href="/benchmark?run={encodeURIComponent(run.run_id)}"
										class="text-[var(--color-aurora-cyan)] hover:underline"
									>
										View run →
									</a>
								</div>
							</div>
							<div class="divide-y divide-[var(--border-subtle)]">
								{#each run.task_results as tr, histIdx (`${run.run_id}-${histIdx}`)}
								<TaskResultRow
									result={tr}
									runId={run.run_id}
									chartApiBase={chartApiBase}
									showChartId={false}
									onOpenManualEval={(r) =>
										openManualEval(
											r,
											r.model_info ?? run.model_info,
											r.benchmark_config ?? run.benchmark_config,
											run.run_id
										)}
									onDeleteManualEval={(r) =>
										handleDeleteManualEval(
											r,
											r.model_info ?? run.model_info,
											r.benchmark_config ?? run.benchmark_config,
											run.run_id
										)}
									onSaveGodModeEval={async (r, pid, responses) => {
										await submitManualEvaluation(
											run.run_id,
											r.dataset_id ?? datasetId,
											r.chart_id,
											r.task_id,
											r.model_info ?? run.model_info,
											r.benchmark_config ?? run.benchmark_config,
											pid,
											responses
										);
										await loadChartResults();
									}}
								/>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>

<!-- Manual Evaluation Modal (chart details) -->
{#if manualEvalTask && manualEvalModelInfo && manualEvalBenchmarkConfig}
	{@const modalTask = manualEvalTask}
	{@const modalModelInfo = manualEvalModelInfo}
	{@const modalBenchmarkConfig = manualEvalBenchmarkConfig}
	{@const modalKey = `${modalTask.chart_id}-${modalTask.task_id}`}
	<ManualEvaluator
		questions={modalTask.manual_evaluation_questions || []}
		allEvaluations={modalTask.manual_evaluations ?? {}}
		currentParticipantId={participantState.participantId}
		onSubmit={(responses, notes) => handleManualEvalSubmit(modalTask, modalModelInfo, modalBenchmarkConfig, responses, notes)}
		onCancel={closeManualEvalModal}
		disabled={submittingManualEval === modalKey}
		taskInfo={{
			chartId: modalTask.chart_id,
			taskId: modalTask.task_id,
			taskType: modalTask.task_type
		}}
		taskResult={modalTask}
	/>
{/if}
