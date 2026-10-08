<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		Play,
		Square,
		RotateCcw,
		ChevronDown,
		ChevronRight,
		Check,
		Loader2,
		Sparkles,
		FileQuestionMark,
		ChartColumn,
		Zap,
		CircleAlert,
		Clock,
		Eye,
		History,
		Download,
		ListChecks,
		Shuffle,
		Layers,
		Repeat,
		Plus,
		Pencil,
		Trash2,
		ArrowRightLeft,
		Bookmark,
		BookmarkCheck,
		BookmarkPlus
	} from '@lucide/svelte';
	import {
		benchmarkState,
		benchmarkModelsState,
		parallelModeState,
		addBenchmarkModel,
		removeBenchmarkModel,
		updateBenchmarkModel,
		savedModelsState,
		loadSavedModels,
		addSavedModel,
		sameLLMConfig,
		datasetsState,
		runsState,
		activeRunsState,
		vlmJudgeState,
		vlmJudgeSelectionsState,
		vlmJudgeTaskRunningState,
		globalVlmJudgeState,
		startBatchBenchmark,
		resetBenchmark,
		loadRunsList,
		loadRun,
		rerunTask,
		rerunTaskWithErrorFeed,
		submitManualEvaluation,
		deleteManualEvaluation,
		estimateBenchmarkCost,
		loadActiveRuns,
		loadActiveRunDetail,
		stopActiveRun,
		startActiveRunsPolling,
		stopActiveRunsPolling,
		runVlmJudge,
		runVlmJudgeForTask,
		setVlmJudgeSelection,
		resetVlmJudge,
		loadScoringRubrics,
		loadProviders,
		loadTasksPreview,
		loadRunTaskSelection,
		consumeAnalysisTaskTransfer,
		type RunTaskSelection,
		type TaskResult,
		type ManualEvaluationResponse,
		type CostEstimate,
		type LLMConfig,
		type PreviewTaskItem,
		participantState,
		initParticipantId,
		configState,
		loadConfig
	} from '#lib/stores.svelte.js';
	import {
		batchParentBenchmarkRunId,
		benchmarkTaskRowUiKey,
		taskKey as makeTaskKey,
		formatSeconds,
		formatTimestamp,
		getTagColor,
		getTagLabel
	} from '#lib/utils.js';
	import ManualEvaluator from '#lib/components/ManualEvaluator.svelte';
	import TaskResultRow from '#lib/components/TaskResultRow.svelte';
	import CostConfirmationModal from '#lib/components/CostConfirmationModal.svelte';
	import VLMJudgeModal from '#lib/components/VLMJudgeModal.svelte';
	import FullPromptModal from '#lib/components/FullPromptModal.svelte';
	import RunConfigTags from '#lib/components/RunConfigTags.svelte';
	import ModelConfigModal from '#lib/components/ModelConfigModal.svelte';

	let selectedDatasetIds = $state<string[]>([]);
	let inputTypes = $state<string[]>(['vegalite']);
	let outputType = $state<string>('d3');
	let promptLevel = $state<string>('Execution');

	let runMode = $state<'all' | 'stratified' | 'run' | 'manual'>('all');
	let sampleSize = $state(60);
	let manualSelectedKeys = $state<Set<string>>(new Set());

	let sourceRunId = $state<string | null>(null);
	let sourceRunSelection = $state<RunTaskSelection | null>(null);
	let sourceRunLoading = $state(false);
	let sourceRunError = $state<string | null>(null);

	let previewTasks = $state<PreviewTaskItem[]>([]);
	let previewLoading = $state(false);
	let sampledTasks = $state<PreviewTaskItem[]>([]);

	function humanizeLevel(level: string): string {
		return level
			.split('-')
			.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
			.join(' ');
	}

	const DESCRIPTION_LEVELS = $derived(
		(configState.config?.description_levels ?? []).map((dl) => ({
			level: dl.level,
			name: humanizeLevel(dl.level)
		}))
	);

	let chartDescriptionSlider = $state(0);
	const chartDescriptionLevels = $derived(
		DESCRIPTION_LEVELS.slice(0, chartDescriptionSlider).map((l) => l.level)
	);

	let showHistory = $state(false);
	let loadingRunId = $state<string | null>(null);
	let manualEvalModalTask = $state<{ result: TaskResult; runId: string } | null>(null);
	let fullPromptModalTask = $state<TaskResult | null>(null);
	let submittingManualEval = $state<string | null>(null);
	let showCostModal = $state(false);
	let costEstimates = $state<CostEstimate[] | null>(null);
	let estimatingCost = $state(false);
	let showVlmJudgeModal = $state(false);
	let vlmJudgeModalTask = $state<{ result: TaskResult; runId: string } | null>(null);
	let rerunningTaskKey = $state<string | null>(null);
	let rerunningErrorFeedTaskKey = $state<string | null>(null);
	let rerunPollingId = $state<ReturnType<typeof setInterval> | null>(null);
	/** While polling after 202, which rerun UX to show (batch runs omit per-kind keys until refresh). */
	let rerunPollingErrorFeed = $state(false);
	let rerunApiKeyModal = $state<{
		result: TaskResult;
		runId: string;
		mode: 'standard' | 'errorFeed';
	} | null>(null);
	let rerunApiKeyValue = $state('');
	let rerunApiKeyError = $state('');

	// Model config modal
	let showModelConfigModal = $state(false);
	let editingModelIndex = $state<number | null>(null);
	let showSavedModels = $state(false);

	// Collapsible model sections
	let collapsedModelSections = $state<Record<string, boolean>>({});

	let taskRowExpandTickByRun = $state<Record<string, number>>({});
	let taskRowCollapseTickByRun = $state<Record<string, number>>({});

	function bumpTaskRowsExpand(runId: string) {
		taskRowExpandTickByRun = {
			...taskRowExpandTickByRun,
			[runId]: (taskRowExpandTickByRun[runId] ?? 0) + 1
		};
	}

	function bumpTaskRowsCollapse(runId: string) {
		taskRowCollapseTickByRun = {
			...taskRowCollapseTickByRun,
			[runId]: (taskRowCollapseTickByRun[runId] ?? 0) + 1
		};
	}

	const activeRunIds = $derived(new Set(activeRunsState.runs.map((r) => r.run_id)));
	const completedRuns = $derived(runsState.runs.filter((r) => !activeRunIds.has(r.run_id)));

	/** Matches history rows to the run currently shown (URL ?run= plus loaded model run ids). */
	const loadedRunHighlightKeys = $derived.by(() => {
		const keys = new Set<string>();
		const q = page.url.searchParams.get('run');
		if (q) keys.add(q);
		for (const mr of benchmarkState.modelRuns) {
			keys.add(mr.runId);
			if (mr.parentBatchRunId) keys.add(mr.parentBatchRunId);
		}
		return keys;
	});

	const vlmJudgeProgressPct = $derived(Math.round(vlmJudgeState.progress * 100));

	const hasAnnotationTasks = $derived(
		benchmarkState.modelRuns.some((mr) => mr.results.some((r) => r.task_type === 'annotation'))
	);

	async function handleVlmJudgeConfirm(config: LLMConfig) {
		showVlmJudgeModal = false;
		const pendingTask = vlmJudgeModalTask;
		vlmJudgeModalTask = null;

		if (pendingTask) {
			const mr = benchmarkState.modelRuns.find((r) => r.runId === pendingTask.runId);
			if (!mr?.modelInfo || !mr?.benchmarkConfig) return;
			await runVlmJudgeForTask(
				pendingTask.runId,
				pendingTask.result.dataset_id ?? '',
				pendingTask.result.chart_id,
				pendingTask.result.task_id,
				mr.modelInfo,
				mr.benchmarkConfig,
				config
			);
		} else {
			for (const mr of benchmarkState.modelRuns) {
				if (!mr.modelInfo || !mr.benchmarkConfig) continue;
				const tasks = mr.results.map((r) => ({
					dataset_id: r.dataset_id ?? '',
					chart_id: r.chart_id,
					task_id: r.task_id
				}));
				await runVlmJudge(tasks, mr.modelInfo, mr.benchmarkConfig, config);
				if (mr.runId) {
					try {
						await loadRun(mr.runId);
					} catch {
						/* ignore */
					}
				}
			}
		}
	}

	async function handleRunVlmJudgeForTask(result: TaskResult, runId: string) {
		const mr = benchmarkState.modelRuns.find((r) => r.runId === runId);
		if (!mr?.modelInfo || !mr?.benchmarkConfig) return;
		const config = vlmJudgeState.lastConfig;
		if (!config) {
			vlmJudgeModalTask = { result, runId };
			showVlmJudgeModal = true;
			return;
		}
		await runVlmJudgeForTask(
			runId,
			result.dataset_id ?? '',
			result.chart_id,
			result.task_id,
			mr.modelInfo,
			mr.benchmarkConfig,
			config
		);
	}

	const availableInputTypes = $derived(configState.config?.input_types ?? []);
	const availableOutputTypes = $derived(configState.config?.input_types ?? []);

	onMount(async () => {
		loadSavedModels();
		loadProviders();
		loadScoringRubrics();
		loadConfig();
		initParticipantId();
		await Promise.all([loadRunsList(), loadActiveRuns()]);

		if (activeRunsState.runs.length > 0) {
			startActiveRunsPolling();
		}

		const runParam = page.url.searchParams.get('run');
		if (runParam) {
			const activeExact = activeRunsState.runs.find((r) => r.run_id === runParam);
			const batchChildPrefix = `${runParam}_m`;
			const batchChildren = activeRunsState.runs
				.filter((r) => r.run_id.startsWith(batchChildPrefix))
				.sort((a, b) => {
					const na = parseInt(a.run_id.replace(/^.*_m/, ''), 10) || 0;
					const nb = parseInt(b.run_id.replace(/^.*_m/, ''), 10) || 0;
					return na - nb;
				});

			if (activeExact) {
				const sliceParent = batchParentBenchmarkRunId(activeExact.run_id);
				benchmarkState.status = 'running';
				benchmarkState.modelRuns = [
					{
						runId: runParam,
						modelName: activeExact.model_name,
						status: 'running',
						progress: 0,
						currentTask: null,
						results: [],
						summary: null,
						error: null,
						modelInfo: null,
						benchmarkConfig: null,
						timestamp: null,
						durationSeconds: null,
						tasksRerunning: [],
						parentBatchRunId: sliceParent
					}
				];
				await loadActiveRunDetail(runParam);
				startActiveRunsPolling();
			} else if (batchChildren.length > 0) {
				benchmarkState.status = 'running';
				benchmarkState.modelRuns = batchChildren.map((r) => ({
					runId: r.run_id,
					modelName: r.model_name,
					status: 'running' as const,
					progress: r.progress,
					currentTask: r.current_task,
					results: [],
					summary: null,
					error: null,
					modelInfo: r.model_info,
					benchmarkConfig: r.config ?? null,
					timestamp: null,
					durationSeconds: null,
					tasksRerunning: [],
					parentBatchRunId: runParam
				}));
				for (const r of batchChildren) {
					await loadActiveRunDetail(r.run_id);
				}
				startActiveRunsPolling();
			} else {
				try {
					await handleLoadRun(runParam);
				} catch {
					syncRunUrl(null);
				}
			}
		}

		const transfer = consumeAnalysisTaskTransfer();
		if (transfer) {
			handleReset();
			selectedDatasetIds = transfer.datasetIds;
			await refreshPreview();
			runMode = 'manual';
			manualSelectedKeys = transfer.taskKeys;
		}
	});

	onDestroy(() => {
		stopActiveRunsPolling();
		stopRerunPolling();
	});

	function toggleDataset(datasetId: string) {
		if (selectedDatasetIds.includes(datasetId)) {
			selectedDatasetIds = selectedDatasetIds.filter((d) => d !== datasetId);
		} else {
			selectedDatasetIds = [...selectedDatasetIds, datasetId];
		}
		refreshPreview();
	}

	function selectAllDatasets() {
		selectedDatasetIds = datasetsState.datasets.map((d) => d.dataset_id);
		refreshPreview();
	}

	function clearDatasets() {
		selectedDatasetIds = [];
		previewTasks = [];
		sampledTasks = [];
	}

	function toggleInputType(type: string) {
		if (inputTypes.includes(type)) {
			inputTypes = inputTypes.filter((t) => t !== type);
		} else {
			inputTypes = [...inputTypes, type];
		}
		refreshPreview();
	}

	async function refreshPreview() {
		if (selectedDatasetIds.length === 0) {
			previewTasks = [];
			sampledTasks = [];
			return;
		}
		previewLoading = true;
		try {
			previewTasks = await loadTasksPreview(
				selectedDatasetIds,
				inputTypes,
				promptLevel,
				chartDescriptionLevels
			);
			applySampling();
		} finally {
			previewLoading = false;
		}
	}

	function sortedNonEmptyDatasetIds(hasTasksFn: (id: string) => boolean): string[] {
		return selectedDatasetIds.filter(hasTasksFn).sort((a, b) => {
			const nameA = datasetsState.datasets.find((d) => d.dataset_id === a)?.name ?? a;
			const nameB = datasetsState.datasets.find((d) => d.dataset_id === b)?.name ?? b;
			return nameA.localeCompare(nameB);
		});
	}

	function distributeAcrossDatasets(
		total: number,
		availableByDs: Record<string, number>,
		orderedIds: string[]
	): Record<string, number> {
		const allocation: Record<string, number> = {};
		let remaining = total;
		let activeIds = [...orderedIds];
		while (remaining > 0 && activeIds.length > 0) {
			const perDs = Math.floor(remaining / activeIds.length);
			let rem = remaining - perDs * activeIds.length;
			const nextActiveIds: string[] = [];
			let allocated = 0;
			for (const dsId of activeIds) {
				const target = rem > 0 ? perDs + 1 : perDs;
				if (rem > 0) rem--;
				const prev = allocation[dsId] ?? 0;
				const available = availableByDs[dsId] - prev;
				const take = Math.min(target, available);
				allocation[dsId] = prev + take;
				allocated += take;
				if (prev + take < availableByDs[dsId]) nextActiveIds.push(dsId);
			}
			remaining -= allocated;
			if (allocated === 0) break;
			activeIds = nextActiveIds;
		}
		return allocation;
	}

	function taskKey(t: PreviewTaskItem): string {
		return makeTaskKey(t.dataset_id, t.chart_id, t.task_id);
	}

	function applySampling() {
		if (runMode !== 'stratified' || availableTasks.length === 0) {
			sampledTasks = [...availableTasks];
			return;
		}
		const tasksByDs: Record<string, PreviewTaskItem[]> = {};
		for (const t of availableTasks) (tasksByDs[t.dataset_id] ??= []).push(t);
		const nonEmptyIds = sortedNonEmptyDatasetIds((id) => (tasksByDs[id]?.length ?? 0) > 0);
		if (nonEmptyIds.length === 0) {
			sampledTasks = [];
			return;
		}
		const availableByDs: Record<string, number> = {};
		for (const id of nonEmptyIds) availableByDs[id] = tasksByDs[id].length;
		const allocation = distributeAcrossDatasets(sampleSize, availableByDs, nonEmptyIds);
		const result: PreviewTaskItem[] = [];
		for (const dsId of nonEmptyIds) {
			const count = allocation[dsId] ?? 0;
			if (count === 0) continue;
			const shuffled = [...tasksByDs[dsId]].sort(() => Math.random() - 0.5);
			result.push(...shuffled.slice(0, count));
		}
		sampledTasks = result;
	}

	const availableTasks = $derived(previewTasks.filter((t) => t.missing_reasons.length === 0));
	const unavailableKeys = $derived(
		new Set(previewTasks.filter((t) => t.missing_reasons.length > 0).map(taskKey))
	);
	const unavailableCount = $derived(
		previewTasks.filter((t) => t.missing_reasons.length > 0).length
	);
	const unavailableReasonSummary = $derived.by(() => {
		const counts: Record<string, number> = {};
		for (const t of previewTasks) {
			for (const r of t.missing_reasons) {
				const category = r.startsWith('Input')
					? 'missing input types'
					: r.startsWith('Prompt')
						? 'missing prompt level'
						: r.startsWith('Chart')
							? 'missing chart descriptions'
							: r;
				counts[category] = (counts[category] ?? 0) + 1;
			}
		}
		return Object.entries(counts)
			.map(([k, v]) => `${v} ${k}`)
			.join(', ');
	});

	const sourceRunTaskKeys = $derived(
		new Set(
			(sourceRunSelection?.tasks ?? []).map((t) => makeTaskKey(t.dataset_id, t.chart_id, t.task_id))
		)
	);
	const sourceRunTasksInSelectedDatasets = $derived(
		(sourceRunSelection?.tasks ?? []).filter((t) => selectedDatasetIds.includes(t.dataset_id))
	);
	const sourceRunUnselectedDatasetIds = $derived(
		(sourceRunSelection?.dataset_ids ?? []).filter(
			(id) =>
				!selectedDatasetIds.includes(id) &&
				datasetsState.datasets.some((d) => d.dataset_id === id) &&
				sourceRunSelection?.tasks.some((t) => t.dataset_id === id)
		)
	);

	async function selectSourceRun(runId: string) {
		sourceRunId = runId;
		sourceRunError = null;
		sourceRunLoading = true;
		const selection = await loadRunTaskSelection(runId);
		if (sourceRunId !== runId) return;
		sourceRunSelection = selection;
		if (!selection) sourceRunError = "Failed to load the run's task selection";
		sourceRunLoading = false;
	}

	function selectSourceRunDatasets() {
		selectedDatasetIds = [...selectedDatasetIds, ...sourceRunUnselectedDatasetIds];
		refreshPreview();
	}

	function datasetName(id: string): string {
		return datasetsState.datasets.find((d) => d.dataset_id === id)?.name ?? id;
	}

	const tasksToRun = $derived.by(() => {
		if (runMode === 'stratified') return sampledTasks;
		if (runMode === 'run') return availableTasks.filter((t) => sourceRunTaskKeys.has(taskKey(t)));
		if (runMode === 'manual')
			return availableTasks.filter((t) => manualSelectedKeys.has(taskKey(t)));
		return availableTasks;
	});
	const datasetsWithTasksCount = $derived(
		selectedDatasetIds.filter((id) => availableTasks.some((t) => t.dataset_id === id)).length
	);

	const samplingWarnings = $derived.by(() => {
		if (runMode !== 'stratified' || datasetsWithTasksCount === 0) return [];
		const taskCountByDs: Record<string, number> = {};
		for (const t of availableTasks)
			taskCountByDs[t.dataset_id] = (taskCountByDs[t.dataset_id] ?? 0) + 1;
		const nonEmptyIds = sortedNonEmptyDatasetIds((id) => (taskCountByDs[id] ?? 0) > 0);
		const availableByDs: Record<string, number> = {};
		for (const id of nonEmptyIds) availableByDs[id] = taskCountByDs[id];
		const allocation = distributeAcrossDatasets(sampleSize, availableByDs, nonEmptyIds);
		const warnings: string[] = [];
		if (unavailableCount > 0) {
			warnings.push(`${unavailableCount} task(s) skipped (missing data for current configuration)`);
		}
		for (const dsId of nonEmptyIds) {
			const available = taskCountByDs[dsId] ?? 0;
			const allocated = allocation[dsId] ?? 0;
			if (allocated >= available && allocated > 0) {
				const name = datasetsState.datasets.find((d) => d.dataset_id === dsId)?.name ?? dsId;
				warnings.push(`${name}: all ${available} tasks used (exhausted)`);
			}
		}
		const totalAvailable = nonEmptyIds.reduce((sum, id) => sum + (taskCountByDs[id] ?? 0), 0);
		if (sampleSize > totalAvailable)
			warnings.push(
				`Only ${totalAvailable} tasks could be sampled (requested ${sampleSize}) — ${unavailableCount} task(s) lack required data`
			);
		return warnings;
	});

	function getPreviewTasksGrouped(): Record<string, PreviewTaskItem[]> {
		const grouped: Record<string, PreviewTaskItem[]> = {};
		for (const t of previewTasks) (grouped[t.dataset_id] ??= []).push(t);
		return grouped;
	}

	function toggleManualTask(t: PreviewTaskItem) {
		if (unavailableKeys.has(taskKey(t))) return;
		const key = taskKey(t);
		const next = new Set(manualSelectedKeys);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		manualSelectedKeys = next;
	}

	function toggleManualDataset(dsId: string, tasks: PreviewTaskItem[]) {
		const keys = tasks.filter((t) => !unavailableKeys.has(taskKey(t))).map(taskKey);
		const allSelected = keys.every((k) => manualSelectedKeys.has(k));
		const next = new Set(manualSelectedKeys);
		if (allSelected) {
			for (const k of keys) next.delete(k);
		} else {
			for (const k of keys) next.add(k);
		}
		manualSelectedKeys = next;
	}

	function selectAllManual() {
		manualSelectedKeys = new Set(availableTasks.map(taskKey));
	}
	function deselectAllManual() {
		manualSelectedKeys = new Set();
	}
	function invertManualSelection() {
		const all = availableTasks.map(taskKey);
		manualSelectedKeys = new Set(all.filter((k) => !manualSelectedKeys.has(k)));
	}

	function buildTaskIdsByDataset(): Record<string, [string, string][]> | undefined {
		if (runMode === 'all' && unavailableCount === 0) return undefined;
		const map: Record<string, [string, string][]> = {};
		for (const t of tasksToRun) (map[t.dataset_id] ??= []).push([t.chart_id, t.task_id]);
		return map;
	}

	async function openCostEstimation() {
		if (benchmarkModelsState.length === 0) return;
		estimatingCost = true;
		showCostModal = true;
		try {
			const taskIdsByDataset = buildTaskIdsByDataset();
			costEstimates = await estimateBenchmarkCost(
				benchmarkModelsState,
				selectedDatasetIds,
				taskIdsByDataset,
				inputTypes,
				outputType,
				promptLevel,
				chartDescriptionLevels
			);
		} catch {
			costEstimates = null;
		} finally {
			estimatingCost = false;
		}
	}

	async function confirmBenchmarkRun() {
		showCostModal = false;
		costEstimates = null;
		const taskIdsByDataset = buildTaskIdsByDataset();
		const out = await startBatchBenchmark(
			benchmarkModelsState,
			parallelModeState.value,
			selectedDatasetIds,
			taskIdsByDataset,
			inputTypes,
			outputType,
			promptLevel,
			chartDescriptionLevels
		);
		if (out && out.runIds.length > 0) {
			syncRunUrl(out.batchRunId);
			showHistory = false;
			startActiveRunsPolling();
		}
	}

	function cancelBenchmarkRun() {
		showCostModal = false;
		costEstimates = null;
	}

	async function handleLoadRun(runId: string) {
		loadingRunId = runId;
		try {
			await loadRun(runId);
			resetVlmJudge();
			showHistory = false;
			syncRunUrl(runId);
		} finally {
			loadingRunId = null;
		}
	}

	function openManualEvalModal(result: TaskResult, runId: string) {
		manualEvalModalTask = { result, runId };
	}

	function closeManualEvalModal() {
		manualEvalModalTask = null;
	}

	function openFullPromptModal(result: TaskResult) {
		fullPromptModalTask = result;
	}

	function closeFullPromptModal() {
		fullPromptModalTask = null;
	}

	function stopRerunPolling() {
		if (rerunPollingId != null) {
			clearInterval(rerunPollingId);
			rerunPollingId = null;
		}
		rerunPollingErrorFeed = false;
	}

	function startRerunPolling(runId: string, chartId: string, taskId: string, errorFeed: boolean) {
		stopRerunPolling();
		rerunPollingErrorFeed = errorFeed;
		const poll = async () => {
			try {
				await loadRun(runId);
			} catch {
				/* ignore */
			}
			const mrAfter = benchmarkState.modelRuns.find((r) => r.runId === runId);
			if (!mrAfter) {
				stopRerunPolling();
				rerunningTaskKey = null;
				rerunningErrorFeedTaskKey = null;
				return;
			}
			const stillRerunning = (mrAfter.tasksRerunning ?? []).some(
				(t) => t.chart_id === chartId && t.task_id === taskId
			);
			if (!stillRerunning) {
				stopRerunPolling();
				rerunningTaskKey = null;
				rerunningErrorFeedTaskKey = null;
			}
		};
		void poll();
		rerunPollingId = setInterval(poll, 2000);
	}

	async function handleRerunTask(result: TaskResult, runId: string) {
		const mr = benchmarkState.modelRuns.find((r) => r.runId === runId);
		if (!mr?.modelInfo || !mr?.benchmarkConfig) return;
		const key = `${runId}::${result.chart_id}::${result.task_id}`;
		rerunningTaskKey = key;
		rerunApiKeyError = '';
		let startedPolling = false;
		try {
			const out = await rerunTask(
				result.dataset_id ?? '',
				result.chart_id,
				result.task_id,
				mr.modelInfo,
				mr.benchmarkConfig
			);
			if (out.success) {
				if (out.accepted) {
					startRerunPolling(runId, result.chart_id, result.task_id, false);
					startedPolling = true;
				} else if (out.alreadyRerunning) {
					try {
						await loadRun(runId);
					} catch {
						/* ignore */
					}
				}
				return;
			}
			if (out.needsApiKey) {
				rerunApiKeyModal = { result, runId, mode: 'standard' };
				rerunApiKeyValue = '';
			}
		} finally {
			if (!startedPolling) rerunningTaskKey = null;
		}
	}

	async function handleRerunTaskWithErrorFeed(result: TaskResult, runId: string) {
		const mr = benchmarkState.modelRuns.find((r) => r.runId === runId);
		if (!mr?.modelInfo || !mr?.benchmarkConfig) return;
		const key = `${runId}::${result.chart_id}::${result.task_id}`;
		rerunningErrorFeedTaskKey = key;
		let startedPolling = false;
		try {
			const out = await rerunTaskWithErrorFeed(
				result.dataset_id ?? '',
				result.chart_id,
				result.task_id,
				mr.modelInfo,
				mr.benchmarkConfig
			);
			if (out.success) {
				if (out.accepted) {
					startRerunPolling(runId, result.chart_id, result.task_id, true);
					startedPolling = true;
				} else if (out.alreadyRerunning) {
					try {
						await loadRun(runId);
					} catch {
						/* ignore */
					}
				}
				return;
			}
			if (out.needsApiKey) {
				rerunApiKeyModal = { result, runId, mode: 'errorFeed' };
				rerunApiKeyValue = '';
			}
		} finally {
			if (!startedPolling) rerunningErrorFeedTaskKey = null;
		}
	}

	function closeRerunApiKeyModal() {
		rerunApiKeyModal = null;
		rerunApiKeyValue = '';
		rerunApiKeyError = '';
	}

	async function submitRerunWithApiKey() {
		if (!rerunApiKeyModal) return;
		const { result, runId, mode } = rerunApiKeyModal;
		const mr = benchmarkState.modelRuns.find((r) => r.runId === runId);
		if (!mr?.modelInfo || !mr?.benchmarkConfig) return;
		const apiKey = rerunApiKeyValue || undefined;
		closeRerunApiKeyModal();
		const taskKey = `${runId}::${result.chart_id}::${result.task_id}`;
		if (mode === 'errorFeed') rerunningErrorFeedTaskKey = taskKey;
		else rerunningTaskKey = taskKey;
		let startedPolling = false;
		try {
			const out =
				mode === 'errorFeed'
					? await rerunTaskWithErrorFeed(
							result.dataset_id ?? '',
							result.chart_id,
							result.task_id,
							mr.modelInfo,
							mr.benchmarkConfig,
							apiKey
						)
					: await rerunTask(
							result.dataset_id ?? '',
							result.chart_id,
							result.task_id,
							mr.modelInfo,
							mr.benchmarkConfig,
							apiKey
						);
			if (out.success && out.accepted) {
				startRerunPolling(runId, result.chart_id, result.task_id, mode === 'errorFeed');
				startedPolling = true;
			} else if (out.success && out.alreadyRerunning) {
				try {
					await loadRun(runId);
				} catch {
					/* ignore */
				}
			}
		} finally {
			if (!startedPolling) {
				if (mode === 'errorFeed') rerunningErrorFeedTaskKey = null;
				else rerunningTaskKey = null;
			}
		}
	}

	async function handleManualEvalSubmit(
		result: TaskResult,
		runId: string,
		responses: ManualEvaluationResponse[],
		notes?: string
	) {
		const mr = benchmarkState.modelRuns.find((r) => r.runId === runId);
		if (!mr?.modelInfo || !mr?.benchmarkConfig) return;
		const resultKey = `${result.chart_id}-${result.task_id}`;
		submittingManualEval = resultKey;
		try {
			const submitResult = await submitManualEvaluation(
				runId,
				result.dataset_id ?? 'unknown',
				result.chart_id,
				result.task_id,
				mr.modelInfo,
				mr.benchmarkConfig,
				participantState.participantId,
				responses,
				undefined,
				notes
			);
			if (submitResult.success) closeManualEvalModal();
			else console.error('Failed to submit manual evaluation:', submitResult.error);
		} finally {
			submittingManualEval = null;
		}
	}

	async function handleDeleteManualEval(result: TaskResult, runId: string) {
		const mr = benchmarkState.modelRuns.find((r) => r.runId === runId);
		if (!mr?.modelInfo || !mr?.benchmarkConfig || !participantState.participantId) return;
		await deleteManualEvaluation(
			runId,
			result.dataset_id ?? 'unknown',
			result.chart_id,
			result.task_id,
			mr.modelInfo,
			mr.benchmarkConfig,
			participantState.participantId
		);
	}

	function syncRunUrl(runId: string | null) {
		const target = runId ? `/benchmark?run=${encodeURIComponent(runId)}` : '/benchmark';
		goto(target, { replace: true, reset: false });
	}

	function handleReset() {
		resetBenchmark();
		syncRunUrl(null);
		if (activeRunsState.runs.length === 0) stopActiveRunsPolling();
	}

	async function rerunWithSameTasks() {
		const cfg = benchmarkState.benchmarkConfig;
		const firstRun = benchmarkState.modelRuns[0];
		if (!cfg || !firstRun) return;
		const sourceId = firstRun.parentBatchRunId ?? batchParentBenchmarkRunId(firstRun.runId);
		const dsIds = (cfg.dataset_ids as string[]) ?? [];
		const inTypes = (cfg.input_types as string[]) ?? ['vegalite'];
		const outType = (cfg.output_type as string) ?? 'd3';
		const pLevel = (cfg.prompt_level as string) ?? 'Execution';
		const descLevels = (cfg.chart_description_levels as string[]) ?? [];
		handleReset();
		selectedDatasetIds = dsIds;
		inputTypes = inTypes;
		outputType = outType;
		promptLevel = pLevel;
		chartDescriptionSlider = descLevels.length;
		runMode = 'run';
		await Promise.all([refreshPreview(), selectSourceRun(sourceId)]);
	}

	function openAddModel() {
		editingModelIndex = null;
		showModelConfigModal = true;
	}
	function openEditModel(index: number) {
		editingModelIndex = index;
		showModelConfigModal = true;
	}
	function handleModelSave(config: LLMConfig) {
		if (editingModelIndex !== null) updateBenchmarkModel(editingModelIndex, config);
		else addBenchmarkModel(config);
		showModelConfigModal = false;
		editingModelIndex = null;
	}
	function handleModelCancel() {
		showModelConfigModal = false;
		editingModelIndex = null;
	}
	function isInBenchmark(config: LLMConfig): boolean {
		return benchmarkModelsState.some((m) => sameLLMConfig(m, config));
	}
	function isSaved(config: LLMConfig): boolean {
		return savedModelsState.models.some((m) => sameLLMConfig(m.config, config));
	}

	function toggleModelSection(runId: string) {
		collapsedModelSections[runId] = !collapsedModelSections[runId];
	}
