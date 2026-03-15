<script lang="ts">
	import { onMount, onDestroy, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		Play,
		Square,
		RotateCcw,
		Settings,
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
		Download
	} from 'lucide-svelte';
	import {
		benchmarkState,
		llmConfigState,
		chartsState,
		datasetsState,
		runsState,
		activeRunsState,
		vlmJudgeState,
		loadCharts,
		loadTasksForCharts,
		startBenchmark as storeStartBenchmark,
		resetBenchmark,
		loadRunsList,
		loadRun,
		rerunTask,
		submitManualEvaluation,
		selectDataset,
		estimateBenchmarkCost,
		loadActiveRuns,
		loadActiveRunDetail,
		stopActiveRun,
		startActiveRunsPolling,
		stopActiveRunsPolling,
		runVlmJudge,
		loadVlmJudgeResults,
		loadVlmJudgeResultFile,
		resetVlmJudge,
		loadScoringRubrics,
		loadProviders,
		providersState,
		type TaskResult,
		type TaskInfo,
		type RunSummary,
		type ActiveRunInfo,
		type BenchmarkSummary,
		type ManualEvaluationResponse,
		type CostEstimate,
		type LLMConfig,
		type VLMJudgeTaskResult
	} from '$lib/stores.svelte';
	import { API_BASE, datasetApiBase, getTagColor, getTagLabel, getTagCategory, lightbox } from '$lib/utils';
	import ManualEvaluator from '$lib/components/ManualEvaluator.svelte';
	import TaskResultRow from '$lib/components/TaskResultRow.svelte';
	import CostConfirmationModal from '$lib/components/CostConfirmationModal.svelte';
	import VLMJudgeModal from '$lib/components/VLMJudgeModal.svelte';
	import FullPromptModal from '$lib/components/FullPromptModal.svelte';
	import RunConfigTags from '$lib/components/RunConfigTags.svelte';

	let chartApiBase = $derived(datasetsState.selectedDatasetId ? datasetApiBase(datasetsState.selectedDatasetId) : '');

	let selectedCharts = $state<string[]>([]);
	let selectedTasks = $state<Record<string, string[]>>({});
	let expandedChartTasks = $state<Record<string, boolean>>({});
	let inputTypes = $state<string[]>(['vegalite']);
	let outputType = $state<string>('d3');
	let promptLevel = $state<string>('detailed');
	let chartDescriptionLevels = $state<string[]>([]);

	const chartDescriptionLevelOptions = $derived.by(() => {
		const levels = new Set<string>();
		for (const chart of chartsState.charts) {
			for (const d of chart.chart_descriptions ?? []) {
				if (d?.level) levels.add(d.level);
			}
		}
		return [...levels].sort();
	});

	$effect(() => {
		const validValues = new Set(chartDescriptionLevelOptions);
		chartDescriptionLevels = untrack(() => chartDescriptionLevels).filter((l) => validValues.has(l));
	});

	function toggleChartDescriptionLevel(level: string) {
		if (chartDescriptionLevels.includes(level)) {
			chartDescriptionLevels = chartDescriptionLevels.filter((l) => l !== level);
		} else {
			chartDescriptionLevels = [...chartDescriptionLevels, level];
		}
	}
	let showConfig = $state(false);
	let showHistory = $state(false);
	let loadingRunId = $state<string | null>(null);
	let manualEvalModalTask = $state<TaskResult | null>(null);
	let fullPromptModalTask = $state<TaskResult | null>(null);
	let submittingManualEval = $state<string | null>(null);
	let showCostModal = $state(false);
	let costEstimate = $state<CostEstimate | null>(null);
	let estimatingCost = $state(false);
	let showVlmJudgeModal = $state(false);
	let rerunningTaskKey = $state<string | null>(null);
	let rerunPollingId = $state<ReturnType<typeof setInterval> | null>(null);
	let rerunApiKeyModal = $state<TaskResult | null>(null);
	let rerunApiKeyValue = $state('');
	let rerunApiKeyError = $state('');

	const hasAnnotationTasks = $derived(
		benchmarkState.results.some((r) => r.task_type === 'annotation')
	);

	const vlmJudgeProgressPct = $derived(Math.round(vlmJudgeState.progress * 100));

	function vlmJudgeResultForTask(taskId: string, chartId: string): VLMJudgeTaskResult | undefined {
		return vlmJudgeState.results?.tasks.find(
			(t) => t.task_id === taskId && t.chart_id === chartId
		);
	}

	async function handleVlmJudgeConfirm(config: LLMConfig) {
		showVlmJudgeModal = false;
		if (!benchmarkState.runId) return;
		await runVlmJudge(benchmarkState.runId, config);
		await loadVlmJudgeResults(benchmarkState.runId, false);
	}
	const availableInputTypes = ['vegalite', 'vega', 'svg', 'd3', 'raster'];
	const availableOutputTypes = ['vegalite', 'vega', 'svg', 'd3', 'raster'];

	function formatSeconds(seconds: number | null | undefined): string {
		if (seconds === null || seconds === undefined) return '-';
		if (seconds < 60) return `${seconds.toFixed(1)}s`;
		const minutes = Math.floor(seconds / 60);
		const secs = seconds % 60;
		return `${minutes}m ${secs.toFixed(0)}s`;
	}

	function formatTimestamp(timestamp: string): string {
		try {
			const date = new Date(timestamp);
			return date.toLocaleString();
		} catch {
			return timestamp;
		}
	}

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
		return `Tasks that require manual evaluation and have no score yet (no manual evaluation submitted${vlmJudgeState.results ? ' and no VLM Judge result used as fallback' : ''}).\n\n${n} task(s) pending.`;
	}

	function getVlmJudgeTooltip(): string {
		const r = vlmJudgeState.results;
		if (!r) return '';
		return `Average score from the selected VLM Judge run (${r.judge_model.model_name}).\n\nThis is a separate evaluation; it is also used as the aggregated score for tasks that have no manual or automatic score (pending manual).`;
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
			return;
		}

		const datasetParam = page.url.searchParams.get('dataset');
		const chartParam = page.url.searchParams.get('chart');
		const taskParam = page.url.searchParams.get('task');

		if (datasetParam) {
			selectDataset(datasetParam);
		}
		await loadCharts();

		if (chartParam) {
			selectedCharts = [chartParam];
			await loadTasksForCharts([chartParam]);

			if (taskParam) {
				selectedTasks = {
					[chartParam]: [taskParam]
				};
				expandedChartTasks = {
					[chartParam]: true
				};
				showConfig = true;
			}
		}
	});

	onDestroy(() => {
		stopActiveRunsPolling();
		stopRerunPolling();
	});

	async function toggleChart(chartId: string) {
		if (selectedCharts.includes(chartId)) {
			selectedCharts = selectedCharts.filter((c) => c !== chartId);
			// Remove from selected tasks
			const newSelectedTasks = { ...selectedTasks };
			delete newSelectedTasks[chartId];
			selectedTasks = newSelectedTasks;
		} else {
			selectedCharts = [...selectedCharts, chartId];
			// Load tasks for this chart
			await loadTasksForCharts([chartId]);
		}
	}

	function toggleChartTasksExpanded(chartId: string) {
		expandedChartTasks = {
			...expandedChartTasks,
			[chartId]: !expandedChartTasks[chartId]
		};
	}

	function toggleTask(chartId: string, taskId: string) {
		const currentTasks = selectedTasks[chartId] || [];
		let newTasks: string[];

		if (currentTasks.includes(taskId)) {
			newTasks = currentTasks.filter((t) => t !== taskId);
		} else {
			newTasks = [...currentTasks, taskId];
		}

		selectedTasks = {
			...selectedTasks,
			[chartId]: newTasks
		};
	}

	function selectAllTasksForChart(chartId: string) {
		const chartTasks = chartsState.tasksByChart[chartId] || [];
		selectedTasks = {
			...selectedTasks,
			[chartId]: chartTasks.map((t) => t.task_id)
		};
	}

	function clearTasksForChart(chartId: string) {
		const newSelectedTasks = { ...selectedTasks };
		delete newSelectedTasks[chartId];
		selectedTasks = newSelectedTasks;
	}

	function toggleInputType(type: string) {
		if (inputTypes.includes(type)) {
			inputTypes = inputTypes.filter((t) => t !== type);
		} else {
			inputTypes = [...inputTypes, type];
		}
	}

	async function selectAllCharts() {
		selectedCharts = chartsState.charts.map((c) => c.chart_id);
		await loadTasksForCharts(selectedCharts);
	}

	function clearSelection() {
		selectedCharts = [];
		selectedTasks = {};
		expandedChartTasks = {};
	}

	function getSelectedTaskIds(): string[] | undefined {
		const allSelectedTasks = Object.values(selectedTasks).flat();
		return allSelectedTasks.length > 0 ? allSelectedTasks : undefined;
	}

	// Helper functions to access reactive state - needed because {@const} doesn't re-evaluate
	function getChartTasks(chartId: string): TaskInfo[] {
		return chartsState.tasksByChart[chartId] || [];
	}

	function getSelectedChartTasks(chartId: string): string[] {
		return selectedTasks[chartId] || [];
	}

	function isChartTasksExpanded(chartId: string): boolean {
		return expandedChartTasks[chartId] === true;
	}

	function isTaskSelectedForChart(chartId: string, taskId: string): boolean {
		return (selectedTasks[chartId] || []).includes(taskId);
	}

	async function openCostEstimation() {
		const chartIds = selectedCharts.length > 0 ? selectedCharts : undefined;
		const taskIds = getSelectedTaskIds();

		estimatingCost = true;
		showCostModal = true;
		try {
			const estimate = await estimateBenchmarkCost(chartIds, taskIds, inputTypes, outputType, promptLevel, chartDescriptionLevels);
			if (estimate) {
				costEstimate = estimate;
			} else {
				costEstimate = null;
			}
		} catch {
			costEstimate = null;
		} finally {
			estimatingCost = false;
		}
	}

	async function confirmBenchmarkRun() {
		showCostModal = false;
		costEstimate = null;
		const chartIds = selectedCharts.length > 0 ? selectedCharts : undefined;
		const taskIds = getSelectedTaskIds();
		const runId = await storeStartBenchmark(chartIds, taskIds, inputTypes, outputType, promptLevel, chartDescriptionLevels);
		if (runId) {
			syncRunUrl(runId);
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
			await loadVlmJudgeResults(runId);
			showHistory = false;
			syncRunUrl(runId);
		} finally {
			loadingRunId = null;
		}
	}

	async function handleVlmJudgeRunSelect(e: Event) {
		const filename = (e.target as HTMLSelectElement).value;
		if (!filename || !benchmarkState.runId) return;
		await loadVlmJudgeResultFile(benchmarkState.runId, filename);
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

			{#if benchmarkState.status === 'idle' || benchmarkState.status === 'complete' || benchmarkState.status === 'error'}
				<button
					onclick={() => (showConfig = !showConfig)}
					class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
				>
					<Settings class="h-4 w-4" />
					Configure
					{#if showConfig}
						<ChevronDown class="h-4 w-4" />
					{:else}
						<ChevronRight class="h-4 w-4" />
					{/if}
				</button>
			{/if}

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
						onclick={() => { showVlmJudgeModal = true; }}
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
				<button
					onclick={openCostEstimation}
					class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-6 py-2 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-105"
				>
					<Play class="h-4 w-4" />
					Run Benchmark
				</button>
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
													{#if run.config?.dataset_id}
														<span class="font-normal text-[var(--text-muted)]">
															· {datasetsState.datasets.find((d) => d.dataset_id === run.config?.dataset_id)?.name ?? run.config?.dataset_id}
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
											{#if run.dataset_id}
												<span class="font-normal text-[var(--text-muted)]">
													· {datasetsState.datasets.find((d) => d.dataset_id === run.dataset_id)?.name ?? run.dataset_id}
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

	<!-- Configuration Panel -->
	{#if showConfig}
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

			<!-- Chart Selection -->
			<div>
				<div class="mb-3 flex items-center justify-between">
					<h3 class="text-sm font-medium text-[var(--text-muted)]">Select Charts</h3>
					<div class="flex gap-2">
						<button onclick={selectAllCharts} class="text-xs text-[var(--color-aurora-cyan)] hover:underline">
							Select All
						</button>
						<span class="text-[var(--text-primary)]/20">•</span>
						<button onclick={clearSelection} class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
							Clear
						</button>
					</div>
				</div>
				<div class="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
					{#each chartsState.charts as chart}
						{@const isSelected = selectedCharts.includes(chart.chart_id)}
						<button
							onclick={() => toggleChart(chart.chart_id)}
							class="flex items-center gap-3 rounded-lg border p-3 text-left transition-all {isSelected ? 'border-cyan-500/50 bg-cyan-500/10' : 'border-[var(--border-strong)] bg-[var(--bg-input)] hover:bg-[var(--bg-hover)]'}"
						>
							<div
								class="flex h-8 w-8 items-center justify-center rounded-lg {isSelected ? 'bg-cyan-500/20' : 'bg-[var(--bg-hover)]'}"
							>
								<ChartColumn
									class="h-4 w-4 {isSelected ? 'text-cyan-400' : 'text-[var(--text-muted)]'}"
								/>
							</div>
							<div class="min-w-0 flex-1">
								<p class="truncate text-sm font-medium text-[var(--text-primary)]">{chart.chart_id}</p>
								<p class="truncate text-xs text-[var(--text-muted)]">{chart.chart_type}</p>
							</div>
							{#if isSelected}
								<Check class="h-4 w-4 text-cyan-400" />
							{/if}
						</button>
					{/each}
				</div>
				<p class="mt-2 text-xs text-[var(--text-muted)]">
					{selectedCharts.length === 0 ? 'All charts will be tested' : `${selectedCharts.length} chart(s) selected`}
				</p>
			</div>

			<!-- Task Selection Per Chart -->
			{#if selectedCharts.length > 0}
				<div>
					<div class="mb-3 flex items-center justify-between">
						<h3 class="text-sm font-medium text-[var(--text-muted)]">Select Tasks</h3>
						<span class="text-xs text-[var(--text-muted)]">
							{#if getSelectedTaskIds()}
								{getSelectedTaskIds()?.length} task(s) selected
							{:else}
								All tasks will run
							{/if}
						</span>
					</div>
					<div class="space-y-3">
						{#each selectedCharts as chartId (chartId)}
							<div class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] overflow-hidden">
								<!-- Chart Header -->
								<button
									onclick={() => toggleChartTasksExpanded(chartId)}
									class="flex w-full items-center justify-between p-3 hover:bg-[var(--bg-input)] transition-colors"
								>
									<div class="flex items-center gap-3">
										<ChartColumn class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
										<span class="text-sm font-medium text-[var(--text-primary)]">{chartId}</span>
										<span class="text-xs text-[var(--text-muted)]">
											{getChartTasks(chartId).length} tasks
											{#if getSelectedChartTasks(chartId).length > 0}
												• <span class="text-[var(--color-aurora-cyan)]">{getSelectedChartTasks(chartId).length} selected</span>
											{/if}
										</span>
									</div>
									{#if chartsState.tasksLoading}
										<Loader2 class="h-4 w-4 animate-spin text-[var(--text-muted)]" />
									{:else if isChartTasksExpanded(chartId)}
										<ChevronDown class="h-4 w-4 text-[var(--text-muted)]" />
									{:else}
										<ChevronRight class="h-4 w-4 text-[var(--text-muted)]" />
									{/if}
								</button>

								<!-- Task List (Expanded) -->
								{#if isChartTasksExpanded(chartId) && getChartTasks(chartId).length > 0}
									<div class="border-t border-[var(--border-strong)] p-3 space-y-2">
										<div class="flex items-center justify-end gap-2 mb-2">
											<button
												onclick={() => selectAllTasksForChart(chartId)}
												class="text-xs text-[var(--color-aurora-cyan)] hover:underline"
											>
												Select All
											</button>
											<span class="text-[var(--text-primary)]/20">•</span>
											<button
												onclick={() => clearTasksForChart(chartId)}
												class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
											>
												Clear
											</button>
										</div>
										<div class="grid gap-2 md:grid-cols-2">
											{#each getChartTasks(chartId) as task (task.task_id)}
												<button
													onclick={() => toggleTask(chartId, task.task_id)}
													class="flex items-center gap-2 rounded-lg border p-2 text-left transition-all
														{isTaskSelectedForChart(chartId, task.task_id)
															? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/10'
															: 'border-[var(--border-strong)] bg-[var(--bg-input)] hover:bg-[var(--bg-hover)]'}"
												>
													{#if task.task_type === 'annotation'}
														<Sparkles class="h-3.5 w-3.5 flex-shrink-0 text-[var(--color-aurora-purple)]" />
													{:else}
														<FileQuestionMark class="h-3.5 w-3.5 flex-shrink-0 text-[var(--color-aurora-cyan)]" />
													{/if}
													<div class="min-w-0 flex-1">
														<p class="truncate text-xs font-medium text-[var(--text-primary)]">{task.task_id}</p>
														<p class="truncate text-xs text-[var(--text-muted)]">{task.description}</p>
													</div>
													{#each task.tags.filter((t) => getTagCategory(t) === 'difficulty' || getTagCategory(t) === 'data-source') as tag}
													<span
														class="flex-shrink-0 rounded-full px-1.5 py-0.5 text-[10px]"
														style="background: {getTagColor(tag)}18; color: {getTagColor(tag)}"
													>
														{getTagLabel(tag)}
													</span>
												{/each}
													{#if isTaskSelectedForChart(chartId, task.task_id)}
														<Check class="h-3.5 w-3.5 flex-shrink-0 text-[var(--color-aurora-purple)]" />
													{/if}
												</button>
											{/each}
										</div>
									</div>
								{:else if isChartTasksExpanded(chartId) && !chartsState.tasksLoading}
									<div class="border-t border-[var(--border-strong)] p-3 text-center text-sm text-[var(--text-muted)]">
										No tasks found
									</div>
								{/if}
							</div>
						{/each}
					</div>
					<p class="mt-2 text-xs text-[var(--text-muted)]">
						Expand charts to select specific tasks, or leave empty to run all tasks
					</p>
				</div>
			{/if}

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

		<!-- Chart Description Levels (multi-select) -->
		<div>
			<h3 class="mb-3 text-sm font-medium text-[var(--text-muted)]">Chart Description</h3>
			<div class="flex flex-wrap gap-2">
				{#each chartDescriptionLevelOptions as level}
					<button
						onclick={() => toggleChartDescriptionLevel(level)}
						class="rounded-lg border px-4 py-2 text-sm transition-all
							{chartDescriptionLevels.includes(level)
							? 'border-[var(--color-aurora-green)]/50 bg-[var(--color-aurora-green)]/10 text-[var(--color-aurora-green)]'
							: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}"
					>
						{level}
					</button>
				{/each}
			</div>
			<p class="mt-2 text-xs text-[var(--text-muted)]">
				{chartDescriptionLevels.length === 0 ? 'No chart description will be included' : `${chartDescriptionLevels.length} level(s) selected — descriptions will be concatenated`}
			</p>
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
		<div class="grid gap-4 md:grid-cols-5 {vlmJudgeState.results ? 'lg:grid-cols-6' : ''}">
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
		{#if vlmJudgeState.results}
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-[var(--border-strong)] bg-gray-900 px-3 py-2 text-xs text-[var(--text-primary)]/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getVlmJudgeTooltip()}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-[var(--text-muted)]">VLM Judge</p>
					<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-amber)]">
						{(vlmJudgeState.results.summary.average_score * 100).toFixed(1)}%
					</p>
					<p class="text-xs text-[var(--text-muted)]">
						{vlmJudgeState.results.judge_model.model_name}
					</p>
				</div>
			</div>
		{/if}
		</div>

		{#if vlmJudgeState.savedResults.length > 0}
			<div class="flex items-center gap-3">
				<Zap class="h-4 w-4 text-[var(--color-aurora-amber)]" />
				<span class="text-sm font-medium text-[var(--text-muted)]">VLM Judge Run:</span>
				<select
					onchange={handleVlmJudgeRunSelect}
					class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)] focus:border-[var(--color-aurora-amber)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-amber)]/50"
				>
				{#each vlmJudgeState.savedResults as entry}
					<option
						value={entry.filename}
						selected={vlmJudgeState.results?.judge_model?.timestamp === entry.judge_model?.timestamp}
					>
						{entry.judge_model?.model_name ?? 'unknown'} &mdash; {formatTimestamp(entry.judge_model?.timestamp ?? '')}
						({(entry.summary?.average_score != null ? (entry.summary.average_score * 100).toFixed(1) : '?')}%)
					</option>
				{/each}
				</select>
				<span class="text-xs text-[var(--text-muted)]">
					{vlmJudgeState.savedResults.length} run{vlmJudgeState.savedResults.length !== 1 ? 's' : ''}
				</span>
			</div>
		{/if}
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
						chartApiBase={chartApiBase}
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
						vlmJudgeResult={vlmJudgeResultForTask(result.task_id, result.chart_id)}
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
		onCancel={() => (showVlmJudgeModal = false)}
		{hasAnnotationTasks}
	/>
{/if}
