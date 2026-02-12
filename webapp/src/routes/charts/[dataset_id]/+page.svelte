<script lang="ts">
	import { page } from '$app/state';
	import { Search, Funnel, ChartColumn, Image, Code, FileBraces, Sparkles, FileQuestionMark } from 'lucide-svelte';
	import { chartsState, datasetsState, loadCharts, selectDataset } from '$lib/stores.svelte';
	import { datasetApiBase } from '$lib/utils';

	let datasetId = $derived(page.params.dataset_id ?? '');
	let chartApiBase = $derived(datasetId ? datasetApiBase(datasetId) : '');

	// Sync global state when datasetId from URL changes
	$effect(() => {
		if (datasetId) {
			selectDataset(datasetId);
		}
	});

	let searchQuery = $state('');
	let selectedType = $state<string | null>(null);
	let tasksCache = $state<Record<string, { qa: number; annotation: number }>>({});

	// Load task counts when charts are available (and reload when dataset changes)
	$effect(() => {
		if (chartsState.charts.length > 0 && chartApiBase) {
			tasksCache = {};
			loadTaskCounts();
		}
	});

	async function loadTaskCounts() {
		if (!chartApiBase) return;
		for (const chart of chartsState.charts) {
			try {
				const response = await fetch(`${chartApiBase}/charts/${chart.chart_id}/tasks`);
				if (response.ok) {
					const tasks = await response.json();
					tasksCache[chart.chart_id] = {
						qa: tasks.filter((t: { task_type: string }) => t.task_type !== 'annotation').length,
						annotation: tasks.filter((t: { task_type: string }) => t.task_type === 'annotation').length
					};
				}
			} catch (e) {
				console.error('Failed to load tasks for', chart.chart_id);
			}
		}
	}

	const chartTypes = $derived([...new Set(chartsState.charts.map((c) => c.chart_type))]);

	const filteredCharts = $derived(
		chartsState.charts.filter((chart) => {
			const matchesSearch =
				searchQuery === '' ||
				chart.chart_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
				chart.description.toLowerCase().includes(searchQuery.toLowerCase());
			const matchesType = selectedType === null || chart.chart_type === selectedType;
			return matchesSearch && matchesType;
		})
	);

	function getFormatIcon(format: string) {
		switch (format) {
			case 'raster':
				return Image;
			case 'svg':
				return Code;
			case 'vegalite':
			case 'vega':
				return FileBraces;
			case 'd3':
			case 'ggplot2':
				return Code;
			default:
				return FileBraces;
		}
	}

	function formatChartType(type: string): string {
		return type
			.split('_')
			.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
			.join(' ');
	}

	let useFallbackImage = $state<Record<string, boolean>>({});
	let imageLoadFailed = $state<Record<string, boolean>>({});

	function handleImageError(chartId: string) {
		if (!useFallbackImage[chartId]) {
			// thumbnail.png failed, reactively switch src to render.png
			useFallbackImage[chartId] = true;
		} else {
			// render.png also failed, show placeholder
			imageLoadFailed[chartId] = true;
		}
	}
</script>

