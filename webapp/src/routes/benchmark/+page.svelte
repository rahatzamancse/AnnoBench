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
		XCircle
	} from 'lucide-svelte';
	import {
		benchmarkState,
		llmConfigState,
		chartsState,
		loadCharts,
		loadTasksForCharts,
		runBenchmark,
		resetBenchmark,
		type TaskResult,
		type ProcessingStep,
		type TaskInfo
	} from '$lib/stores.svelte';
	import { API_BASE, getDifficultyColor } from '$lib/utils';

	let selectedCharts = $state<string[]>([]);
	let selectedTasks = $state<Record<string, string[]>>({});
	let expandedChartTasks = $state<Set<string>>(new Set());
	let inputTypes = $state<string[]>(['vegalite']);
	let showConfig = $state(false);
	let expandedResult = $state<string | null>(null);
	let expandedSteps = $state<Set<string>>(new Set());
	let expandedStepImages = $state<Set<string>>(new Set());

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

	function formatDataValue(value: unknown): string {
		if (value === null || value === undefined) return 'null';
		if (typeof value === 'object') {
			return JSON.stringify(value, null, 2);
		}
		return String(value);
	}

	onMount(async () => {
		await loadCharts();

		// Check for pre-selected chart from URL
		const chartParam = page.url.searchParams.get('chart');
		if (chartParam) {
			selectedCharts = [chartParam];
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
		const newSet = new Set(expandedChartTasks);
		if (newSet.has(chartId)) {
			newSet.delete(chartId);
		} else {
			newSet.add(chartId);
		}
		expandedChartTasks = newSet;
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
		expandedChartTasks = new Set();
	}

	function getSelectedTaskIds(): string[] | undefined {
		const allSelectedTasks = Object.values(selectedTasks).flat();
		return allSelectedTasks.length > 0 ? allSelectedTasks : undefined;
	}

	async function startBenchmark() {
		const chartIds = selectedCharts.length > 0 ? selectedCharts : undefined;
		const taskIds = getSelectedTaskIds();
		await runBenchmark(chartIds, taskIds, inputTypes);
	}

	function getResultIcon(result: TaskResult) {
		if (result.status === 'running') return Loader2;
		if (result.status === 'error') return X;
		if (result.evaluation?.correct) return Check;
		return X;
	}

	function getResultColor(result: TaskResult) {
		if (result.status === 'running') return 'var(--color-aurora-amber)';
		if (result.status === 'error') return 'var(--color-aurora-pink)';
		if (result.evaluation?.correct) return 'var(--color-aurora-green)';
		return 'var(--color-aurora-pink)';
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
				<button
					onclick={startBenchmark}
					disabled={!llmConfigState.api_key && llmConfigState.provider === 'openai'}
					class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-6 py-2 text-sm font-medium text-white transition-all hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50"
				>
					<Play class="h-4 w-4" />
					Run Benchmark
				</button>
			{/if}
		</div>
	</div>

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
						{#each selectedCharts as chartId}
							{@const chartTasks = chartsState.tasksByChart[chartId] || []}
							{@const selectedChartTasks = selectedTasks[chartId] || []}
							{@const isExpanded = expandedChartTasks.has(chartId)}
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
											{chartTasks.length} tasks
											{#if selectedChartTasks.length > 0}
												• <span class="text-[var(--color-aurora-cyan)]">{selectedChartTasks.length} selected</span>
											{/if}
										</span>
									</div>
									{#if chartsState.tasksLoading}
										<Loader2 class="h-4 w-4 animate-spin text-white/40" />
									{:else if isExpanded}
										<ChevronDown class="h-4 w-4 text-white/40" />
									{:else}
										<ChevronRight class="h-4 w-4 text-white/40" />
									{/if}
								</button>

								<!-- Task List (Expanded) -->
								{#if isExpanded && chartTasks.length > 0}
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
											{#each chartTasks as task}
												{@const isTaskSelected = selectedChartTasks.includes(task.task_id)}
												<button
													onclick={() => toggleTask(chartId, task.task_id)}
													class="flex items-center gap-2 rounded-lg border p-2 text-left transition-all
														{isTaskSelected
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
													{#if isTaskSelected}
														<Check class="h-3.5 w-3.5 flex-shrink-0 text-[var(--color-aurora-purple)]" />
													{/if}
												</button>
											{/each}
										</div>
									</div>
								{:else if isExpanded && !chartsState.tasksLoading}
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
					{:else if benchmarkState.status === 'error'}
						<CircleAlert class="h-5 w-5 text-[var(--color-aurora-pink)]" />
						<span class="font-medium text-white">Error</span>
					{/if}
				</div>
				<span class="text-sm text-white/40">{progressPercentage}%</span>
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
		<div class="grid gap-4 md:grid-cols-4">
			<div class="glass rounded-xl p-4">
				<p class="text-sm text-white/40">Accuracy</p>
				<p class="mt-1 text-2xl font-bold text-[var(--color-aurora-green)]">
					{(benchmarkState.summary.accuracy * 100).toFixed(1)}%
				</p>
				<p class="text-xs text-white/30">
					{benchmarkState.summary.correct}/{benchmarkState.summary.completed} correct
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
									<p class="text-sm text-white/40">{result.chart_id}</p>
								</div>
							</div>
							<div class="flex items-center gap-4">
								{#if result.evaluation?.score !== undefined}
									<span class="text-sm text-white/60">
										{result.evaluation.score.toFixed(1)}/{result.evaluation.max_score}
									</span>
								{/if}
								<ChevronRight
									class="h-5 w-5 text-white/40 transition-transform {expandedResult === result.task_id ? 'rotate-90' : ''}"
								/>
							</div>
						</button>

						{#if expandedResult === result.task_id}
							<div class="mt-4 space-y-4 border-t border-white/10 pt-4">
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
									<pre class="max-h-64 overflow-auto rounded-lg bg-black/20 p-3 text-xs"><code class="text-white/60">{result.model_output}</code></pre>
								</div>

								<!-- Processing Steps (for annotation tasks) -->
								{#if result.task_type === 'annotation' && result.processing_steps && result.processing_steps.length > 0}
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
																								src="data:image/png;base64,{imageData}"
																								alt={imageKey}
																								class="w-full h-auto rounded"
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

								<!-- Evaluation -->
								{#if result.evaluation}
									<div>
										<p class="mb-2 text-xs font-medium uppercase tracking-wider text-white/30">Evaluation</p>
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
			{#if !llmConfigState.api_key && llmConfigState.provider === 'openai'}
				<div class="inline-flex items-center gap-2 rounded-lg bg-amber-500/10 px-4 py-2 text-sm text-amber-400">
					<CircleAlert class="h-4 w-4" />
					Please configure your API key in <a href="/settings" class="underline">Settings</a>
				</div>
			{/if}
		</div>
	{/if}
</div>

