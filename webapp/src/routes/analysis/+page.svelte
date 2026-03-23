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
		History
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
		type StoredVLMEvaluation,
		scoringRubricsState
	} from '$lib/stores.svelte';
	import EChart from '$lib/components/EChart.svelte';
	import type { EChartsOption } from 'echarts';
	import { DIMENSION_LABELS, type DimensionKey } from '$lib/constants';

	// ── Theme-aware chart colors (canvas can't use CSS variables) ────
	const isDark = $derived(themeState.value === 'dark');
	const chartColors = $derived({
		textPrimary: isDark ? '#e2e8f0' : '#1e293b',
		textSecondary: isDark ? 'rgba(255,255,255,0.75)' : '#475569',
		textMuted: isDark ? 'rgba(255,255,255,0.45)' : '#94a3b8',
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

	// ── Selection state ───────────────────────────────────────────────
	let selectedKeys = $state<Set<string>>(new Set());
	let selectionMode = $state<'all' | 'manual'>('all');
	let selectedConfigKeys = $state<Set<string>>(new Set());
	let configHistoryExpanded = $state(true);

	// ── VLM Judge model selector ──────────────────────────────────────
	let selectedVlmJudge = $state<string>('');

	// ── Viz dimension selector ────────────────────────────────────────
	let selectedDimension = $state<DimensionKey>('input_output');

	// ── Collapsible sections ──────────────────────────────────────────
	let filtersExpanded = $state(true);
	let resultsListExpanded = $state(true);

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

	// ── Split selected results into three sections ────────────────────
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

	// ── Available VLM judge models across selected results ────────────
	const availableVlmJudges = $derived.by(() => {
		const judges = new Set<string>();
		for (const r of selectedResults) {
			for (const ev of r.vlm_evaluations ?? []) {
				judges.add(ev.judge_model.model_name);
			}
		}
		return [...judges].sort();
	});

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

	// ── Extract per-rubric scores (strict separation) ────────────────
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
		if (!vlmJudgeModel) {
			const last = r.vlm_evaluations[r.vlm_evaluations.length - 1];
			return last.scores;
		}
		const eval_ = r.vlm_evaluations.find((e) => e.judge_model.model_name === vlmJudgeModel);
		if (!eval_) return null;
		return eval_.scores;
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


	const RUBRIC_COLORS = [
		'#00d4ff', '#a855f7', '#10b981', '#f59e0b', '#ec4899', '#6366f1'
	];

	// ── Generic chart builder helpers ─────────────────────────────────
	type ScoreExtractor = (r: AnalysisResult) => Record<string, number> | null;

	function buildDimensionImpactOption(
		results: AnalysisResult[],
		scoreExtractor: ScoreExtractor,
		emptyMsg: string
	): EChartsOption {
		const rubrics = getRubricsForResults(results);
		if (rubrics.length === 0 || results.length === 0) return emptyChartOption(emptyMsg);

		const scorableResults = results.filter((r) => scoreExtractor(r) !== null);
		if (scorableResults.length === 0) return emptyChartOption(emptyMsg);

		const dimValues = [...new Set(scorableResults.map((r) => getDimensionValue(r, selectedDimension)))].sort();
		if (dimValues.length === 0) return emptyChartOption('No dimension values found');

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
					const modelResults = scorableResults.filter(
						(r) => r.model_name === model && getDimensionValue(r, selectedDimension) === dimVal
					);
					const scores = modelResults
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
					let html = `<strong style="color:${cc.textPrimary}">${barParams[0].axisValueLabel}</strong><br/>`;
					for (const p of barParams) {
						html += `${p.marker} <span style="color:${cc.textSecondary}">${p.seriesName}:</span> <strong style="color:${cc.textPrimary}">${p.value.toFixed(2)}</strong><br/>`;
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
				const modelResults = scorableResults.filter((r) => r.model_name === model);
				const scores = modelResults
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
					let html = `<strong style="color:${cc.textPrimary}">${barParams[0].axisValueLabel}</strong><br/>`;
					for (const p of barParams) {
						html += `${p.marker} <span style="color:${cc.textSecondary}">${p.seriesName}:</span> <strong style="color:${cc.textPrimary}">${p.value.toFixed(2)}</strong><br/>`;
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

	// ── Viz 1: Dimension Impact (Manual + VLM side by side) ──────────
	const dimImpactManualOption = $derived.by((): EChartsOption =>
		buildDimensionImpactOption(selectedResults, getManualScores, 'No results with manual evaluation')
	);
	const dimImpactVlmOption = $derived.by((): EChartsOption =>
		buildDimensionImpactOption(selectedResults, (r) => getVlmScores(r, selectedVlmJudge), 'No results with selected VLM-Judge')
	);

	// ── Viz 2: Model Comparison (Manual + VLM side by side) ──────────
	const modelCompManualOption = $derived.by((): EChartsOption =>
		buildModelComparisonOption(selectedResults, getManualScores, 'No results with manual evaluation')
	);
	const modelCompVlmOption = $derived.by((): EChartsOption =>
		buildModelComparisonOption(selectedResults, (r) => getVlmScores(r, selectedVlmJudge), 'No results with selected VLM-Judge')
	);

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

	onMount(async () => {
		loadScoringRubrics();
		loadDatasets();
		loadRunsList();
		await loadAnalysisResults();
		await loadAllTasks();
	});
</script>

<div class="space-y-6">
	<!-- Header -->
	<div class="flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-[var(--text-primary)]">Analysis</h1>
			<p class="mt-1 text-sm text-[var(--text-muted)]">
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
		<div class="space-y-6 animate-in">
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
			<div class="grid gap-4 md:grid-cols-3">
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
					{#if availableVlmJudges.length > 0}
						<div class="mb-3">
							<label for="vlm-judge-select" class="mb-1 block text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Score source for charts</label>
							<select
								id="vlm-judge-select"
								bind:value={selectedVlmJudge}
								class="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--color-aurora-cyan)]/50"
							>
								<option value="">Latest available</option>
								{#each availableVlmJudges as judge}
									<option value={judge}>{judge}</option>
								{/each}
							</select>
						</div>
					{/if}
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
			<div class="space-y-6">
				<!-- Chart 1: Dimension Impact -->
				<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
					<div class="mb-4 flex flex-col gap-3">
						<div class="flex items-center justify-between">
							<div>
								<h2 class="text-base font-semibold text-[var(--text-primary)]">Dimension Impact</h2>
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
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">Manual Evaluation</h3>
							<EChart option={dimImpactManualOption} height="420px" />
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">VLM-Judge{selectedVlmJudge ? `: ${selectedVlmJudge}` : ' (latest)'}</h3>
							<EChart option={dimImpactVlmOption} height="420px" />
						</div>
					</div>
				</div>

				<!-- Chart 2: Model Comparison -->
				<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
					<div class="mb-4">
						<h2 class="text-base font-semibold text-[var(--text-primary)]">Model Performance Comparison</h2>
						<p class="text-xs text-[var(--text-muted)]">
							Per-model rubric scores with 95% CI across tasks
						</p>
					</div>
					<div class="grid gap-4 md:grid-cols-2">
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-emerald-400">Manual Evaluation</h3>
							<EChart option={modelCompManualOption} height="420px" />
						</div>
						<div>
							<h3 class="mb-2 text-center text-xs font-semibold text-indigo-400">VLM-Judge{selectedVlmJudge ? `: ${selectedVlmJudge}` : ' (latest)'}</h3>
							<EChart option={modelCompVlmOption} height="420px" />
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
