<script lang="ts">
	import { onMount, untrack } from 'svelte';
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
		Trash2,
		Download
	} from 'lucide-svelte';
	import {
		benchmarkState,
		llmConfigState,
		chartsState,
		datasetsState,
		runsState,
		vlmJudgeState,
		loadCharts,
		loadTasksForCharts,
		runBenchmark,
		resetBenchmark,
		loadRunsList,
		loadRun,
		deleteRun,
		submitManualEvaluation,
		selectDataset,
		estimateBenchmarkCost,
		runVlmJudge,
		loadVlmJudgeResults,
		loadVlmJudgeResultFile,
		resetVlmJudge,
		loadScoringRubrics,
		type TaskResult,
		type TaskInfo,
		type RunSummary,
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
	let deletingRunId = $state<string | null>(null);
	let loadingRunId = $state<string | null>(null);
	let manualEvalModalTask = $state<TaskResult | null>(null);
	let fullPromptModalTask = $state<TaskResult | null>(null);
	let submittingManualEval = $state<string | null>(null);
	let showRevisitModal = $state(false);
	let downloadingStudy = $state(false);
	let showCostModal = $state(false);
	let costEstimate = $state<CostEstimate | null>(null);
	let estimatingCost = $state(false);
	let showVlmJudgeModal = $state(false);

	const hasAnnotationTasks = $derived(
		benchmarkState.results.some((r) => r.task_type === 'annotation')
	);

	const vlmJudgeProgressPct = $derived(
		vlmJudgeState.totalTasks > 0
			? Math.round((vlmJudgeState.completedTasks / vlmJudgeState.totalTasks) * 100)
			: 0
	);

	const benchmarkProgressPct = $derived(
		benchmarkState.totalTasks > 0
			? Math.round(((benchmarkState.completedTasks + benchmarkState.failedTasks) / benchmarkState.totalTasks) * 100)
			: 0
	);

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
	let revisitForm = $state({
		studyName: 'annobench',
		title: 'AnnoBench Chart Benchmark Evaluation',
		authors: '',
		description: 'Human evaluation of LLM chart benchmark results',
		organizations: 'University of Utah',
		contactEmail: 'contact@example.com'
	});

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
		loadScoringRubrics();
		await loadRunsList();

		const runParam = page.url.searchParams.get('run');
		if (runParam) {
			try {
				await handleLoadRun(runParam);
			} catch {
				syncRunUrl(null);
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

	async function startBenchmark() {
		const chartIds = selectedCharts.length > 0 ? selectedCharts : undefined;
		const taskIds = getSelectedTaskIds();

		// Show cost confirmation modal before running
		estimatingCost = true;
		showCostModal = true;
		try {
			const estimate = await estimateBenchmarkCost(chartIds, taskIds, inputTypes, outputType, promptLevel, chartDescriptionLevels);
			if (estimate) {
				costEstimate = estimate;
			} else {
				// If estimation fails, still allow running but without cost data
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
		await runBenchmark(chartIds, taskIds, inputTypes, outputType, promptLevel, chartDescriptionLevels);
		if (benchmarkState.runId) {
			syncRunUrl(benchmarkState.runId);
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

	async function handleDeleteRun(runId: string) {
		if (!confirm(`Delete run "${runId}"? This cannot be undone.`)) return;

		const wasCurrentRun = benchmarkState.runId === runId;
		deletingRunId = runId;
		try {
			await deleteRun(runId);
			if (wasCurrentRun) {
				syncRunUrl(null);
			}
		} finally {
			deletingRunId = null;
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

	async function submitRevisitExport() {
		if (!benchmarkState.runId || downloadingStudy) return;
		downloadingStudy = true;
		try {
			const body: Record<string, unknown> = {
				study_name: revisitForm.studyName.trim()
			};
			if (revisitForm.title.trim()) body.title = revisitForm.title.trim();
			if (revisitForm.authors.trim()) body.authors = revisitForm.authors.split(',').map((a: string) => a.trim()).filter(Boolean);
			if (revisitForm.description.trim()) body.description = revisitForm.description.trim();
			if (revisitForm.organizations.trim()) body.organizations = revisitForm.organizations.split(',').map((o: string) => o.trim()).filter(Boolean);
			if (revisitForm.contactEmail.trim()) body.contact_email = revisitForm.contactEmail.trim();

			const response = await fetch(
				`${API_BASE}/benchmark/runs/${encodeURIComponent(benchmarkState.runId)}/revisit-study`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(body)
				}
			);
			if (!response.ok) {
				const err = await response.json().catch(() => ({ detail: 'Download failed' }));
				const msg = typeof err.detail === 'string' ? err.detail : err.detail?.message || 'Download failed';
				alert(`Failed to export Revisit study: ${msg}`);
				return;
			}
			const blob = await response.blob();
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `${revisitForm.studyName.trim()}.zip`;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			URL.revokeObjectURL(url);
			showRevisitModal = false;
		} catch (e) {
			alert(`Failed to export Revisit study: ${e}`);
		} finally {
			downloadingStudy = false;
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
	}

</script>

<div class="space-y-6">
	<!-- Header -->
	<div class="flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-white">Benchmark Runner</h1>
			<p class="text-white/40">Run and visualize annotation benchmark tasks</p>
		</div>

		<div class="flex items-center gap-3">
			<!-- History Button -->
			<button
				onclick={() => (showHistory = !showHistory)}
				class="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/60 hover:bg-white/10 hover:text-white"
			>
				<History class="h-4 w-4" />
				History
				{#if runsState.runs.length > 0}
					<span class="rounded-full bg-[var(--color-aurora-purple)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-purple)]">
						{runsState.runs.length}
					</span>
				{/if}
			</button>

			{#if benchmarkState.status === 'idle' || benchmarkState.status === 'complete' || benchmarkState.status === 'error'}
				<button
					onclick={() => (showConfig = !showConfig)}
					class="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/60 hover:bg-white/10 hover:text-white"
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
					onclick={handleReset}
					class="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-400 hover:bg-red-500/20"
				>
					<Square class="h-4 w-4" />
					Stop
				</button>
			{:else}
				{#if benchmarkState.results.length > 0}
					<button
						onclick={handleReset}
						class="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/60 hover:bg-white/10 hover:text-white"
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
					<button
						onclick={() => { showRevisitModal = true; }}
						class="inline-flex items-center gap-2 rounded-lg border border-[var(--color-aurora-purple)]/30 bg-[var(--color-aurora-purple)]/10 px-4 py-2 text-sm text-[var(--color-aurora-purple)] hover:bg-[var(--color-aurora-purple)]/20"
					>
						<Download class="h-4 w-4" />
						Download Revisit Study
					</button>
				{/if}
				<button
					onclick={startBenchmark}
					class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-6 py-2 text-sm font-medium text-white transition-all hover:scale-105"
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
				<h3 class="text-lg font-semibold text-white flex items-center gap-2">
					<History class="h-5 w-5 text-[var(--color-aurora-purple)]" />
					Benchmark History
				</h3>
				<button
					onclick={() => loadRunsList()}
					class="text-xs text-white/40 hover:text-white"
				>
					Refresh
				</button>
			</div>

			{#if runsState.loading}
				<div class="flex items-center justify-center py-8">
					<Loader2 class="h-6 w-6 animate-spin text-white/40" />
				</div>
			{:else if runsState.runs.length === 0}
				<div class="text-center py-8 text-white/40">
					<History class="h-12 w-12 mx-auto mb-3 opacity-50" />
					<p>No benchmark runs yet</p>
					<p class="text-sm mt-1">Run a benchmark to see it here</p>
				</div>
			{:else}
				<div class="space-y-2 max-h-96 overflow-y-auto">
					{#each runsState.runs as run}
						{@const isCurrentRun = benchmarkState.runId === run.run_id}
						<div
							class="flex items-center justify-between rounded-lg p-4 transition-all
								{isCurrentRun ? 'bg-[var(--color-aurora-cyan)]/10 border border-[var(--color-aurora-cyan)]/30' : 'bg-white/5 hover:bg-white/10'}"
						>
							<div class="flex items-center gap-4 min-w-0 flex-1">
								<div
									class="flex h-10 w-10 items-center justify-center rounded-lg flex-shrink-0"
									style="background: {run.accuracy >= 0.7 ? 'var(--color-aurora-green)' : run.accuracy >= 0.4 ? 'var(--color-aurora-amber)' : 'var(--color-aurora-pink)'}20"
								>
									<span
										class="text-sm font-bold"
										style="color: {run.accuracy >= 0.7 ? 'var(--color-aurora-green)' : run.accuracy >= 0.4 ? 'var(--color-aurora-amber)' : 'var(--color-aurora-pink)'}"
									>
										{(run.accuracy * 100).toFixed(0)}%
									</span>
								</div>
								<div class="min-w-0 flex-1">
									<div class="flex items-center gap-2">
										<p class="font-medium text-white truncate">{run.model_name}</p>
										{#if isCurrentRun}
											<span class="text-xs bg-[var(--color-aurora-cyan)]/20 text-[var(--color-aurora-cyan)] px-2 py-0.5 rounded-full">
												Current
											</span>
										{/if}
									</div>
									<div class="flex items-center gap-3 text-xs text-white/40 mt-0.5">
										<span>{formatTimestamp(run.timestamp)}</span>
										<span>•</span>
										<span>{run.total_tasks} tasks</span>
										<span>•</span>
										<span>{formatSeconds(run.duration_seconds)}</span>
									</div>
								</div>
							</div>
							<div class="flex items-center gap-2 flex-shrink-0">
								<button
									onclick={() => handleLoadRun(run.run_id)}
									disabled={loadingRunId === run.run_id}
									class="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/60 hover:bg-white/10 hover:text-white disabled:opacity-50"
								>
									{#if loadingRunId === run.run_id}
										<Loader2 class="h-3 w-3 animate-spin" />
									{:else}
										<Download class="h-3 w-3" />
									{/if}
									Load
								</button>
								<button
									onclick={() => handleDeleteRun(run.run_id)}
									disabled={deletingRunId === run.run_id}
									class="inline-flex items-center gap-1 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/20 disabled:opacity-50"
								>
									{#if deletingRunId === run.run_id}
										<Loader2 class="h-3 w-3 animate-spin" />
									{:else}
										<Trash2 class="h-3 w-3" />
									{/if}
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
			<div class="flex items-center justify-between rounded-lg bg-white/5 p-4">
				<div class="flex items-center gap-3">
					<div class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/20">
						<Zap class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
					</div>
					<div>
						<p class="font-medium text-white">{llmConfigState.model_name}</p>
						<p class="text-sm text-white/40">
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
					<h3 class="text-sm font-medium text-white/60">Select Charts</h3>
					<div class="flex gap-2">
						<button onclick={selectAllCharts} class="text-xs text-[var(--color-aurora-cyan)] hover:underline">
							Select All
						</button>
						<span class="text-white/20">•</span>
						<button onclick={clearSelection} class="text-xs text-white/40 hover:text-white">
							Clear
						</button>
					</div>
				</div>
				<div class="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
					{#each chartsState.charts as chart}
						{@const isSelected = selectedCharts.includes(chart.chart_id)}
						<button
							onclick={() => toggleChart(chart.chart_id)}
							class="flex items-center gap-3 rounded-lg border p-3 text-left transition-all {isSelected ? 'border-cyan-500/50 bg-cyan-500/10' : 'border-white/10 bg-white/5 hover:bg-white/10'}"
						>
							<div
								class="flex h-8 w-8 items-center justify-center rounded-lg {isSelected ? 'bg-cyan-500/20' : 'bg-white/10'}"
							>
								<ChartColumn
									class="h-4 w-4 {isSelected ? 'text-cyan-400' : 'text-white/40'}"
								/>
							</div>
							<div class="min-w-0 flex-1">
								<p class="truncate text-sm font-medium text-white">{chart.chart_id}</p>
								<p class="truncate text-xs text-white/40">{chart.chart_type}</p>
							</div>
							{#if isSelected}
								<Check class="h-4 w-4 text-cyan-400" />
							{/if}
						</button>
					{/each}
				</div>
				<p class="mt-2 text-xs text-white/30">
					{selectedCharts.length === 0 ? 'All charts will be tested' : `${selectedCharts.length} chart(s) selected`}
				</p>
			</div>

			<!-- Task Selection Per Chart -->
			{#if selectedCharts.length > 0}
				<div>
					<div class="mb-3 flex items-center justify-between">
						<h3 class="text-sm font-medium text-white/60">Select Tasks</h3>
						<span class="text-xs text-white/30">
							{#if getSelectedTaskIds()}
								{getSelectedTaskIds()?.length} task(s) selected
							{:else}
								All tasks will run
							{/if}
						</span>
					</div>
					<div class="space-y-3">
						{#each selectedCharts as chartId (chartId)}
							<div class="rounded-lg border border-white/10 bg-white/5 overflow-hidden">
								<!-- Chart Header -->
								<button
									onclick={() => toggleChartTasksExpanded(chartId)}
									class="flex w-full items-center justify-between p-3 hover:bg-white/5 transition-colors"
								>
									<div class="flex items-center gap-3">
										<ChartColumn class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
										<span class="text-sm font-medium text-white">{chartId}</span>
										<span class="text-xs text-white/40">
											{getChartTasks(chartId).length} tasks
											{#if getSelectedChartTasks(chartId).length > 0}
												• <span class="text-[var(--color-aurora-cyan)]">{getSelectedChartTasks(chartId).length} selected</span>
											{/if}
										</span>
									</div>
									{#if chartsState.tasksLoading}
										<Loader2 class="h-4 w-4 animate-spin text-white/40" />
									{:else if isChartTasksExpanded(chartId)}
										<ChevronDown class="h-4 w-4 text-white/40" />
									{:else}
										<ChevronRight class="h-4 w-4 text-white/40" />
									{/if}
								</button>

								<!-- Task List (Expanded) -->
								{#if isChartTasksExpanded(chartId) && getChartTasks(chartId).length > 0}
									<div class="border-t border-white/10 p-3 space-y-2">
										<div class="flex items-center justify-end gap-2 mb-2">
											<button
												onclick={() => selectAllTasksForChart(chartId)}
												class="text-xs text-[var(--color-aurora-cyan)] hover:underline"
											>
												Select All
											</button>
											<span class="text-white/20">•</span>
											<button
												onclick={() => clearTasksForChart(chartId)}
												class="text-xs text-white/40 hover:text-white"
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
															: 'border-white/10 bg-white/5 hover:bg-white/10'}"
												>
													{#if task.task_type === 'annotation'}
														<Sparkles class="h-3.5 w-3.5 flex-shrink-0 text-[var(--color-aurora-purple)]" />
													{:else}
														<FileQuestionMark class="h-3.5 w-3.5 flex-shrink-0 text-[var(--color-aurora-cyan)]" />
													{/if}
													<div class="min-w-0 flex-1">
														<p class="truncate text-xs font-medium text-white">{task.task_id}</p>
														<p class="truncate text-xs text-white/40">{task.description}</p>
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
									<div class="border-t border-white/10 p-3 text-center text-sm text-white/40">
										No tasks found
									</div>
								{/if}
							</div>
						{/each}
					</div>
					<p class="mt-2 text-xs text-white/30">
						Expand charts to select specific tasks, or leave empty to run all tasks
					</p>
				</div>
			{/if}

			<!-- Input Types -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-white/60">Input Types</h3>
				<div class="flex flex-wrap gap-2">
					{#each availableInputTypes as type}
						<button
							onclick={() => toggleInputType(type)}
							class="rounded-lg border px-4 py-2 text-sm transition-all
								{inputTypes.includes(type)
								? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
								: 'border-white/10 bg-white/5 text-white/40 hover:bg-white/10 hover:text-white'}"
						>
							{type}
						</button>
					{/each}
				</div>
			</div>

			<!-- Output Type -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-white/60">Output Type</h3>
				<p class="mb-2 text-xs text-white/30">
					For visualization tasks only. Text (Q&A) tasks always produce plain text answers.
				</p>
				<div class="flex flex-wrap gap-2">
					{#each availableOutputTypes as type}
						<button
							onclick={() => outputType = type}
							class="rounded-lg border px-4 py-2 text-sm transition-all
								{outputType === type
								? 'border-[var(--color-aurora-green)]/50 bg-[var(--color-aurora-green)]/10 text-[var(--color-aurora-green)]'
								: 'border-white/10 bg-white/5 text-white/40 hover:bg-white/10 hover:text-white'}"
						>
							{type}
						</button>
					{/each}
				</div>
				<p class="mt-2 text-xs text-white/30">
					{#if outputType === 'raster'}
						Model will generate an annotated image directly
					{:else}
						Model will return {outputType} code, which is rendered to an image
					{/if}
				</p>
			</div>

			<!-- Prompt Level -->
			<div>
				<h3 class="mb-3 text-sm font-medium text-white/60">Prompt Level</h3>
				<div class="flex flex-wrap gap-2">
					{#each ['simple', 'detailed'] as level}
						<button
							onclick={() => promptLevel = level}
							class="rounded-lg border px-4 py-2 text-sm transition-all
								{promptLevel === level
								? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)]'
								: 'border-white/10 bg-white/5 text-white/40 hover:bg-white/10 hover:text-white'}"
						>
							{level}
						</button>
					{/each}
				</div>
			</div>

		<!-- Chart Description Levels (multi-select) -->
		<div>
			<h3 class="mb-3 text-sm font-medium text-white/60">Chart Description</h3>
			<div class="flex flex-wrap gap-2">
				{#each chartDescriptionLevelOptions as level}
					<button
						onclick={() => toggleChartDescriptionLevel(level)}
						class="rounded-lg border px-4 py-2 text-sm transition-all
							{chartDescriptionLevels.includes(level)
							? 'border-[var(--color-aurora-green)]/50 bg-[var(--color-aurora-green)]/10 text-[var(--color-aurora-green)]'
							: 'border-white/10 bg-white/5 text-white/40 hover:bg-white/10 hover:text-white'}"
					>
						{level}
					</button>
				{/each}
			</div>
			<p class="mt-2 text-xs text-white/30">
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
						<span class="font-medium text-white">Submitting batch...</span>
					{:else if benchmarkState.status === 'running'}
						<Loader2 class="h-5 w-5 animate-spin text-[var(--color-aurora-cyan)]" />
						<span class="font-medium text-white">
							Completed {benchmarkState.completedTasks + benchmarkState.failedTasks} / {benchmarkState.totalTasks} tasks
						</span>
						{#if benchmarkState.failedTasks > 0}
							<span class="text-xs text-[var(--color-aurora-pink)]">
								({benchmarkState.failedTasks} failed)
							</span>
						{/if}
					{:else if benchmarkState.status === 'complete'}
						<Check class="h-5 w-5 text-[var(--color-aurora-green)]" />
						<span class="font-medium text-white">Benchmark Complete</span>
						{#if benchmarkState.runId}
							<span class="text-xs text-white/40 ml-2">
								Run: {benchmarkState.runId}
							</span>
						{/if}
					{:else if benchmarkState.status === 'error'}
						<CircleAlert class="h-5 w-5 text-[var(--color-aurora-pink)]" />
						<span class="font-medium text-white">Error</span>
					{/if}
				</div>
				<div class="flex items-center gap-4">
					{#if benchmarkState.durationSeconds}
						<span class="text-sm text-white/40 flex items-center gap-1">
							<Clock class="h-4 w-4" />
							{formatSeconds(benchmarkState.durationSeconds)}
						</span>
					{/if}
					{#if benchmarkState.status === 'running'}
						<span class="text-sm text-white/40">{benchmarkProgressPct}%</span>
					{/if}
				</div>
			</div>

			<!-- Progress Bar -->
			{#if benchmarkState.status === 'running' || benchmarkState.status === 'initializing'}
				<div class="relative h-2 overflow-hidden rounded-full bg-white/10">
					<div
						class="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] transition-all duration-300"
						style="width: {benchmarkProgressPct}%"
					></div>
					<div class="absolute inset-0 animate-pulse bg-white/10"></div>
				</div>
				<p class="mt-3 text-xs text-white/30">
					Batch submitted. Results typically arrive within 1 hour for cloud providers.
				</p>
			{/if}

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
						<span class="font-medium text-white">
							VLM Judge: Processing {vlmJudgeState.totalTasks} tasks...
						</span>
					{:else if vlmJudgeState.status === 'error'}
						<CircleAlert class="h-5 w-5 text-[var(--color-aurora-pink)]" />
						<span class="font-medium text-white">VLM Judge Error</span>
					{/if}
				</div>
				{#if vlmJudgeState.status === 'running'}
					<span class="text-sm text-white/40">Batch submitted</span>
				{/if}
			</div>
			{#if vlmJudgeState.status === 'running'}
				<div class="relative h-2 overflow-hidden rounded-full bg-white/10">
					<div class="absolute inset-0 animate-pulse bg-white/10"></div>
				</div>
				<p class="mt-3 text-xs text-white/30">
					VLM Judge batch submitted. Results typically arrive within 1 hour.
				</p>
			{/if}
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
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-white/10 bg-gray-900 px-3 py-2 text-xs text-white/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getAccuracyTooltip(benchmarkState.summary)}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-white/40">Accuracy</p>
					<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-green)]">
						{(benchmarkState.summary.accuracy * 100).toFixed(1)}%
					</p>
					<p class="text-xs text-white/30">
						{benchmarkState.summary.correct}/{benchmarkState.summary.tasks_with_scores ?? benchmarkState.summary.completed} correct
					</p>
				</div>
			</div>
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-white/10 bg-gray-900 px-3 py-2 text-xs text-white/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getScoreTooltip(benchmarkState.summary)}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-white/40">Score</p>
					<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-cyan)]">
						{benchmarkState.summary.score_percentage.toFixed(1)}%
					</p>
					<p class="text-xs text-white/30">
						{benchmarkState.summary.total_score.toFixed(1)}/{benchmarkState.summary.max_score}
					</p>
				</div>
			</div>
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-white/10 bg-gray-900 px-3 py-2 text-xs text-white/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getQaTasksTooltip()}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-white/40">Q&A Tasks</p>
					<p class="mt-1 text-2xl font-bold text-white">
						{benchmarkState.summary.qa_tasks}
					</p>
				</div>
			</div>
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-white/10 bg-gray-900 px-3 py-2 text-xs text-white/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getAnnotationTasksTooltip()}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-white/40">Annotation Tasks</p>
					<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-purple)]">
						{benchmarkState.summary.annotation_tasks}
					</p>
				</div>
			</div>
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-white/10 bg-gray-900 px-3 py-2 text-xs text-white/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getPendingManualTooltip(benchmarkState.summary)}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-white/40">Pending Manual</p>
					<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-amber)]">
						{benchmarkState.summary.tasks_pending_manual ?? 0}
					</p>
					<p class="text-xs text-white/30">
						awaiting evaluation
					</p>
				</div>
			</div>
		{#if vlmJudgeState.results}
			<div class="group relative">
				<div
					class="absolute left-1/2 -translate-x-1/2 bottom-full z-50 mb-2 w-72 rounded-lg border border-white/10 bg-gray-900 px-3 py-2 text-xs text-white/90 shadow-xl opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 whitespace-pre-line"
					role="tooltip"
				>
					{getVlmJudgeTooltip()}
				</div>
				<div class="glass rounded-xl p-4 cursor-help">
					<p class="text-sm text-white/40">VLM Judge</p>
					<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-amber)]">
						{(vlmJudgeState.results.summary.average_score * 100).toFixed(1)}%
					</p>
					<p class="text-xs text-white/30">
						{vlmJudgeState.results.judge_model.model_name}
					</p>
				</div>
			</div>
		{/if}
		</div>

		{#if vlmJudgeState.savedResults.length > 0}
			<div class="flex items-center gap-3">
				<Zap class="h-4 w-4 text-[var(--color-aurora-amber)]" />
				<span class="text-sm font-medium text-white/60">VLM Judge Run:</span>
				<select
					onchange={handleVlmJudgeRunSelect}
					class="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white focus:border-[var(--color-aurora-amber)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-amber)]/50"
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
				<span class="text-xs text-white/30">
					{vlmJudgeState.savedResults.length} run{vlmJudgeState.savedResults.length !== 1 ? 's' : ''}
				</span>
			</div>
		{/if}
	{/if}

	<!-- Results List -->
	{#if benchmarkState.results.length > 0 && benchmarkState.runId}
		<div class="glass rounded-xl">
			<div class="border-b border-white/10 p-4 flex items-center justify-between">
				<h2 class="font-semibold text-white">Tasks ({benchmarkState.results.length})</h2>
				{#if benchmarkState.status === 'running' || benchmarkState.status === 'initializing'}
					<span class="text-xs text-white/40">
						{benchmarkState.completedTasks} completed, {benchmarkState.failedTasks} failed, {benchmarkState.totalTasks - benchmarkState.completedTasks - benchmarkState.failedTasks} pending
					</span>
				{/if}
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
			<h3 class="mb-2 text-lg font-semibold text-white">Ready to Run</h3>
			<p class="mb-6 text-white/40">
				Configure your settings and click "Run Benchmark" to start evaluating LLM capabilities.
			</p>
			{#if runsState.runs.length > 0}
				<p class="text-sm text-white/40 mb-4">
					Or load a previous run from the <button onclick={() => showHistory = true} class="text-[var(--color-aurora-cyan)] hover:underline">History</button>.
				</p>
			{/if}
			{#if !llmConfigState.api_key && llmConfigState.provider === 'openai'}
				<div class="inline-flex items-center gap-2 rounded-lg bg-[var(--color-aurora-cyan)]/10 px-4 py-2 text-sm text-[var(--color-aurora-cyan)]">
					<CircleAlert class="h-4 w-4" />
					Using OPENAI_API_KEY from environment, or <a href="/settings" class="underline">set one in Settings</a>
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

<!-- Revisit Study Export Modal -->
{#if showRevisitModal}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" role="dialog">
		<div class="glass w-full max-w-lg rounded-2xl border border-white/10 p-6 shadow-2xl mx-4">
			<div class="flex items-center justify-between mb-6">
				<div class="flex items-center gap-3">
					<div class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-purple)]/20">
						<Download class="h-5 w-5 text-[var(--color-aurora-purple)]" />
					</div>
					<div>
						<h3 class="text-lg font-semibold text-white">Export Revisit Study</h3>
						<p class="text-xs text-white/40">Configure study metadata for the user study</p>
					</div>
				</div>
				<button
					onclick={() => (showRevisitModal = false)}
					class="rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-white"
				>
					<X class="h-5 w-5" />
				</button>
			</div>

			<form
				onsubmit={(e) => { e.preventDefault(); submitRevisitExport(); }}
				class="space-y-4"
			>
				<div>
					<label for="rv-study-name" class="mb-1 block text-xs font-medium text-white/60">
						Study Name <span class="text-[var(--color-aurora-pink)]">*</span>
					</label>
					<input
						id="rv-study-name"
						type="text"
						required
						bind:value={revisitForm.studyName}
						class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
					/>
					<p class="mt-1 text-[10px] text-white/30">Used as the directory name in the ZIP</p>
				</div>

				<div>
					<label for="rv-title" class="mb-1 block text-xs font-medium text-white/60">Title <span class="text-[var(--color-aurora-pink)]">*</span></label>
					<input
						id="rv-title"
						type="text"
						required
						bind:value={revisitForm.title}
						class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
					/>
				</div>

				<div class="grid grid-cols-2 gap-4">
					<div>
						<label for="rv-authors" class="mb-1 block text-xs font-medium text-white/60">Authors <span class="text-[var(--color-aurora-pink)]">*</span></label>
						<input
							id="rv-authors"
							type="text"
							required
							bind:value={revisitForm.authors}
							class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
						/>
						<p class="mt-1 text-[10px] text-white/30">Comma-separated</p>
					</div>
					<div>
						<label for="rv-orgs" class="mb-1 block text-xs font-medium text-white/60">Organizations <span class="text-[var(--color-aurora-pink)]">*</span></label>
						<input
							id="rv-orgs"
							type="text"
							required
							bind:value={revisitForm.organizations}
							class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
						/>
						<p class="mt-1 text-[10px] text-white/30">Comma-separated</p>
					</div>
				</div>

				<div>
					<label for="rv-desc" class="mb-1 block text-xs font-medium text-white/60">Description <span class="text-[var(--color-aurora-pink)]">*</span></label>
					<textarea
						id="rv-desc"
						rows="2"
						required
						bind:value={revisitForm.description}
						class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50 resize-none"
					></textarea>
				</div>

				<div>
					<label for="rv-email" class="mb-1 block text-xs font-medium text-white/60">Contact Email <span class="text-[var(--color-aurora-pink)]">*</span></label>
					<input
						id="rv-email"
						type="email"
						required
						bind:value={revisitForm.contactEmail}
						class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
					/>
				</div>

				<div class="flex items-center justify-end gap-3 pt-2">
					<button
						type="button"
						onclick={() => (showRevisitModal = false)}
						class="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/60 hover:bg-white/10 hover:text-white"
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={!revisitForm.studyName.trim() || !revisitForm.title.trim() || !revisitForm.authors.trim() || !revisitForm.organizations.trim() || !revisitForm.description.trim() || !revisitForm.contactEmail.trim() || downloadingStudy}
						class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-purple)] to-[var(--color-aurora-cyan)] px-5 py-2 text-sm font-medium text-white transition-all hover:scale-105 disabled:opacity-50 disabled:hover:scale-100"
					>
						{#if downloadingStudy}
							<Loader2 class="h-4 w-4 animate-spin" />
							Exporting...
						{:else}
							<Download class="h-4 w-4" />
							Export & Download
						{/if}
					</button>
				</div>
			</form>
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
				class="glass mx-4 flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-white/10 p-8 shadow-2xl"
			>
				<Loader2 class="h-8 w-8 animate-spin text-[var(--color-aurora-cyan)]" />
				<p class="text-sm text-white/60">Estimating benchmark cost...</p>
				<button
					onclick={cancelBenchmarkRun}
					class="mt-2 rounded-lg border border-white/10 bg-white/5 px-4 py-1.5 text-xs text-white/40 hover:bg-white/10 hover:text-white"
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
				class="glass mx-4 w-full max-w-sm rounded-2xl border border-white/10 p-6 shadow-2xl"
			>
				<div class="mb-4 flex items-center gap-3">
					<CircleAlert class="h-5 w-5 text-[var(--color-aurora-amber)]" />
					<p class="text-sm text-white">Could not estimate cost</p>
				</div>
				<p class="mb-5 text-xs text-white/40">
					Cost estimation failed. You can still run the benchmark.
				</p>
				<div class="flex items-center justify-end gap-3">
					<button
						onclick={cancelBenchmarkRun}
						class="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/60 hover:bg-white/10 hover:text-white"
					>
						Cancel
					</button>
					<button
						onclick={confirmBenchmarkRun}
						class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-5 py-2 text-sm font-medium text-white transition-all hover:scale-105"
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