<div class="space-y-6">
	<!-- Header -->
	<div class="flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-white">Chart Explorer</h1>
			<p class="text-white/40">Browse and explore dataset charts and their implementations</p>
		</div>
		<div class="text-sm text-white/40">
			{filteredCharts.length} of {chartsState.charts.length} charts
		</div>
	</div>

	<!-- Funnels -->
	<div class="flex flex-wrap gap-4">
		<!-- Search -->
		<div class="relative flex-1 min-w-[300px]">
			<Search class="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-white/30" />
			<input
				type="text"
				placeholder="Search charts..."
				bind:value={searchQuery}
				class="w-full rounded-lg border border-white/10 bg-white/5 py-2.5 pl-10 pr-4 text-white placeholder:text-white/30 focus:border-[var(--color-aurora-cyan)] focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-cyan)]"
			/>
		</div>

		<!-- Type Funnel -->
		<div class="flex items-center gap-2">
			<Funnel class="h-5 w-5 text-white/30" />
			<select
				bind:value={selectedType}
				class="rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-white focus:border-[var(--color-aurora-cyan)] focus:outline-none"
			>
				<option value={null}>All Types</option>
				{#each chartTypes as type}
					<option value={type}>{formatChartType(type)}</option>
				{/each}
			</select>
		</div>
	</div>

	<!-- Charts Grid -->
	{#if chartsState.loading}
		<div class="charts-grid">
			{#each Array(6) as _}
				<div class="glass animate-shimmer h-64 rounded-xl"></div>
			{/each}
		</div>
	{:else if chartsState.error}
		<div class="glass rounded-xl p-8 text-center">
			<p class="text-red-400">{chartsState.error}</p>
			<button
				onclick={() => loadCharts()}
				class="mt-4 rounded-lg bg-white/10 px-4 py-2 text-white hover:bg-white/20"
			>
				Retry
			</button>
		</div>
	{:else if filteredCharts.length === 0}
		<div class="glass rounded-xl p-8 text-center">
			<ChartColumn class="mx-auto h-12 w-12 text-white/20" />
			<p class="mt-4 text-white/40">No charts found matching your criteria</p>
		</div>
	{:else}
		<div class="charts-grid">
			{#each filteredCharts as chart}
				<a
					href="/charts/{datasetId}/{chart.chart_id}"
					class="glass group relative overflow-hidden rounded-xl transition-all hover:scale-[1.02] hover:border-[var(--color-aurora-cyan)]/30"
				>
					<!-- Chart Preview -->
					<div class="relative aspect-video overflow-hidden bg-[var(--color-midnight-700)]">
						<img
							src="{chartApiBase}/charts/{chart.chart_id}/file/{useFallbackImage[chart.chart_id] ? 'render.png' : 'thumbnail.png'}"
							alt={chart.chart_id}
							class="h-full w-full object-contain bg-white rounded transition-transform group-hover:scale-105"
							class:hidden={imageLoadFailed[chart.chart_id]}
							onerror={() => handleImageError(chart.chart_id)}
						/>
						{#if imageLoadFailed[chart.chart_id]}
							<div class="flex h-full items-center justify-center absolute inset-0">
								<ChartColumn class="h-16 w-16 text-white/20" />
							</div>
						{/if}

						<!-- Type Badge -->
						<div class="absolute left-3 top-3">
							<span class="rounded-full bg-black/50 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
								{formatChartType(chart.chart_type)}
							</span>
						</div>
					</div>

					<!-- Chart Info -->
					<div class="p-4">
						<h3 class="mb-1 font-semibold text-white group-hover:text-[var(--color-aurora-cyan)]">
							{chart.chart_id}
						</h3>
						<p class="mb-3 line-clamp-2 text-sm text-white/40">
							{chart.description || 'No description available'}
						</p>

						<!-- Formats -->
						<div class="mb-3 flex flex-wrap gap-1.5">
							{#each chart.available_formats as format}
								{@const Icon = getFormatIcon(format)}
								<span
									class="inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-1 text-xs text-white/60"
								>
									<Icon class="h-3 w-3" />
									{format}
								</span>
							{/each}
						</div>

						<!-- Task Counts -->
						{#if tasksCache[chart.chart_id]}
							<div class="flex items-center gap-3 text-xs text-white/40">
								{#if tasksCache[chart.chart_id].qa > 0}
									<span class="flex items-center gap-1">
										<FileQuestionMark class="h-3.5 w-3.5 text-[var(--color-aurora-cyan)]" />
										{tasksCache[chart.chart_id].qa} Q&A
									</span>
								{/if}
								{#if tasksCache[chart.chart_id].annotation > 0}
									<span class="flex items-center gap-1">
										<Sparkles class="h-3.5 w-3.5 text-[var(--color-aurora-purple)]" />
										{tasksCache[chart.chart_id].annotation} Annotation
									</span>
								{/if}
							</div>
						{/if}
					</div>

					<!-- Hover Glow -->
					<div class="absolute -bottom-1/2 -right-1/2 h-32 w-32 rounded-full bg-[var(--color-aurora-cyan)] opacity-0 blur-3xl transition-opacity group-hover:opacity-20"></div>
				</a>
			{/each}
		</div>
	{/if}
</div>

<style>
	.charts-grid {
		display: grid;
		gap: 1.2rem;
		grid-template-columns: repeat(auto-fill, minmax(280px, 360px));
		justify-content: center;
	}
</style>
