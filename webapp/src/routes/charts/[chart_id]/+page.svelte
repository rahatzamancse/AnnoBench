<script lang="ts">
	import { page } from '$app/state';
	import {
		ArrowLeft,
		Image,
		Code,
		FileBraces,
		Sparkles,
		FileQuestionMark,
		ChevronRight,
		Target,
		Award,
		Gauge,
		FileOutput,
		Eye,
		EyeOff,
		Play
	} from 'lucide-svelte';
	import { datasetApiBase, getDifficultyColor, lightbox } from '$lib/utils';
	import { datasetsState, type TaskInfo } from '$lib/stores.svelte';
	import CodeViewer from '$lib/components/CodeViewer.svelte';
	import ChartRenderer from '$lib/components/ChartRenderer.svelte';

	let chartId = $derived(page.params.chart_id);
	let chartApiBase = $derived(datasetsState.selectedDatasetId ? datasetApiBase(datasetsState.selectedDatasetId) : '');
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

	// Formats that can be rendered as charts
	const renderableFormats = ['svg', 'vegalite', 'vega', 'd3', 'ggplot2'] as const;
	type RenderableFormat = (typeof renderableFormats)[number];

	function isRenderable(format: string): format is RenderableFormat {
		return renderableFormats.includes(format as RenderableFormat);
	}

	// Load chart data when chartApiBase changes (dataset selection or page mount)
	$effect(() => {
		if (chartApiBase) {
			loadChartData();
		}
	});

	async function loadChartData() {
		if (!chartApiBase) return;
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

	const qaTasks = $derived(tasks.filter(t => t.task_type !== 'annotation'));
	const annotationTasks = $derived(tasks.filter(t => t.task_type === 'annotation'));
</script>

<div class="space-y-6">
	<!-- Breadcrumb -->
	<div class="flex items-center gap-2 text-sm text-white/40">
		<a href="/charts" class="flex items-center gap-1 hover:text-white">
			<ArrowLeft class="h-4 w-4" />
			Charts
		</a>
		<ChevronRight class="h-4 w-4" />
		<span class="text-white">{chartId}</span>
	</div>

	{#if loading}
		<div class="glass animate-shimmer h-96 rounded-xl"></div>
	{:else if error}
		<div class="glass rounded-xl p-8 text-center">
			<p class="text-red-400">{error}</p>
			<button
				onclick={() => loadChartData()}
				class="mt-4 rounded-lg bg-white/10 px-4 py-2 text-white hover:bg-white/20"
			>
				Retry
			</button>
		</div>
	{:else if chartData}
		<!-- Chart Header -->
		<div class="glass rounded-xl p-6 flex gap-6">
			<!-- Thumbnail -->
			<div class="hidden sm:block shrink-0">
				<div class="w-48 h-32 rounded-lg overflow-hidden bg-[var(--color-midnight-700)]">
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
					<h1 class="text-2xl font-bold text-white">{chartData.chart_id}</h1>
					<p class="mt-1 text-white/40">
						{chartData.metadata.description || 'No description'}
					</p>
					<div class="mt-3 flex flex-wrap items-center gap-3">
						<span class="rounded-full bg-[var(--color-aurora-cyan)]/20 px-3 py-1 text-sm text-[var(--color-aurora-cyan)]">
							{String(chartData.metadata.chart_type || 'unknown').split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
						</span>
						<span class="text-sm text-white/40">
							{Object.keys(chartData.formats).length} formats available
						</span>
						<span class="text-sm text-white/40">
							{tasks.length} tasks
						</span>
					</div>
				</div>
				<a
					href="/benchmark?chart={chartId}"
					class="shrink-0 inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-4 py-2 text-sm font-medium text-white transition-all hover:scale-105"
				>
					Run Benchmark
					<ChevronRight class="h-4 w-4" />
				</a>
			</div>
		</div>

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
							: 'bg-white/5 text-white/60 hover:bg-white/10 hover:text-white'}"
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
					<div class="bg-[var(--color-midnight-700)] p-4">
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
								: 'bg-white/5 text-white/60 hover:bg-white/10 hover:text-white'}"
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
							<div class="border-b border-white/10 bg-white/5 px-4 py-2">
								<span class="text-xs font-medium uppercase tracking-wider text-white/50">
									Rendered Preview
								</span>
							</div>
							{#key selectedFormat}
								<ChartRenderer
									format={selectedFormat as RenderableFormat}
									chartId={chartId ?? ''}
								/>
							{/key}
						</div>
					{/if}

					<!-- Code View -->
					<div class="glass overflow-hidden rounded-xl">
						<div class="border-b border-white/10 bg-white/5 px-4 py-2">
							<span class="text-xs font-medium uppercase tracking-wider text-white/50">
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
				<h2 class="text-xl font-semibold text-white flex items-center gap-2">
					<Target class="h-5 w-5 text-[var(--color-aurora-purple)]" />
					Tasks ({tasks.length})
				</h2>
				<div class="flex items-center gap-4 text-sm text-white/40">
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

			<!-- Q&A Tasks -->
			{#if qaTasks.length > 0}
				<div class="space-y-3">
					<h3 class="text-sm font-medium text-white/60 flex items-center gap-2">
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
										<span class="font-semibold text-white">{task.task_id}</span>
									</div>
									<div class="flex items-center gap-2">
										<span
											class="rounded-full px-2.5 py-1 text-xs font-medium"
											style="background: {getDifficultyColor(task.difficulty)}20; color: {getDifficultyColor(task.difficulty)}"
										>
											{task.difficulty}
										</span>
										<span class="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs text-white/60">
											<Award class="h-3 w-3" />
											{task.points} pts
										</span>
									</div>
								</div>

								<!-- Description -->
								<p class="text-sm text-white/60">{task.description}</p>

								<!-- Prompt -->
								<div class="rounded-lg bg-white/5 p-3">
									<p class="text-xs font-medium uppercase tracking-wider text-white/30 mb-2">Prompt</p>
									<p class="text-sm text-white/80">{task.prompt}</p>
								</div>

								<!-- Expected Answers -->
								{#if task.expected_answers && task.expected_answers.length > 0}
									<div>
										<p class="text-xs font-medium uppercase tracking-wider text-white/30 mb-2">Expected Answers</p>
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
								<div class="flex items-center justify-between text-xs text-white/40 pt-2 border-t border-white/10">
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
											href="/benchmark?chart={chartId}&task={task.task_id}"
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
					<h3 class="text-sm font-medium text-white/60 flex items-center gap-2">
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
										<span class="font-semibold text-white">{task.task_id}</span>
									</div>
									<div class="flex items-center gap-2">
										<span
											class="rounded-full px-2.5 py-1 text-xs font-medium"
											style="background: {getDifficultyColor(task.difficulty)}20; color: {getDifficultyColor(task.difficulty)}"
										>
											{task.difficulty}
										</span>
										<span class="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs text-white/60">
											<Award class="h-3 w-3" />
											{task.points} pts
										</span>
									</div>
								</div>

								<!-- Description -->
								<p class="text-sm text-white/60">{task.description}</p>

								<!-- Prompt -->
								<div class="rounded-lg bg-white/5 p-3">
									<p class="text-xs font-medium uppercase tracking-wider text-white/30 mb-2">Prompt</p>
									<p class="text-sm text-white/80">{task.prompt}</p>
								</div>

								<!-- Expected Annotations -->
								{#if task.expected_annotations}
									<div>
										<p class="text-xs font-medium uppercase tracking-wider text-white/30 mb-2">Expected Annotations</p>
										<div class="flex flex-wrap gap-2">
											{#if task.expected_annotations.types}
												{#each task.expected_annotations.types as type}
													<span class="rounded-lg bg-[var(--color-aurora-purple)]/10 px-3 py-1.5 text-sm text-[var(--color-aurora-purple)]">
														{type}
													</span>
												{/each}
											{/if}
										</div>
									</div>
								{/if}

								<!-- Evaluation Method & Output Format -->
								<div class="flex items-center justify-between text-xs text-white/40 pt-2 border-t border-white/10">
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
											href="/benchmark?chart={chartId}&task={task.task_id}"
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
	{/if}
</div>
