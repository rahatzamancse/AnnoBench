<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Loader2,
		Check,
		Filter,
		BarChart3,
		Eye,
		ListChecks,
		ChevronDown,
		ChevronRight,
		Play,
		History,
		Download,
		Layers,
		Users
	} from 'lucide-svelte';
	import { goto } from '$app/navigation';
	import {
		analysisState,
		loadAnalysisResults,
		loadScoringRubrics,
		loadDatasets,
		loadTasksPreview,
		loadRunsList,
		runsState,
		datasetsState,
		setAnalysisTaskTransfer,
		themeState,
		type AnalysisResult,
		type PreviewTaskItem,
		scoringRubricsState
	} from '$lib/stores.svelte';
	import EChart from '$lib/components/EChart.svelte';
	import type { EChartsOption } from 'echarts';
	import { DIMENSION_LABELS, type DimensionKey } from '$lib/constants';
	import {
		buildVlmJudgeRatingsFromResults,
		computeAgreementStats,
		type AgreementResult
	} from '$lib/agreement';
	import AgreementMetricsSection from '$lib/components/AgreementMetricsSection.svelte';
	import VlmJudgeVsManualSection from '$lib/components/VlmJudgeVsManualSection.svelte';
	import { metricsForPairs, rankVlmManualRows, type VlmManualMetricRow } from '$lib/vlmHumanComparison';
	import { buildRubricScoreFacetData } from '$lib/rubricScoreFacetData';
	import RubricScoreFacetHeatmaps from '$lib/components/RubricScoreFacetHeatmaps.svelte';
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
	} from '$lib/analysisEvaluatorScores';

	// ── Theme-aware chart colors (canvas can't use CSS variables) ────
	const isDark = $derived(themeState.value === 'dark');
	const chartColors = $derived({
		textPrimary: isDark ? '#f8fafc' : '#020617',
		textSecondary: isDark ? 'rgba(248,250,252,0.88)' : '#0f172a',
		textMuted: isDark ? 'rgba(248,250,252,0.62)' : '#475569',
		gridLine: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
		axisLine: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
		tooltipBg: isDark ? 'rgba(15,15,25,0.95)' : 'rgba(255,255,255,0.97)',
		tooltipBorder: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
		tooltipText: isDark ? '#e2e8f0' : '#1e293b',
	});

	// ── Filter state ──────────────────────────────────────────────────
	let filterModels = $state<string[]>([]);
	let filterDatasets = $state<string[]>([]);
	let filterInputTypes = $state<string[]>([]);
	let filterOutputTypes = $state<string[]>([]);
	let filterPromptLevels = $state<string[]>([]);
	let filterDescLevels = $state<string[]>([]);
	let filterEvaluators = $state<string[]>([]);
	let filterVlmJudges = $state<string[]>([]);
	/** mean = one scalar per result per side; all = each evaluator/judge score is its own sample */
	let evaluatorSampleMode = $state<'mean' | 'all'>('all');

	// ── Selection state ───────────────────────────────────────────────
	let selectedKeys = $state<Set<string>>(new Set());
	let selectionMode = $state<'all' | 'manual'>('all');
	let selectedConfigKeys = $state<Set<string>>(new Set());
	let configHistoryExpanded = $state(true);

	// ── Viz dimension selector ────────────────────────────────────────
	let selectedDimension = $state<DimensionKey>('input_output');
	let dimensionImpactColorBy = $state<'rubric' | 'feature'>('rubric');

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
	let filtersExpanded = $state(true);
	let resultsListExpanded = $state(true);
	let selectEvaluatorsExpanded = $state(true);

	// ── Unique values from all results ────────────────────────────────
	const allModelNames = $derived([...new Set(analysisState.results.map((r) => r.model_name))].sort());
	const allDatasetIds = $derived([...new Set(analysisState.results.map((r) => r.dataset_id))].sort());
	const allInputTypes = $derived([...new Set(analysisState.results.flatMap((r) => r.inputs_used))].sort());
	const allOutputTypes = $derived([...new Set(analysisState.results.map((r) => r.output_type).filter(Boolean))].sort());
	const allPromptLevels = $derived([...new Set(analysisState.results.map((r) => r.prompt_level).filter(Boolean) as string[])].sort());
	const allDescLevels = $derived.by(() => {
		const levels = new Set<string>();
		for (const r of analysisState.results) {
			if (r.chart_description_levels) {
				const key = r.chart_description_levels.length === 0 ? 'none' : `level ${r.chart_description_levels.length}`;
				levels.add(key);
			} else {
				levels.add('none');
			}
		}
		return [...levels].sort();
	});

	const allEvaluatorIds = $derived.by(() => {
		const ids = new Set<string>();
		for (const r of analysisState.results) {
			if (r.manual_evaluations) {
				for (const pid of Object.keys(r.manual_evaluations)) ids.add(pid);
			}
		}
		return [...ids].sort();
	});

	function configKey(r: AnalysisResult): string {
		const mi = (r.model_info ?? {}) as Record<string, unknown>;
		const bc = (r.benchmark_config ?? {}) as Record<string, unknown>;
		const cfg = (mi.config ?? {}) as Record<string, unknown>;
		return `${mi.model_name ?? ''}::${cfg.temperature ?? ''}::${[...(bc.input_types as string[] ?? [])].sort().join(',')}::${bc.output_type ?? ''}::${bc.prompt_level ?? ''}::${[...(bc.chart_description_levels as string[] ?? [])].sort().join(',')}`;
	}

	function resultKey(r: AnalysisResult): string {
		return `${configKey(r)}::${r.dataset_id}::${r.chart_id}::${r.task_id}`;
	}

	function descLevelKey(r: AnalysisResult): string {
		if (!r.chart_description_levels || r.chart_description_levels.length === 0) return 'none';
		return `level ${r.chart_description_levels.length}`;
	}

	// ── Filtered results (before manual selection) ────────────────────
	const filteredResults = $derived.by(() => {
		return analysisState.results.filter((r) => {
			if (filterModels.length > 0 && !filterModels.includes(r.model_name)) return false;
			if (filterDatasets.length > 0 && !filterDatasets.includes(r.dataset_id)) return false;
			if (filterInputTypes.length > 0 && !r.inputs_used.some((i) => filterInputTypes.includes(i)))
				return false;
			if (filterOutputTypes.length > 0 && !filterOutputTypes.includes(r.output_type)) return false;
			if (filterPromptLevels.length > 0 && !filterPromptLevels.includes(r.prompt_level ?? ''))
				return false;
			if (filterDescLevels.length > 0 && !filterDescLevels.includes(descLevelKey(r))) return false;
			return true;
		});
	});

	// ── Unique model configurations from filtered results ─────────────
	interface ConfigGroup {
		key: string;
		model_name: string;
		model_info: Record<string, unknown>;
		benchmark_config: Record<string, unknown>;
		filteredResultCount: number;
	}

	const filteredConfigKeys = $derived(new Set(filteredResults.map((r) => configKey(r))));

	const availableConfigs = $derived.by((): ConfigGroup[] => {
		const countMap = new Map<string, number>();
		const metaMap = new Map<string, AnalysisResult>();
		for (const r of filteredResults) {
			const ck = configKey(r);
			countMap.set(ck, (countMap.get(ck) ?? 0) + 1);
			if (!metaMap.has(ck)) metaMap.set(ck, r);
		}
		const groups: ConfigGroup[] = [];
		for (const [ck, meta] of metaMap) {
			groups.push({
				key: ck,
				model_name: meta.model_name,
				model_info: meta.model_info,
				benchmark_config: meta.benchmark_config,
				filteredResultCount: countMap.get(ck) ?? 0,
			});
		}
		groups.sort((a, b) => a.model_name.localeCompare(b.model_name));
		return groups;
	});

	const configFilteredResults = $derived.by(() => {
		if (selectedConfigKeys.size === 0) return filteredResults;
		return filteredResults.filter((r) => selectedConfigKeys.has(configKey(r)));
	});

	function toggleConfigKey(key: string) {
		const next = new Set(selectedConfigKeys);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		selectedConfigKeys = next;
	}

	function selectAllConfigs() {
		selectedConfigKeys = new Set(availableConfigs.map((c) => c.key));
	}

	function clearConfigs() {
		selectedConfigKeys = new Set();
	}

	// ── Selected results ──────────────────────────────────────────────
	const selectedResults = $derived.by(() => {
		if (selectionMode === 'all') return configFilteredResults;
		return configFilteredResults.filter((r) => selectedKeys.has(resultKey(r)));
	});

	/** Subset of selected results used for charts, agreement, VLM vs manual, and CSV when excluding render failures */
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
			(r) =>
				r.score_source === 'manual' &&
				r.vlm_evaluations &&
				r.vlm_evaluations.length > 0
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

	function taskKey(dsId: string, chartId: string, taskId: string): string {
		return `${dsId}::${chartId}::${taskId}`;
	}

	const selectedTaskKeys = $derived.by(() => {
		const keys = new Set<string>();
		for (const r of selectedResults) {
			keys.add(taskKey(r.dataset_id, r.chart_id, r.task_id));
		}
		return keys;
	});

	const tasksWithResults = $derived.by(() => {
		const seen = new Set<string>();
		const tasks: { dataset_id: string; chart_id: string; task_id: string; resultCount: number }[] = [];
		for (const r of selectedResults) {
			const k = taskKey(r.dataset_id, r.chart_id, r.task_id);
			if (!seen.has(k)) {
				seen.add(k);
				tasks.push({
					dataset_id: r.dataset_id,
					chart_id: r.chart_id,
					task_id: r.task_id,
					resultCount: selectedResults.filter(
						(s) => s.dataset_id === r.dataset_id && s.chart_id === r.chart_id && s.task_id === r.task_id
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
		const next = new Set(expandedGroups);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		expandedGroups = next;
	}

	// ── Grouping: tasks with/without results → dataset → chart ───────
	type TaskItem = { dataset_id: string; chart_id: string; task_id: string; resultCount?: number };
	interface TaskChartGroup { chart_id: string; tasks: TaskItem[]; resultCount: number }
	interface TaskDatasetGroup { dataset_id: string; charts: TaskChartGroup[]; taskCount: number; resultCount: number }

	function groupTasksByDatasetChart(items: TaskItem[]): TaskDatasetGroup[] {
		const dsMap = new Map<string, Map<string, TaskItem[]>>();
		for (const t of items) {
			if (!dsMap.has(t.dataset_id)) dsMap.set(t.dataset_id, new Map());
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
						return { chart_id: cid, tasks: sorted, resultCount: sorted.reduce((s, t) => s + (t.resultCount ?? 0), 0) };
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
	const tasksWithoutResultsGrouped = $derived(groupTasksByDatasetChart(
		tasksWithoutResults.map((t) => ({ dataset_id: t.dataset_id, chart_id: t.chart_id, task_id: t.task_id }))
	));

	// ── Grouping: results → dataset → chart → task ───────────────────
	interface ResultTaskGroup { task_id: string; results: AnalysisResult[] }
	interface ResultChartGroup { chart_id: string; tasks: ResultTaskGroup[]; resultCount: number }
	interface ResultDatasetGroup { dataset_id: string; charts: ResultChartGroup[]; resultCount: number }

	function groupResultsByDatasetChartTask(results: AnalysisResult[]): ResultDatasetGroup[] {
		const dsMap = new Map<string, Map<string, Map<string, AnalysisResult[]>>>();
		for (const r of results) {
			if (!dsMap.has(r.dataset_id)) dsMap.set(r.dataset_id, new Map());
			const chartMap = dsMap.get(r.dataset_id)!;
			if (!chartMap.has(r.chart_id)) chartMap.set(r.chart_id, new Map());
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
	interface VlmJudgeGroup { model: string; datasets: ResultDatasetGroup[]; resultCount: number }

	const vlmGrouped = $derived.by((): VlmJudgeGroup[] => {
		const modelMap = new Map<string, AnalysisResult[]>();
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
		const judges = new Set<string>();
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
			const y = lo + range * i / nSamples;
			let sum = 0;
			for (const v of values) {
				const u = (y - v) / h;
				sum += Math.exp(-0.5 * u * u);
			}
			let d = sum / (n * h * Math.sqrt(2 * Math.PI));
			if (taperZone > 0) {
				const distFromLo = y - lo;
				const distFromHi = hi - y;
				if (distFromLo < taperZone) d *= 0.5 * (1 - Math.cos(Math.PI * distFromLo / taperZone));
				if (distFromHi < taperZone) d *= 0.5 * (1 - Math.cos(Math.PI * distFromHi / taperZone));
			}
			result.push({ y, d });
		}
		return result;
	}

	function quartiles(values: number[]): { q1: number; q2: number; q3: number; min: number; max: number; wLo: number; wHi: number; outliers: number[] } {
		if (values.length === 0) return { q1: 0, q2: 0, q3: 0, min: 0, max: 0, wLo: 0, wHi: 0, outliers: [] };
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
	function buildDimensionImpactOption(
		results: AnalysisResult[],
		side: 'manual' | 'vlm',
		ctx: EvaluatorScoreContext,
		emptyMsg: string,
		colorBy: 'rubric' | 'feature'
	): EChartsOption {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartOption(emptyMsg);

		const scorableResults = results.filter((r) =>
			side === 'manual'
				? resultIsScorableManual(r, rubrics, ctx)
				: resultIsScorableVlm(r, rubrics, ctx)
		);
		if (scorableResults.length === 0) return emptyChartOption(emptyMsg);

		const dimValues = [...new Set(scorableResults.map((r) => getDimensionValue(r, selectedDimension)))].sort();
		if (dimValues.length === 0) return emptyChartOption('No dimension values found');

		const maxScore = getMaxScoreForResults(scorableResults);
		const series: EChartsOption['series'] = [];
		const errorSeries: EChartsOption['series'] = [];
		const barCatGap = 0.3;
		const barGapRatio = 0;
		const sampleCounts = new Map<string, number>();
		const byFeature = colorBy === 'feature';

		if (!byFeature) {
			for (let ri = 0; ri < rubrics.length; ri++) {
				const rubric = rubrics[ri];
				const barData: number[] = [];
				const errorLow: number[] = [];
				const errorHigh: number[] = [];

				for (let di = 0; di < dimValues.length; di++) {
					const dimVal = dimValues[di];
					const dimResults = scorableResults.filter(
						(r) => getDimensionValue(r, selectedDimension) === dimVal
					);
					const dataPoints = collectRubricSamples(dimResults, rubric, side, aggregateByModel, ctx);
					sampleCounts.set(`${di}:${ri}`, dataPoints.length);
					const avg = mean(dataPoints);
					const err = ci95(dataPoints);
					barData.push(Number(avg.toFixed(2)));
					errorLow.push(Number(Math.max(0, avg - err).toFixed(2)));
					errorHigh.push(Number(Math.min(maxScore, avg + err).toFixed(2)));
				}

				const color = CHART_SERIES_COLORS[ri % CHART_SERIES_COLORS.length];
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
						const ciColor = CHART_SERIES_COLORS[seriesIdx % CHART_SERIES_COLORS.length];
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
		} else {
			for (let di = 0; di < dimValues.length; di++) {
				const dimVal = dimValues[di];
				const barData: number[] = [];
				const errorLow: number[] = [];
				const errorHigh: number[] = [];

				for (let ri = 0; ri < rubrics.length; ri++) {
					const rubric = rubrics[ri];
					const dimResults = scorableResults.filter(
						(r) => getDimensionValue(r, selectedDimension) === dimVal
					);
					const dataPoints = collectRubricSamples(dimResults, rubric, side, aggregateByModel, ctx);
					sampleCounts.set(`${ri}:${di}`, dataPoints.length);
					const avg = mean(dataPoints);
					const err = ci95(dataPoints);
					barData.push(Number(avg.toFixed(2)));
					errorLow.push(Number(Math.max(0, avg - err).toFixed(2)));
					errorHigh.push(Number(Math.min(maxScore, avg + err).toFixed(2)));
				}

				const color = CHART_SERIES_COLORS[di % CHART_SERIES_COLORS.length];
				series.push({
					name: dimVal,
					type: 'bar',
					data: barData,
					barGap: `${barGapRatio * 100}%`,
					barCategoryGap: `${barCatGap * 100}%`,
					itemStyle: { color, borderRadius: [3, 3, 0, 0], opacity: 0.85 },
					emphasis: { focus: 'series', itemStyle: { opacity: 1 } }
				});

				const errorBarData = rubrics.map((_, i) => [i, errorLow[i], errorHigh[i]]);
				const barCount = dimValues.length;
				const seriesIdx = di;
				errorSeries.push({
					name: `${dimVal} CI`,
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
						const ciColor = CHART_SERIES_COLORS[seriesIdx % CHART_SERIES_COLORS.length];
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
		}

		const xAxisData = byFeature ? rubrics : dimValues;
		const xAxisName = byFeature ? 'Rubric' : DIMENSION_LABELS[selectedDimension];
		const legendData = byFeature ? dimValues : rubrics;

		const cc = chartColors;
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
					const idx = barParams[0].dataIndex;
					let html = `<strong style="color:${cc.textPrimary}">${barParams[0].axisValueLabel}</strong><br/>`;
					for (const p of barParams) {
						let n = 0;
						if (!byFeature) {
							n = sampleCounts.get(`${idx}:${rubrics.indexOf(String(p.seriesName))}`) ?? 0;
						} else {
							const di = dimValues.indexOf(String(p.seriesName));
							n = di >= 0 ? (sampleCounts.get(`${idx}:${di}`) ?? 0) : 0;
						}
						html += `${p.marker} <span style="color:${cc.textSecondary}">${p.seriesName}:</span> <strong style="color:${cc.textPrimary}">${p.value.toFixed(2)}</strong> <span style="color:${cc.textMuted}">(n=${n})</span><br/>`;
					}
					return html;
				}
			},
			legend: {
				data: legendData,
				textStyle: { color: cc.textSecondary, fontSize: 12 },
				top: 4,
				itemGap: 16,
				itemWidth: 14,
				itemHeight: 10
			},
			grid: { top: 60, bottom: 80, left: 65, right: 30, containLabel: false },
			xAxis: {
				type: 'category',
				data: xAxisData,
				axisLabel: { color: cc.textMuted, fontSize: 11, rotate: xAxisData.some((v) => v.length > 12) ? 30 : 0 },
				axisLine: { lineStyle: { color: cc.axisLine } },
				axisTick: { lineStyle: { color: cc.axisLine } },
				name: xAxisName,
				nameLocation: 'middle',
				nameGap: 50,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 }
			},
			yAxis: {
				type: 'value',
				min: 0,
				max: maxScore,
				name: `Score (0-${maxScore})`,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 },
				axisLabel: { color: cc.textMuted, fontSize: 11 },
				axisLine: { show: false },
				axisTick: { show: false },
				splitLine: { lineStyle: { color: cc.gridLine, width: 1, type: 'dashed' } }
			},
			animationDuration: 600,
			animationEasing: 'cubicOut',
			series: [...(series as any[]), ...(errorSeries as any[])]
		};
	}

	function buildModelComparisonOption(
		results: AnalysisResult[],
		side: 'manual' | 'vlm',
		ctx: EvaluatorScoreContext,
		emptyMsg: string
	): EChartsOption {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartOption(emptyMsg);

		const scorableResults = results.filter((r) =>
			side === 'manual'
				? resultIsScorableManual(r, rubrics, ctx)
				: resultIsScorableVlm(r, rubrics, ctx)
		);
		if (scorableResults.length === 0) return emptyChartOption(emptyMsg);

		const modelNames = [...new Set(scorableResults.map((r) => r.model_name))].sort();
		if (modelNames.length === 0) return emptyChartOption('No models found');

		const maxScore = getMaxScoreForResults(scorableResults);
		const series: EChartsOption['series'] = [];
		const errorSeries: EChartsOption['series'] = [];
		const barCatGap = 0.3;
		const barGapRatio = 0;
		const sampleCounts = new Map<string, number>();

		for (let ri = 0; ri < rubrics.length; ri++) {
			const rubric = rubrics[ri];
			const barData: number[] = [];
			const errorLow: number[] = [];
			const errorHigh: number[] = [];

			for (let mi = 0; mi < modelNames.length; mi++) {
				const model = modelNames[mi];
				const modelResults = scorableResults.filter((r) => r.model_name === model);
				const scores = collectRubricSamples(modelResults, rubric, side, false, ctx);
				sampleCounts.set(`${mi}:${ri}`, scores.length);
				const avg = mean(scores);
				const err = ci95(scores);
				barData.push(Number(avg.toFixed(2)));
				errorLow.push(Number(Math.max(0, avg - err).toFixed(2)));
				errorHigh.push(Number(Math.min(maxScore, avg + err).toFixed(2)));
			}

			const color = CHART_SERIES_COLORS[ri % CHART_SERIES_COLORS.length];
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
					const ciColor = CHART_SERIES_COLORS[seriesIdx % CHART_SERIES_COLORS.length];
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

		const cc = chartColors;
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
					const mi = barParams[0].dataIndex;
					let html = `<strong style="color:${cc.textPrimary}">${barParams[0].axisValueLabel}</strong><br/>`;
					for (const p of barParams) {
						const n = sampleCounts.get(`${mi}:${rubrics.indexOf(p.seriesName)}`) ?? 0;
						html += `${p.marker} <span style="color:${cc.textSecondary}">${p.seriesName}:</span> <strong style="color:${cc.textPrimary}">${p.value.toFixed(2)}</strong> <span style="color:${cc.textMuted}">(n=${n})</span><br/>`;
					}
					return html;
				}
			},
			legend: {
				data: rubrics,
				textStyle: { color: cc.textSecondary, fontSize: 12 },
				top: 4,
				itemGap: 16,
				itemWidth: 14,
				itemHeight: 10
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
				type: 'value',
				min: 0,
				max: maxScore,
				name: `Score (0-${maxScore})`,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 },
				axisLabel: { color: cc.textMuted, fontSize: 11 },
				axisLine: { show: false },
				axisTick: { show: false },
				splitLine: { lineStyle: { color: cc.gridLine, width: 1, type: 'dashed' } }
			},
			animationDuration: 600,
			animationEasing: 'cubicOut',
			series: [...(series as any[]), ...(errorSeries as any[])]
		};
	}

	// ── Generic violin chart builder ─────────────────────────────────
	function buildViolinOption(
		results: AnalysisResult[],
		side: 'manual' | 'vlm',
		ctx: EvaluatorScoreContext,
		categoryExtractor: (r: AnalysisResult) => string,
		categoryAxisName: string,
		emptyMsg: string,
		impactEncoding: 'rubric' | 'feature' = 'rubric'
	): EChartsOption {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartOption(emptyMsg);

		const scorableResults = results.filter((r) =>
			side === 'manual'
				? resultIsScorableManual(r, rubrics, ctx)
				: resultIsScorableVlm(r, rubrics, ctx)
		);
		if (scorableResults.length === 0) return emptyChartOption(emptyMsg);

		const categories = [...new Set(scorableResults.map(categoryExtractor))].sort();
		if (categories.length === 0) return emptyChartOption('No categories found');

		const featureOnX = impactEncoding === 'feature';
		const xCats = featureOnX ? rubrics : categories;
		const nSeries = featureOnX ? categories.length : rubrics.length;

		const maxScore = getMaxScoreForResults(scorableResults);
		const barCatGap = 0.3;
		const barCount = nSeries;

		const violinProfiles = new Map<string, { kde: { y: number; d: number }[]; med: number; avg: number; s: number; n: number }>();
		const maxDensityPerSeries = new Map<number, number>();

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

		const series: any[] = [];

		for (let si = 0; si < nSeries; si++) {
			const name = featureOnX ? categories[si] : rubrics[si];
			const color = CHART_SERIES_COLORS[si % CHART_SERIES_COLORS.length];
			const seriesIdx = si;

			series.push({
				name,
				type: 'custom',
				renderItem: (_params: unknown, api: any) => {
					const catIdx = api.value(0);
					const bandWidth = api.size([1, 0])[0];
					const usable = bandWidth * (1 - barCatGap);
					const slotWidth = usable / barCount;
					const cx = api.coord([catIdx, 0])[0] - usable / 2 + (seriesIdx + 0.5) * slotWidth;
					const halfW = slotWidth * 0.42;

					const profile = violinProfiles.get(`${catIdx}:${seriesIdx}`);
					if (!profile || profile.kde.length === 0) {
						if (profile && profile.n === 1) {
							const py = api.coord([0, profile.avg])[1];
							return {
								type: 'group',
								children: [
									{ type: 'circle', shape: { cx, cy: py, r: 3 }, style: { fill: color, opacity: 0.85 } }
								]
							};
						}
						return { type: 'group', children: [] };
					}

					const polygon: number[][] = [];
					for (let i = profile.kde.length - 1; i >= 0; i--) {
						const py = api.coord([0, profile.kde[i].y])[1];
						polygon.push([cx - profile.kde[i].d * halfW, py]);
					}
					for (const pt of profile.kde) {
						const py = api.coord([0, pt.y])[1];
						polygon.push([cx + pt.d * halfW, py]);
					}

					const medY = api.coord([0, profile.med])[1];
					const avgY = api.coord([0, profile.avg])[1];

					return {
						type: 'group',
						children: [
							{
								type: 'polygon',
								shape: { points: polygon },
								style: { fill: color, opacity: 0.3 },
							},
							{
								type: 'polyline',
								shape: { points: polygon },
								style: { stroke: color, lineWidth: 1.5, opacity: 0.8, fill: 'none' },
							},
							{
								type: 'line',
								shape: { x1: cx - halfW * 0.5, y1: medY, x2: cx + halfW * 0.5, y2: medY },
								style: { stroke: color, lineWidth: 2, opacity: 0.9 },
							},
							{
								type: 'circle',
								shape: { cx, cy: avgY, r: 2.5 },
								style: { fill: '#fff', stroke: color, lineWidth: 1.5, opacity: 0.9 },
							}
						]
					};
				},
				data: xCats.map((_, xi) => [xi]),
				z: 5,
			});
		}

		const legendData = featureOnX ? categories : rubrics;
		const xAxisName = featureOnX ? 'Rubric' : categoryAxisName;

		const cc = chartColors;
		return {
			backgroundColor: 'transparent',
			tooltip: {
				trigger: 'axis',
				axisPointer: { type: 'shadow', shadowStyle: { color: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' } },
				backgroundColor: cc.tooltipBg,
				borderColor: cc.tooltipBorder,
				textStyle: { color: cc.tooltipText, fontSize: 12 },
				formatter: (params: any) => {
					if (!Array.isArray(params) || params.length === 0) return '';
					const catIdx = params[0].value[0];
					const xLabel = xCats[catIdx] ?? '';
					let html = `<strong style="color:${cc.textPrimary}">${xLabel}</strong><br/>`;
					for (let si = 0; si < nSeries; si++) {
						const profile = violinProfiles.get(`${catIdx}:${si}`);
						if (!profile || profile.n === 0) continue;
						const seriesLabel = featureOnX ? categories[si] : rubrics[si];
						const c = CHART_SERIES_COLORS[si % CHART_SERIES_COLORS.length];
						html += `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c};margin-right:4px;"></span>`;
						html += `<span style="color:${cc.textSecondary}">${seriesLabel}:</span> `;
						html += `<span style="color:${cc.textPrimary}">n=${profile.n}, med=${profile.med.toFixed(2)}, \u03BC=${profile.avg.toFixed(2)}, \u03C3=${profile.s.toFixed(2)}</span><br/>`;
					}
					return html;
				}
			},
			legend: {
				data: legendData,
				textStyle: { color: cc.textSecondary, fontSize: 12 },
				top: 4,
				itemGap: 16,
				itemWidth: 14,
				itemHeight: 10
			},
			grid: { top: 60, bottom: 80, left: 65, right: 30, containLabel: false },
			xAxis: {
				type: 'category',
				data: xCats,
				axisLabel: { color: cc.textMuted, fontSize: 11, rotate: xCats.some((v) => v.length > 12) ? 30 : 0 },
				axisLine: { lineStyle: { color: cc.axisLine } },
				axisTick: { lineStyle: { color: cc.axisLine } },
				name: xAxisName,
				nameLocation: 'middle',
				nameGap: 50,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 }
			},
			yAxis: {
				type: 'value',
				min: 0,
				max: maxScore,
				name: `Score (0-${maxScore})`,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 },
				axisLabel: { color: cc.textMuted, fontSize: 11 },
				axisLine: { show: false },
				axisTick: { show: false },
				splitLine: { lineStyle: { color: cc.gridLine, width: 1, type: 'dashed' } }
			},
			animationDuration: 600,
			animationEasing: 'cubicOut',
			series
		};
	}

	// ── Generic boxplot chart builder ────────────────────────────────
	function buildBoxplotOption(
		results: AnalysisResult[],
		side: 'manual' | 'vlm',
		ctx: EvaluatorScoreContext,
		categoryExtractor: (r: AnalysisResult) => string,
		categoryAxisName: string,
		emptyMsg: string,
		impactEncoding: 'rubric' | 'feature' = 'rubric'
	): EChartsOption {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartOption(emptyMsg);

		const scorableResults = results.filter((r) =>
			side === 'manual'
				? resultIsScorableManual(r, rubrics, ctx)
				: resultIsScorableVlm(r, rubrics, ctx)
		);
		if (scorableResults.length === 0) return emptyChartOption(emptyMsg);

		const categories = [...new Set(scorableResults.map(categoryExtractor))].sort();
		if (categories.length === 0) return emptyChartOption('No categories found');

		const featureOnX = impactEncoding === 'feature';
		const xCats = featureOnX ? rubrics : categories;
		const nSeries = featureOnX ? categories.length : rubrics.length;

		const maxScore = getMaxScoreForResults(scorableResults);
		const barCatGap = 0.3;
		const barCount = nSeries;

		const boxStats = new Map<string, ReturnType<typeof quartiles> & { n: number; avg: number }>();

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

		const series: any[] = [];

		for (let si = 0; si < nSeries; si++) {
			const name = featureOnX ? categories[si] : rubrics[si];
			const color = CHART_SERIES_COLORS[si % CHART_SERIES_COLORS.length];
			const seriesIdx = si;

			series.push({
				name,
				type: 'custom',
				renderItem: (_params: unknown, api: any) => {
					const catIdx = api.value(0);
					const bandWidth = api.size([1, 0])[0];
					const usable = bandWidth * (1 - barCatGap);
					const slotWidth = usable / barCount;
					const cx = api.coord([catIdx, 0])[0] - usable / 2 + (seriesIdx + 0.5) * slotWidth;
					const halfW = slotWidth * 0.35;

					const stat = boxStats.get(`${catIdx}:${seriesIdx}`);
					if (!stat || stat.n === 0) return { type: 'group', children: [] };

					if (stat.n === 1) {
						const py = api.coord([0, stat.avg])[1];
						return {
							type: 'group',
							children: [
								{ type: 'circle', shape: { cx, cy: py, r: 3 }, style: { fill: color, opacity: 0.85 } }
							]
						};
					}

					const q1Y = api.coord([0, stat.q1])[1];
					const q2Y = api.coord([0, stat.q2])[1];
					const q3Y = api.coord([0, stat.q3])[1];
					const wLoY = api.coord([0, stat.wLo])[1];
					const wHiY = api.coord([0, stat.wHi])[1];

					const children: any[] = [
						{
							type: 'line',
							shape: { x1: cx, y1: wLoY, x2: cx, y2: q1Y },
							style: { stroke: color, lineWidth: 1.5, opacity: 0.7 }
						},
						{
							type: 'line',
							shape: { x1: cx, y1: q3Y, x2: cx, y2: wHiY },
							style: { stroke: color, lineWidth: 1.5, opacity: 0.7 }
						},
						{
							type: 'line',
							shape: { x1: cx - halfW * 0.5, y1: wLoY, x2: cx + halfW * 0.5, y2: wLoY },
							style: { stroke: color, lineWidth: 2, opacity: 0.7 }
						},
						{
							type: 'line',
							shape: { x1: cx - halfW * 0.5, y1: wHiY, x2: cx + halfW * 0.5, y2: wHiY },
							style: { stroke: color, lineWidth: 2, opacity: 0.7 }
						},
						{
							type: 'rect',
							shape: { x: cx - halfW, y: q3Y, width: halfW * 2, height: q1Y - q3Y },
							style: { fill: color, opacity: 0.3, stroke: color, lineWidth: 1.5 }
						},
						{
							type: 'line',
							shape: { x1: cx - halfW, y1: q2Y, x2: cx + halfW, y2: q2Y },
							style: { stroke: color, lineWidth: 2.5, opacity: 0.95 }
						}
					];

					for (const ov of stat.outliers) {
						const oy = api.coord([0, ov])[1];
						children.push({
							type: 'circle',
							shape: { cx, cy: oy, r: 2 },
							style: { fill: 'none', stroke: color, lineWidth: 1.5, opacity: 0.7 }
						});
					}

					return { type: 'group', children };
				},
				data: xCats.map((_, xi) => [xi]),
				z: 5,
			});
		}

		const legendData = featureOnX ? categories : rubrics;
		const xAxisName = featureOnX ? 'Rubric' : categoryAxisName;

		const cc = chartColors;
		return {
			backgroundColor: 'transparent',
			tooltip: {
				trigger: 'axis',
				axisPointer: { type: 'shadow', shadowStyle: { color: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' } },
				backgroundColor: cc.tooltipBg,
				borderColor: cc.tooltipBorder,
				textStyle: { color: cc.tooltipText, fontSize: 12 },
				formatter: (params: any) => {
					if (!Array.isArray(params) || params.length === 0) return '';
					const catIdx = params[0].value[0];
					const xLabel = xCats[catIdx] ?? '';
					let html = `<strong style="color:${cc.textPrimary}">${xLabel}</strong><br/>`;
					for (let si = 0; si < nSeries; si++) {
						const stat = boxStats.get(`${catIdx}:${si}`);
						if (!stat || stat.n === 0) continue;
						const seriesLabel = featureOnX ? categories[si] : rubrics[si];
						const c = CHART_SERIES_COLORS[si % CHART_SERIES_COLORS.length];
						html += `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${c};margin-right:4px;"></span>`;
						html += `<span style="color:${cc.textSecondary}">${seriesLabel}:</span> `;
						html += `<span style="color:${cc.textPrimary}">n=${stat.n}, Q1=${stat.q1.toFixed(2)}, med=${stat.q2.toFixed(2)}, Q3=${stat.q3.toFixed(2)}</span><br/>`;
					}
					return html;
				}
			},
			legend: {
				data: legendData,
				textStyle: { color: cc.textSecondary, fontSize: 12 },
				top: 4,
				itemGap: 16,
				itemWidth: 14,
				itemHeight: 10
			},
			grid: { top: 60, bottom: 80, left: 65, right: 30, containLabel: false },
			xAxis: {
				type: 'category',
				data: xCats,
				axisLabel: { color: cc.textMuted, fontSize: 11, rotate: xCats.some((v) => v.length > 12) ? 30 : 0 },
				axisLine: { lineStyle: { color: cc.axisLine } },
				axisTick: { lineStyle: { color: cc.axisLine } },
				name: xAxisName,
				nameLocation: 'middle',
				nameGap: 50,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 }
			},
			yAxis: {
				type: 'value',
				min: 0,
				max: maxScore,
				name: `Score (0-${maxScore})`,
				nameTextStyle: { color: cc.textMuted, fontSize: 12 },
				axisLabel: { color: cc.textMuted, fontSize: 11 },
				axisLine: { show: false },
				axisTick: { show: false },
				splitLine: { lineStyle: { color: cc.gridLine, width: 1, type: 'dashed' } }
			},
			animationDuration: 600,
			animationEasing: 'cubicOut',
			series
		};
	}

	// ── Viz 1: Dimension Impact (Manual + VLM side by side) ──────────
	const dimImpactManualOption = $derived.by((): EChartsOption =>
		buildDimensionImpactOption(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			'No results with manual evaluation',
			dimensionImpactColorBy
		)
	);
	const dimImpactVlmOption = $derived.by((): EChartsOption =>
		buildDimensionImpactOption(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			'No VLM-Judge scores for current evaluator selection',
			dimensionImpactColorBy
		)
	);

	// ── Viz 2: Model Comparison (Manual + VLM side by side) ──────────
	const modelCompManualOption = $derived.by((): EChartsOption =>
		buildModelComparisonOption(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			'No results with manual evaluation'
		)
	);
	const modelCompVlmOption = $derived.by((): EChartsOption =>
		buildModelComparisonOption(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			'No VLM-Judge scores for current evaluator selection'
		)
	);

	// ── Violin: Dimension Impact (Manual + VLM side by side) ─────────
	const dimImpactManualViolinOption = $derived.by((): EChartsOption =>
		buildViolinOption(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			(r) => getDimensionValue(r, selectedDimension),
			DIMENSION_LABELS[selectedDimension],
			'No results with manual evaluation',
			dimensionImpactColorBy
		)
	);
	const dimImpactVlmViolinOption = $derived.by((): EChartsOption =>
		buildViolinOption(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			(r) => getDimensionValue(r, selectedDimension),
			DIMENSION_LABELS[selectedDimension],
			'No VLM-Judge scores for current evaluator selection',
			dimensionImpactColorBy
		)
	);

	// ── Violin: Model Comparison (Manual + VLM side by side) ─────────
	const modelCompManualViolinOption = $derived.by((): EChartsOption =>
		buildViolinOption(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			(r) => r.model_name,
			'Model',
			'No results with manual evaluation'
		)
	);
	const modelCompVlmViolinOption = $derived.by((): EChartsOption =>
		buildViolinOption(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			(r) => r.model_name,
			'Model',
			'No VLM-Judge scores for current evaluator selection'
		)
	);

	// ── Boxplot: Dimension Impact (Manual + VLM side by side) ────────
	const dimImpactManualBoxplotOption = $derived.by((): EChartsOption =>
		buildBoxplotOption(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			(r) => getDimensionValue(r, selectedDimension),
			DIMENSION_LABELS[selectedDimension],
			'No results with manual evaluation',
			dimensionImpactColorBy
		)
	);
	const dimImpactVlmBoxplotOption = $derived.by((): EChartsOption =>
		buildBoxplotOption(
			aggregationResults,
			'vlm',
			evaluatorScoreContext,
			(r) => getDimensionValue(r, selectedDimension),
			DIMENSION_LABELS[selectedDimension],
			'No VLM-Judge scores for current evaluator selection',
			dimensionImpactColorBy
		)
	);

	const rubricScoreFacetModel = $derived.by(() => {
		const rubrics = getRubricsForResults(aggregationResults);
		return buildRubricScoreFacetData(
			aggregationResults,
			rubrics,
			(r) => getDimensionValue(r, selectedDimension),
			evaluatorScoreContext
		);
	});

	// ── Boxplot: Model Comparison (Manual + VLM side by side) ────────
	const modelCompManualBoxplotOption = $derived.by((): EChartsOption =>
		buildBoxplotOption(
			aggregationResults,
			'manual',
			evaluatorScoreContext,
			(r) => r.model_name,
			'Model',
			'No results with manual evaluation'
		)
	);
	const modelCompVlmBoxplotOption = $derived.by((): EChartsOption =>
		buildBoxplotOption(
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

		const judgeSet = new Set<string>();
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

	function emptyChartOption(message: string): EChartsOption {
		return {
			backgroundColor: 'transparent',
			title: {
				text: message,
				left: 'center',
				top: 'center',
				textStyle: { color: chartColors.textMuted, fontSize: 14, fontWeight: 'normal' }
			}
		};
	}

	// ── Selection helpers ─────────────────────────────────────────────
	function selectAll() {
		selectedKeys = new Set(configFilteredResults.map(resultKey));
	}

	function deselectAll() {
		selectedKeys = new Set();
	}

	function invertSelection() {
		const next = new Set<string>();
		for (const r of configFilteredResults) {
			const k = resultKey(r);
			if (!selectedKeys.has(k)) next.add(k);
		}
		selectedKeys = next;
	}

	function toggleResult(r: AnalysisResult) {
		const k = resultKey(r);
		const next = new Set(selectedKeys);
		if (next.has(k)) next.delete(k);
		else next.add(k);
		selectedKeys = next;
	}

	function toggleFilter<T>(arr: T[], value: T): T[] {
		return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
	}

	function vlmJudgeModelsForResult(r: AnalysisResult): string[] {
		return (r.vlm_evaluations ?? []).map((e) => e.judge_model.model_name);
	}

	function inputsLabel(r: AnalysisResult): string {
		return r.inputs_used.join('+');
	}

	function loadInBenchmark(results: AnalysisResult[]) {
		if (results.length === 0) return;
		const datasetIds = [...new Set(results.map((r) => r.dataset_id))];
		const taskKeys = new Set(results.map((r) => `${r.dataset_id}::${r.chart_id}::${r.task_id}`));
		setAnalysisTaskTransfer({ datasetIds, taskKeys });
		goto('/benchmark');
	}

	function loadTasksInBenchmark(tasks: { dataset_id: string; chart_id: string; task_id: string }[]) {
		if (tasks.length === 0) return;
		const datasetIds = [...new Set(tasks.map((t) => t.dataset_id))];
		const taskKeys = new Set(tasks.map((t) => `${t.dataset_id}::${t.chart_id}::${t.task_id}`));
		setAnalysisTaskTransfer({ datasetIds, taskKeys });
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
			'model_name', 'dataset_id', 'chart_id', 'task_id', 'task_type',
			'inputs_used', 'output_type', 'prompt_level', 'description_level', 'score_source', 'status'
		];

		const manualPidsUnion = [
			...new Set(
				aggregationResults.flatMap((r) => effectiveManualPids(r, filterEvaluators))
			)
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
		await loadAnalysisResults();
		await loadAllTasks();
	});
</script>

<div class="space-y-4">
	<!-- Header -->
	<div class="flex items-center justify-between gap-4">
		<div class="min-w-0">
			<h1 class="text-2xl font-bold leading-tight text-[var(--text-primary)]">Analysis</h1>
			<p class="mt-0.5 text-sm leading-snug text-[var(--text-muted)]">
				Visualize model performance across all benchmark results
			</p>
		</div>
		{#if analysisState.loading}
			<div class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
				<Loader2 class="h-4 w-4 animate-spin" />
				Loading results{runsState.runs.length > 0 ? ` from ${runsState.runs.length} run${runsState.runs.length !== 1 ? 's' : ''}` : ''}...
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
		<div class="space-y-4 animate-in">
			<!-- Loading hero -->
			<div class="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-8 py-16 text-center">
				<div class="absolute inset-0 bg-gradient-to-r from-transparent via-[var(--color-aurora-cyan)]/[0.03] to-transparent skeleton-shimmer"></div>
				<div class="relative">
					<div class="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--color-aurora-cyan)]/10 ring-1 ring-[var(--color-aurora-cyan)]/20">
						<Loader2 class="h-8 w-8 animate-spin text-[var(--color-aurora-cyan)]" />
					</div>
					<h2 class="text-lg font-semibold text-[var(--text-primary)]">Loading Analysis Data</h2>
					<p class="mx-auto mt-2 max-w-md text-sm text-[var(--text-muted)]">
						{#if runsState.runs.length > 0}
							Processing <span class="font-medium text-[var(--color-aurora-cyan)]">{runsState.runs.length}</span> benchmark run{runsState.runs.length !== 1 ? 's' : ''}
							with <span class="font-medium text-[var(--color-aurora-cyan)]">{runsState.runs.reduce((s, r) => s + r.total_tasks, 0)}</span> total tasks.
							This may take a moment for large result sets.
						{:else}
							Fetching benchmark runs and aggregating results across all tasks...
						{/if}
					</p>
					{#if runsState.runs.length > 0}
						<div class="mx-auto mt-5 flex max-w-xs flex-wrap justify-center gap-1.5">
							{#each runsState.runs.slice(0, 6) as run, i}
								<span
									class="inline-flex items-center rounded-md px-2 py-1 text-[10px] font-medium ring-1 ring-inset opacity-0"
									style="background: var(--color-aurora-cyan)08; color: var(--color-aurora-cyan); ring-color: var(--color-aurora-cyan)25; animation: fadeInUp 0.4s ease-out {0.2 + i * 0.1}s forwards;"
								>
									{run.model_name}
								</span>
							{/each}
							{#if runsState.runs.length > 6}
								<span class="inline-flex items-center rounded-md px-2 py-1 text-[10px] text-[var(--text-muted)] opacity-0" style="animation: fadeInUp 0.4s ease-out 0.8s forwards;">
									+{runsState.runs.length - 6} more
								</span>
							{/if}
						</div>
					{/if}
				</div>
			</div>

			<!-- Skeleton: Filters section -->
			<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
				<div class="flex items-center gap-3 mb-5">
					<div class="h-4 w-4 rounded bg-[var(--text-muted)]/10 skeleton-pulse"></div>
					<div class="h-4 w-28 rounded bg-[var(--text-muted)]/10 skeleton-pulse"></div>
					<div class="h-5 w-16 rounded-full bg-[var(--text-muted)]/8 skeleton-pulse"></div>
				</div>
				<div class="space-y-4">
					{#each [1, 2, 3] as _, row}
						<div>
							<div class="mb-2 h-3 w-20 rounded bg-[var(--text-muted)]/8 skeleton-pulse" style="animation-delay: {row * 150}ms"></div>
							<div class="flex flex-wrap gap-1.5">
								{#each Array(4 + row * 2) as _, j}
									<div
										class="h-7 rounded-md bg-[var(--text-muted)]/6 skeleton-pulse"
										style="width: {48 + Math.sin(row * 3 + j * 7) * 24}px; animation-delay: {row * 150 + j * 50}ms"
									></div>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</div>

			<!-- Skeleton: Task coverage grid -->
			<div class="grid gap-4 md:grid-cols-2">
				{#each [1, 2] as box}
					<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
						<div class="mb-3 flex items-center gap-2">
							<div class="h-7 w-7 rounded-lg bg-[var(--text-muted)]/10 skeleton-pulse"></div>
							<div class="flex-1 space-y-1.5">
								<div class="h-4 w-32 rounded bg-[var(--text-muted)]/10 skeleton-pulse" style="animation-delay: {box * 100}ms"></div>
								<div class="h-3 w-48 rounded bg-[var(--text-muted)]/6 skeleton-pulse" style="animation-delay: {box * 100 + 50}ms"></div>
							</div>
						</div>
						<div class="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2">
							{#each [1, 2, 3] as line}
								<div class="flex items-center gap-2 px-2 py-1.5">
									<div class="h-3 w-3 rounded bg-[var(--text-muted)]/8 skeleton-pulse" style="animation-delay: {box * 100 + line * 80}ms"></div>
									<div class="h-3 rounded bg-[var(--text-muted)]/8 skeleton-pulse" style="width: {60 + line * 20}px; animation-delay: {box * 100 + line * 80}ms"></div>
									<div class="ml-auto h-3 w-20 rounded bg-[var(--text-muted)]/6 skeleton-pulse" style="animation-delay: {box * 100 + line * 80 + 30}ms"></div>
								</div>
							{/each}
						</div>
					</div>
				{/each}
			</div>

			<!-- Skeleton: Charts area -->
			<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
				<div class="mb-4 space-y-2">
					<div class="h-5 w-40 rounded bg-[var(--text-muted)]/10 skeleton-pulse"></div>
					<div class="h-3 w-72 rounded bg-[var(--text-muted)]/6 skeleton-pulse" style="animation-delay: 100ms"></div>
				</div>
				<div class="grid gap-4 md:grid-cols-2">
					{#each [1, 2] as chart}
						<div class="space-y-2">
							<div class="mx-auto h-3 w-28 rounded bg-[var(--text-muted)]/8 skeleton-pulse" style="animation-delay: {chart * 120}ms"></div>
							<div class="flex h-[320px] items-end gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6">
								{#each Array(7) as _, bar}
									<div class="flex-1 rounded-t bg-[var(--text-muted)]/6 skeleton-pulse" style="height: {20 + Math.sin(chart * 5 + bar * 2.5) * 30 + 30}%; animation-delay: {chart * 120 + bar * 60}ms"></div>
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
		<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
			<button
				onclick={() => (filtersExpanded = !filtersExpanded)}
				class="flex w-full items-center justify-between px-6 py-4"
			>
				<div class="flex items-center gap-2">
					<Filter class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
					<h2 class="text-sm font-semibold text-[var(--text-primary)]">Filters & Selection</h2>
					<span class="ml-2 rounded-full bg-[var(--color-aurora-cyan)]/10 px-2 py-0.5 text-xs text-[var(--color-aurora-cyan)]">
						{filteredResults.length} results
					</span>
				</div>
				{#if filtersExpanded}
					<ChevronDown class="h-4 w-4 text-[var(--text-muted)]" />
				{:else}
					<ChevronRight class="h-4 w-4 text-[var(--text-muted)]" />
				{/if}
			</button>

			{#if filtersExpanded}
			<div class="space-y-5 border-t border-[var(--border-subtle)] px-6 py-5">
				<!-- Models Filter -->
				<div>
					<div class="mb-2 flex items-center justify-between">
						<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">Models</h3>
						<div class="flex gap-2">
							<button onclick={() => (filterModels = [...allModelNames])} class="text-[10px] text-[var(--color-aurora-cyan)] hover:underline">All</button>
							<button onclick={() => (filterModels = [])} class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">Clear</button>
						</div>
					</div>
					<div class="flex flex-wrap gap-1.5">
						{#each allModelNames as model}
							{@const active = filterModels.includes(model)}
							<button
								onclick={() => (filterModels = toggleFilter(filterModels, model))}
								class="rounded-md border px-2.5 py-1 text-xs transition-all
									{active
									? 'border-blue-500/50 bg-blue-500/10 text-blue-400'
									: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
							>
								{model}
							</button>
						{/each}
					</div>
				</div>

				<!-- Dataset Filter -->
				<div>
						<div class="mb-2 flex items-center justify-between">
							<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">Datasets</h3>
							<div class="flex gap-2">
								<button onclick={() => (filterDatasets = [...allDatasetIds])} class="text-[10px] text-[var(--color-aurora-cyan)] hover:underline">All</button>
								<button onclick={() => (filterDatasets = [])} class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">Clear</button>
							</div>
						</div>
						<div class="flex flex-wrap gap-1.5">
							{#each allDatasetIds as dsId}
								{@const active = filterDatasets.includes(dsId)}
								<button
									onclick={() => (filterDatasets = toggleFilter(filterDatasets, dsId))}
									class="rounded-md border px-2.5 py-1 text-xs transition-all
										{active
										? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-400'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
								>
									{dsId}
								</button>
							{/each}
						</div>
					</div>

					<!-- Input Types Filter -->
					<div>
						<div class="mb-2 flex items-center justify-between">
							<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">Input Types</h3>
							<button onclick={() => (filterInputTypes = [])} class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">Clear</button>
						</div>
						<div class="flex flex-wrap gap-1.5">
							{#each allInputTypes as type}
								{@const active = filterInputTypes.includes(type)}
								<button
									onclick={() => (filterInputTypes = toggleFilter(filterInputTypes, type))}
									class="rounded-md border px-2.5 py-1 text-xs transition-all
										{active
										? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
								>
									{type}
								</button>
							{/each}
						</div>
					</div>

					<!-- Output Type Filter -->
					<div>
						<div class="mb-2 flex items-center justify-between">
							<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">Output Type</h3>
							<button onclick={() => (filterOutputTypes = [])} class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">Clear</button>
						</div>
						<div class="flex flex-wrap gap-1.5">
							{#each allOutputTypes as type}
								{@const active = filterOutputTypes.includes(type)}
								<button
									onclick={() => (filterOutputTypes = toggleFilter(filterOutputTypes, type))}
									class="rounded-md border px-2.5 py-1 text-xs transition-all
										{active
										? 'border-[var(--color-aurora-green)]/50 bg-[var(--color-aurora-green)]/10 text-[var(--color-aurora-green)]'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
								>
									{type}
								</button>
							{/each}
						</div>
					</div>

					<!-- Prompt Level Filter -->
					<div>
						<div class="mb-2 flex items-center justify-between">
							<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">Prompt Level</h3>
							<button onclick={() => (filterPromptLevels = [])} class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">Clear</button>
						</div>
						<div class="flex flex-wrap gap-1.5">
							{#each allPromptLevels as level}
								{@const active = filterPromptLevels.includes(level)}
								<button
									onclick={() => (filterPromptLevels = toggleFilter(filterPromptLevels, level))}
									class="rounded-md border px-2.5 py-1 text-xs transition-all
										{active
										? 'border-[var(--color-aurora-amber)]/50 bg-[var(--color-aurora-amber)]/10 text-[var(--color-aurora-amber)]'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
								>
									{level}
								</button>
							{/each}
						</div>
					</div>

					<!-- Description Level Filter -->
					<div>
						<div class="mb-2 flex items-center justify-between">
							<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">Chart Description Level</h3>
							<button onclick={() => (filterDescLevels = [])} class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">Clear</button>
						</div>
						<div class="flex flex-wrap gap-1.5">
							{#each allDescLevels as level}
								{@const active = filterDescLevels.includes(level)}
								<button
									onclick={() => (filterDescLevels = toggleFilter(filterDescLevels, level))}
									class="rounded-md border px-2.5 py-1 text-xs transition-all
										{active
										? 'border-[var(--color-aurora-pink)]/50 bg-[var(--color-aurora-pink)]/10 text-[var(--color-aurora-pink)]'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
								>
									{level}
								</button>
							{/each}
						</div>
					</div>

					<!-- Selection mode -->
				<div class="border-t border-[var(--border-subtle)] pt-4">
					<div class="flex items-center justify-between">
						<div class="flex items-center gap-3">
							<div class="flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5">
								<button
									onclick={() => (selectionMode = 'all')}
										class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all
											{selectionMode === 'all'
											? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
											: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
									>
										<Eye class="h-3.5 w-3.5" />
										All Filtered
									</button>
									<button
										onclick={() => (selectionMode = 'manual')}
										class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all
											{selectionMode === 'manual'
											? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
											: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
									>
										<ListChecks class="h-3.5 w-3.5" />
										Manual Selection
									</button>
								</div>
								<span class="text-xs text-[var(--text-muted)]">
									{selectedResults.length} of {configFilteredResults.length} selected{selectedConfigKeys.size > 0 ? ` (${selectedConfigKeys.size} config${selectedConfigKeys.size !== 1 ? 's' : ''})` : ''}
								</span>
							</div>
							{#if selectionMode === 'manual'}
								<div class="flex gap-2">
									<button onclick={selectAll} class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-cyan)] transition-colors hover:bg-[var(--color-aurora-cyan)]/10">Select All</button>
									<button onclick={invertSelection} class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]">Invert</button>
									<button onclick={deselectAll} class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]">Clear</button>
								</div>
							{/if}
						</div>
					</div>

					<!-- Model configuration selector -->
					{#if selectionMode === 'manual'}
						<div class="border-t border-[var(--border-subtle)] pt-4">
								<div class="mb-3 flex w-full items-center justify-between">
								<button
									onclick={() => (configHistoryExpanded = !configHistoryExpanded)}
									class="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]"
								>
									{#if configHistoryExpanded}<ChevronDown class="h-3 w-3" />{:else}<ChevronRight class="h-3 w-3" />{/if}
									<History class="h-3.5 w-3.5" />
									Model Configurations ({availableConfigs.length})
									{#if selectedConfigKeys.size > 0}
										<span class="ml-1 rounded-full bg-[var(--color-aurora-cyan)]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--color-aurora-cyan)]">
											{selectedConfigKeys.size} selected
										</span>
									{/if}
								</button>
								<div class="flex gap-2">
									<button onclick={selectAllConfigs} class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-cyan)] transition-colors hover:bg-[var(--color-aurora-cyan)]/10">All</button>
									<button onclick={clearConfigs} class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]">Clear</button>
								</div>
							</div>
							{#if configHistoryExpanded}
								<div class="max-h-80 space-y-2 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2">
									{#each availableConfigs as cfg (cfg.key)}
										{@const active = selectedConfigKeys.has(cfg.key)}
										{@const bc = cfg.benchmark_config as Record<string, unknown>}
										<button
											onclick={() => toggleConfigKey(cfg.key)}
											class="flex w-full items-center gap-3 rounded-lg p-3 text-left transition-all
												{active
												? 'bg-[var(--color-aurora-cyan)]/5 ring-1 ring-[var(--color-aurora-cyan)]/20'
												: 'bg-[var(--bg-input)] hover:bg-[var(--bg-hover)]'}"
										>
											<div class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all
												{active
												? 'border-[var(--color-aurora-cyan)] bg-[var(--color-aurora-cyan)]/20'
												: 'border-[var(--border-strong)]'}"
											>
												{#if active}
													<Check class="h-2.5 w-2.5 text-[var(--color-aurora-cyan)]" />
												{/if}
											</div>
											<div class="min-w-0 flex-1">
												<p class="text-xs font-medium text-[var(--text-primary)] truncate">
													{cfg.model_name}
												</p>
												<div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
													{#if bc.input_types}
														<span class="rounded bg-[var(--bg-input)] px-1.5 py-0.5">in: {(bc.input_types as string[]).join(', ')}</span>
													{/if}
													{#if bc.output_type}
														<span class="rounded bg-[var(--bg-input)] px-1.5 py-0.5">out: {bc.output_type}</span>
													{/if}
													{#if bc.prompt_level}
														<span class="rounded bg-[var(--bg-input)] px-1.5 py-0.5">{bc.prompt_level}</span>
													{/if}
													<span class="rounded bg-[var(--bg-input)] px-1.5 py-0.5">{cfg.filteredResultCount} results</span>
												</div>
											</div>
										</button>
									{/each}
								</div>
							{/if}
						</div>
					{/if}

					<!-- Manual selection result list -->
					{#if selectionMode === 'manual'}
						<div class="border-t border-[var(--border-subtle)] pt-4">
							<button
								onclick={() => (resultsListExpanded = !resultsListExpanded)}
								class="mb-3 flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]"
							>
								{#if resultsListExpanded}
									<ChevronDown class="h-3 w-3" />
								{:else}
									<ChevronRight class="h-3 w-3" />
								{/if}
								Results List ({configFilteredResults.length})
							</button>
							{#if resultsListExpanded}
								<div class="max-h-80 space-y-1 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2">
									{#each configFilteredResults as r (resultKey(r))}
										{@const isSelected = selectedKeys.has(resultKey(r))}
										<button
											onclick={() => toggleResult(r)}
											class="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left transition-all
												{isSelected
												? 'bg-[var(--color-aurora-cyan)]/5 ring-1 ring-[var(--color-aurora-cyan)]/20'
												: 'hover:bg-[var(--bg-hover)]'}"
										>
											<div class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all
												{isSelected
												? 'border-[var(--color-aurora-cyan)] bg-[var(--color-aurora-cyan)]/20'
												: 'border-[var(--border-strong)]'}"
											>
												{#if isSelected}
													<Check class="h-2.5 w-2.5 text-[var(--color-aurora-cyan)]" />
												{/if}
											</div>
											<div class="min-w-0 flex-1">
												<div class="flex items-center gap-1.5">
													<span class="truncate text-xs font-medium text-[var(--text-primary)]">
														{r.chart_id}/{r.task_id}
													</span>
												</div>
												<div class="mt-1 flex flex-wrap gap-1">
													<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-blue-500/15 text-blue-400 ring-1 ring-inset ring-blue-500/25">
														{r.model_name}
													</span>
													<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-[var(--color-aurora-purple)]/15 text-[var(--color-aurora-purple)] ring-1 ring-inset ring-[var(--color-aurora-purple)]/25">
														in:{inputsLabel(r)}
													</span>
													{#if r.output_type}
														<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-[var(--color-aurora-green)]/15 text-[var(--color-aurora-green)] ring-1 ring-inset ring-[var(--color-aurora-green)]/25">
															out:{r.output_type}
														</span>
													{/if}
													{#if r.prompt_level}
														<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-[var(--color-aurora-amber)]/15 text-[var(--color-aurora-amber)] ring-1 ring-inset ring-[var(--color-aurora-amber)]/25">
															prompt:{r.prompt_level}
														</span>
													{/if}
													<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-[var(--color-aurora-pink)]/15 text-[var(--color-aurora-pink)] ring-1 ring-inset ring-[var(--color-aurora-pink)]/25">
														{descLevelKey(r)}
													</span>
													{#each vlmJudgeModelsForResult(r) as judge}
														<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/25">
															vlm:{judge}
														</span>
													{/each}
												</div>
											</div>
										</button>
									{/each}
								</div>
							{/if}
						</div>
					{/if}
				</div>
			{/if}
		</div>

		<!-- ══════════════════════════════════════════════════════════════ -->
		<!-- Task Coverage (grouped: dataset → chart)                     -->
		<!-- ══════════════════════════════════════════════════════════════ -->
		<div class="grid gap-4 md:grid-cols-2">
			<!-- Tasks with results -->
			<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
				<div class="mb-3 flex items-center gap-2">
					<div class="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-aurora-green)]/15">
						<Check class="h-4 w-4 text-[var(--color-aurora-green)]" />
					</div>
					<div class="flex-1">
						<h3 class="text-sm font-semibold text-[var(--text-primary)]">Tasks with Results</h3>
						<p class="text-xs text-[var(--text-muted)]">{tasksWithResults.length} unique tasks across {tasksWithResultsGrouped.length} dataset(s)</p>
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
					<div class="max-h-64 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5">
						{#each tasksWithResultsGrouped as dsGroup}
							{@const dsKey = `twr:${dsGroup.dataset_id}`}
							<button onclick={() => toggleGroup(dsKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]">
								{#if expandedGroups.has(dsKey)}<ChevronDown class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
								<span class="font-medium text-[var(--color-aurora-green)]">{dsGroup.dataset_id}</span>
								<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{dsGroup.taskCount} tasks · {dsGroup.charts.length} charts · {dsGroup.resultCount} results</span>
							</button>
							{#if expandedGroups.has(dsKey)}
								<div class="ml-4 space-y-0.5">
									{#each dsGroup.charts as chartGroup}
										{@const cKey = `twr:${dsGroup.dataset_id}:${chartGroup.chart_id}`}
										<button onclick={() => toggleGroup(cKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]">
											{#if expandedGroups.has(cKey)}<ChevronDown class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{/if}
											<span class="text-[var(--text-primary)]">{chartGroup.chart_id}</span>
											<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{chartGroup.tasks.length} tasks · {chartGroup.resultCount} results</span>
										</button>
										{#if expandedGroups.has(cKey)}
											<div class="ml-6 space-y-0.5">
												{#each chartGroup.tasks as t}
													<div class="flex items-center justify-between rounded px-2 py-0.5 text-[11px]">
														<span class="text-[var(--text-secondary)]">{t.task_id}</span>
														<span class="rounded-full bg-[var(--color-aurora-green)]/10 px-1.5 py-0.5 text-[9px] text-[var(--color-aurora-green)]">{t.resultCount} result{(t.resultCount ?? 0) !== 1 ? 's' : ''}</span>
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
					<p class="text-xs text-[var(--text-muted)] italic">No tasks with results in current selection</p>
				{/if}
			</div>

			<!-- Tasks without results -->
			<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
				<div class="mb-3 flex items-center gap-2">
					<div class="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--text-muted)]/10">
						<BarChart3 class="h-4 w-4 text-[var(--text-muted)]" />
					</div>
					<div class="flex-1">
						<h3 class="text-sm font-semibold text-[var(--text-primary)]">Tasks without Results</h3>
						<p class="text-xs text-[var(--text-muted)]">
							{#if allTasksLoading}Loading...{:else}{tasksWithoutResults.length} tasks across {tasksWithoutResultsGrouped.length} dataset(s){/if}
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
					<div class="flex items-center justify-center py-4"><Loader2 class="h-4 w-4 animate-spin text-[var(--text-muted)]" /></div>
				{:else if tasksWithoutResultsGrouped.length > 0}
					<div class="max-h-64 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5">
						{#each tasksWithoutResultsGrouped as dsGroup}
							{@const dsKey = `twor:${dsGroup.dataset_id}`}
							<button onclick={() => toggleGroup(dsKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]">
								{#if expandedGroups.has(dsKey)}<ChevronDown class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
								<span class="font-medium text-[var(--text-muted)]">{dsGroup.dataset_id}</span>
								<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{dsGroup.taskCount} tasks · {dsGroup.charts.length} charts</span>
							</button>
							{#if expandedGroups.has(dsKey)}
								<div class="ml-4 space-y-0.5">
									{#each dsGroup.charts as chartGroup}
										{@const cKey = `twor:${dsGroup.dataset_id}:${chartGroup.chart_id}`}
										<button onclick={() => toggleGroup(cKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]">
											{#if expandedGroups.has(cKey)}<ChevronDown class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{/if}
											<span class="text-[var(--text-primary)]">{chartGroup.chart_id}</span>
											<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{chartGroup.tasks.length} tasks</span>
										</button>
										{#if expandedGroups.has(cKey)}
											<div class="ml-6 space-y-0.5">
												{#each chartGroup.tasks as t}
													<div class="rounded px-2 py-0.5 text-[11px] text-[var(--text-muted)]">{t.task_id}</div>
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
				<div class="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
					<div class="mb-3 flex items-center gap-2">
						<div class="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/15">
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
						<div class="max-h-56 flex-1 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5">
							{#each manualVlmGrouped as dsGroup}
								{@const dsKey = `mv:${dsGroup.dataset_id}`}
								<button onclick={() => toggleGroup(dsKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]">
									{#if expandedGroups.has(dsKey)}<ChevronDown class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
									<span class="font-medium text-[var(--color-aurora-cyan)]">{dsGroup.dataset_id}</span>
									<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{dsGroup.charts.length} charts · {dsGroup.resultCount} results</span>
								</button>
								{#if expandedGroups.has(dsKey)}
									<div class="ml-4 space-y-0.5">
										{#each dsGroup.charts as cGroup}
											{@const cKey = `mv:${dsGroup.dataset_id}:${cGroup.chart_id}`}
											<button onclick={() => toggleGroup(cKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]">
												{#if expandedGroups.has(cKey)}<ChevronDown class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{/if}
												<span class="text-[var(--text-primary)]">{cGroup.chart_id}</span>
												<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{cGroup.tasks.length} tasks · {cGroup.resultCount} results</span>
											</button>
											{#if expandedGroups.has(cKey)}
												<div class="ml-5 space-y-0.5">
													{#each cGroup.tasks as tGroup}
														<div class="rounded px-2 py-0.5 text-[11px]">
															<div class="flex items-center justify-between">
																<span class="text-[var(--text-secondary)]">{tGroup.task_id}</span>
																<span class="text-[9px] text-[var(--text-muted)]">{tGroup.results.length} result{tGroup.results.length !== 1 ? 's' : ''}</span>
															</div>
															{#each tGroup.results as r}
																<div class="ml-2 mt-0.5 text-[10px] text-[var(--text-muted)]">{r.model_name}</div>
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
						<p class="text-xs text-[var(--text-muted)] italic">No results with both manual and VLM-Judge scores</p>
					{/if}
				</div>

				<!-- ── Manual Evaluation (dataset → chart → task) ────────── -->
				<div class="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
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
						<div class="max-h-56 flex-1 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5">
							{#each manualGrouped as dsGroup}
								{@const dsKey = `man:${dsGroup.dataset_id}`}
								<button onclick={() => toggleGroup(dsKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]">
									{#if expandedGroups.has(dsKey)}<ChevronDown class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
									<span class="font-medium text-emerald-400">{dsGroup.dataset_id}</span>
									<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{dsGroup.charts.length} charts · {dsGroup.resultCount} results</span>
								</button>
								{#if expandedGroups.has(dsKey)}
									<div class="ml-4 space-y-0.5">
										{#each dsGroup.charts as cGroup}
											{@const cKey = `man:${dsGroup.dataset_id}:${cGroup.chart_id}`}
											<button onclick={() => toggleGroup(cKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]">
												{#if expandedGroups.has(cKey)}<ChevronDown class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{/if}
												<span class="text-[var(--text-primary)]">{cGroup.chart_id}</span>
												<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{cGroup.tasks.length} tasks · {cGroup.resultCount} results</span>
											</button>
											{#if expandedGroups.has(cKey)}
												<div class="ml-5 space-y-0.5">
													{#each cGroup.tasks as tGroup}
														<div class="rounded px-2 py-0.5 text-[11px]">
															<div class="flex items-center justify-between">
																<span class="text-[var(--text-secondary)]">{tGroup.task_id}</span>
																<span class="text-[9px] text-[var(--text-muted)]">{tGroup.results.length} result{tGroup.results.length !== 1 ? 's' : ''}</span>
															</div>
															{#each tGroup.results as r}
																<div class="ml-2 mt-0.5 text-[10px] text-[var(--text-muted)]">{r.model_name}</div>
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
				<div class="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
					<div class="mb-3 flex items-center gap-2">
						<div class="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15">
							<Eye class="h-4 w-4 text-indigo-400" />
						</div>
						<div class="flex-1">
							<h3 class="text-sm font-semibold text-[var(--text-primary)]">VLM-Judge</h3>
							<p class="text-xs text-[var(--text-muted)]">{vlmResults.length} results · {availableVlmJudges.length} judge(s)</p>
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
						<div class="max-h-56 flex-1 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5">
							{#each vlmGrouped as judgeGroup}
								{@const mKey = `vlm:${judgeGroup.model}`}
								<button onclick={() => toggleGroup(mKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]">
									{#if expandedGroups.has(mKey)}<ChevronDown class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
									<span class="font-medium text-indigo-400">{judgeGroup.model}</span>
									<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{judgeGroup.datasets.length} datasets · {judgeGroup.resultCount} results</span>
								</button>
								{#if expandedGroups.has(mKey)}
									<div class="ml-4 space-y-0.5">
										{#each judgeGroup.datasets as dsGroup}
											{@const dsKey = `vlm:${judgeGroup.model}:${dsGroup.dataset_id}`}
											<button onclick={() => toggleGroup(dsKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]">
												{#if expandedGroups.has(dsKey)}<ChevronDown class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{/if}
												<span class="text-[var(--text-primary)]">{dsGroup.dataset_id}</span>
												<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{dsGroup.charts.length} charts · {dsGroup.resultCount} results</span>
											</button>
											{#if expandedGroups.has(dsKey)}
												<div class="ml-4 space-y-0.5">
													{#each dsGroup.charts as cGroup}
														{@const cKey = `vlm:${judgeGroup.model}:${dsGroup.dataset_id}:${cGroup.chart_id}`}
														<button onclick={() => toggleGroup(cKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-0.5 text-left text-[11px] hover:bg-[var(--bg-hover)]">
															{#if expandedGroups.has(cKey)}<ChevronDown class="h-2 w-2 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-2 w-2 shrink-0 text-[var(--text-muted)]" />{/if}
															<span class="text-[var(--text-secondary)]">{cGroup.chart_id}</span>
															<span class="ml-auto shrink-0 text-[9px] text-[var(--text-muted)]">{cGroup.tasks.length} tasks · {cGroup.resultCount} results</span>
														</button>
														{#if expandedGroups.has(cKey)}
															<div class="ml-5 space-y-0.5">
																{#each cGroup.tasks as tGroup}
																	<div class="flex items-center justify-between rounded px-2 py-0.5 text-[10px]">
																		<div>
																			<span class="text-[var(--text-secondary)]">{tGroup.task_id}</span>
																			{#each tGroup.results as r}
																				<span class="ml-1 text-[var(--text-muted)]">({r.model_name})</span>
																			{/each}
																		</div>
																		<span class="shrink-0 text-[9px] text-[var(--text-muted)]">{tGroup.results.length}</span>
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
				<div class="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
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
						<div class="max-h-56 flex-1 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5">
							{#each otherGrouped as dsGroup}
								{@const dsKey = `ns:${dsGroup.dataset_id}`}
								<button onclick={() => toggleGroup(dsKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]">
									{#if expandedGroups.has(dsKey)}<ChevronDown class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />{/if}
									<span class="font-medium text-amber-400">{dsGroup.dataset_id}</span>
									<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{dsGroup.charts.length} charts · {dsGroup.resultCount} results</span>
								</button>
								{#if expandedGroups.has(dsKey)}
									<div class="ml-4 space-y-0.5">
										{#each dsGroup.charts as cGroup}
											{@const cKey = `ns:${dsGroup.dataset_id}:${cGroup.chart_id}`}
											<button onclick={() => toggleGroup(cKey)} class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]">
												{#if expandedGroups.has(cKey)}<ChevronDown class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{:else}<ChevronRight class="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" />{/if}
												<span class="text-[var(--text-primary)]">{cGroup.chart_id}</span>
												<span class="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{cGroup.tasks.length} tasks · {cGroup.resultCount} results</span>
											</button>
											{#if expandedGroups.has(cKey)}
												<div class="ml-5 space-y-0.5">
													{#each cGroup.tasks as tGroup}
														<div class="rounded px-2 py-0.5 text-[11px]">
															<div class="flex items-center justify-between">
																<span class="text-[var(--text-secondary)]">{tGroup.task_id}</span>
																<span class="text-[9px] text-[var(--text-muted)]">{tGroup.results.length} result{tGroup.results.length !== 1 ? 's' : ''}</span>
															</div>
															{#each tGroup.results as r}
																<div class="ml-2 mt-0.5 text-[10px] text-[var(--text-muted)]">{r.model_name}</div>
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
							<div class="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/15">
								<Download class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
							</div>
							<div>
								<h2 class="text-sm font-semibold text-[var(--text-primary)]">Export Results as CSV</h2>
								<p class="text-xs text-[var(--text-muted)]">
									{aggregationResults.length} row{aggregationResults.length !== 1 ? 's' : ''} (same set as score charts
									{#if !includeRenderErrors && selectedResults.length !== aggregationResults.length}
										; {selectedResults.length - aggregationResults.length} render-error row{selectedResults.length - aggregationResults.length !== 1 ? 's' : ''} excluded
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
									<p class="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
										Manual &amp; VLM sample mode
									</p>
									<p class="mt-1 text-xs text-[var(--text-muted)]">
										<span class="font-medium text-[var(--text-secondary)]">Mean per result</span> collapses
										selected manual evaluators and VLM judges to one scalar per rubric per row.
										<span class="font-medium text-[var(--text-secondary)]">All scores</span> uses every
										included evaluation as its own sample.
									</p>
								</div>
								<div class="flex shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5">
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
										<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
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
										{#each allEvaluatorIds as eid}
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
										<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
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
										{#each availableVlmJudges as judge}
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
						chartColors={chartColors}
					/>
				{/if}
				{#if vlmAgreement}
					<AgreementMetricsSection
						title="Inter-VLM Agreement"
						agreement={vlmAgreement}
						chartColors={chartColors}
						raterPlural="VLM judges"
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
							<p class="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">How scores combine</p>
							<p class="mt-1 text-xs text-[var(--text-muted)]">
								{aggregateByModel
									? 'Per-model means: scores are averaged within each model first, then distributions are over model-level means'
									: 'Raw scores: every individual (task \u00D7 model \u00D7 config) score is used directly'}
							</p>
						</div>
						<div class="flex shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5">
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
					<div class="mt-4 flex flex-col gap-4 border-t border-[var(--border-subtle)] pt-4 lg:flex-row lg:items-start lg:justify-between">
						<div class="min-w-0 flex-1">
							<p class="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Rendering errors</p>
							<p class="mt-1 text-xs text-[var(--text-muted)]">
								{includeRenderErrors
									? 'Rows with output or input render failures stay in charts, agreement, VLM vs manual, and CSV.'
									: 'Rows with a non-empty output_render_error or any input_render_errors entry are dropped from charts, agreement, VLM vs manual, and CSV.'}
							</p>
						</div>
						<div class="flex shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5">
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
										{' '}(render-error rows excluded)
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
										? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)] shadow-sm shadow-[var(--color-aurora-cyan)]/10'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]'}"
								>
									Rubric
								</button>
								<button
									type="button"
									onclick={() => (dimensionImpactColorBy = 'feature')}
									class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-all
										{dimensionImpactColorBy === 'feature'
										? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)] shadow-sm shadow-[var(--color-aurora-cyan)]/10'
										: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]'}"
								>
									Feature
								</button>
							</div>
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
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">Manual Evaluation</h3>
							<EChart option={dimImpactManualOption} height="420px" />
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">VLM-Judge · {vlmChartSubtitle}</h3>
							<EChart option={dimImpactVlmOption} height="420px" />
						</div>
					</div>
					<h3 class="mt-6 mb-2 text-center text-xs font-medium text-[var(--text-muted)]">Score Distribution (Violin)</h3>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">Manual Evaluation</h3>
							<EChart option={dimImpactManualViolinOption} height="420px" />
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">VLM-Judge · {vlmChartSubtitle}</h3>
							<EChart option={dimImpactVlmViolinOption} height="420px" />
						</div>
					</div>
					<h3 class="mt-6 mb-2 text-center text-xs font-medium text-[var(--text-muted)]">Score Distribution (Box Plot)</h3>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">Manual Evaluation</h3>
							<EChart option={dimImpactManualBoxplotOption} height="420px" />
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">VLM-Judge · {vlmChartSubtitle}</h3>
							<EChart option={dimImpactVlmBoxplotOption} height="420px" />
						</div>
					</div>
					<div class="mt-8 flex justify-center border-t border-[var(--border-subtle)] pt-8">
						<RubricScoreFacetHeatmaps
							model={rubricScoreFacetModel}
							rubricColors={CHART_SERIES_COLORS}
							heatmapColorBy={dimensionImpactColorBy}
							isDark={isDark}
							dimensionTitle={DIMENSION_LABELS[selectedDimension]}
						/>
					</div>
				</div>

				<!-- Chart 2: Model Comparison -->
				<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
					<div class="mb-4">
						<h2 class="text-base font-semibold text-[var(--text-primary)]">Model Performance Comparison</h2>
						<p class="text-xs text-[var(--text-muted)]">
							Per-model rubric scores with 95% CI across tasks
							{#if !includeRenderErrors}
								{' '}(render-error rows excluded)
							{/if}
						</p>
					</div>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">Manual Evaluation</h3>
							<EChart option={modelCompManualOption} height="420px" />
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">VLM-Judge · {vlmChartSubtitle}</h3>
							<EChart option={modelCompVlmOption} height="420px" />
						</div>
					</div>
					<h3 class="mt-6 mb-2 text-center text-xs font-medium text-[var(--text-muted)]">Score Distribution (Violin)</h3>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">Manual Evaluation</h3>
							<EChart option={modelCompManualViolinOption} height="420px" />
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">VLM-Judge · {vlmChartSubtitle}</h3>
							<EChart option={modelCompVlmViolinOption} height="420px" />
						</div>
					</div>
					<h3 class="mt-6 mb-2 text-center text-xs font-medium text-[var(--text-muted)]">Score Distribution (Box Plot)</h3>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">Manual Evaluation</h3>
							<EChart option={modelCompManualBoxplotOption} height="420px" />
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">VLM-Judge · {vlmChartSubtitle}</h3>
							<EChart option={modelCompVlmBoxplotOption} height="420px" />
						</div>
					</div>
				</div>
			</div>
		{:else if !analysisState.loading}
			<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center">
				<BarChart3 class="mx-auto h-10 w-10 text-[var(--text-muted)] opacity-40" />
				<p class="mt-3 text-sm text-[var(--text-muted)]">No results selected. Adjust filters or switch to manual selection.</p>
			</div>
		{/if}
	{:else if !analysisState.loading && analysisState.results.length === 0}
		<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center">
			<BarChart3 class="mx-auto h-10 w-10 text-[var(--text-muted)] opacity-40" />
			<p class="mt-3 text-sm text-[var(--text-muted)]">No benchmark results found. Run some benchmarks first.</p>
		</div>
	{/if}
</div>
