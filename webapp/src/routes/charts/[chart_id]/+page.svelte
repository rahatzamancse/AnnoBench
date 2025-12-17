<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import {
		ArrowLeft,
		Image,
		Code,
		FileBraces,
		Copy,
		Check,
		Sparkles,
		FileQuestionMark,
		ChevronRight
	} from 'lucide-svelte';
	import { API_BASE, getDifficultyColor, getTaskTypeColor } from '$lib/utils';
	import type { TaskInfo } from '$lib/stores.svelte';

	let chartId = $derived(page.params.chart_id);
	let chartData = $state<{
		chart_id: string;
		metadata: Record<string, unknown>;
		formats: Record<string, { type: string; content?: string; url?: string; path?: string }>;
	} | null>(null);
	let tasks = $state<TaskInfo[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let selectedFormat = $state<string | null>(null);
	let copied = $state(false);
	let selectedTask = $state<TaskInfo | null>(null);

	onMount(async () => {
		await loadChartData();
	});

	async function loadChartData() {
		loading = true;
		error = null;

		try {
			const [chartResponse, tasksResponse] = await Promise.all([
				fetch(`${API_BASE}/charts/${chartId}`),
				fetch(`${API_BASE}/charts/${chartId}/tasks`)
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

	async function copyToClipboard(content: string) {
		await navigator.clipboard.writeText(content);
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}

	function formatJson(content: string): string {
		try {
			return JSON.stringify(JSON.parse(content), null, 2);
		} catch {
			return content;
		}
	}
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
		<div class="glass rounded-xl p-6">
			<div class="flex items-start justify-between">
				<div>
					<h1 class="text-2xl font-bold text-white">{chartData.chart_id}</h1>
					<p class="mt-1 text-white/40">
						{chartData.metadata.description || 'No description'}
					</p>
					<div class="mt-3 flex items-center gap-3">
						<span class="rounded-full bg-[var(--color-aurora-cyan)]/20 px-3 py-1 text-sm text-[var(--color-aurora-cyan)]">
							{String(chartData.metadata.chart_type || 'unknown').split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
						</span>
						<span class="text-sm text-white/40">
							{Object.keys(chartData.formats).length} formats available
						</span>
					</div>
				</div>
				<a
					href="/benchmark?chart={chartId}"
					class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-4 py-2 text-sm font-medium text-white transition-all hover:scale-105"
				>
					Run Benchmark
					<ChevronRight class="h-4 w-4" />
				</a>
			</div>
		</div>

		<div class="grid gap-6 lg:grid-cols-3">
			<!-- Format Viewer -->
			<div class="lg:col-span-2 space-y-4">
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
					<div class="glass overflow-hidden rounded-xl">
						{#if formatData.type === 'image'}
							<div class="bg-[var(--color-midnight-700)] p-4">
								<img
									src="{API_BASE}/charts/{chartId}/file/render.png"
									alt={chartId}
									class="mx-auto max-h-[500px] object-contain"
								/>
							</div>
						{:else if formatData.content}
							<div class="relative">
								<div class="absolute right-2 top-2 z-10">
									<button
										onclick={() => copyToClipboard(formatData.content || '')}
										class="rounded-lg bg-white/10 p-2 text-white/60 transition-colors hover:bg-white/20 hover:text-white"
									>
										{#if copied}
											<Check class="h-4 w-4 text-green-400" />
										{:else}
											<Copy class="h-4 w-4" />
										{/if}
									</button>
								</div>
								<pre class="max-h-[500px] overflow-auto p-4 text-sm"><code class="text-white/80">{selectedFormat === 'vegalite' || selectedFormat === 'vega' ? formatJson(formatData.content) : formatData.content}</code></pre>
							</div>
						{/if}
					</div>
				{/if}
			</div>

			<!-- Tasks Panel -->
			<div class="space-y-4">
				<h2 class="text-lg font-semibold text-white">Tasks ({tasks.length})</h2>
				<div class="space-y-3">
					{#each tasks as task}
						<button
							onclick={() => (selectedTask = selectedTask?.task_id === task.task_id ? null : task)}
							class="glass w-full rounded-lg p-4 text-left transition-all hover:border-white/20
								{selectedTask?.task_id === task.task_id ? 'border-[var(--color-aurora-cyan)]/50' : ''}"
						>
							<div class="flex items-start justify-between">
								<div class="flex items-center gap-2">
									{#if task.task_type === 'annotation'}
										<Sparkles class="h-4 w-4 text-[var(--color-aurora-purple)]" />
									{:else}
										<FileQuestionMark class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
									{/if}
									<span class="font-medium text-white">{task.task_id}</span>
								</div>
								<span
									class="rounded-full px-2 py-0.5 text-xs"
									style="background: {getDifficultyColor(task.difficulty)}20; color: {getDifficultyColor(task.difficulty)}"
								>
									{task.difficulty}
								</span>
							</div>

							<p class="mt-2 line-clamp-2 text-sm text-white/40">{task.description}</p>

							{#if selectedTask?.task_id === task.task_id}
								<div class="mt-4 space-y-3 border-t border-white/10 pt-4">
									<div>
										<p class="text-xs font-medium uppercase tracking-wider text-white/30">Prompt</p>
										<p class="mt-1 text-sm text-white/60">{task.prompt}</p>
									</div>
									<div class="flex items-center justify-between text-xs text-white/40">
										<span>Method: {task.evaluation_method}</span>
										<span>{task.points} pts</span>
									</div>
									{#if task.expected_annotations}
										<div>
											<p class="text-xs font-medium uppercase tracking-wider text-white/30">Expected Annotations</p>
											<div class="mt-1 flex flex-wrap gap-1">
												{#each task.expected_annotations.types as type}
													<span class="rounded bg-[var(--color-aurora-purple)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-purple)]">
														{type}
													</span>
												{/each}
											</div>
										</div>
									{/if}
								</div>
							{/if}
						</button>
					{/each}
				</div>
			</div>
		</div>
	{/if}
</div>

