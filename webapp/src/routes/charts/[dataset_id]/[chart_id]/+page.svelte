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
		Award,
		Gauge,
		FileOutput,
		Eye,
		EyeOff,
		Play,
		History,
		Loader2,
		Clock
	} from 'lucide-svelte';
	import { API_BASE, datasetApiBase, getTagColor, getTagLabel, getTagCategory, getCategoryLabel, groupTags, FILTERABLE_TAGS, lightbox } from '$lib/utils';
	import {
		chartsState,
		datasetsState,
		loadCharts,
		selectDataset,
		submitManualEvaluation,
		type TaskInfo,
		type TaskResult,
		type ManualEvaluationResponse,
		type ChartDescriptionEntry
	} from '$lib/stores.svelte';
	import CodeViewer from '$lib/components/CodeViewer.svelte';
	import ChartRenderer from '$lib/components/ChartRenderer.svelte';
	import TaskResultRow from '$lib/components/TaskResultRow.svelte';
	import ManualEvaluator from '$lib/components/ManualEvaluator.svelte';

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
		timestamp: string;
		duration_seconds: number;
		dataset_id?: string | null;
		task_results: TaskResult[];
	};
	let historyRuns = $state<HistoryRun[]>([]);
	let historyLoading = $state(false);
	let historyError = $state<string | null>(null);
	let manualEvalTask = $state<TaskResult | null>(null);
	let manualEvalRunId = $state<string | null>(null);
	let submittingManualEval = $state<string | null>(null);

	// Formats that can be rendered as charts
	const renderableFormats = ['svg', 'vegalite', 'vega', 'd3', 'ggplot2'] as const;
	type RenderableFormat = (typeof renderableFormats)[number];

	function isRenderable(format: string): format is RenderableFormat {
		return renderableFormats.includes(format as RenderableFormat);
	}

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
			historyRuns = data.runs ?? [];
		} catch (e) {
			historyError = e instanceof Error ? e.message : 'Unknown error';
			historyRuns = [];
		} finally {
			historyLoading = false;
		}
	}

	function formatTimestamp(ts: string): string {
		try {
			return new Date(ts).toLocaleString();
		} catch {
			return ts;
		}
	}

	function formatSeconds(seconds: number | null | undefined): string {
		if (seconds === null || seconds === undefined) return '-';
		if (seconds < 60) return `${seconds.toFixed(1)}s`;
		const minutes = Math.floor(seconds / 60);
		const secs = seconds % 60;
		return `${minutes}m ${secs.toFixed(0)}s`;
	}

	function openManualEval(result: TaskResult, runId: string) {
		manualEvalTask = result;
		manualEvalRunId = runId;
	}

	function closeManualEvalModal() {
		manualEvalTask = null;
		manualEvalRunId = null;
	}

	async function handleManualEvalSubmit(
		result: TaskResult,
		runId: string,
		responses: ManualEvaluationResponse[],
		notes?: string
	) {
		const key = `${result.chart_id}-${result.task_id}-${runId}`;
		submittingManualEval = key;
		try {
			const submitResult = await submitManualEvaluation(
				runId,
				result.chart_id,
				result.task_id,
				responses,
				undefined,
				notes
			);
			if (submitResult.success) {
				closeManualEvalModal();
				await loadHistoryRuns();
			}
		} finally {
			submittingManualEval = null;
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

	function getCodeLanguage(format: string): 'javascript' | 'json' | 'r' | 'xml' | 'text' {
		switch (format) {
			case 'vegalite':
			case 'vega':
				return 'json';
			case 'd3':
				return 'javascript';
			case 'ggplot2':
				return 'r';
			case 'svg':
				return 'xml';
			default:
				return 'text';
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

	const allTaskTags = $derived(() => {
		const s = new Set<string>();
		for (const t of tasks) {
			for (const tag of t.tags ?? []) s.add(tag);
		}
		return s;
	});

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
				class="mt-4 rounded-lg bg-[var(--bg-hover)] px-4 py-2 text-[var(--text-primary)] hover:bg-white/20"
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
								language={getCodeLanguage(selectedFormat)}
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
							language={getCodeLanguage(selectedFormat)}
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

			<!-- Tag Filters -->
			{#if tasks.length > 0}
				{@const available = allTaskTags()}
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
					{#each FILTERABLE_TAGS as group}
						{@const hasAny = group.tags.some(t => available.has(t))}
						{#if hasAny}
							<div class="flex flex-wrap items-center gap-2">
								<span class="text-[11px] text-[var(--text-muted)] w-24 shrink-0">{getCategoryLabel(group.category)}</span>
								{#each group.tags as tag}
									{#if available.has(tag)}
										<button
											onclick={() => toggleTaskTag(tag)}
											class="rounded-full px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer {selectedTaskTags.has(tag) ? 'ring-1 ring-white/40' : ''}"
											style="background: {getTagColor(tag)}{selectedTaskTags.has(tag) ? '30' : '12'}; color: {getTagColor(tag)}; opacity: {selectedTaskTags.has(tag) ? 1 : 0.7}"
										>
											{getTagLabel(tag)}
										</button>
									{/if}
								{/each}
							</div>
						{/if}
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
										<span class="flex items-center gap-1 rounded-full bg-[var(--bg-hover)] px-2 py-0.5 text-xs text-[var(--text-primary)]/50">
											<Award class="h-3 w-3" />
											{task.points} pts
										</span>
									</div>
									<div class="flex flex-wrap items-center gap-1">
										{#each groupTags(task.tags) as group}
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
									<div class="flex items-center gap-2">
										{#if task.output_format}
											<span class="flex items-center gap-1.5 rounded-full bg-[var(--color-aurora-cyan)]/15 px-2.5 py-1 text-xs font-medium text-[var(--color-aurora-cyan)]">
												<FileOutput class="h-3 w-3" />
												{task.output_format}
											</span>
										{/if}
										<a
											href="/benchmark?dataset={datasetId}&chart={chartId}&task={task.task_id}"
											class="text-[var(--color-aurora-cyan)] hover:text-[var(--color-aurora-cyan)]/80 transition-colors"
											title="Run this task"
										>
											<Play class="h-4 w-4" />
										</a>
									</div>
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
										<span class="flex items-center gap-1 rounded-full bg-[var(--bg-hover)] px-2 py-0.5 text-xs text-[var(--text-primary)]/50">
											<Award class="h-3 w-3" />
											{task.points} pts
										</span>
									</div>
									<div class="flex flex-wrap items-center gap-1">
										{#each groupTags(task.tags) as group}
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
									<div class="flex items-center gap-2">
										{#if task.output_format}
											<span class="flex items-center gap-1.5 rounded-full bg-[var(--color-aurora-purple)]/15 px-2.5 py-1 text-xs font-medium text-[var(--color-aurora-purple)]">
												<FileOutput class="h-3 w-3" />
												{task.output_format}
											</span>
										{/if}
										<a
											href="/benchmark?dataset={datasetId}&chart={chartId}&task={task.task_id}"
											class="text-[var(--color-aurora-purple)] hover:text-[var(--color-aurora-purple)]/80 transition-colors"
											title="Run this task"
										>
											<Play class="h-4 w-4" />
										</a>
									</div>
								</div>
							</div>
						{/each}
					</div>
				</div>
			{/if}
		</div>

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
						class="ml-3 rounded-lg bg-[var(--bg-hover)] px-3 py-1 text-[var(--text-primary)] hover:bg-white/20"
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
							<div class="divide-y divide-white/5">
								{#each run.task_results as tr (tr.task_id)}
									<TaskResultRow
										result={tr}
										runId={run.run_id}
										chartApiBase={chartApiBase}
										showChartId={false}
										onOpenManualEval={(r) => openManualEval(r, run.run_id)}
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
{#if manualEvalTask && manualEvalRunId}
	{@const modalTask = manualEvalTask}
	{@const modalKey = `${modalTask.chart_id}-${modalTask.task_id}-${manualEvalRunId}`}
	<ManualEvaluator
		questions={modalTask.manual_evaluation_questions || []}
		existingResponses={modalTask.manual_evaluation?.manual_evaluation_result?.responses || null}
		existingNotes={modalTask.manual_evaluation?.manual_evaluation_result?.notes || ''}
		onSubmit={(responses, notes) => handleManualEvalSubmit(modalTask, manualEvalRunId!, responses, notes)}
		onCancel={closeManualEvalModal}
		disabled={submittingManualEval === modalKey}
		taskInfo={{
			chartId: modalTask.chart_id,
			taskId: modalTask.task_id,
			taskType: modalTask.task_type
		}}
		taskResult={modalTask}
		runId={manualEvalRunId}
	/>
{/if}