</script>

<div class="space-y-6">
	<!-- Header -->
	<div class="flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-[var(--text-primary)]">Benchmark Runner</h1>
			<p class="text-[var(--text-muted)]">Run and visualize annotation benchmark tasks</p>
		</div>

		<div class="flex items-center gap-3">
			<button
				onclick={() => (showHistory = !showHistory)}
				class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
			>
				<History class="h-4 w-4" />
				History
				{#if activeRunsState.runs.length > 0}
					<span
						class="rounded-full bg-[var(--color-aurora-amber)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-amber)]"
					>
						{activeRunsState.runs.length} running
					</span>
				{/if}
				{#if completedRuns.length > 0}
					<span
						class="rounded-full bg-[var(--color-aurora-purple)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-purple)]"
					>
						{completedRuns.length}
					</span>
				{/if}
			</button>

			{#if benchmarkState.status === 'running' || benchmarkState.status === 'initializing'}
				<button
					onclick={async () => {
						for (const mr of benchmarkState.modelRuns) {
							if (
								mr.status === 'running' ||
								mr.status === 'initializing' ||
								mr.status === 'pending'
							) {
								await stopActiveRun(mr.runId);
							}
						}
					}}
					class="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-400 hover:bg-red-500/20"
				>
					<Square class="h-4 w-4" />
					Stop All
				</button>
			{:else}
				{#if benchmarkState.modelRuns.some((mr) => mr.results.length > 0)}
					<button
						onclick={handleReset}
						class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
					>
						<RotateCcw class="h-4 w-4" />
						Reset
					</button>
				{/if}
				{#if benchmarkState.modelRuns.some((mr) => mr.results.length > 0)}
					<button
						onclick={() => {
							vlmJudgeModalTask = null;
							showVlmJudgeModal = true;
						}}
						disabled={vlmJudgeState.status === 'running'}
						class="inline-flex items-center gap-2 rounded-lg border border-[var(--color-aurora-amber)]/30 bg-[var(--color-aurora-amber)]/10 px-4 py-2 text-sm text-[var(--color-aurora-amber)] hover:bg-[var(--color-aurora-amber)]/20 disabled:opacity-50"
					>
						{#if vlmJudgeState.status === 'running'}
							<Loader2 class="h-4 w-4 animate-spin" />
						{:else}
							<Zap class="h-4 w-4" />
						{/if}
						VLM Judge
					</button>
				{/if}
				{#if benchmarkState.modelRuns.some((mr) => mr.results.length > 0) && benchmarkState.benchmarkConfig}
					<button
						onclick={rerunWithSameTasks}
						class="inline-flex items-center gap-2 rounded-lg border border-[var(--color-aurora-cyan)]/30 bg-[var(--color-aurora-cyan)]/10 px-4 py-2 text-sm text-[var(--color-aurora-cyan)] hover:bg-[var(--color-aurora-cyan)]/20"
					>
						<Repeat class="h-4 w-4" />
						Rerun Same Tasks
					</button>
				{/if}
			{/if}
		</div>
	</div>

	<!-- History Panel -->
	{#if showHistory}
		<div class="glass rounded-xl p-6">
			<div class="mb-4 flex items-center justify-between">
				<h3 class="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
					<History class="h-5 w-5 text-[var(--color-aurora-purple)]" />
					Benchmark History
				</h3>
				<button
					onclick={() => loadRunsList()}
					class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">Refresh</button
				>
			</div>

			{#if activeRunsState.runs.length > 0}
				<div class="mb-4">
					<h4
						class="mb-2 flex items-center gap-2 text-sm font-medium text-[var(--color-aurora-amber)]"
					>
						<Loader2 class="h-3.5 w-3.5 animate-spin" />
						Running ({activeRunsState.runs.length})
					</h4>
					<div class="space-y-2">
						{#each activeRunsState.runs as run}
							{@const pct = Math.round(run.progress * 100)}
							{@const isLoadedRun = loadedRunHighlightKeys.has(run.run_id)}
							<div
								class="rounded-lg bg-[var(--bg-input)] p-4 hover:bg-[var(--bg-hover)] {isLoadedRun
									? 'bg-[var(--color-aurora-cyan)]/[0.06] ring-2 ring-[var(--color-aurora-cyan)]/45'
									: ''}"
							>
								<div class="mb-2 flex items-center justify-between">
									<div class="min-w-0 flex-1">
										<p class="truncate font-medium text-[var(--text-primary)]">{run.model_name}</p>
										<div class="text-xs text-[var(--text-muted)]">
											{run.completed_count}/{run.total_tasks} tasks
										</div>
									</div>
									<div class="flex flex-shrink-0 items-center gap-2">
										<button
											onclick={async () => {
												const p = batchParentBenchmarkRunId(run.run_id);
												benchmarkState.status = 'running';
												benchmarkState.modelRuns = [
													{
														runId: run.run_id,
														modelName: run.model_name,
														status: 'running',
														progress: run.progress,
														currentTask: run.current_task,
														results: [],
														summary: null,
														error: null,
														modelInfo: run.model_info,
														benchmarkConfig: run.config ?? null,
														timestamp: null,
														durationSeconds: null,
														tasksRerunning: [],
														parentBatchRunId: p
													}
												];
												await loadActiveRunDetail(run.run_id);
												syncRunUrl(p);
												showHistory = false;
												startActiveRunsPolling();
											}}
											class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
										>
											<Eye class="h-3 w-3" />View
										</button>
										<button
											onclick={() => stopActiveRun(run.run_id)}
											class="inline-flex items-center gap-1 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/20"
										>
											<Square class="h-3 w-3" />Stop
										</button>
									</div>
								</div>
								<div class="relative h-1.5 overflow-hidden rounded-full bg-[var(--bg-hover)]">
									<div
										class="absolute top-0 left-0 h-full rounded-full bg-gradient-to-r from-[var(--color-aurora-amber)] to-[var(--color-aurora-pink)] transition-all duration-300"
										style="width: {pct}%"
									></div>
								</div>
							</div>
						{/each}
					</div>
				</div>
			{/if}

			{#if runsState.loading}
				<div class="flex items-center justify-center py-8">
					<Loader2 class="h-6 w-6 animate-spin text-[var(--text-muted)]" />
				</div>
			{:else if completedRuns.length === 0 && activeRunsState.runs.length === 0}
				<div class="py-8 text-center text-[var(--text-muted)]">
					<History class="mx-auto mb-3 h-12 w-12 opacity-50" />
					<p>No benchmark runs yet</p>
				</div>
			{:else if completedRuns.length > 0}
				{#if activeRunsState.runs.length > 0}
					<h4 class="mb-2 text-sm font-medium text-[var(--text-muted)]">Completed</h4>
				{/if}
				<div class="max-h-96 space-y-2 overflow-y-auto">
					{#each completedRuns as run}
						{@const isLoadedRun = loadedRunHighlightKeys.has(run.run_id)}
						<div
							class="flex items-center justify-between rounded-lg bg-[var(--bg-input)] p-4 hover:bg-[var(--bg-hover)] {isLoadedRun
								? 'bg-[var(--color-aurora-cyan)]/[0.06] ring-2 ring-[var(--color-aurora-cyan)]/45'
								: ''}"
						>
							<div class="min-w-0 flex-1">
								<p class="truncate font-medium text-[var(--text-primary)]">{run.model_name}</p>
								<div class="mt-0.5 flex items-center gap-3 text-xs text-[var(--text-muted)]">
									<span>{formatTimestamp(run.timestamp)}</span>
									<span>{run.total_tasks} tasks</span>
									<span>{formatSeconds(run.duration_seconds)}</span>
								</div>
								<RunConfigTags {run} />
							</div>
							<button
								onclick={() => handleLoadRun(run.run_id)}
								disabled={loadingRunId === run.run_id}
								class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
							>
								{#if loadingRunId === run.run_id}<Loader2
										class="h-3 w-3 animate-spin"
									/>{:else}<Download class="h-3 w-3" />{/if}
								Load
							</button>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}

	<!-- Configuration Panel (idle) -->
	{#if benchmarkState.status === 'idle'}
		<div class="glass space-y-6 rounded-xl p-6">
			<!-- Models List -->
			<div>
				<div class="mb-3 flex items-center justify-between">
					<h3 class="text-sm font-medium text-[var(--text-muted)]">Models</h3>
					<div class="flex items-center gap-2">
						<button
							onclick={() => (showSavedModels = !showSavedModels)}
							class="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors {showSavedModels
								? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/20 text-[var(--color-aurora-purple)]'
								: 'border-[var(--color-aurora-purple)]/30 bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)] hover:bg-[var(--color-aurora-purple)]/20'}"
						>
							<Bookmark class="h-3.5 w-3.5" />
							Saved Models
							<span class="rounded-full bg-[var(--color-aurora-purple)]/20 px-1.5 text-[10px]">
								{savedModelsState.models.length}
							</span>
						</button>
						<button
							onclick={openAddModel}
							class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-aurora-cyan)]/30 bg-[var(--color-aurora-cyan)]/10 px-3 py-1.5 text-xs font-medium text-[var(--color-aurora-cyan)] transition-colors hover:bg-[var(--color-aurora-cyan)]/20"
						>
							<Plus class="h-3.5 w-3.5" />
							Add Model
						</button>
					</div>
				</div>

				{#if showSavedModels}
					<div
						class="mb-3 rounded-lg border border-[var(--color-aurora-purple)]/30 bg-[var(--bg-primary)] p-3"
					>
						<div class="mb-2 flex items-center justify-between">
							<p class="text-xs text-[var(--text-muted)]">
								Models stored in this browser. Click one to add it to this run.
							</p>
							<a
								href={resolve('settings')}
								class="text-xs text-[var(--color-aurora-purple)] hover:underline">Manage</a
							>
						</div>
						{#if savedModelsState.models.length === 0}
							<p class="py-2 text-center text-xs text-[var(--text-muted)]">
								No saved models yet. Use the bookmark button on a configured model, or add models in
								Settings.
							</p>
						{:else}
							<div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
								{#each savedModelsState.models as saved (saved.id)}
									{@const added = isInBenchmark(saved.config)}
									<button
										onclick={() => addBenchmarkModel(saved.config)}
										disabled={added}
										class="flex items-center gap-3 rounded-lg border p-2.5 text-left transition-all {added
											? 'cursor-default border-[var(--color-aurora-purple)]/40 bg-[var(--color-aurora-purple)]/10'
											: 'border-[var(--border-strong)] bg-[var(--bg-input)] hover:bg-[var(--bg-hover)]'}"
									>
										<div class="min-w-0 flex-1">
											<p class="truncate text-sm font-medium text-[var(--text-primary)]">
												{saved.config.model_name}
											</p>
											<p class="truncate text-xs text-[var(--text-muted)]">
												{saved.config.provider} · temp {saved.config.temperature}

												{#if saved.config.supports_raster_generation}
													· Raster Gen
												{/if}
											</p>
										</div>
										{#if added}
											<Check class="h-4 w-4 shrink-0 text-[var(--color-aurora-purple)]" />
										{:else}
											<Plus class="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
										{/if}
									</button>
								{/each}
							</div>
						{/if}
					</div>
				{/if}

				{#if benchmarkModelsState.length === 0}
					<div
						class="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-input)] p-6 text-center"
					>
						<Zap class="mx-auto mb-2 h-8 w-8 text-[var(--text-muted)] opacity-50" />
						<p class="text-sm text-[var(--text-muted)]">No models configured</p>
						<p class="mt-1 text-xs text-[var(--text-muted)]">
							Click "Add Model" to configure an LLM, or pick one from "Saved Models"
						</p>
					</div>
				{:else}
					<div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{#each benchmarkModelsState as model, i}
							<div class="flex min-h-full gap-2 rounded-lg bg-[var(--bg-input)] p-3">
								<div class="flex min-w-0 flex-1 items-start gap-3">
									<div
										class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/20"
									>
										<Zap class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
									</div>
									<div class="min-w-0 pt-0.5">
										<p class="truncate text-sm font-medium text-[var(--text-primary)]">
											{model.model_name}
										</p>
										<p class="text-xs text-[var(--text-muted)]">
											{model.provider} · {model.supports_vision ? 'Vision' : 'Text only'}

											{#if model.supports_raster_generation}
												· Raster Gen
											{/if}
										</p>
									</div>
								</div>
								<div class="flex shrink-0 items-center gap-1.5 self-end">
									{#if isSaved(model)}
										<span
											title="Saved in browser"
											class="rounded-md p-1.5 text-[var(--color-aurora-purple)]"
										>
											<BookmarkCheck class="h-3.5 w-3.5" />
										</span>
									{:else}
										<button
											onclick={() => addSavedModel(model)}
											title="Save in browser"
											class="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--color-aurora-purple)]/10 hover:text-[var(--color-aurora-purple)]"
										>
											<BookmarkPlus class="h-3.5 w-3.5" />
										</button>
									{/if}
									<button
										onclick={() => openEditModel(i)}
										class="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
									>
										<Pencil class="h-3.5 w-3.5" />
									</button>
									<button
										onclick={() => removeBenchmarkModel(i)}
										class="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-400"
									>
										<Trash2 class="h-3.5 w-3.5" />
									</button>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<!-- Parallel / Sequential Toggle -->
			{#if benchmarkModelsState.length > 1}
				<div class="flex items-center justify-between rounded-lg bg-[var(--bg-input)] px-4 py-3">
					<div class="flex items-center gap-3">
						<ArrowRightLeft class="h-4 w-4 text-[var(--color-aurora-purple)]" />
						<div>
							<p class="text-sm font-medium text-[var(--text-primary)]">
								{parallelModeState.value ? 'Parallel Execution' : 'Sequential Execution'}
							</p>
							<p class="text-xs text-[var(--text-muted)]">
								{parallelModeState.value
									? 'All models run simultaneously'
									: 'Models run one after another'}
							</p>
						</div>
					</div>
					<label class="relative inline-flex cursor-pointer items-center">
						<input type="checkbox" bind:checked={parallelModeState.value} class="peer sr-only" />
						<div
							class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] peer-checked:bg-[var(--color-aurora-purple)]/50 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:bg-[var(--color-aurora-purple)]"
						></div>
					</label>
				</div>
			{/if}

			<!-- Dataset Selection -->
			<div>
				<div class="mb-3 flex items-center justify-between">
					<h3 class="text-sm font-medium text-[var(--text-muted)]">Select Datasets</h3>
					<div class="flex gap-2">
						<button
							onclick={selectAllDatasets}
							class="text-xs text-[var(--color-aurora-cyan)] hover:underline">Select All</button
						>
						<span class="text-[var(--text-primary)]/20">·</span>
						<button
							onclick={clearDatasets}
							class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
							>Clear</button
						>
					</div>
				</div>
				{#if datasetsState.loading}
					<div class="flex items-center justify-center py-4">
						<Loader2 class="h-5 w-5 animate-spin text-[var(--text-muted)]" />
					</div>
				{:else}
					<div class="grid gap-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{#each datasetsState.datasets as ds}
							{@const isSelected = selectedDatasetIds.includes(ds.dataset_id)}
							<button
								onclick={() => toggleDataset(ds.dataset_id)}
								class="flex items-center gap-3 rounded-lg border p-3 text-left transition-all {isSelected
									? 'border-cyan-500/50 bg-cyan-500/10'
									: 'border-[var(--border-strong)] bg-[var(--bg-input)] hover:bg-[var(--bg-hover)]'}"
							>
								<div
									class="flex h-8 w-8 items-center justify-center rounded-lg {isSelected
										? 'bg-cyan-500/20'
										: 'bg-[var(--bg-hover)]'}"
								>
									<ChartColumn
										class="h-4 w-4 {isSelected ? 'text-cyan-400' : 'text-[var(--text-muted)]'}"
									/>
								</div>
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm font-medium text-[var(--text-primary)]">{ds.name}</p>
									<p class="truncate text-xs text-[var(--text-muted)]">
										{ds.chart_count} charts · {ds.task_count} tasks
									</p>
								</div>
								{#if isSelected}<Check class="h-4 w-4 text-cyan-400" />{/if}
							</button>
						{/each}
					</div>
				{/if}
				<p class="mt-2 text-xs text-[var(--text-muted)]">
					{selectedDatasetIds.length === 0
						? 'Select at least one dataset'
						: `${selectedDatasetIds.length} dataset(s) selected`}
				</p>
			</div>

			<!-- Input Types -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-[var(--text-muted)]">Input Types</h3>
				<div class="flex flex-wrap gap-2">
					{#each availableInputTypes as type}
						<button
							onclick={() => toggleInputType(type)}
							class="rounded-lg border px-4 py-2 text-sm transition-all
								{inputTypes.includes(type)
								? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}"
						>
							{type}
						</button>
					{/each}
				</div>
			</div>

			<!-- Output Type -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-[var(--text-muted)]">Output Type</h3>
				<p class="mb-2 text-xs text-[var(--text-muted)]">
					For visualization tasks only. Text (Q&A) tasks always produce plain text answers.
				</p>
				<div class="flex flex-wrap gap-2">
					{#each availableOutputTypes as type}
						<button
							onclick={() => (outputType = type)}
							class="rounded-lg border px-4 py-2 text-sm transition-all
								{outputType === type
								? 'border-[var(--color-aurora-green)]/50 bg-[var(--color-aurora-green)]/10 text-[var(--color-aurora-green)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}"
						>
							{type}
						</button>
					{/each}
				</div>
			</div>

			<!-- Prompt Level -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-[var(--text-muted)]">Prompt Level</h3>
				<div class="flex flex-wrap gap-2">
					{#each configState.config?.prompt_levels ?? [] as level}
						<button
							onclick={() => {
								promptLevel = level;
								refreshPreview();
							}}
							class="rounded-lg border px-4 py-2 text-sm transition-all
								{promptLevel === level
								? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}"
						>
							{level}
						</button>
					{/each}
				</div>
			</div>

			<!-- Chart Description Level -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-[var(--text-muted)]">Chart Description Level</h3>
				<div class="relative mt-1 mb-2 px-1">
					<input
						type="range"
						min="0"
						max={DESCRIPTION_LEVELS.length}
						step="1"
						bind:value={chartDescriptionSlider}
						onchange={() => refreshPreview()}
						class="description-slider w-full"
					/>
					<div class="mt-2 flex text-[10px] text-[var(--text-muted)]">
						<span class="flex-1 text-center whitespace-nowrap">None</span>
						{#each DESCRIPTION_LEVELS as dl}<span class="flex-1 text-center whitespace-nowrap"
								>{dl.name}</span
							>{/each}
					</div>
				</div>
				<div class="mt-5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-3">
					{#if chartDescriptionSlider === 0}
						<p class="text-sm text-[var(--text-muted)]">
							No chart description will be included in the prompt.
						</p>
					{:else}
						<div class="space-y-1.5">
							{#each DESCRIPTION_LEVELS.slice(0, chartDescriptionSlider) as dl, i}
								<div class="flex items-start gap-2">
									<span
										class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold
										{i === chartDescriptionSlider - 1
											? 'bg-[var(--color-aurora-green)] text-[var(--bg-primary)]'
											: 'bg-[var(--color-aurora-green)]/20 text-[var(--color-aurora-green)]'}"
										>{i + 1}</span
									>
									<span class="text-xs font-medium text-[var(--text-primary)]">{dl.name}</span>
								</div>
							{/each}
						</div>
						<p class="mt-2 text-[10px] text-[var(--text-muted)]">
							All {chartDescriptionSlider} level{chartDescriptionSlider > 1 ? 's' : ''} will be concatenated
							into the prompt.
						</p>
					{/if}
				</div>
			</div>

			<!-- Task Selection Mode -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-[var(--text-muted)]">Task Selection</h3>
				<div
					class="flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5"
				>
					{#each [{ value: 'all', label: 'All Tasks', icon: Layers }, { value: 'stratified', label: 'Stratified Sampling', icon: Shuffle }, { value: 'run', label: 'Same as Run', icon: History }, { value: 'manual', label: 'Manual Selection', icon: ListChecks }] as mode}
						<button
							onclick={() => {
								runMode = mode.value as typeof runMode;
								if (mode.value === 'stratified') applySampling();
								if (mode.value === 'run') loadRunsList();
							}}
							class="flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all
								{runMode === mode.value
								? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
								: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
						>
							<mode.icon class="h-3.5 w-3.5" />
							{mode.label}
						</button>
					{/each}
				</div>

				{#if runMode === 'stratified'}
					<div class="mt-3 flex items-center gap-3">
						<label for="sample-size-input" class="text-sm text-[var(--text-muted)]"
							>Total tasks:</label
						>
						<input
							id="sample-size-input"
							type="number"
							min="1"
							max={availableTasks.length || 1000}
							bind:value={sampleSize}
							oninput={() => applySampling()}
							class="w-24 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--color-aurora-cyan)]/50"
						/>
						<span class="text-xs text-[var(--text-muted)]"
							>Stratified across {datasetsWithTasksCount} dataset(s)</span
						>
					</div>
					{#if samplingWarnings.length > 0}
						<div class="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
							<ul class="list-inside list-disc text-xs text-amber-300/80">
								{#each samplingWarnings as warning}<li>{warning}</li>{/each}
							</ul>
						</div>
					{/if}
				{/if}

				{#if runMode === 'run'}
					<div class="mt-3 space-y-2">
						<p class="text-xs text-[var(--text-muted)]">
							Runs the exact tasks a previous run was configured with (including tasks a running run
							hasn't reached yet), limited to the selected datasets.
						</p>
						{#if runsState.runs.length === 0}
							<p class="text-sm text-[var(--text-muted)]">
								{runsState.loading ? 'Loading runs...' : 'No previous runs found.'}
							</p>
						{:else}
							<div
								class="max-h-72 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-primary)] p-2"
							>
								{#each runsState.runs as run (run.run_id)}
									{@const isSource = sourceRunId === run.run_id}
									<button
										onclick={() => selectSourceRun(run.run_id)}
										class="w-full rounded-lg border px-3 py-2 text-left transition-all {isSource
											? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10'
											: 'border-transparent bg-[var(--bg-input)] hover:bg-[var(--bg-hover)]'}"
									>
										<div class="flex items-center gap-2">
											<span
												class="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-primary)]"
												>{run.model_name}</span
											>
											{#if run.status === 'running'}
												<span
													class="rounded-full bg-[var(--color-aurora-amber)]/20 px-2 py-0.5 text-[10px] text-[var(--color-aurora-amber)]"
													>running</span
												>
											{/if}
											{#if isSource}
												{#if sourceRunLoading}
													<Loader2 class="h-4 w-4 animate-spin text-[var(--color-aurora-cyan)]" />
												{:else}
													<Check class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
												{/if}
											{/if}
										</div>
										<div class="mt-0.5 flex items-center gap-3 text-xs text-[var(--text-muted)]">
											<span class="shrink-0">{formatTimestamp(run.timestamp)}</span>
											<span class="shrink-0">{run.total_tasks} tasks</span>
											{#if run.dataset_ids?.length}
												<span class="min-w-0 truncate"
													>{run.dataset_ids.map(datasetName).join(', ')}</span
												>
											{/if}
										</div>
										<RunConfigTags {run} />
									</button>
								{/each}
							</div>
						{/if}

						{#if sourceRunError}
							<p class="text-xs text-red-400">{sourceRunError}</p>
						{:else if sourceRunSelection && !sourceRunLoading}
							{@const skipped = sourceRunTasksInSelectedDatasets.length - tasksToRun.length}
							<p class="text-xs text-[var(--text-muted)]">
								{tasksToRun.length} of the run's {sourceRunSelection.tasks.length} task(s) selected
							</p>

							{#if sourceRunUnselectedDatasetIds.length > 0 || (skipped > 0 && !previewLoading)}
								<div class="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
									<ul class="list-inside list-disc text-xs text-amber-300/80">
										{#if sourceRunUnselectedDatasetIds.length > 0}
											<li>
												Run datasets not selected: {sourceRunUnselectedDatasetIds
													.map(datasetName)
													.join(', ')}
												<button
													onclick={selectSourceRunDatasets}
													class="ml-1 text-[var(--color-aurora-cyan)] hover:underline"
													>Select them</button
												>
											</li>
										{/if}
										{#if skipped > 0 && !previewLoading}
											<li>
												{skipped} task(s) skipped (missing data for current configuration)
											</li>
										{/if}
									</ul>
								</div>
							{/if}
						{/if}
					</div>
				{/if}

				{#if runMode === 'manual' && previewTasks.length > 0}
					{@const allGrouped = getPreviewTasksGrouped()}
					<div class="mt-3">
						<div class="mb-2 flex items-center justify-between">
							<span class="text-xs text-[var(--text-muted)]">
								{manualSelectedKeys.size} of {availableTasks.length} available selected{#if unavailableCount > 0}
									·
									<span class="text-amber-400">{unavailableCount} unavailable</span>
								{/if}
							</span>

							<div class="flex gap-2">
								<button
									onclick={selectAllManual}
									class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-cyan)] hover:bg-[var(--color-aurora-cyan)]/10"
									>Select All</button
								>
								<button
									onclick={invertManualSelection}
									class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-purple)] hover:bg-[var(--color-aurora-purple)]/10"
									>Invert</button
								>
								<button
									onclick={deselectAllManual}
									class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
									>Deselect All</button
								>
							</div>
						</div>
						<div
							class="max-h-96 space-y-2 overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-primary)] p-2"
						>
							{#each Object.entries(allGrouped) as [dsId, tasks]}
								{@const dsName =
									datasetsState.datasets.find((d) => d.dataset_id === dsId)?.name ?? dsId}
								{@const dsAvailableKeys = tasks
									.filter((t) => !unavailableKeys.has(taskKey(t)))
									.map(taskKey)}
								{@const dsUnavailableCount = tasks.length - dsAvailableKeys.length}
								{@const allInDsSelected =
									dsAvailableKeys.length > 0 &&
									dsAvailableKeys.every((k) => manualSelectedKeys.has(k))}
								{@const someInDsSelected = dsAvailableKeys.some((k) => manualSelectedKeys.has(k))}
								<div
									class="overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)]"
								>
									<button
										onclick={() => toggleManualDataset(dsId, tasks)}
										class="flex w-full items-center gap-2 bg-[var(--bg-hover)] px-3 py-2 text-left hover:bg-[var(--bg-hover)]/80"
									>
										<span
											class="flex h-4 w-4 shrink-0 items-center justify-center rounded border {allInDsSelected
												? 'border-[var(--color-aurora-cyan)] bg-[var(--color-aurora-cyan)]'
												: someInDsSelected
													? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/30'
													: 'border-[var(--border-strong)] bg-[var(--bg-input)]'}"
										>
											{#if allInDsSelected}<Check
													class="h-3 w-3 text-[var(--bg-primary)]"
												/>{:else if someInDsSelected}<span
													class="block h-1.5 w-1.5 rounded-sm bg-[var(--color-aurora-cyan)]"
												></span>{/if}
										</span>
										<span class="flex-1 text-xs font-medium text-[var(--text-primary)]"
											>{dsName}</span
										>
										<span class="text-[10px] text-[var(--text-muted)]">
											{dsAvailableKeys.filter((k) => manualSelectedKeys.has(k))
												.length}/{dsAvailableKeys.length} available{#if dsUnavailableCount > 0}
												<span class="text-amber-400/70">({dsUnavailableCount} unavailable)</span
												>{/if}
										</span>
									</button>
									<div class="grid gap-1 p-2 md:grid-cols-2 lg:grid-cols-3">
										{#each tasks as task}
											{@const key = taskKey(task)}
											{@const isUnavailable = unavailableKeys.has(key)}
											{@const selected = !isUnavailable && manualSelectedKeys.has(key)}
											<button
												onclick={() => toggleManualTask(task)}
												disabled={isUnavailable}
												class="flex items-center gap-2 rounded px-2 py-1 text-left text-xs {isUnavailable
													? 'cursor-not-allowed opacity-40'
													: selected
														? 'bg-[var(--color-aurora-cyan)]/10'
														: 'hover:bg-[var(--bg-hover)]'}"
												title={isUnavailable ? task.missing_reasons.join('; ') : ''}
											>
												{#if isUnavailable}
													<CircleAlert class="h-3.5 w-3.5 flex-shrink-0 text-amber-400" />
												{:else}
													<span
														class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border {selected
															? 'border-[var(--color-aurora-cyan)] bg-[var(--color-aurora-cyan)]'
															: 'border-[var(--border-strong)] bg-[var(--bg-input)]'}"
													>
														{#if selected}<Check
																class="h-2.5 w-2.5 text-[var(--bg-primary)]"
															/>{/if}
													</span>
												{/if}
												{#if task.task_type === 'annotation'}<Sparkles
														class="h-3 w-3 flex-shrink-0 {isUnavailable
															? 'text-[var(--text-muted)]'
															: 'text-[var(--color-aurora-purple)]'}"
													/>{:else}<FileQuestionMark
														class="h-3 w-3 flex-shrink-0 {isUnavailable
															? 'text-[var(--text-muted)]'
															: 'text-[var(--color-aurora-cyan)]'}"
													/>{/if}
												<span
													class="truncate {isUnavailable
														? 'text-[var(--text-muted)]'
														: 'text-[var(--text-primary)]'}">{task.chart_id}/{task.task_id}</span
												>
												{#each task.tags as tag}
													<span
														class="flex-shrink-0 rounded-full px-1 py-0.5 text-[9px]"
														style="background: {getTagColor(tag)}18; color: {getTagColor(tag)}"
														>{getTagLabel(tag)}</span
													>
												{/each}
											</button>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					</div>
				{/if}
			</div>

			<!-- Unavailable Tasks Warning -->
			{#if unavailableCount > 0 && selectedDatasetIds.length > 0}
				<div class="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3">
					<div class="flex items-start gap-2">
						<CircleAlert class="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-400" />
						<div>
							<p class="text-sm font-medium text-amber-300">
								{unavailableCount} of {previewTasks.length} tasks are unavailable with the current configuration
							</p>
							<p class="mt-1 text-xs text-amber-300/70">{unavailableReasonSummary}</p>
						</div>
					</div>
				</div>
			{/if}

			<!-- Tasks to Run Preview -->
			{#if selectedDatasetIds.length > 0}
				{@const showsOnlyTasksToRun = runMode === 'stratified' || runMode === 'run'}
				{@const previewDisplayTasks = showsOnlyTasksToRun ? tasksToRun : previewTasks}
				<div>
					<div class="mb-3 flex items-center justify-between">
						<h3 class="text-sm font-medium text-[var(--text-muted)]">
							Tasks to Run
							{#if previewLoading}<Loader2 class="ml-2 inline h-3.5 w-3.5 animate-spin" />{/if}
						</h3>

						<span class="text-xs text-[var(--text-muted)]">
							{tasksToRun.length} task(s) will run{#if unavailableCount > 0 && !showsOnlyTasksToRun}
								·
								<span class="text-amber-400">{unavailableCount} unavailable</span>
							{/if}
						</span>
					</div>
					{#if previewDisplayTasks.length > 0}
						{@const grouped = (() => {
							const g: Record<string, typeof previewDisplayTasks> = {};
							for (const t of previewDisplayTasks) (g[t.dataset_id] ??= []).push(t);
							return g;
						})()}
						<div class="max-h-80 space-y-3 overflow-y-auto">
							{#each Object.entries(grouped) as [dsId, tasks]}
								{@const dsName =
									datasetsState.datasets.find((d) => d.dataset_id === dsId)?.name ?? dsId}
								{@const dsUnavail = tasks.filter((t) => t.missing_reasons.length > 0).length}
								<div
									class="overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)]"
								>
									<div class="flex items-center justify-between bg-[var(--bg-hover)] px-3 py-2">
										<span class="text-xs font-medium text-[var(--text-primary)]">{dsName}</span>
										<span class="text-xs text-[var(--text-muted)]"
											>{tasks.length - dsUnavail} tasks{#if dsUnavail > 0}
												<span class="text-amber-400/70">({dsUnavail} unavailable)</span>{/if}</span
										>
									</div>
									<div class="grid gap-1 p-2 md:grid-cols-2 lg:grid-cols-3">
										{#each tasks as task}
											{@const isUnavailable = task.missing_reasons.length > 0}
											<div
												class="flex items-center gap-2 rounded px-2 py-1 text-xs {isUnavailable
													? 'opacity-40'
													: ''}"
												title={isUnavailable ? task.missing_reasons.join('; ') : ''}
											>
												{#if isUnavailable}
													<CircleAlert class="h-3 w-3 flex-shrink-0 text-amber-400" />
												{:else if task.task_type === 'annotation'}
													<Sparkles
														class="h-3 w-3 flex-shrink-0 text-[var(--color-aurora-purple)]"
													/>
												{:else}
													<FileQuestionMark
														class="h-3 w-3 flex-shrink-0 text-[var(--color-aurora-cyan)]"
													/>
												{/if}
												<span
													class="truncate {isUnavailable
														? 'text-[var(--text-muted)] line-through'
														: 'text-[var(--text-primary)]'}">{task.chart_id}/{task.task_id}</span
												>
												{#each task.tags as tag}
													<span
														class="flex-shrink-0 rounded-full px-1 py-0.5 text-[9px]"
														style="background: {getTagColor(tag)}18; color: {getTagColor(tag)}"
														>{getTagLabel(tag)}</span
													>
												{/each}
											</div>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					{:else if !previewLoading}
						<p class="text-sm text-[var(--text-muted)]">
							No tasks found for the selected datasets.
						</p>
					{/if}
				</div>
			{/if}

			<!-- Run Button -->
			<div class="flex justify-end pt-2">
				<button
					onclick={openCostEstimation}
					disabled={selectedDatasetIds.length === 0 ||
						tasksToRun.length === 0 ||
						benchmarkModelsState.length === 0}
					class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-6 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-105 disabled:opacity-50 disabled:hover:scale-100"
				>
					<Play class="h-4 w-4" />
					Run Benchmark ({tasksToRun.length} tasks × {benchmarkModelsState.length} model{benchmarkModelsState.length !==
					1
						? 's'
						: ''})
				</button>
			</div>
		</div>
	{/if}

	<!-- Read-only Run Configuration -->
	{#if benchmarkState.status !== 'idle' && benchmarkState.benchmarkConfig}
		{@const cfg = benchmarkState.benchmarkConfig}
		<div class="glass rounded-xl p-5">
			<div class="mb-3 flex items-center gap-2">
				<Zap class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
				<h3 class="text-sm font-medium text-[var(--text-primary)]">Run Configuration</h3>
				<span class="ml-auto text-xs text-[var(--text-muted)]">
					{benchmarkState.modelRuns.map((mr) => mr.modelName).join(', ')}
				</span>
			</div>
			<div class="flex flex-wrap gap-1.5">
				{#if Array.isArray(cfg.dataset_ids)}
					{#each cfg.dataset_ids as dsId}
						{@const ds = datasetsState.datasets.find((d) => d.dataset_id === dsId)}
						<span
							class="inline-flex items-center rounded-md bg-[var(--color-aurora-cyan)]/15 px-2 py-0.5 text-xs font-medium text-[var(--color-aurora-cyan)] ring-1 ring-[var(--color-aurora-cyan)]/25 ring-inset"
							>{ds?.name ?? dsId}</span
						>
					{/each}
				{/if}
				{#if Array.isArray(cfg.input_types)}
					{#each cfg.input_types as it}
						<span
							class="inline-flex items-center rounded-md bg-[var(--color-aurora-purple)]/15 px-2 py-0.5 text-xs font-medium text-[var(--color-aurora-purple)] ring-1 ring-[var(--color-aurora-purple)]/25 ring-inset"
							>in:{it}</span
						>
					{/each}
				{/if}
				{#if cfg.output_type}
					<span
						class="inline-flex items-center rounded-md bg-[var(--color-aurora-green)]/15 px-2 py-0.5 text-xs font-medium text-[var(--color-aurora-green)] ring-1 ring-[var(--color-aurora-green)]/25 ring-inset"
						>out:{cfg.output_type}</span
					>
				{/if}
				{#if cfg.prompt_level}
					<span
						class="inline-flex items-center rounded-md bg-[var(--color-aurora-amber)]/15 px-2 py-0.5 text-xs font-medium text-[var(--color-aurora-amber)] ring-1 ring-[var(--color-aurora-amber)]/25 ring-inset"
						>prompt:{cfg.prompt_level}</span
					>
				{/if}
			</div>
		</div>
	{/if}

	<!-- VLM Judge Progress (above per-model task rows) -->
	{#if vlmJudgeState.status === 'running' || vlmJudgeState.status === 'error'}
		<div class="glass mb-4 rounded-xl p-6">
			<div class="mb-4 flex items-center justify-between">
				<div class="flex items-center gap-3">
					{#if vlmJudgeState.status === 'running'}
						<Loader2 class="h-5 w-5 animate-spin text-[var(--color-aurora-amber)]" />
						<span class="font-medium text-[var(--text-primary)]"
							>VLM Judge: {vlmJudgeState.currentTask?.chart_id}/{vlmJudgeState.currentTask
								?.task_id}</span
						>
					{:else}<CircleAlert class="h-5 w-5 text-[var(--color-aurora-pink)]" /><span
							class="font-medium text-[var(--text-primary)]">VLM Judge Error</span
						>{/if}
				</div>
				<span class="text-sm text-[var(--text-muted)]">{vlmJudgeProgressPct}%</span>
			</div>
			<div class="relative h-2 overflow-hidden rounded-full bg-[var(--bg-hover)]">
				<div
					class="absolute top-0 left-0 h-full rounded-full bg-gradient-to-r from-[var(--color-aurora-amber)] to-[var(--color-aurora-pink)] transition-all duration-300"
					style="width: {vlmJudgeProgressPct}%"
				></div>
			</div>
			{#if vlmJudgeState.error}<div class="mt-4 rounded-lg bg-red-500/10 p-4 text-sm text-red-400">
					{vlmJudgeState.error}
				</div>{/if}
		</div>
	{/if}

	<!-- Per-Model Progress Sections -->
	{#if benchmarkState.status !== 'idle' && benchmarkState.modelRuns.length > 0}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
			{#each benchmarkState.modelRuns as modelRun}
				{@const pct = Math.round(modelRun.progress * 100)}
				{@const isCollapsed = collapsedModelSections[modelRun.runId] ?? false}
				<div class="glass min-w-0 overflow-hidden rounded-xl">
					<!-- Model Section Header (clickable) -->
					<button
						onclick={() => toggleModelSection(modelRun.runId)}
						class="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-[var(--bg-hover)]/30"
					>
						<div class="flex items-center gap-3">
							{#if isCollapsed}<ChevronRight
									class="h-4 w-4 text-[var(--text-muted)]"
								/>{:else}<ChevronDown class="h-4 w-4 text-[var(--text-muted)]" />{/if}
							{#if modelRun.status === 'running' || modelRun.status === 'initializing'}
								<Loader2 class="h-5 w-5 animate-spin text-[var(--color-aurora-cyan)]" />
							{:else if modelRun.status === 'complete'}
								<Check class="h-5 w-5 text-[var(--color-aurora-green)]" />
							{:else if modelRun.status === 'error'}
								<CircleAlert class="h-5 w-5 text-[var(--color-aurora-pink)]" />
							{:else if modelRun.status === 'pending'}
								<Clock class="h-5 w-5 text-[var(--text-muted)]" />
							{/if}
							<div>
								<span class="font-medium text-[var(--text-primary)]">{modelRun.modelName}</span>
								{#if modelRun.currentTask}
									<span class="ml-2 text-sm text-[var(--text-muted)]"
										>{modelRun.currentTask.chart_id}/{modelRun.currentTask.task_id}</span
									>
								{/if}
								{#if modelRun.status === 'pending'}
									<span class="ml-2 text-xs text-[var(--text-muted)]">Waiting...</span>
								{/if}
							</div>
						</div>
						<div class="flex items-center gap-4">
							{#if modelRun.durationSeconds}
								<span class="flex items-center gap-1 text-sm text-[var(--text-muted)]">
									<Clock class="h-4 w-4" />{formatSeconds(modelRun.durationSeconds)}
								</span>
							{/if}

							<span class="text-sm text-[var(--text-muted)]"
								>{modelRun.results.length} results · {pct}%</span
							>
						</div>
					</button>

					<!-- Progress Bar -->
					<div class="px-4 pb-2">
						<div class="relative h-1.5 overflow-hidden rounded-full bg-[var(--bg-hover)]">
							<div
								class="absolute top-0 left-0 h-full rounded-full bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] transition-all duration-300"
								style="width: {pct}%"
							></div>
						</div>
					</div>

					{#if modelRun.error}
						<div class="mx-4 mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
							{modelRun.error}
						</div>
					{/if}

					<!-- Summary stays visible when task rows are collapsed -->
					{#if modelRun.summary}
						{@const rubricKeys = Object.keys(modelRun.summary.rubric_averages)}
						{@const rubricColors = [
							'var(--color-aurora-green)',
							'var(--color-aurora-cyan)',
							'var(--color-aurora-purple)',
							'var(--color-aurora-amber)',
							'var(--color-aurora-pink)',
							'var(--color-aurora-blue)'
						]}
						<div
							class="grid gap-3 px-4 pb-4"
							style="grid-template-columns: repeat({Math.min(
								rubricKeys.length + 2,
								6
							)}, minmax(0, 1fr));"
						>
							{#each rubricKeys as kw, i}
								<div class="rounded-lg bg-[var(--bg-input)] p-3">
									<p class="text-xs text-[var(--text-muted)]">{kw}</p>
									<p
										class="mt-0.5 text-xl font-bold"
										style="color: {rubricColors[i % rubricColors.length]}"
									>
										{(modelRun.summary.rubric_averages[kw] * 100).toFixed(1)}%
									</p>
								</div>
							{/each}
							<div class="rounded-lg bg-[var(--bg-input)] p-3">
								<p class="text-xs text-[var(--text-muted)]">Tasks</p>
								<p class="mt-0.5 text-xl font-bold text-[var(--text-primary)]">
									{modelRun.summary.total_tasks}
								</p>
							</div>
							{#if (modelRun.summary.tasks_pending_manual ?? 0) > 0}
								<div class="rounded-lg bg-[var(--bg-input)] p-3">
									<p class="text-xs text-[var(--text-muted)]">Pending Manual</p>
									<p class="mt-0.5 text-xl font-bold text-[var(--color-aurora-amber)]">
										{modelRun.summary.tasks_pending_manual}
									</p>
								</div>
							{/if}
						</div>
					{/if}

					{#if !isCollapsed}
						<!-- Results for this model -->
						{#if modelRun.results.length > 0}
							<div class="border-t border-[var(--border-strong)]">
								<div
									class="flex items-center justify-end gap-2 border-b border-[var(--border-subtle)] px-4 py-2"
								>
									<button
										type="button"
										class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
										onclick={() => bumpTaskRowsExpand(modelRun.runId)}
									>
										Expand all
									</button>
									<span class="text-[var(--text-primary)]/20" aria-hidden="true">|</span>
									<button
										type="button"
										class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
										onclick={() => bumpTaskRowsCollapse(modelRun.runId)}
									>
										Collapse all
									</button>
								</div>
								<div class="divide-y divide-[var(--border-subtle)]">
									{#each modelRun.results as result (`${modelRun.runId}-${result.chart_id}-${result.task_id}`)}
										{@const taskRerunning = (modelRun.tasksRerunning ?? []).some(
											(t) => t.chart_id === result.chart_id && t.task_id === result.task_id
										)}
										{@const rerunRowKey = `${modelRun.runId}::${result.chart_id}::${result.task_id}`}
										{@const vlmRowKey = benchmarkTaskRowUiKey(
											result.model_info,
											result.benchmark_config,
											result.chart_id,
											result.task_id
										)}
										<div class="min-w-0">
											<TaskResultRow
												{result}
												showChartId={true}
												onOpenManualEval={(r) => openManualEvalModal(r, modelRun.runId)}
												onDeleteManualEval={(r) => handleDeleteManualEval(r, modelRun.runId)}
												onSaveGodModeEval={async (r, pid, responses) => {
													if (!modelRun.modelInfo || !modelRun.benchmarkConfig) return;
													await submitManualEvaluation(
														modelRun.runId,
														r.dataset_id ?? 'unknown',
														r.chart_id,
														r.task_id,
														modelRun.modelInfo,
														modelRun.benchmarkConfig,
														pid,
														responses
													);
												}}
												onOpenFullPrompt={openFullPromptModal}
												onRerunTask={(r) => handleRerunTask(r, modelRun.runId)}
												onRerunWithErrorFeed={(r) =>
													handleRerunTaskWithErrorFeed(r, modelRun.runId)}
												isRerunning={rerunningTaskKey === rerunRowKey ||
													(!rerunPollingErrorFeed && taskRerunning)}
												isRerunningWithErrorFeed={rerunningErrorFeedTaskKey === rerunRowKey ||
													(rerunPollingErrorFeed && taskRerunning)}
												selectedVlmModel={vlmJudgeSelectionsState[vlmRowKey] ??
													globalVlmJudgeState.model ??
													undefined}
												globalVlmModel={globalVlmJudgeState.model}
												onSelectVlmModel={(modelName) =>
													setVlmJudgeSelection(
														result.model_info ?? {},
														result.benchmark_config ?? {},
														result.chart_id,
														result.task_id,
														modelName
													)}
												onRunVlmJudge={(r) => handleRunVlmJudgeForTask(r, modelRun.runId)}
												vlmJudgeRunning={vlmJudgeTaskRunningState[vlmRowKey] ?? false}
												expandAllTick={taskRowExpandTickByRun[modelRun.runId] ?? 0}
												collapseAllTick={taskRowCollapseTickByRun[modelRun.runId] ?? 0}
											/>
										</div>
									{/each}
								</div>
							</div>
						{/if}
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	<!-- Empty State -->
	{#if benchmarkState.status === 'idle' && benchmarkState.modelRuns.length === 0}
		<div class="glass rounded-xl p-12 text-center">
			<div
				class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--color-aurora-cyan)]/20 to-[var(--color-aurora-purple)]/20"
			>
				<Play class="h-8 w-8 text-[var(--color-aurora-cyan)]" />
			</div>
			<h3 class="mb-2 text-lg font-semibold text-[var(--text-primary)]">Ready to Run</h3>
			<p class="mb-6 text-[var(--text-muted)]">
				Add models, configure settings, and click "Run Benchmark" to start evaluating.
			</p>
			{#if runsState.runs.length > 0}
				<p class="text-sm text-[var(--text-muted)]">
					Or load a previous run from the

					<button
						onclick={() => (showHistory = true)}
						class="text-[var(--color-aurora-cyan)] hover:underline">History</button
					>

					.
				</p>
			{/if}
		</div>
	{/if}
</div>

<!-- Model Config Modal -->
{#if showModelConfigModal}
	<ModelConfigModal
		config={editingModelIndex !== null ? benchmarkModelsState[editingModelIndex] : null}
		onSave={handleModelSave}
		onCancel={handleModelCancel}
	/>
{/if}

<!-- Manual Evaluation Modal -->
{#if manualEvalModalTask}
	{@const modal = manualEvalModalTask}
	{@const modalKey = `${modal.result.chart_id}-${modal.result.task_id}`}
	<ManualEvaluator
		questions={modal.result.manual_evaluation_questions || []}
		allEvaluations={modal.result.manual_evaluations ?? {}}
		currentParticipantId={participantState.participantId}
		onSubmit={(responses, notes) =>
			handleManualEvalSubmit(modal.result, modal.runId, responses, notes)}
		onCancel={closeManualEvalModal}
		disabled={submittingManualEval === modalKey}
		taskInfo={{
			chartId: modal.result.chart_id,
			taskId: modal.result.task_id,
			taskType: modal.result.task_type
		}}
		taskResult={modal.result}
		datasetId={modal.result.dataset_id ?? ''}
	/>
{/if}

{#if fullPromptModalTask}
	<FullPromptModal task={fullPromptModalTask} onClose={closeFullPromptModal} />
{/if}

<!-- Rerun API key modal -->
{#if rerunApiKeyModal}
	{@const modal = rerunApiKeyModal}
	{@const mr = benchmarkState.modelRuns.find((r) => r.runId === modal.runId)}
	{@const modelName = mr?.modelInfo?.model_name ?? 'unknown'}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
		role="dialog"
		aria-modal="true"
	>
		<div
			class="glass w-full max-w-md rounded-xl border border-[var(--border-strong)] p-6 shadow-xl"
		>
			<h2 class="mb-2 text-lg font-semibold text-[var(--text-primary)]">API key required</h2>
			<p class="mb-4 text-sm text-[var(--text-muted)]">
				{modal.mode === 'errorFeed' ? 'Rerun with error feed' : 'Rerun'} for {modal.result
					.chart_id}/{modal.result.task_id} needs an API key for <strong>{modelName}</strong>. You
				can also set the provider API key in the server environment.
			</p>
			<input
				type="password"
				autocomplete="off"
				placeholder="API key"
				bind:value={rerunApiKeyValue}
				class="mb-3 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-cyan)]/50 focus:outline-none"
			/>
			{#if rerunApiKeyError}<p class="mb-3 text-sm text-red-400">{rerunApiKeyError}</p>{/if}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					onclick={closeRerunApiKeyModal}
					class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
					>Cancel</button
				>
				<button
					type="button"
					onclick={submitRerunWithApiKey}
					class="rounded-lg bg-[var(--color-aurora-cyan)]/20 px-4 py-2 text-sm font-medium text-[var(--color-aurora-cyan)] hover:bg-[var(--color-aurora-cyan)]/30"
					>Rerun</button
				>
			</div>
		</div>
	</div>
{/if}

<!-- Cost Confirmation Modal -->
{#if showCostModal}
	{#if estimatingCost}
		<div
			class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
			role="dialog"
		>
			<div
				class="glass mx-4 flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-[var(--border-strong)] p-8 shadow-2xl"
			>
				<Loader2 class="h-8 w-8 animate-spin text-[var(--color-aurora-cyan)]" />
				<p class="text-sm text-[var(--text-muted)]">Estimating benchmark cost...</p>
				<button
					onclick={cancelBenchmarkRun}
					class="mt-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
					>Cancel</button
				>
			</div>
		</div>
	{:else if costEstimates && costEstimates.length > 0}
		<CostConfirmationModal
			estimates={costEstimates}
			llmConfigs={benchmarkModelsState}
			onConfirm={confirmBenchmarkRun}
			onCancel={cancelBenchmarkRun}
		/>
	{:else}
		<div
			class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
			role="dialog"
		>
			<div
				class="glass mx-4 w-full max-w-sm rounded-2xl border border-[var(--border-strong)] p-6 shadow-2xl"
			>
				<div class="mb-4 flex items-center gap-3">
					<CircleAlert class="h-5 w-5 text-[var(--color-aurora-amber)]" />
					<p class="text-sm text-[var(--text-primary)]">Could not estimate cost</p>
				</div>
				<p class="mb-5 text-xs text-[var(--text-muted)]">
					Cost estimation failed. You can still run the benchmark.
				</p>
				<div class="flex items-center justify-end gap-3">
					<button
						onclick={cancelBenchmarkRun}
						class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
						>Cancel</button
					>
					<button
						onclick={confirmBenchmarkRun}
						class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-5 py-2 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-105"
					>
						<Play class="h-4 w-4" />Run Anyway
					</button>
				</div>
			</div>
		</div>
	{/if}
{/if}

<!-- VLM Judge Modal -->
{#if showVlmJudgeModal}
	<VLMJudgeModal
		onConfirm={handleVlmJudgeConfirm}
		onCancel={() => {
			showVlmJudgeModal = false;
			vlmJudgeModalTask = null;
		}}
		{hasAnnotationTasks}
	/>
{/if}

<style>
	.description-slider {
		-webkit-appearance: none;
		appearance: none;
		height: 6px;
		border-radius: 3px;
		background: var(--border-strong);
		outline: none;
		cursor: pointer;
	}
	.description-slider::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--color-aurora-green);
		border: 2px solid var(--bg-primary);
		box-shadow: 0 0 0 2px var(--color-aurora-green);
		cursor: pointer;
		transition: box-shadow 0.15s ease;
	}
	.description-slider::-webkit-slider-thumb:hover {
		box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-aurora-green) 30%, transparent);
	}
	.description-slider::-moz-range-thumb {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--color-aurora-green);
		border: 2px solid var(--bg-primary);
		box-shadow: 0 0 0 2px var(--color-aurora-green);
		cursor: pointer;
	}
	.description-slider::-moz-range-track {
		height: 6px;
		border-radius: 3px;
		background: var(--border-strong);
	}
</style>
