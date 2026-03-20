<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		Play,
		Square,
		RotateCcw,
		ChevronDown,
		ChevronRight,
		Check,
		X,
		Loader2,
		Sparkles,
		FileQuestionMark,
		ChartColumn,
		Zap,
		CircleAlert,
		Clock,
		Eye,
		EyeOff,
		History,
		Download,
		ListChecks,
		Shuffle,
		Layers,
		Repeat
	} from 'lucide-svelte';
	import {
		benchmarkState,
		llmConfigState,
		datasetsState,
		runsState,
		activeRunsState,
		vlmJudgeState,
		vlmJudgeSelectionsState,
		vlmJudgeTaskRunningState,
		startBenchmark as storeStartBenchmark,
		resetBenchmark,
		loadRunsList,
		loadRun,
		rerunTask,
		submitManualEvaluation,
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
		providersState,
		loadTasksPreview,
		consumeAnalysisTaskTransfer,
		type TaskResult,
		type RunSummary,
		type ActiveRunInfo,
		type BenchmarkSummary,
		type ManualEvaluationResponse,
		type CostEstimate,
		type LLMConfig,
		type PreviewTaskItem
	} from '$lib/stores.svelte';
	import { API_BASE, datasetApiBase, getTagColor, getTagLabel, lightbox, formatSeconds, formatTimestamp } from '$lib/utils';
	import ManualEvaluator from '$lib/components/ManualEvaluator.svelte';
	import TaskResultRow from '$lib/components/TaskResultRow.svelte';
	import CostConfirmationModal from '$lib/components/CostConfirmationModal.svelte';
	import VLMJudgeModal from '$lib/components/VLMJudgeModal.svelte';
	import FullPromptModal from '$lib/components/FullPromptModal.svelte';
	import RunConfigTags from '$lib/components/RunConfigTags.svelte';

	let selectedDatasetIds = $state<string[]>([]);
	let inputTypes = $state<string[]>(['vegalite']);
	let outputType = $state<string>('d3');
	let promptLevel = $state<string>('detailed');

	// Run mode & sampling state
	let runMode = $state<'all' | 'stratified' | 'manual'>('all');
	let sampleSize = $state(60);
	let manualSelectedKeys = $state<Set<string>>(new Set());

	// Task preview state
	let previewTasks = $state<PreviewTaskItem[]>([]);
	let previewLoading = $state(false);
	let sampledTasks = $state<PreviewTaskItem[]>([]);
	const DESCRIPTION_LEVELS = [
		{ level: 'basic-description', name: 'Basic', description: 'General chart type and topic' },
		{ level: 'elemental-and-encoding', name: 'Elemental & Encoding', description: 'Axes, encodings, and visual elements' },
		{ level: 'statistical-and-relational', name: 'Statistical & Relational', description: 'Data patterns, trends, and relationships' },
		{ level: 'perceptual-cognitive', name: 'Perceptual & Cognitive', description: 'Insights, context, and interpretation' },
		{ level: 'contextual-domain', name: 'Contextual & Domain', description: 'Domain-specific context and implications' },
	] as const;

	let chartDescriptionSlider = $state(0);

	const chartDescriptionLevels = $derived(
		DESCRIPTION_LEVELS.slice(0, chartDescriptionSlider).map((l) => l.level)
	);
	let showHistory = $state(false);
	let loadingRunId = $state<string | null>(null);
	let manualEvalModalTask = $state<TaskResult | null>(null);
	let fullPromptModalTask = $state<TaskResult | null>(null);
	let submittingManualEval = $state<string | null>(null);
	let showCostModal = $state(false);
	let costEstimate = $state<CostEstimate | null>(null);
	let estimatingCost = $state(false);
	let showVlmJudgeModal = $state(false);
	let vlmJudgeModalTask = $state<TaskResult | null>(null);
	let rerunningTaskKey = $state<string | null>(null);
	let rerunPollingId = $state<ReturnType<typeof setInterval> | null>(null);
	let rerunApiKeyModal = $state<TaskResult | null>(null);
	let rerunApiKeyValue = $state('');
	let rerunApiKeyError = $state('');

	const hasAnnotationTasks = $derived(
		benchmarkState.results.some((r) => r.task_type === 'annotation')
	);

	const vlmJudgeProgressPct = $derived(Math.round(vlmJudgeState.progress * 100));

	async function handleVlmJudgeConfirm(config: LLMConfig) {
		showVlmJudgeModal = false;
		if (!benchmarkState.runId) return;
		const pendingTask = vlmJudgeModalTask;
		vlmJudgeModalTask = null;

		if (pendingTask) {
			await runVlmJudgeForTask(benchmarkState.runId, pendingTask.chart_id, pendingTask.task_id, config);
		} else {
			await runVlmJudge(benchmarkState.runId, config);
			await loadRun(benchmarkState.runId);
		}
	}

	async function handleRunVlmJudgeForTask(result: TaskResult) {
		if (!benchmarkState.runId) return;
		const config = vlmJudgeState.lastConfig;
		if (!config) {
			vlmJudgeModalTask = result;
			showVlmJudgeModal = true;
			return;
		}
		await runVlmJudgeForTask(benchmarkState.runId, result.chart_id, result.task_id, config);
	}
	const availableInputTypes = ['vegalite', 'vega', 'svg', 'd3', 'raster'];
	const availableOutputTypes = ['vegalite', 'vega', 'svg', 'd3', 'raster'];

	function getAccuracyTooltip(summary: BenchmarkSummary): string {
		const b = summary.score_source_breakdown;
		const c = summary.correct_by_source;
		if (!b || !c) {
			return 'Correct / total tasks with scores.\nA task is correct if its score ≥ 60% of max.';
		}
		const lines: string[] = [
			'Correct / total tasks with scores (task is correct if score ≥ 60% of max).',
			'',
			'Breakdown of scored tasks:'
		];
		if (b.manual) lines.push(`• Manual evaluation: ${c.manual} correct of ${b.manual}`);
		if (b.automatic) lines.push(`• Automatic evaluation: ${c.automatic} correct of ${b.automatic}`);
		if (b.vlm_judge) lines.push(`• VLM Judge (fallback): ${c.vlm_judge} correct of ${b.vlm_judge}`);
		return lines.join('\n');
	}

	function getScoreTooltip(summary: BenchmarkSummary): string {
		const b = summary.score_source_breakdown;
		if (!b) {
			return 'Sum of task scores / sum of max scores.\nOnly tasks with a score are included.';
		}
		const lines: string[] = [
			'Sum of task scores / sum of max scores (only tasks with a score).',
			'',
			'Breakdown of scored tasks:'
		];
		if (b.manual) lines.push(`• Manual evaluation: ${b.manual} tasks`);
		if (b.automatic) lines.push(`• Automatic evaluation: ${b.automatic} tasks`);
		if (b.vlm_judge) lines.push(`• VLM Judge (fallback for pending manual): ${b.vlm_judge} tasks`);
		return lines.join('\n');
	}

	function getQaTasksTooltip(): string {
		return 'Total number of Q&A (text) tasks in this run.';
	}

	function getAnnotationTasksTooltip(): string {
		return 'Total number of annotation (visual) tasks in this run.';
	}

	function getPendingManualTooltip(summary: BenchmarkSummary): string {
		const n = summary.tasks_pending_manual ?? 0;
		const hasVlm = benchmarkState.results.some((r) => r.vlm_evaluations?.length);
		return `Tasks that require manual evaluation and have no score yet (no manual evaluation submitted${hasVlm ? ' and no VLM Judge result used as fallback' : ''}).\n\n${n} task(s) pending.`;
	}

	onMount(async () => {
		loadProviders();
		loadScoringRubrics();
		await Promise.all([loadRunsList(), loadActiveRuns()]);

		if (activeRunsState.runs.length > 0) {
			startActiveRunsPolling();
		}

		const runParam = page.url.searchParams.get('run');
		if (runParam) {
			const isActive = activeRunsState.runs.some(r => r.run_id === runParam);
			if (isActive) {
				benchmarkState.runId = runParam;
				benchmarkState.status = 'running';
				await loadActiveRunDetail(runParam);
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
	}

	async function refreshPreview() {
		if (selectedDatasetIds.length === 0) {
			previewTasks = [];
			sampledTasks = [];
			return;
		}
		previewLoading = true;
		try {
			previewTasks = await loadTasksPreview(selectedDatasetIds, inputTypes, promptLevel, chartDescriptionLevels);
			applySampling();
		} finally {
			previewLoading = false;
		}
	}

	function sortedNonEmptyDatasetIds(hasTasksFn: (id: string) => boolean): string[] {
		return selectedDatasetIds
			.filter(hasTasksFn)
			.sort((a, b) => {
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
				if (prev + take < availableByDs[dsId]) {
					nextActiveIds.push(dsId);
				}
			}

			remaining -= allocated;
			if (allocated === 0) break;
			activeIds = nextActiveIds;
		}
		return allocation;
	}

	function taskKey(t: PreviewTaskItem): string {
		return `${t.dataset_id}::${t.chart_id}::${t.task_id}`;
	}

	function applySampling() {
		if (runMode !== 'stratified' || previewTasks.length === 0) {
			sampledTasks = [...previewTasks];
			return;
		}

		const tasksByDs: Record<string, PreviewTaskItem[]> = {};
		for (const t of previewTasks) {
			(tasksByDs[t.dataset_id] ??= []).push(t);
		}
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

	const tasksToRun = $derived.by(() => {
		if (runMode === 'stratified') return sampledTasks;
		if (runMode === 'manual') return previewTasks.filter((t) => manualSelectedKeys.has(taskKey(t)));
		return previewTasks;
	});
	const datasetsWithTasksCount = $derived(selectedDatasetIds.filter((id) => previewTasks.some((t) => t.dataset_id === id)).length);

	const samplingWarnings = $derived.by(() => {
		if (runMode !== 'stratified' || datasetsWithTasksCount === 0) return [];
		const taskCountByDs: Record<string, number> = {};
		for (const t of previewTasks) {
			taskCountByDs[t.dataset_id] = (taskCountByDs[t.dataset_id] ?? 0) + 1;
		}
		const nonEmptyIds = sortedNonEmptyDatasetIds((id) => (taskCountByDs[id] ?? 0) > 0);
		const availableByDs: Record<string, number> = {};
		for (const id of nonEmptyIds) availableByDs[id] = taskCountByDs[id];

		const allocation = distributeAcrossDatasets(sampleSize, availableByDs, nonEmptyIds);
		const warnings: string[] = [];
		for (const dsId of nonEmptyIds) {
			const available = taskCountByDs[dsId] ?? 0;
			const allocated = allocation[dsId] ?? 0;
			if (allocated >= available && allocated > 0) {
				const name = datasetsState.datasets.find((d) => d.dataset_id === dsId)?.name ?? dsId;
				warnings.push(`${name}: all ${available} tasks used (exhausted)`);
			}
		}
		const totalAvailable = nonEmptyIds.reduce((sum, id) => sum + (taskCountByDs[id] ?? 0), 0);
		if (sampleSize > totalAvailable) {
			warnings.push(`Total requested (${sampleSize}) exceeds all available tasks (${totalAvailable})`);
		}
		return warnings;
	});

	function getTasksToRunGrouped(): Record<string, PreviewTaskItem[]> {
		const grouped: Record<string, PreviewTaskItem[]> = {};
		for (const t of tasksToRun) {
			(grouped[t.dataset_id] ??= []).push(t);
		}
		return grouped;
	}

	function getPreviewTasksGrouped(): Record<string, PreviewTaskItem[]> {
		const grouped: Record<string, PreviewTaskItem[]> = {};
		for (const t of previewTasks) {
			(grouped[t.dataset_id] ??= []).push(t);
		}
		return grouped;
	}

	function toggleManualTask(t: PreviewTaskItem) {
		const key = taskKey(t);
		const next = new Set(manualSelectedKeys);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		manualSelectedKeys = next;
	}

	function toggleManualDataset(dsId: string, tasks: PreviewTaskItem[]) {
		const keys = tasks.map(taskKey);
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
		manualSelectedKeys = new Set(previewTasks.map(taskKey));
	}

	function deselectAllManual() {
		manualSelectedKeys = new Set();
	}

	function invertManualSelection() {
		const all = previewTasks.map(taskKey);
		manualSelectedKeys = new Set(all.filter((k) => !manualSelectedKeys.has(k)));
	}

	function buildTaskIdsByDataset(): Record<string, [string, string][]> | undefined {
		if (runMode === 'all') return undefined;
		const map: Record<string, [string, string][]> = {};
		for (const t of tasksToRun) {
			(map[t.dataset_id] ??= []).push([t.chart_id, t.task_id]);
		}
		return map;
	}

	async function openCostEstimation() {
		estimatingCost = true;
		showCostModal = true;
		try {
			const taskIdsByDataset = buildTaskIdsByDataset();
			const estimate = await estimateBenchmarkCost(selectedDatasetIds, taskIdsByDataset, inputTypes, outputType, promptLevel, chartDescriptionLevels);
			costEstimate = estimate;
		} catch {
			costEstimate = null;
		} finally {
			estimatingCost = false;
		}
	}

	async function confirmBenchmarkRun() {
		showCostModal = false;
		costEstimate = null;
		const taskIdsByDataset = buildTaskIdsByDataset();
		const runId = await storeStartBenchmark(selectedDatasetIds, taskIdsByDataset, inputTypes, outputType, promptLevel, chartDescriptionLevels);
		if (runId) {
			syncRunUrl(runId);
			showHistory = false;
			startActiveRunsPolling();
		}
	}

	function cancelBenchmarkRun() {
		showCostModal = false;
		costEstimate = null;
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

	function openManualEvalModal(result: TaskResult) {
		manualEvalModalTask = result;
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
	}

	function startRerunPolling(runId: string, chartId: string, taskId: string) {
		stopRerunPolling();
		rerunPollingId = setInterval(async () => {
			if (benchmarkState.runId !== runId) {
				stopRerunPolling();
				rerunningTaskKey = null;
				return;
			}
			await loadRun(runId);
			const stillRerunning = (benchmarkState.tasksRerunning ?? []).some(
				(t) => t.chart_id === chartId && t.task_id === taskId
			);
			if (!stillRerunning) {
				stopRerunPolling();
				rerunningTaskKey = null;
			}
		}, 2000);
	}

	async function handleRerunTask(result: TaskResult) {
		if (!benchmarkState.runId) return;
		const runId = benchmarkState.runId;
		const key = `${result.chart_id}-${result.task_id}`;
		rerunningTaskKey = key;
		rerunApiKeyError = '';
		let startedPolling = false;
		try {
			const out = await rerunTask(runId, result.chart_id, result.task_id);
			if (out.success) {
				if (out.accepted) {
					startRerunPolling(runId, result.chart_id, result.task_id);
					startedPolling = true;
				} else if (out.alreadyRerunning) {
					await loadRun(runId);
				}
				return;
			}
			if (out.needsApiKey) {
				rerunApiKeyModal = result;
				rerunApiKeyValue = '';
			}
		} finally {
			if (!startedPolling) rerunningTaskKey = null;
		}
	}

	function closeRerunApiKeyModal() {
		rerunApiKeyModal = null;
		rerunApiKeyValue = '';
		rerunApiKeyError = '';
	}

	async function submitRerunWithApiKey() {
		if (!benchmarkState.runId || !rerunApiKeyModal) return;
		const runId = benchmarkState.runId;
		const chartId = rerunApiKeyModal.chart_id;
		const taskId = rerunApiKeyModal.task_id;
		const apiKey = rerunApiKeyValue || undefined;
		closeRerunApiKeyModal();
		rerunningTaskKey = `${chartId}-${taskId}`;
		let startedPolling = false;
		try {
			const out = await rerunTask(runId, chartId, taskId, apiKey);
			if (out.success && out.accepted) {
				startRerunPolling(runId, chartId, taskId);
				startedPolling = true;
			} else if (out.success && out.alreadyRerunning) {
				await loadRun(runId);
			}
		} finally {
			if (!startedPolling) rerunningTaskKey = null;
		}
	}

	async function handleManualEvalSubmit(
		result: TaskResult,
		responses: ManualEvaluationResponse[],
		notes?: string
	) {
		if (!benchmarkState.runId) return;

		const resultKey = `${result.chart_id}-${result.task_id}`;
		submittingManualEval = resultKey;

		try {
			const submitResult = await submitManualEvaluation(
				benchmarkState.runId,
				result.chart_id,
				result.task_id,
				responses,
				undefined,
				notes
			);

			if (submitResult.success) {
				// Close modal on success
				closeManualEvalModal();
			} else {
				console.error('Failed to submit manual evaluation:', submitResult.error);
				// Could show an error toast here
			}
		} finally {
			submittingManualEval = null;
		}
	}

	function syncRunUrl(runId: string | null) {
		const target = runId
			? `/benchmark?run=${encodeURIComponent(runId)}`
			: '/benchmark';
		goto(target, { replaceState: true, noScroll: true, keepFocus: true });
	}

	function handleReset() {
		resetBenchmark();
		syncRunUrl(null);
		if (activeRunsState.runs.length === 0) {
			stopActiveRunsPolling();
		}
	}

	async function rerunWithSameTasks() {
		const cfg = benchmarkState.benchmarkConfig;
		const results = benchmarkState.results;
		if (!cfg) return;

		const dsIds = (cfg.dataset_ids as string[]) ?? [];
		const inTypes = (cfg.input_types as string[]) ?? ['vegalite'];
		const outType = (cfg.output_type as string) ?? 'd3';
		const pLevel = (cfg.prompt_level as string) ?? 'detailed';
		const descLevels = (cfg.chart_description_levels as string[]) ?? [];

		handleReset();

		selectedDatasetIds = dsIds;
		inputTypes = inTypes;
		outputType = outType;
		promptLevel = pLevel;
		chartDescriptionSlider = descLevels.length;

		await refreshPreview();

		runMode = 'manual';
		const keys = new Set<string>();
		for (const r of results) {
			if (r.dataset_id) keys.add(`${r.dataset_id}::${r.chart_id}::${r.task_id}`);
		}
		manualSelectedKeys = keys;
	}

	const progressPercentage = $derived(Math.round(benchmarkState.progress * 100));
</script>

<div class="space-y-6">
	<!-- Header -->
	<div class="flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-[var(--text-primary)]">Benchmark Runner</h1>
			<p class="text-[var(--text-muted)]">Run and visualize annotation benchmark tasks</p>
		</div>

		<div class="flex items-center gap-3">
			<!-- History Button -->
			<button
				onclick={() => (showHistory = !showHistory)}
				class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
			>
				<History class="h-4 w-4" />
				History
				{#if activeRunsState.runs.length > 0}
					<span class="rounded-full bg-[var(--color-aurora-amber)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-amber)]">
						{activeRunsState.runs.length} running
					</span>
				{/if}
				{#if runsState.runs.length > 0}
					<span class="rounded-full bg-[var(--color-aurora-purple)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-purple)]">
						{runsState.runs.length}
					</span>
				{/if}
			</button>

			{#if benchmarkState.status === 'running' || benchmarkState.status === 'initializing'}
				<button
					onclick={async () => {
						if (benchmarkState.runId) {
							await stopActiveRun(benchmarkState.runId);
						}
					}}
					class="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-400 hover:bg-red-500/20"
				>
					<Square class="h-4 w-4" />
					Stop
				</button>
			{:else}
				{#if benchmarkState.results.length > 0}
					<button
						onclick={handleReset}
						class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
					>
						<RotateCcw class="h-4 w-4" />
						Reset
					</button>
				{/if}
				{#if benchmarkState.results.length > 0 && benchmarkState.runId}
					<button
						onclick={() => { vlmJudgeModalTask = null; showVlmJudgeModal = true; }}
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
				{#if benchmarkState.results.length > 0 && benchmarkState.benchmarkConfig}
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
			<div class="flex items-center justify-between mb-4">
				<h3 class="text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
					<History class="h-5 w-5 text-[var(--color-aurora-purple)]" />
					Benchmark History
				</h3>
				<button
					onclick={() => loadRunsList()}
					class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
				>
					Refresh
				</button>
			</div>

			<!-- Active (Running) Runs -->
			{#if activeRunsState.runs.length > 0}
				<div class="mb-4">
					<h4 class="text-sm font-medium text-[var(--color-aurora-amber)] mb-2 flex items-center gap-2">
						<Loader2 class="h-3.5 w-3.5 animate-spin" />
						Running ({activeRunsState.runs.length})
					</h4>
					<div class="space-y-2">
						{#each activeRunsState.runs as run}
							{@const isCurrentRun = benchmarkState.runId === run.run_id}
							{@const pct = Math.round(run.progress * 100)}
							<div
								class="rounded-lg p-4 transition-all
									{isCurrentRun ? 'bg-[var(--color-aurora-amber)]/10 border border-[var(--color-aurora-amber)]/30' : 'bg-[var(--bg-input)] hover:bg-[var(--bg-hover)]'}"
							>
								<div class="flex items-center justify-between mb-2">
									<div class="flex items-center gap-3 min-w-0 flex-1">
										<div class="flex h-10 w-10 items-center justify-center rounded-lg flex-shrink-0 bg-[var(--color-aurora-amber)]/20">
											<Loader2 class="h-5 w-5 animate-spin text-[var(--color-aurora-amber)]" />
										</div>
										<div class="min-w-0 flex-1">
											<div class="flex items-center gap-2 flex-wrap">
												<p class="font-medium text-[var(--text-primary)] truncate">
													{run.model_name}
													{#if Array.isArray(run.config?.dataset_ids)}
														<span class="font-normal text-[var(--text-muted)]">
															· {(run.config.dataset_ids as string[]).map((id) => datasetsState.datasets.find((d) => d.dataset_id === id)?.name ?? id).join(', ')}
														</span>
													{/if}
												</p>
												<span class="text-xs bg-[var(--color-aurora-amber)]/20 text-[var(--color-aurora-amber)] px-2 py-0.5 rounded-full capitalize">
													{run.status}
												</span>
											</div>
											<div class="flex items-center gap-3 text-xs text-[var(--text-muted)] mt-0.5">
												<span>{run.completed_count}/{run.total_tasks} tasks</span>
												{#if run.current_task}
													<span>•</span>
													<span>{run.current_task.chart_id}/{run.current_task.task_id}</span>
												{/if}
											</div>
											<div class="mt-1 flex flex-wrap gap-1 text-[10px]">
												{#if Array.isArray(run.config?.input_types)}
													{#each run.config.input_types as inputType}
														<span class="inline-flex items-center rounded-md px-1.5 py-0.5 font-medium bg-[var(--color-aurora-purple)]/15 text-[var(--color-aurora-purple)] ring-1 ring-inset ring-[var(--color-aurora-purple)]/25">
															in:{inputType}
														</span>
													{/each}
												{/if}
												{#if run.config?.output_type}
													<span class="inline-flex items-center rounded-md px-1.5 py-0.5 font-medium bg-[var(--color-aurora-green)]/15 text-[var(--color-aurora-green)] ring-1 ring-inset ring-[var(--color-aurora-green)]/25">
														out:{run.config.output_type}
													</span>
												{/if}
												{#if run.config?.prompt_level}
													<span class="inline-flex items-center rounded-md px-1.5 py-0.5 font-medium bg-[var(--color-aurora-amber)]/15 text-[var(--color-aurora-amber)] ring-1 ring-inset ring-[var(--color-aurora-amber)]/25">
														prompt:{run.config.prompt_level}
													</span>
												{/if}
												{#if Array.isArray(run.config?.chart_description_levels)}
													{#each run.config.chart_description_levels as level}
														<span class="inline-flex items-center rounded-md px-1.5 py-0.5 font-medium bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] ring-1 ring-inset ring-[var(--color-aurora-cyan)]/25">
															desc:{level}
														</span>
													{/each}
												{/if}
											</div>
										</div>
									</div>
									<div class="flex items-center gap-2 flex-shrink-0">
										<button
											onclick={async () => {
												benchmarkState.runId = run.run_id;
												benchmarkState.status = 'running';
												await loadActiveRunDetail(run.run_id);
												syncRunUrl(run.run_id);
												showHistory = false;
												startActiveRunsPolling();
											}}
											class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
										>
											<Eye class="h-3 w-3" />
											View
										</button>
										<button
											onclick={() => stopActiveRun(run.run_id)}
											class="inline-flex items-center gap-1 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/20"
										>
											<Square class="h-3 w-3" />
											Stop
										</button>
									</div>
								</div>
								<div class="relative h-1.5 overflow-hidden rounded-full bg-[var(--bg-hover)]">
									<div
										class="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-[var(--color-aurora-amber)] to-[var(--color-aurora-pink)] transition-all duration-300"
										style="width: {pct}%"
									></div>
								</div>
								<div class="text-right text-xs text-[var(--text-muted)] mt-1">{pct}%</div>
							</div>
						{/each}
					</div>
				</div>
			{/if}

			<!-- Completed Runs -->
			{#if runsState.loading}
				<div class="flex items-center justify-center py-8">
					<Loader2 class="h-6 w-6 animate-spin text-[var(--text-muted)]" />
				</div>
			{:else if runsState.runs.length === 0 && activeRunsState.runs.length === 0}
				<div class="text-center py-8 text-[var(--text-muted)]">
					<History class="h-12 w-12 mx-auto mb-3 opacity-50" />
					<p>No benchmark runs yet</p>
					<p class="text-sm mt-1">Run a benchmark to see it here</p>
				</div>
			{:else if runsState.runs.length > 0}
				{#if activeRunsState.runs.length > 0}
					<h4 class="text-sm font-medium text-[var(--text-muted)] mb-2">Completed</h4>
				{/if}
				<div class="space-y-2 max-h-96 overflow-y-auto">
					{#each runsState.runs as run}
						{@const isCurrentRun = benchmarkState.runId === run.run_id}
						<div
							class="flex items-center justify-between rounded-lg p-4 transition-all
								{isCurrentRun ? 'bg-[var(--color-aurora-cyan)]/10 border border-[var(--color-aurora-cyan)]/30' : 'bg-[var(--bg-input)] hover:bg-[var(--bg-hover)]'}"
						>
							<div class="flex items-center gap-4 min-w-0 flex-1">
								<div class="flex flex-row items-end gap-3 flex-shrink-0">
									<div class="flex flex-col items-center gap-0.5">
										<div
											class="flex h-8 w-8 items-center justify-center rounded-md text-xs font-semibold"
											style="background: var(--color-aurora-cyan)20; color: var(--color-aurora-cyan)"
										>
											{run.score_percentage.toFixed(0)}%
										</div>
										<span class="text-[10px] text-[var(--text-muted)]">Run</span>
									</div>
									{#if run.vlm_judges && run.vlm_judges.length > 0}
										{#each run.vlm_judges as judge}
											<div class="flex flex-col items-center gap-0.5">
												<div
													class="flex h-8 w-8 items-center justify-center rounded-md text-xs font-semibold"
													style="background: var(--color-aurora-purple)20; color: var(--color-aurora-purple)"
												>
													{Math.round(((judge.average_score ?? 0) * 100))}%
												</div>
												<span class="text-[10px] text-[var(--text-muted)] truncate max-w-20" title={judge.model_name ?? 'Unknown'}>{judge.model_name ?? 'Unknown'}</span>
											</div>
										{/each}
									{/if}
								</div>
								<div class="min-w-0 flex-1">
									<div class="flex items-center gap-2 flex-wrap">
										<p class="font-medium text-[var(--text-primary)] truncate">
											{run.model_name}
											{#if run.dataset_ids?.length}
												<span class="font-normal text-[var(--text-muted)]">
													· {run.dataset_ids.map((id: string) => datasetsState.datasets.find((d) => d.dataset_id === id)?.name ?? id).join(', ')}
												</span>
											{/if}
										</p>
										{#if isCurrentRun}
											<span class="text-xs bg-[var(--color-aurora-cyan)]/20 text-[var(--color-aurora-cyan)] px-2 py-0.5 rounded-full">
												Current
											</span>
										{/if}
									</div>
									<div class="flex items-center gap-3 text-xs text-[var(--text-muted)] mt-0.5">
										<span>{formatTimestamp(run.timestamp)}</span>
										<span>•</span>
										<span>{run.total_tasks} tasks</span>
										<span>•</span>
										<span>{formatSeconds(run.duration_seconds)}</span>
									</div>
									<RunConfigTags {run} />
								</div>
							</div>
							<div class="flex items-center gap-2 flex-shrink-0">
								<button
									onclick={() => handleLoadRun(run.run_id)}
									disabled={loadingRunId === run.run_id}
									class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
								>
									{#if loadingRunId === run.run_id}
										<Loader2 class="h-3 w-3 animate-spin" />
									{:else}
										<Download class="h-3 w-3" />
									{/if}
									Load
								</button>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}

	<!-- Configuration Panel (always visible when idle) -->
	{#if benchmarkState.status === 'idle'}
		<div class="glass rounded-xl p-6 space-y-6">
			<!-- LLM Config Summary -->
			<div class="flex items-center justify-between rounded-lg bg-[var(--bg-input)] p-4">
				<div class="flex items-center gap-3">
					<div class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/20">
						<Zap class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
					</div>
					<div>
						<p class="font-medium text-[var(--text-primary)]">{llmConfigState.model_name}</p>
						<p class="text-sm text-[var(--text-muted)]">
							{llmConfigState.provider} • {llmConfigState.supports_vision ? 'Vision enabled' : 'Text only'}
						</p>
					</div>
				</div>
				<a href="/settings" class="text-sm text-[var(--color-aurora-cyan)] hover:underline">
					Edit settings →
				</a>
			</div>

			<!-- Dataset Selection -->
			<div>
				<div class="mb-3 flex items-center justify-between">
					<h3 class="text-sm font-medium text-[var(--text-muted)]">Select Datasets</h3>
					<div class="flex gap-2">
						<button onclick={selectAllDatasets} class="text-xs text-[var(--color-aurora-cyan)] hover:underline">
							Select All
						</button>
						<span class="text-[var(--text-primary)]/20">·</span>
						<button onclick={clearDatasets} class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
							Clear
						</button>
					</div>
				</div>
				{#if datasetsState.loading}
					<div class="flex items-center justify-center py-4">
						<Loader2 class="h-5 w-5 animate-spin text-[var(--text-muted)]" />
					</div>
				{:else}
					<div class="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
						{#each datasetsState.datasets as ds}
							{@const isSelected = selectedDatasetIds.includes(ds.dataset_id)}
							<button
								onclick={() => toggleDataset(ds.dataset_id)}
								class="flex items-center gap-3 rounded-lg border p-3 text-left transition-all {isSelected ? 'border-cyan-500/50 bg-cyan-500/10' : 'border-[var(--border-strong)] bg-[var(--bg-input)] hover:bg-[var(--bg-hover)]'}"
							>
								<div class="flex h-8 w-8 items-center justify-center rounded-lg {isSelected ? 'bg-cyan-500/20' : 'bg-[var(--bg-hover)]'}">
									<ChartColumn class="h-4 w-4 {isSelected ? 'text-cyan-400' : 'text-[var(--text-muted)]'}" />
								</div>
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm font-medium text-[var(--text-primary)]">{ds.name}</p>
									<p class="truncate text-xs text-[var(--text-muted)]">{ds.chart_count} charts · {ds.task_count} tasks</p>
								</div>
								{#if isSelected}
									<Check class="h-4 w-4 text-cyan-400" />
								{/if}
							</button>
						{/each}
					</div>
				{/if}
				<p class="mt-2 text-xs text-[var(--text-muted)]">
					{selectedDatasetIds.length === 0 ? 'Select at least one dataset' : `${selectedDatasetIds.length} dataset(s) selected`}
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
							onclick={() => outputType = type}
							class="rounded-lg border px-4 py-2 text-sm transition-all
								{outputType === type
								? 'border-[var(--color-aurora-green)]/50 bg-[var(--color-aurora-green)]/10 text-[var(--color-aurora-green)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}"
						>
							{type}
						</button>
					{/each}
				</div>
				<p class="mt-2 text-xs text-[var(--text-muted)]">
					{#if outputType === 'raster'}
						Model will generate an annotated image directly
					{:else}
						Model will return {outputType} code, which is rendered to an image
					{/if}
				</p>
			</div>

			<!-- Prompt Level -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-[var(--text-muted)]">Prompt Level</h3>
				<div class="flex flex-wrap gap-2">
					{#each ['simple', 'detailed'] as level}
						<button
							onclick={() => promptLevel = level}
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

			<!-- Chart Description Level (cumulative slider) -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-[var(--text-muted)]">Chart Description Level</h3>
				<div class="relative mt-1 mb-2 px-1">
					<input
						type="range"
						min="0"
						max={DESCRIPTION_LEVELS.length}
						step="1"
						bind:value={chartDescriptionSlider}
						class="description-slider w-full"
					/>
					<div class="mt-2 flex text-[10px] text-[var(--text-muted)]">
						<span class="flex-1 text-center whitespace-nowrap">None</span>
						{#each DESCRIPTION_LEVELS as dl}
							<span class="flex-1 text-center whitespace-nowrap">{dl.name}</span>
						{/each}
					</div>
				</div>
				<div class="mt-5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-3">
					{#if chartDescriptionSlider === 0}
						<p class="text-sm text-[var(--text-muted)]">No chart description will be included in the prompt.</p>
					{:else}
						<div class="space-y-1.5">
							{#each DESCRIPTION_LEVELS.slice(0, chartDescriptionSlider) as dl, i}
								<div class="flex items-start gap-2">
									<span class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold
										{i === chartDescriptionSlider - 1
											? 'bg-[var(--color-aurora-green)] text-[var(--bg-primary)]'
											: 'bg-[var(--color-aurora-green)]/20 text-[var(--color-aurora-green)]'}"
									>{i + 1}</span>
									<div>
										<span class="text-xs font-medium text-[var(--text-primary)]">{dl.name}</span>
										<span class="ml-1.5 text-xs text-[var(--text-muted)]">{dl.description}</span>
									</div>
								</div>
							{/each}
						</div>
						<p class="mt-2 text-[10px] text-[var(--text-muted)]">
							All {chartDescriptionSlider} level{chartDescriptionSlider > 1 ? 's' : ''} will be concatenated into the prompt.
						</p>
					{/if}
				</div>
			</div>

			<!-- Task Selection Mode -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-[var(--text-muted)]">Task Selection</h3>
				<div class="flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5">
					{#each [
						{ value: 'all', label: 'All Tasks', icon: Layers },
						{ value: 'stratified', label: 'Stratified Sampling', icon: Shuffle },
						{ value: 'manual', label: 'Manual Selection', icon: ListChecks }
					] as mode}
						<button
							onclick={() => { runMode = mode.value as typeof runMode; if (mode.value === 'stratified') applySampling(); }}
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
						<label for="sample-size-input" class="text-sm text-[var(--text-muted)]">Total tasks:</label>
						<input
							id="sample-size-input"
							type="number"
							min="1"
							max={previewTasks.length || 1000}
							bind:value={sampleSize}
							onchange={() => applySampling()}
							class="w-24 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--color-aurora-cyan)]/50"
						/>
						<span class="text-xs text-[var(--text-muted)]">
							Stratified across {datasetsWithTasksCount} dataset(s) with tasks
							{#if datasetsWithTasksCount > 0}
								(~{Math.floor(sampleSize / datasetsWithTasksCount)} per dataset)
							{/if}
						</span>
					</div>
					{#if samplingWarnings.length > 0}
						<div class="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
							<p class="text-xs font-medium text-amber-400">
								⚠ Sample size exceeds available tasks for some datasets:
							</p>
							<ul class="mt-1 list-inside list-disc text-xs text-amber-300/80">
								{#each samplingWarnings as warning}
									<li>{warning}</li>
								{/each}
							</ul>
						</div>
					{/if}
				{/if}

				{#if runMode === 'manual' && previewTasks.length > 0}
					{@const allGrouped = getPreviewTasksGrouped()}
					<div class="mt-3">
						<div class="mb-2 flex items-center justify-between">
							<span class="text-xs text-[var(--text-muted)]">
								{manualSelectedKeys.size} of {previewTasks.length} task(s) selected
							</span>
							<div class="flex gap-2">
								<button
									onclick={selectAllManual}
									class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-cyan)] hover:bg-[var(--color-aurora-cyan)]/10 transition-colors"
								>Select All</button>
								<button
									onclick={invertManualSelection}
									class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-purple)] hover:bg-[var(--color-aurora-purple)]/10 transition-colors"
								>Invert</button>
								<button
									onclick={deselectAllManual}
									class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-colors"
								>Deselect All</button>
							</div>
						</div>
						<div class="space-y-2 max-h-96 overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-primary)] p-2">
							{#each Object.entries(allGrouped) as [dsId, tasks]}
								{@const dsName = datasetsState.datasets.find((d) => d.dataset_id === dsId)?.name ?? dsId}
								{@const dsKeys = tasks.map(taskKey)}
								{@const allInDsSelected = dsKeys.every((k) => manualSelectedKeys.has(k))}
								{@const someInDsSelected = dsKeys.some((k) => manualSelectedKeys.has(k))}
								<div class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] overflow-hidden">
									<button
										onclick={() => toggleManualDataset(dsId, tasks)}
										class="flex w-full items-center gap-2 px-3 py-2 bg-[var(--bg-hover)] text-left hover:bg-[var(--bg-hover)]/80 transition-colors"
									>
										<span
											class="flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors
												{allInDsSelected
												? 'border-[var(--color-aurora-cyan)] bg-[var(--color-aurora-cyan)]'
												: someInDsSelected
												? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/30'
												: 'border-[var(--border-strong)] bg-[var(--bg-input)]'}"
										>
											{#if allInDsSelected}
												<Check class="h-3 w-3 text-[var(--bg-primary)]" />
											{:else if someInDsSelected}
												<span class="block h-1.5 w-1.5 rounded-sm bg-[var(--color-aurora-cyan)]"></span>
											{/if}
										</span>
										<span class="flex-1 text-xs font-medium text-[var(--text-primary)]">{dsName}</span>
										<span class="text-[10px] text-[var(--text-muted)]">
											{dsKeys.filter((k) => manualSelectedKeys.has(k)).length}/{tasks.length}
										</span>
									</button>
									<div class="p-2 grid gap-1 md:grid-cols-2 lg:grid-cols-3">
										{#each tasks as task}
											{@const key = taskKey(task)}
											{@const selected = manualSelectedKeys.has(key)}
											<button
												onclick={() => toggleManualTask(task)}
												class="flex items-center gap-2 rounded px-2 py-1 text-xs text-left transition-colors
													{selected
													? 'bg-[var(--color-aurora-cyan)]/10'
													: 'hover:bg-[var(--bg-hover)]'}"
											>
												<span
													class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors
														{selected
														? 'border-[var(--color-aurora-cyan)] bg-[var(--color-aurora-cyan)]'
														: 'border-[var(--border-strong)] bg-[var(--bg-input)]'}"
												>
													{#if selected}
														<Check class="h-2.5 w-2.5 text-[var(--bg-primary)]" />
													{/if}
												</span>
												{#if task.task_type === 'annotation'}
													<Sparkles class="h-3 w-3 flex-shrink-0 text-[var(--color-aurora-purple)]" />
												{:else}
													<FileQuestionMark class="h-3 w-3 flex-shrink-0 text-[var(--color-aurora-cyan)]" />
												{/if}
												<span class="truncate text-[var(--text-primary)]">{task.chart_id}/{task.task_id}</span>
												{#each task.tags as tag}
													<span
														class="flex-shrink-0 rounded-full px-1 py-0.5 text-[9px]"
														style="background: {getTagColor(tag)}18; color: {getTagColor(tag)}"
													>
														{getTagLabel(tag)}
													</span>
												{/each}
											</button>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					</div>
				{:else if runMode === 'manual' && previewTasks.length === 0 && selectedDatasetIds.length > 0 && !previewLoading}
					<p class="mt-3 text-sm text-[var(--text-muted)]">No tasks found for the selected datasets and configuration.</p>
				{/if}
			</div>

			<!-- Tasks to Run Preview -->
			{#if selectedDatasetIds.length > 0}
				<div>
					<div class="mb-3 flex items-center justify-between">
						<h3 class="text-sm font-medium text-[var(--text-muted)]">
							Tasks to Run
							{#if previewLoading}
								<Loader2 class="ml-2 inline h-3.5 w-3.5 animate-spin" />
							{/if}
						</h3>
						<span class="text-xs text-[var(--text-muted)]">
							{tasksToRun.length} task(s) from {selectedDatasetIds.length} dataset(s)
							{#if runMode === 'stratified' && previewTasks.length > tasksToRun.length}
								(sampled from {previewTasks.length})
							{:else if runMode === 'manual'}
								(manually selected)
							{/if}
						</span>
					</div>

					{#if tasksToRun.length > 0}
						{@const grouped = getTasksToRunGrouped()}
						<div class="space-y-3 max-h-80 overflow-y-auto">
							{#each Object.entries(grouped) as [dsId, tasks]}
								{@const dsName = datasetsState.datasets.find((d) => d.dataset_id === dsId)?.name ?? dsId}
								<div class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] overflow-hidden">
									<div class="flex items-center justify-between px-3 py-2 bg-[var(--bg-hover)]">
										<span class="text-xs font-medium text-[var(--text-primary)]">{dsName}</span>
										<span class="text-xs text-[var(--text-muted)]">{tasks.length} tasks</span>
									</div>
									<div class="p-2 grid gap-1 md:grid-cols-2 lg:grid-cols-3">
										{#each tasks as task}
											<div class="flex items-center gap-2 rounded px-2 py-1 text-xs">
												{#if task.task_type === 'annotation'}
													<Sparkles class="h-3 w-3 flex-shrink-0 text-[var(--color-aurora-purple)]" />
												{:else}
													<FileQuestionMark class="h-3 w-3 flex-shrink-0 text-[var(--color-aurora-cyan)]" />
												{/if}
												<span class="truncate text-[var(--text-primary)]">{task.chart_id}/{task.task_id}</span>
												{#each task.tags as tag}
													<span
														class="flex-shrink-0 rounded-full px-1 py-0.5 text-[9px]"
														style="background: {getTagColor(tag)}18; color: {getTagColor(tag)}"
													>
														{getTagLabel(tag)}
													</span>
												{/each}
											</div>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					{:else if !previewLoading}
						<p class="text-sm text-[var(--text-muted)]">No tasks found for the selected datasets.</p>
					{/if}
				</div>
			{/if}

			<!-- Run Button -->
			<div class="flex justify-end pt-2">
				<button
					onclick={openCostEstimation}
					disabled={selectedDatasetIds.length === 0 || tasksToRun.length === 0}
					class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-6 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-105 disabled:opacity-50 disabled:hover:scale-100"
				>
					<Play class="h-4 w-4" />
					Run Benchmark ({tasksToRun.length} tasks)
				</button>
			</div>
		</div>
	{/if}

	<!-- Read-only Run Configuration (shown for running or loaded runs) -->
	{#if benchmarkState.status !== 'idle' && benchmarkState.benchmarkConfig}
		{@const cfg = benchmarkState.benchmarkConfig}
		<div class="glass rounded-xl p-5">
			<div class="mb-3 flex items-center gap-2">
				<Zap class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
				<h3 class="text-sm font-medium text-[var(--text-primary)]">Run Configuration</h3>
				{#if benchmarkState.modelInfo}
					<span class="ml-auto text-xs text-[var(--text-muted)]">
						{benchmarkState.modelInfo.model_name ?? ''} · {benchmarkState.modelInfo.provider ?? ''}
					</span>
				{/if}
			</div>
			<div class="flex flex-wrap gap-1.5">
				{#if Array.isArray(cfg.dataset_ids)}
					{#each cfg.dataset_ids as dsId}
						{@const ds = datasetsState.datasets.find(d => d.dataset_id === dsId)}
						<span class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] ring-1 ring-inset ring-[var(--color-aurora-cyan)]/25">
							{ds?.name ?? dsId}
						</span>
					{/each}
				{/if}
				{#if Array.isArray(cfg.input_types)}
					{#each cfg.input_types as it}
						<span class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium bg-[var(--color-aurora-purple)]/15 text-[var(--color-aurora-purple)] ring-1 ring-inset ring-[var(--color-aurora-purple)]/25">
							in:{it}
						</span>
					{/each}
				{/if}
				{#if cfg.output_type}
					<span class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium bg-[var(--color-aurora-green)]/15 text-[var(--color-aurora-green)] ring-1 ring-inset ring-[var(--color-aurora-green)]/25">
						out:{cfg.output_type}
					</span>
				{/if}
				{#if cfg.prompt_level}
					<span class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium bg-[var(--color-aurora-amber)]/15 text-[var(--color-aurora-amber)] ring-1 ring-inset ring-[var(--color-aurora-amber)]/25">
						prompt:{cfg.prompt_level}
					</span>
				{/if}
				{#if Array.isArray(cfg.chart_description_levels) && cfg.chart_description_levels.length > 0}
					{#each cfg.chart_description_levels as level}
						<span class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium bg-[var(--color-aurora-pink)]/15 text-[var(--color-aurora-pink)] ring-1 ring-inset ring-[var(--color-aurora-pink)]/25">
							desc:{level}
						</span>
					{/each}
				{/if}
			</div>
		</div>
	{/if}

	<!-- Progress Section -->
	{#if benchmarkState.status !== 'idle'}
		<div class="glass rounded-xl p-6">
			<!-- Status Header -->
			<div class="mb-4 flex items-center justify-between">
				<div class="flex items-center gap-3">
					{#if benchmarkState.status === 'initializing'}
						<Loader2 class="h-5 w-5 animate-spin text-[var(--color-aurora-amber)]" />
						<span class="font-medium text-[var(--text-primary)]">Initializing...</span>
					{:else if benchmarkState.status === 'running'}
						<Loader2 class="h-5 w-5 animate-spin text-[var(--color-aurora-cyan)]" />
						<span class="font-medium text-[var(--text-primary)]">
							Running: {benchmarkState.currentTask?.chart_id} / {benchmarkState.currentTask?.task_id}
						</span>
					{:else if benchmarkState.status === 'complete'}
						<Check class="h-5 w-5 text-[var(--color-aurora-green)]" />
						<span class="font-medium text-[var(--text-primary)]">Benchmark Complete</span>
						{#if benchmarkState.runId}
							<span class="text-xs text-[var(--text-muted)] ml-2">
								Run: {benchmarkState.runId}
							</span>
						{/if}
					{:else if benchmarkState.status === 'error'}
						<CircleAlert class="h-5 w-5 text-[var(--color-aurora-pink)]" />
						<span class="font-medium text-[var(--text-primary)]">Error</span>
					{/if}
				</div>
				<div class="flex items-center gap-4">
					{#if benchmarkState.durationSeconds}
						<span class="text-sm text-[var(--text-muted)] flex items-center gap-1">
							<Clock class="h-4 w-4" />
							{formatSeconds(benchmarkState.durationSeconds)}
						</span>
					{/if}
					<span class="text-sm text-[var(--text-muted)]">{progressPercentage}%</span>
				</div>
			</div>

			<!-- Progress Bar -->
			<div class="relative h-2 overflow-hidden rounded-full bg-[var(--bg-hover)]">
				<div
					class="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] transition-all duration-300"
					style="width: {progressPercentage}%"
				></div>
				{#if benchmarkState.status === 'running'}
					<div class="absolute inset-0 animate-pulse bg-[var(--bg-hover)]"></div>
				{/if}
			</div>

			<!-- Error Message -->
			{#if benchmarkState.error}
				<div class="mt-4 rounded-lg bg-red-500/10 p-4 text-sm text-red-400">
					{benchmarkState.error}
				</div>
			{/if}
		</div>
	{/if}

	<!-- VLM Judge Progress -->
	{#if vlmJudgeState.status === 'running' || vlmJudgeState.status === 'error'}
		<div class="glass rounded-xl p-6">
			<div class="mb-4 flex items-center justify-between">
				<div class="flex items-center gap-3">
					{#if vlmJudgeState.status === 'running'}
						<Loader2 class="h-5 w-5 animate-spin text-[var(--color-aurora-amber)]" />
						<span class="font-medium text-[var(--text-primary)]">
							VLM Judge: {vlmJudgeState.currentTask?.chart_id} / {vlmJudgeState.currentTask?.task_id}
						</span>
					{:else if vlmJudgeState.status === 'error'}
						<CircleAlert class="h-5 w-5 text-[var(--color-aurora-pink)]" />
						<span class="font-medium text-[var(--text-primary)]">VLM Judge Error</span>
					{/if}
				</div>
				<span class="text-sm text-[var(--text-muted)]">{vlmJudgeProgressPct}%</span>
			</div>
			<div class="relative h-2 overflow-hidden rounded-full bg-[var(--bg-hover)]">
				<div
					class="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-[var(--color-aurora-amber)] to-[var(--color-aurora-pink)] transition-all duration-300"
					style="width: {vlmJudgeProgressPct}%"
				></div>
				{#if vlmJudgeState.status === 'running'}
					<div class="absolute inset-0 animate-pulse bg-[var(--bg-hover)]"></div>
				{/if}
			</div>
			{#if vlmJudgeState.error}
				<div class="mt-4 rounded-lg bg-red-500/10 p-4 text-sm text-red-400">
					{vlmJudgeState.error}
				</div>
			{/if}
		</div>
	{/if}

	<!-- Summary Cards -->
	{#if benchmarkState.summary}
		<div class="grid gap-4 md:grid-cols-5">
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-[var(--border-strong)] bg-gray-900 px-3 py-2 text-xs text-[var(--text-primary)]/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getAccuracyTooltip(benchmarkState.summary)}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-[var(--text-muted)]">Accuracy</p>
					<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-green)]">
						{(benchmarkState.summary.accuracy * 100).toFixed(1)}%
					</p>
					<p class="text-xs text-[var(--text-muted)]">
						{benchmarkState.summary.correct}/{benchmarkState.summary.tasks_with_scores ?? benchmarkState.summary.completed} correct
					</p>
				</div>
			</div>
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-[var(--border-strong)] bg-gray-900 px-3 py-2 text-xs text-[var(--text-primary)]/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getScoreTooltip(benchmarkState.summary)}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-[var(--text-muted)]">Score</p>
					<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-cyan)]">
						{benchmarkState.summary.score_percentage.toFixed(1)}%
					</p>
					<p class="text-xs text-[var(--text-muted)]">
						{benchmarkState.summary.total_score.toFixed(1)}/{benchmarkState.summary.max_score}
					</p>
				</div>
			</div>
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-[var(--border-strong)] bg-gray-900 px-3 py-2 text-xs text-[var(--text-primary)]/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getQaTasksTooltip()}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-[var(--text-muted)]">Q&A Tasks</p>
					<p class="mt-1 text-2xl font-bold text-[var(--text-primary)]">
						{benchmarkState.summary.qa_tasks}
					</p>
				</div>
			</div>
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-[var(--border-strong)] bg-gray-900 px-3 py-2 text-xs text-[var(--text-primary)]/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getAnnotationTasksTooltip()}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-[var(--text-muted)]">Annotation Tasks</p>
					<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-purple)]">
						{benchmarkState.summary.annotation_tasks}
					</p>
				</div>
			</div>
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-[var(--border-strong)] bg-gray-900 px-3 py-2 text-xs text-[var(--text-primary)]/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getPendingManualTooltip(benchmarkState.summary)}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-[var(--text-muted)]">Pending Manual</p>
					<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-amber)]">
						{benchmarkState.summary.tasks_pending_manual ?? 0}
					</p>
					<p class="text-xs text-[var(--text-muted)]">
						awaiting evaluation
					</p>
				</div>
			</div>
		</div>
	{/if}

	<!-- Results List -->
	{#if benchmarkState.results.length > 0 && benchmarkState.runId}
		<div class="glass rounded-xl">
			<div class="border-b border-[var(--border-strong)] p-4">
				<h2 class="font-semibold text-[var(--text-primary)]">Results ({benchmarkState.results.length})</h2>
			</div>
			<div class="divide-y divide-white/5">
				{#each benchmarkState.results as result (`${result.chart_id}-${result.task_id}`)}
					<TaskResultRow
						result={result}
						runId={benchmarkState.runId}
						chartApiBase={result.dataset_id ? datasetApiBase(result.dataset_id) : ''}
						showChartId={true}
						onOpenManualEval={openManualEvalModal}
						onOpenFullPrompt={openFullPromptModal}
						onRerunTask={handleRerunTask}
						isRerunning={
							rerunningTaskKey === `${result.chart_id}-${result.task_id}` ||
							(benchmarkState.tasksRerunning ?? []).some(
								(t) => t.chart_id === result.chart_id && t.task_id === result.task_id
							)
						}
						selectedVlmModel={vlmJudgeSelectionsState[`${result.chart_id}:${result.task_id}`]}
						onSelectVlmModel={(modelName) => setVlmJudgeSelection(result.chart_id, result.task_id, modelName)}
						onRunVlmJudge={handleRunVlmJudgeForTask}
						vlmJudgeRunning={vlmJudgeTaskRunningState[`${result.chart_id}:${result.task_id}`] ?? false}
					/>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Empty State -->
	{#if benchmarkState.status === 'idle' && benchmarkState.results.length === 0}
		<div class="glass rounded-xl p-12 text-center">
			<div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--color-aurora-cyan)]/20 to-[var(--color-aurora-purple)]/20">
				<Play class="h-8 w-8 text-[var(--color-aurora-cyan)]" />
			</div>
			<h3 class="mb-2 text-lg font-semibold text-[var(--text-primary)]">Ready to Run</h3>
			<p class="mb-6 text-[var(--text-muted)]">
				Configure your settings and click "Run Benchmark" to start evaluating LLM capabilities.
			</p>
			{#if runsState.runs.length > 0}
				<p class="text-sm text-[var(--text-muted)] mb-4">
					Or load a previous run from the <button onclick={() => showHistory = true} class="text-[var(--color-aurora-cyan)] hover:underline">History</button>.
				</p>
			{/if}
			{#if !llmConfigState.api_key && providersState.providers.find((p) => p.id === llmConfigState.provider)?.api_key_env}
				{@const envVar = providersState.providers.find((p) => p.id === llmConfigState.provider)?.api_key_env}
				<div class="inline-flex items-center gap-2 rounded-lg bg-[var(--color-aurora-cyan)]/10 px-4 py-2 text-sm text-[var(--color-aurora-cyan)]">
					<CircleAlert class="h-4 w-4" />
					Using {envVar} from environment, or <a href="/settings" class="underline">set one in Settings</a>
				</div>
			{/if}
		</div>
	{/if}
</div>

<!-- Manual Evaluation Modal -->
{#if manualEvalModalTask}
	{@const modalTask = manualEvalModalTask}
	{@const modalKey = `${modalTask.chart_id}-${modalTask.task_id}`}
	<ManualEvaluator
		questions={modalTask.manual_evaluation_questions || []}
		existingResponses={modalTask.manual_evaluation?.manual_evaluation_result?.responses || null}
		existingNotes={modalTask.manual_evaluation?.manual_evaluation_result?.notes || ''}
		onSubmit={(responses, notes) => handleManualEvalSubmit(modalTask, responses, notes)}
		onCancel={closeManualEvalModal}
		disabled={submittingManualEval === modalKey}
		taskInfo={{
			chartId: modalTask.chart_id,
			taskId: modalTask.task_id,
			taskType: modalTask.task_type
		}}
		taskResult={modalTask}
		runId={benchmarkState.runId}
	/>
{/if}

{#if fullPromptModalTask}
	<FullPromptModal task={fullPromptModalTask} onClose={closeFullPromptModal} />
{/if}

<!-- Rerun API key modal -->
{#if rerunApiKeyModal}
	{@const modalTask = rerunApiKeyModal}
	{@const modelName = benchmarkState.modelInfo?.model_name ?? 'unknown'}
	{@const provider = (benchmarkState.modelInfo?.config as Record<string, unknown> | undefined)?.type ?? benchmarkState.modelInfo?.model_type ?? 'unknown'}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="rerun-api-key-title">
		<div class="w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-gray-900 p-6 shadow-xl">
			<h2 id="rerun-api-key-title" class="text-lg font-semibold text-[var(--text-primary)] mb-2">API key required</h2>
			<p class="text-sm text-[var(--text-muted)] mb-2">
				Rerun for {modalTask.chart_id} / {modalTask.task_id} needs an API key for the model used in this run.
			</p>
			<p class="text-sm text-[var(--text-primary)]/70 mb-4">
				<strong>Model:</strong> {modelName} · <strong>Provider:</strong> {provider}
			</p>
			<p class="text-sm text-[var(--text-muted)] mb-4">
				Enter the API key below or cancel.
			</p>
			<input
				type="password"
				autocomplete="off"
				placeholder="API key"
				bind:value={rerunApiKeyValue}
				class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-white/30 focus:border-[var(--color-aurora-cyan)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-cyan)]/50 mb-3"
			/>
			{#if rerunApiKeyError}
				<p class="text-sm text-red-400 mb-3">{rerunApiKeyError}</p>
			{/if}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					onclick={closeRerunApiKeyModal}
					class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-primary)]/70 hover:bg-[var(--bg-hover)]"
				>
					Cancel
				</button>
				<button
					type="button"
					onclick={submitRerunWithApiKey}
					class="rounded-lg bg-[var(--color-aurora-cyan)]/20 px-4 py-2 text-sm font-medium text-[var(--color-aurora-cyan)] hover:bg-[var(--color-aurora-cyan)]/30"
				>
					Rerun
				</button>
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
				>
					Cancel
				</button>
			</div>
		</div>
	{:else if costEstimate}
		<CostConfirmationModal
			estimate={costEstimate}
			llmConfig={llmConfigState}
			onConfirm={confirmBenchmarkRun}
			onCancel={cancelBenchmarkRun}
		/>
	{:else}
		<!-- Estimation failed - still allow running -->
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
					>
						Cancel
					</button>
					<button
						onclick={confirmBenchmarkRun}
						class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-5 py-2 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-105"
					>
						<Play class="h-4 w-4" />
						Run Anyway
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
		onCancel={() => { showVlmJudgeModal = false; vlmJudgeModalTask = null; }}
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
		transition: box-shadow 0.15s ease;
	}
	.description-slider::-moz-range-thumb:hover {
		box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-aurora-green) 30%, transparent);
	}
	.description-slider::-moz-range-track {
		height: 6px;
		border-radius: 3px;
		background: var(--border-strong);
	}
</style>
