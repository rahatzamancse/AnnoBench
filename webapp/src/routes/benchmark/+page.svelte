<script lang="ts">
	import { onMount } from 'svelte';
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
		Layers,
		Clock,
		Image,
		Eye,
		EyeOff,
		ChevronUp,
		AlertTriangle,
		CheckCircle2,
		XCircle,
		History,
		Trash2,
		Download,
		ClipboardCheck,
		User
	} from 'lucide-svelte';
	import {
		benchmarkState,
		llmConfigState,
		chartsState,
		datasetsState,
		runsState,
		loadCharts,
		loadTasksForCharts,
		runBenchmark,
		resetBenchmark,
		loadRunsList,
		loadRun,
		deleteRun,
		submitManualEvaluation,
		type TaskResult,
		type ProcessingStep,
		type TaskInfo,
		type RunSummary,
		type ManualEvaluationResponse
	} from '$lib/stores.svelte';
	import { API_BASE, datasetApiBase, getDifficultyColor, lightbox } from '$lib/utils';
	import ManualEvaluator from '$lib/components/ManualEvaluator.svelte';

	let chartApiBase = $derived(datasetsState.selectedDatasetId ? datasetApiBase(datasetsState.selectedDatasetId) : '');

	let selectedCharts = $state<string[]>([]);
	let selectedTasks = $state<Record<string, string[]>>({});
	let expandedChartTasks = $state<Record<string, boolean>>({});
	let inputTypes = $state<string[]>(['vegalite']);
	let showConfig = $state(false);
	let showHistory = $state(false);
	let expandedResult = $state<string | null>(null);
	let expandedSteps = $state<Set<string>>(new Set());
	let expandedStepImages = $state<Set<string>>(new Set());
	let deletingRunId = $state<string | null>(null);
	let loadingRunId = $state<string | null>(null);
	let manualEvalModalTask = $state<TaskResult | null>(null);
	let submittingManualEval = $state<string | null>(null);
	let showRevisitModal = $state(false);
	let downloadingStudy = $state(false);
	let revisitForm = $state({
		studyName: '',
		title: '',
		authors: '',
		description: '',
		organizations: '',
		contactEmail: ''
	});

	const availableInputTypes = ['vegalite', 'vega', 'svg', 'd3', 'raster'];

	function toggleStep(resultId: string, stepIndex: number) {
		const key = `${resultId}-${stepIndex}`;
		const newSet = new Set(expandedSteps);
		if (newSet.has(key)) {
			newSet.delete(key);
		} else {
			newSet.add(key);
		}
		expandedSteps = newSet;
	}

	function isStepExpanded(resultId: string, stepIndex: number): boolean {
		return expandedSteps.has(`${resultId}-${stepIndex}`);
	}

	function toggleStepImage(resultId: string, stepIndex: number, imageKey: string) {
		const key = `${resultId}-${stepIndex}-${imageKey}`;
		const newSet = new Set(expandedStepImages);
		if (newSet.has(key)) {
			newSet.delete(key);
		} else {
			newSet.add(key);
		}
		expandedStepImages = newSet;
	}

	function isStepImageExpanded(resultId: string, stepIndex: number, imageKey: string): boolean {
		return expandedStepImages.has(`${resultId}-${stepIndex}-${imageKey}`);
	}

	function getStepStatusIcon(status: string) {
		switch (status) {
			case 'success':
				return CheckCircle2;
			case 'warning':
				return AlertTriangle;
			case 'error':
				return XCircle;
			default:
				return CheckCircle2;
		}
	}

	function getStepStatusColor(status: string) {
		switch (status) {
			case 'success':
				return 'var(--color-aurora-green)';
			case 'warning':
				return 'var(--color-aurora-amber)';
			case 'error':
				return 'var(--color-aurora-pink)';
			default:
				return 'var(--color-aurora-cyan)';
		}
	}

	function formatDuration(ms: number | undefined): string {
		if (!ms) return '';
		if (ms < 1) return '<1ms';
		if (ms < 1000) return `${ms.toFixed(0)}ms`;
		return `${(ms / 1000).toFixed(2)}s`;
	}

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

	function formatDataValue(value: unknown): string {
		if (value === null || value === undefined) return 'null';
		if (typeof value === 'object') {
			return JSON.stringify(value, null, 2);
		}
		return String(value);
	}

	/**
	 * Check if a task has image output (either image annotation task or model generated an image)
	 */
	function isImageAnnotationTask(result: TaskResult): boolean {
		// Check if task explicitly expects image output
		if (result.task_type === 'annotation' && result.task_id.endsWith('_image')) {
			return true;
		}
		// Check if model output indicates image generation
		if (result.model_output === '[IMAGE_OUTPUT]') {
			return true;
		}
		// Check if there's an annotated image in processing_steps
		if (result.processing_steps?.some(step => step.name === 'image_loading' && step.images?.annotated)) {
			return true;
		}
		return false;
	}

	/**
	 * Get the annotated image URL from processing steps.
	 * Returns the URL for the annotated image if available.
	 */
	function getAnnotatedImageUrl(result: TaskResult): string | null {
		if (!result.processing_steps) return null;
		
		// Find the image_loading step which has the annotated image
		const imageLoadingStep = result.processing_steps.find(step => step.name === 'image_loading');
		if (!imageLoadingStep?.images?.annotated) return null;
		
		const imagePath = imageLoadingStep.images.annotated;
		
		// Check if it's an absolute path (from the filesystem)
		if (imagePath.startsWith('/') && chartApiBase) {
			return `${chartApiBase}/charts/${result.chart_id}/file/${imagePath.split('/').pop()}`;
		}
		
		// It's a relative path - construct API URL
		if (benchmarkState.runId) {
			return `${API_BASE}/benchmark/runs/${encodeURIComponent(benchmarkState.runId)}/images/${imagePath}`;
		}
		
		return null;
	}

	/**
	 * Get image URL from a processing step image (file paths only)
	 */
	function getStepImageUrl(imagePath: string): string {
		// It's a file path - construct API URL
		if (benchmarkState.runId) {
			return `${API_BASE}/benchmark/runs/${encodeURIComponent(benchmarkState.runId)}/images/${imagePath}`;
		}
		
		// Fallback - return as-is
		return imagePath;
	}

	/**
	 * Get the input format for a task result (e.g., "image", "vegalite", etc.)
	 */
	function getInputFormat(result: TaskResult): string {
		if (result.inputs_used && result.inputs_used.length > 0) {
			return result.inputs_used.join(', ');
		}
		return 'unknown';
	}

	/**
	 * Get the output format for a task result
	 */
	function getOutputFormat(result: TaskResult): string {
		if (result.task_type === 'qa') {
			return 'text';
		}
		// Annotation tasks
		if (result.task_id.endsWith('_image')) {
			return 'image';
		}
		// For other annotation tasks, output format matches the input format
		if (result.inputs_used && result.inputs_used.length > 0) {
			// Filter out 'image' as output is typically the code format
			const codeFormats = result.inputs_used.filter(f => f !== 'image');
			if (codeFormats.length > 0) {
				return codeFormats[0];
			}
		}
		return 'json';
	}

	onMount(async () => {
		await loadCharts();
		await loadRunsList();

		// Check for pre-selected chart from URL
		const chartParam = page.url.searchParams.get('chart');
		const taskParam = page.url.searchParams.get('task');
		
		if (chartParam) {
			selectedCharts = [chartParam];
			// Load tasks for the selected chart
			await loadTasksForCharts([chartParam]);
			
			// If a specific task is requested, pre-select it and expand the chart
			if (taskParam) {
				selectedTasks = {
					[chartParam]: [taskParam]
				};
				expandedChartTasks = {
					[chartParam]: true
				};
				// Show configuration panel so user can see the selection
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
		await runBenchmark(chartIds, taskIds, inputTypes);
	}

	async function handleLoadRun(runId: string) {
		loadingRunId = runId;
		try {
			await loadRun(runId);
			showHistory = false;
		} finally {
			loadingRunId = null;
		}
	}

	async function handleDeleteRun(runId: string) {
		if (!confirm(`Delete run "${runId}"? This cannot be undone.`)) return;
		
		deletingRunId = runId;
		try {
			await deleteRun(runId);
		} finally {
			deletingRunId = null;
		}
	}

	function getResultIcon(result: TaskResult) {
		if (result.status === 'running') return Loader2;
		if (result.status === 'error') return X;
		// Use effective score to determine icon
		if (result.score_source === 'manual' || result.score_source === 'automatic') {
			const effectiveScore = result.effective_score ?? 0;
			const effectiveMax = result.effective_max_score ?? 100;
			if (effectiveMax > 0 && effectiveScore / effectiveMax >= 0.6) {
				return Check;
			}
		}
		if (result.evaluation?.correct) return Check;
		return X;
	}

	function getResultColor(result: TaskResult) {
		if (result.status === 'running') return 'var(--color-aurora-amber)';
		if (result.status === 'error') return 'var(--color-aurora-pink)';
		// Use effective score to determine color
		if (result.score_source === 'manual' || result.score_source === 'automatic') {
			const effectiveScore = result.effective_score ?? 0;
			const effectiveMax = result.effective_max_score ?? 100;
			if (effectiveMax > 0 && effectiveScore / effectiveMax >= 0.6) {
				return 'var(--color-aurora-green)';
			}
			return 'var(--color-aurora-pink)';
		}
		if (result.evaluation?.correct) return 'var(--color-aurora-green)';
		return 'var(--color-aurora-pink)';
	}


	function openManualEvalModal(result: TaskResult) {
		manualEvalModalTask = result;
	}

	function closeManualEvalModal() {
		manualEvalModalTask = null;
	}

	function getManualEvalScore(result: TaskResult): { score: number; maxScore: number } | null {
		const evalResult = result.manual_evaluation?.manual_evaluation_result;
		if (evalResult && typeof evalResult.score === 'number') {
			return {
				score: evalResult.score,
				maxScore: evalResult.max_score ?? 100
			};
		}
		return null;
	}

	function getScoreSourceLabel(source: string | undefined): string {
		switch (source) {
			case 'manual':
				return 'Manual';
			case 'automatic':
				return 'Auto';
			case 'none':
			default:
				return 'Pending';
		}
	}

	function getScoreSourceColor(source: string | undefined): string {
		switch (source) {
			case 'manual':
				return 'var(--color-aurora-purple)';
			case 'automatic':
				return 'var(--color-aurora-cyan)';
			case 'none':
			default:
				return 'var(--color-aurora-amber)';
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

	function openRevisitModal() {
		const modelName = benchmarkState.modelInfo?.model_name ?? 'unknown';
		revisitForm = {
			studyName: `benchmark-study-${benchmarkState.runId ?? 'export'}`,
			title: `LLM Chart Benchmark Evaluation: ${modelName}`,
			authors: 'LLMChartBench',
			description: `Human evaluation of LLM chart benchmark results for ${modelName}`,
			organizations: 'University of Utah',
			contactEmail: 'rahat.zaman@utah.edu'
		};
		showRevisitModal = true;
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

	const progressPercentage = $derived(Math.round(benchmarkState.progress * 100));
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
					onclick={resetBenchmark}
					class="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-400 hover:bg-red-500/20"
				>
					<Square class="h-4 w-4" />
					Stop
				</button>
			{:else}
				{#if benchmarkState.results.length > 0}
					<button
						onclick={resetBenchmark}
						class="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/60 hover:bg-white/10 hover:text-white"
					>
						<RotateCcw class="h-4 w-4" />
						Reset
					</button>
				{/if}
				{#if benchmarkState.results.length > 0 && benchmarkState.runId}
					<button
						onclick={openRevisitModal}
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
													<span
														class="flex-shrink-0 rounded-full px-1.5 py-0.5 text-[10px]"
														style="background: {getDifficultyColor(task.difficulty)}20; color: {getDifficultyColor(task.difficulty)}"
													>
														{task.difficulty}
													</span>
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
						<span class="font-medium text-white">Initializing...</span>
					{:else if benchmarkState.status === 'running'}
						<Loader2 class="h-5 w-5 animate-spin text-[var(--color-aurora-cyan)]" />
						<span class="font-medium text-white">
							Running: {benchmarkState.currentTask?.chart_id} / {benchmarkState.currentTask?.task_id}
						</span>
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
					<span class="text-sm text-white/40">{progressPercentage}%</span>
				</div>
			</div>

			<!-- Progress Bar -->
			<div class="relative h-2 overflow-hidden rounded-full bg-white/10">
				<div
					class="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] transition-all duration-300"
					style="width: {progressPercentage}%"
				></div>
				{#if benchmarkState.status === 'running'}
					<div class="absolute inset-0 animate-pulse bg-white/10"></div>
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

	<!-- Summary Cards -->
	{#if benchmarkState.summary}
		<div class="grid gap-4 md:grid-cols-5">
			<div class="glass rounded-xl p-4">
				<p class="text-sm text-white/40">Accuracy</p>
				<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-green)]">
					{(benchmarkState.summary.accuracy * 100).toFixed(1)}%
				</p>
				<p class="text-xs text-white/30">
					{benchmarkState.summary.correct}/{benchmarkState.summary.tasks_with_scores ?? benchmarkState.summary.completed} correct
				</p>
			</div>
			<div class="glass rounded-xl p-4">
				<p class="text-sm text-white/40">Score</p>
				<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-cyan)]">
					{benchmarkState.summary.score_percentage.toFixed(1)}%
				</p>
				<p class="text-xs text-white/30">
					{benchmarkState.summary.total_score.toFixed(1)}/{benchmarkState.summary.max_score}
				</p>
			</div>
			<div class="glass rounded-xl p-4">
				<p class="text-sm text-white/40">Q&A Tasks</p>
				<p class="mt-1 text-2xl font-bold text-white">
					{benchmarkState.summary.qa_tasks}
				</p>
			</div>
			<div class="glass rounded-xl p-4">
				<p class="text-sm text-white/40">Annotation Tasks</p>
				<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-purple)]">
					{benchmarkState.summary.annotation_tasks}
				</p>
			</div>
			<div class="glass rounded-xl p-4">
				<p class="text-sm text-white/40">Pending Manual</p>
				<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-amber)]">
					{benchmarkState.summary.tasks_pending_manual ?? 0}
				</p>
				<p class="text-xs text-white/30">
					awaiting evaluation
				</p>
			</div>
		</div>
	{/if}

	<!-- Results List -->
	{#if benchmarkState.results.length > 0}
		<div class="glass rounded-xl">
			<div class="border-b border-white/10 p-4">
				<h2 class="font-semibold text-white">Results ({benchmarkState.results.length})</h2>
			</div>
			<div class="divide-y divide-white/5">
				{#each benchmarkState.results as result}
					{@const Icon = getResultIcon(result)}
					<div class="p-4">
						<button
							onclick={() => (expandedResult = expandedResult === result.task_id ? null : result.task_id)}
							class="flex w-full items-center justify-between text-left"
						>
							<div class="flex items-center gap-4">
								<div
									class="flex h-10 w-10 items-center justify-center rounded-lg"
									style="background: {getResultColor(result)}20"
								>
									<Icon
										class="h-5 w-5 {result.status === 'running' ? 'animate-spin' : ''}"
										style="color: {getResultColor(result)}"
									/>
								</div>
								<div>
									<div class="flex items-center gap-2">
										<span class="font-medium text-white">{result.task_id}</span>
										{#if result.task_type === 'annotation'}
											<Sparkles class="h-4 w-4 text-[var(--color-aurora-purple)]" />
										{:else}
											<FileQuestionMark class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
										{/if}
									</div>
									<div class="flex items-center gap-2 mt-0.5">
										<span class="text-sm text-white/40">{result.chart_id}</span>
										<span class="text-white/20">•</span>
										<span class="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/50">
											<span class="text-white/30">in:</span>
											<span class="text-[var(--color-aurora-cyan)]">{getInputFormat(result)}</span>
										</span>
										<span class="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/50">
											<span class="text-white/30">out:</span>
											<span class="text-[var(--color-aurora-purple)]">{getOutputFormat(result)}</span>
										</span>
									</div>
								</div>
							</div>
							<div class="flex items-center gap-4">
								{#if result.duration_seconds}
									<span class="text-xs text-white/40">
										{result.duration_seconds.toFixed(1)}s
									</span>
								{/if}
								<!-- Score source indicator -->
								<span
									class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
									style="background: {getScoreSourceColor(result.score_source)}20; color: {getScoreSourceColor(result.score_source)}"
								>
									{#if result.score_source === 'manual'}
										<User class="h-3 w-3" />
									{:else if result.score_source === 'automatic'}
										<Zap class="h-3 w-3" />
									{:else}
										<ClipboardCheck class="h-3 w-3" />
									{/if}
									{getScoreSourceLabel(result.score_source)}
								</span>
								<!-- Effective score display -->
								{#if result.score_source !== 'none' && result.effective_score !== undefined}
									<span class="text-sm text-white/60">
										{result.effective_score.toFixed(1)}/{result.effective_max_score}
									</span>
								{:else if typeof result.evaluation?.score === 'number'}
									<span class="text-sm text-white/40">
										{result.evaluation.score.toFixed(1)}/{result.evaluation.max_score}
									</span>
								{/if}
								<ChevronRight
									class="h-5 w-5 text-white/40 transition-transform {expandedResult === result.task_id ? 'rotate-90' : ''}"
								/>
							</div>
						</button>

						{#if expandedResult === result.task_id}
							{@const manualScore = getManualEvalScore(result)}
							<div class="mt-4 space-y-4 border-t border-white/10 pt-4">
								<!-- Manual Evaluation Button -->
								<div class="manual-eval-section">
									<button
										type="button"
										onclick={() => openManualEvalModal(result)}
										class="flex w-full items-center justify-between rounded-lg bg-[var(--color-aurora-purple)]/10 p-4 transition-colors hover:bg-[var(--color-aurora-purple)]/20"
									>
										<div class="flex items-center gap-3">
											<div class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-purple)]/20">
												<ClipboardCheck class="h-5 w-5 text-[var(--color-aurora-purple)]" />
											</div>
											<div>
												<span class="text-sm font-medium text-white">Manual Evaluation</span>
												<p class="text-xs text-white/40">
													{#if manualScore}
														Score: {manualScore.score.toFixed(1)}/{manualScore.maxScore}
													{:else}
														Click to evaluate this task
													{/if}
												</p>
											</div>
										</div>
										<div class="flex items-center gap-2">
											{#if manualScore}
												<span class="rounded-full bg-[var(--color-aurora-green)]/20 px-3 py-1 text-xs font-medium text-[var(--color-aurora-green)]">
													Submitted
												</span>
											{:else}
												<span class="rounded-full bg-[var(--color-aurora-amber)]/20 px-3 py-1 text-xs font-medium text-[var(--color-aurora-amber)]">
													Pending
												</span>
											{/if}
											<ChevronRight class="h-5 w-5 text-white/40" />
										</div>
									</button>
								</div>

								<!-- Prompt -->
								<div>
									<p class="mb-1 text-xs font-medium uppercase tracking-wider text-white/30">Prompt</p>
									<p class="text-sm text-white/60">{result.prompt}</p>
								</div>

								<!-- Inputs Used -->
								<div>
									<p class="mb-1 text-xs font-medium uppercase tracking-wider text-white/30">Inputs</p>
									<div class="flex gap-2">
										{#each result.inputs_used as input}
											<span class="rounded bg-white/10 px-2 py-0.5 text-xs text-white/60">{input}</span>
										{/each}
									</div>
								</div>

								<!-- Model Output -->
								<div>
									<p class="mb-1 text-xs font-medium uppercase tracking-wider text-white/30">Model Output</p>
									
									{#if isImageAnnotationTask(result)}
										{@const annotatedImageUrl = getAnnotatedImageUrl(result)}
										{#if annotatedImageUrl}
											<!-- Show the rendered annotated image prominently for image tasks -->
											<div class="mb-4">
												<div class="rounded-lg border border-[var(--color-aurora-purple)]/30 bg-[var(--color-aurora-purple)]/5 p-4">
													<div class="flex items-center gap-2 mb-3">
														<Image class="h-4 w-4 text-[var(--color-aurora-purple)]" />
														<span class="text-sm font-medium text-[var(--color-aurora-purple)]">Generated Image Output</span>
													</div>
													<div class="rounded-lg overflow-hidden bg-black/20 p-2">
														<img
															src={annotatedImageUrl}
															alt="Annotated chart output"
															class="w-full h-auto max-h-96 object-contain rounded bg-white"
															use:lightbox
														/>
													</div>
												</div>
											</div>
											
											<!-- Show raw output in collapsible section (only if it's not just the image marker) -->
											{#if result.model_output && result.model_output !== '[IMAGE_OUTPUT]'}
												<details class="group">
													<summary class="cursor-pointer text-xs text-white/40 hover:text-white/60 flex items-center gap-1">
														<ChevronRight class="h-3 w-3 group-open:rotate-90 transition-transform" />
														Show raw model output (annotation instructions)
													</summary>
													<pre class="mt-2 max-h-48 overflow-auto rounded-lg bg-black/20 p-3 text-xs"><code class="text-white/60">{result.model_output}</code></pre>
												</details>
											{/if}
										{:else if result.model_output === '[IMAGE_OUTPUT]'}
											<!-- Image was generated but failed to save/load -->
											<div class="rounded-lg border border-[var(--color-aurora-amber)]/30 bg-[var(--color-aurora-amber)]/5 p-4">
												<p class="text-sm text-[var(--color-aurora-amber)]">Image was generated but could not be loaded. Check the processing steps for more details.</p>
											</div>
										{:else}
											<!-- No annotated image available, show raw output -->
											<pre class="max-h-64 overflow-auto rounded-lg bg-black/20 p-3 text-xs"><code class="text-white/60">{result.model_output}</code></pre>
										{/if}
									{:else}
										<!-- Regular text output for non-image tasks -->
										<pre class="max-h-64 overflow-auto rounded-lg bg-black/20 p-3 text-xs"><code class="text-white/60">{result.model_output}</code></pre>
									{/if}
								</div>

								<!-- Processing Steps (for any task with processing steps) -->
								{#if result.processing_steps && result.processing_steps.length > 0}
									<div>
										<div class="mb-2 flex items-center gap-2">
											<Layers class="h-4 w-4 text-[var(--color-aurora-purple)]" />
											<p class="text-xs font-medium uppercase tracking-wider text-white/30">
												Processing Pipeline ({result.processing_steps.length} steps)
											</p>
										</div>
										<div class="space-y-2">
											{#each result.processing_steps as step, stepIndex}
												{@const StepIcon = getStepStatusIcon(step.status)}
												{@const stepColor = getStepStatusColor(step.status)}
												{@const hasImages = step.images && Object.keys(step.images).length > 0}
												{@const hasData = step.data && Object.keys(step.data).length > 0}
												{@const isExpanded = isStepExpanded(result.task_id, stepIndex)}
												<div class="rounded-lg border border-white/10 bg-white/5 overflow-hidden">
													<!-- Step Header -->
													<button
														onclick={() => toggleStep(result.task_id, stepIndex)}
														class="flex w-full items-center gap-3 p-3 hover:bg-white/5 transition-colors"
													>
														<div
															class="flex h-6 w-6 items-center justify-center rounded-full"
															style="background: {stepColor}20"
														>
															<StepIcon class="h-3.5 w-3.5" style="color: {stepColor}" />
														</div>
														<div class="flex-1 text-left">
															<div class="flex items-center gap-2">
																<span class="text-sm font-medium text-white">{step.name.replace(/_/g, ' ')}</span>
																{#if step.duration_ms}
																	<span class="flex items-center gap-1 text-xs text-white/30">
																		<Clock class="h-3 w-3" />
																		{formatDuration(step.duration_ms)}
																	</span>
																{/if}
																{#if hasImages}
																	<span class="flex items-center gap-1 text-xs text-[var(--color-aurora-cyan)]">
																		<Image class="h-3 w-3" />
																		{Object.keys(step.images).length}
																	</span>
																{/if}
															</div>
															<p class="text-xs text-white/40 mt-0.5">{step.description}</p>
														</div>
														{#if isExpanded}
															<ChevronUp class="h-4 w-4 text-white/40" />
														{:else}
															<ChevronDown class="h-4 w-4 text-white/40" />
														{/if}
													</button>

													<!-- Step Details (Expanded) -->
													{#if isExpanded}
														<div class="border-t border-white/10 p-3 space-y-3">
															<!-- Step Data -->
															{#if hasData}
																<div>
																	<p class="text-xs font-medium text-white/30 mb-2">Data</p>
																	<div class="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
																		{#each Object.entries(step.data) as [key, value]}
																			<div class="rounded bg-black/20 p-2">
																				<p class="text-xs text-white/40 font-mono">{key}</p>
																				{#if typeof value === 'object' && value !== null}
																					<pre class="text-xs text-white/60 mt-1 overflow-auto max-h-32"><code>{formatDataValue(value)}</code></pre>
																				{:else}
																					<p class="text-sm text-white/80 font-mono mt-0.5">{formatDataValue(value)}</p>
																				{/if}
																			</div>
																		{/each}
																	</div>
																</div>
															{/if}

															<!-- Step Images -->
															{#if hasImages}
																<div>
																	<p class="text-xs font-medium text-white/30 mb-2">Images</p>
																	<div class="grid gap-3 md:grid-cols-2">
																		{#each Object.entries(step.images) as [imageKey, imageData]}
																			{@const isImageExpanded = isStepImageExpanded(result.task_id, stepIndex, imageKey)}
																			{#if imageData}
																				<div class="rounded-lg border border-white/10 overflow-hidden">
																					<button
																						onclick={() => toggleStepImage(result.task_id, stepIndex, imageKey)}
																						class="flex w-full items-center justify-between p-2 bg-white/5 hover:bg-white/10 transition-colors"
																					>
																						<span class="text-xs font-medium text-white/60">{imageKey.replace(/_/g, ' ')}</span>
																						{#if isImageExpanded}
																							<EyeOff class="h-3.5 w-3.5 text-white/40" />
																						{:else}
																							<Eye class="h-3.5 w-3.5 text-white/40" />
																						{/if}
																					</button>
																					{#if isImageExpanded}
																						<div class="p-2 bg-black/30">
																							<img
																								src={getStepImageUrl(imageData)}
																								alt={imageKey}
																								class="w-full h-auto rounded"
																								use:lightbox
																							/>
																						</div>
																					{/if}
																				</div>
																			{/if}
																		{/each}
																	</div>
																</div>
															{/if}
														</div>
													{/if}
												</div>
											{/each}
										</div>
									</div>
								{/if}

								<!-- Automatic Evaluation -->
								{#if result.evaluation}
									<div>
										<div class="flex items-center gap-2 mb-2">
											<Zap class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
											<p class="text-xs font-medium uppercase tracking-wider text-white/30">Automatic Evaluation</p>
											{#if result.score_source === 'automatic'}
												<span class="rounded-full bg-[var(--color-aurora-cyan)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-cyan)]">
													Active
												</span>
											{:else if result.score_source === 'manual'}
												<span class="rounded-full bg-white/10 px-2 py-0.5 text-xs text-white/40">
													Overridden
												</span>
											{/if}
										</div>
										{#if result.evaluation.subscores}
											<div class="grid gap-2 md:grid-cols-5">
												{#each Object.entries(result.evaluation.subscores as Record<string, number>) as [name, score]}
													<div class="rounded-lg bg-white/5 p-2 text-center">
														<p class="text-xs text-white/40 capitalize">{name}</p>
														<p class="text-sm font-medium text-white">{(Number(score) * 100).toFixed(0)}%</p>
													</div>
												{/each}
											</div>
										{/if}
										{#if result.evaluation.explanation}
											<p class="mt-2 text-sm text-white/40">{result.evaluation.explanation}</p>
										{/if}
									</div>
								{/if}

								<!-- Error -->
								{#if result.error}
									<div class="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
										{result.error}
									</div>
								{/if}
							</div>
						{/if}
					</div>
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
						placeholder="my-benchmark-study"
					/>
					<p class="mt-1 text-[10px] text-white/30">Used as the directory name in the ZIP</p>
				</div>

				<div>
					<label for="rv-title" class="mb-1 block text-xs font-medium text-white/60">Title</label>
					<input
						id="rv-title"
						type="text"
						bind:value={revisitForm.title}
						class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
						placeholder="LLM Chart Benchmark Evaluation"
					/>
				</div>

				<div class="grid grid-cols-2 gap-4">
					<div>
						<label for="rv-authors" class="mb-1 block text-xs font-medium text-white/60">Authors</label>
						<input
							id="rv-authors"
							type="text"
							bind:value={revisitForm.authors}
							class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
							placeholder="Author 1, Author 2"
						/>
						<p class="mt-1 text-[10px] text-white/30">Comma-separated</p>
					</div>
					<div>
						<label for="rv-orgs" class="mb-1 block text-xs font-medium text-white/60">Organizations</label>
						<input
							id="rv-orgs"
							type="text"
							bind:value={revisitForm.organizations}
							class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
							placeholder="University of Utah"
						/>
						<p class="mt-1 text-[10px] text-white/30">Comma-separated</p>
					</div>
				</div>

				<div>
					<label for="rv-desc" class="mb-1 block text-xs font-medium text-white/60">Description</label>
					<textarea
						id="rv-desc"
						rows="2"
						bind:value={revisitForm.description}
						class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50 resize-none"
						placeholder="Human evaluation of LLM chart benchmark results"
					></textarea>
				</div>

				<div>
					<label for="rv-email" class="mb-1 block text-xs font-medium text-white/60">Contact Email</label>
					<input
						id="rv-email"
						type="email"
						bind:value={revisitForm.contactEmail}
						class="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
						placeholder="contact@example.com"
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
						disabled={!revisitForm.studyName.trim() || downloadingStudy}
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
