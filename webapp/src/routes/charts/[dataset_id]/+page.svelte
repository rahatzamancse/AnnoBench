<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import {
		Search,
		Database,
		Funnel,
		ChartColumn,
		Image,
		Code,
		FileBraces,
		Sparkles,
		FileQuestionMark,
		BarChart3,
		Layers,
		ListChecks,
		Tag,
		FlaskConical,
		ClipboardCheck,
		ChevronDown
	} from '@lucide/svelte';
	import {
		chartsState,
		datasetsState,
		loadCharts,
		configState,
		loadConfig
	} from '#lib/stores.svelte.js';
	import {
		datasetApiBase,
		getTagColor,
		getTagLabel,
		groupTagsByPrefix,
		getTagDistributionGroups
	} from '#lib/utils.js';

	let datasetId = $derived(page.params.dataset_id ?? '');
	let chartApiBase = $derived(datasetId ? datasetApiBase(datasetId) : '');

	loadConfig();

	const selectedDataset = $derived(
		datasetsState.datasets.find((d) => d.dataset_id === datasetId) ?? null
	);
	const datasetMissing = $derived(
		!datasetsState.loading &&
			datasetsState.datasets.length > 0 &&
			datasetId !== '' &&
			selectedDataset === null
	);

	$effect(() => {
		const id = datasetId;
		if (!id || datasetsState.loading) return;
		if (
			datasetsState.datasets.length > 0 &&
			!datasetsState.datasets.some((d) => d.dataset_id === id)
		) {
			return;
		}
		untrack(() => {
			if (
				chartsState.datasetId !== id ||
				(chartsState.charts.length === 0 && !chartsState.loading)
			) {
				loadCharts(id);
			}
		});
	});

	type DatasetStats = {
		total_charts: number;
		total_tasks: number;
		format_counts: Record<string, number>;
		tag_counts: Record<string, number>;
		prompt_level_counts: Record<string, number>;
		chart_type_counts: Record<string, number>;
	} | null;
	let datasetStats = $state<DatasetStats>(null);
	let statsLoading = $state(false);
	let datasetStatsExpanded = $state(true);

	$effect(() => {
		if (chartApiBase && !datasetMissing) {
			loadDatasetStats();
		}
	});

	async function loadDatasetStats() {
		const base = chartApiBase;
		const id = datasetId;
		if (!base) return;
		statsLoading = true;
		try {
			const res = await fetch(`${base}/stats`);
			if (datasetId !== id) return;
			if (res.ok) {
				datasetStats = await res.json();
			}
		} catch (e) {
			console.error('Failed to load dataset stats', e);
		} finally {
			if (datasetId === id) statsLoading = false;
		}
	}

	const formatOrder = $derived([...(configState.config?.input_types ?? []), 'other']);
	const formatLabels = $derived(
		Object.fromEntries(
			Object.entries(configState.config?.format_metadata ?? {}).map(([k, v]) => [k, v.label])
		) as Record<string, string>
	);
	const promptLevelOrder = $derived(configState.config?.prompt_levels ?? []);
	const totalTasks = $derived(datasetStats?.total_tasks ?? 0);
	const totalCharts = $derived(datasetStats?.total_charts ?? 0);
	const chartTypeDistributionEntries = $derived(
		datasetStats?.chart_type_counts && totalCharts > 0
			? Object.entries(datasetStats.chart_type_counts).sort((a, b) => b[1] - a[1])
			: []
	);
	const tagDistributions = $derived(
		datasetStats?.tag_counts && totalTasks > 0
			? getTagDistributionGroups(datasetStats.tag_counts)
			: { singleWord: [], prefixGroups: [] }
	);
	const maxFormatCount = $derived(
		datasetStats?.format_counts
			? Math.max(...Object.values(datasetStats.format_counts).filter((n) => n > 0), 1)
			: 1
	);
	const maxPromptLevelCount = $derived(
		datasetStats?.prompt_level_counts
			? Math.max(...Object.values(datasetStats.prompt_level_counts), 1)
			: 1
	);

	let searchQuery = $state('');
	let selectedType = $state<string | null>(null);
	let selectedTags = $state<Set<string>>(new Set());

	function toggleTag(tag: string) {
		const next = new Set(selectedTags);
		if (next.has(tag)) next.delete(tag);
		else next.add(tag);
		selectedTags = next;
	}

	function clearTags() {
		selectedTags = new Set();
	}

	const availableTags = $derived(
		datasetStats?.tag_counts ? Object.keys(datasetStats.tag_counts) : []
	);
	const tagGroupsForFilter = $derived(groupTagsByPrefix(availableTags));
	interface ChartTaskSummary {
		qa: number;
		annotation: number;
		tags: string[];
	}

	let tasksCache = $state<Record<string, ChartTaskSummary>>({});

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
					const tasks: { task_type: string; tags?: string[] }[] = await response.json();
					const allTags = tasks.flatMap((t) => t.tags ?? []);
					const uniqueTags = [...new Set(allTags)];
					tasksCache[chart.chart_id] = {
						qa: tasks.filter((t) => t.task_type !== 'annotation').length,
						annotation: tasks.filter((t) => t.task_type === 'annotation').length,
						tags: uniqueTags
					};
				}
			} catch {
				console.error('Failed to load tasks for', chart.chart_id);
			}
		}
	}

	let resultCounts = $state<Record<string, { results: number; manual_evaluations: number }>>({});

	$effect(() => {
		if (chartApiBase) {
			loadResultCounts();
		}
	});

	async function loadResultCounts() {
		if (!chartApiBase) return;
		try {
			const res = await fetch(`${chartApiBase}/result-counts`);
			if (res.ok) {
				resultCounts = await res.json();
			}
		} catch (e) {
			console.error('Failed to load result counts', e);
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
			if (!matchesSearch || !matchesType) return false;
			if (selectedTags.size === 0) return true;
			const summary = tasksCache[chart.chart_id];
			if (!summary) return false;
			const chartTags = new Set(summary.tags);
			for (const tag of selectedTags) {
				if (!chartTags.has(tag)) return false;
			}
			return true;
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

	let useFallbackRasterSrc = $state<Record<string, boolean>>({});
	let rasterPreviewFailed = $state<Record<string, boolean>>({});

	$effect(() => {
		void datasetId;
		datasetStatsExpanded = true;
		searchQuery = '';
		selectedType = null;
		selectedTags = new Set();
		tasksCache = {};
		resultCounts = {};
		datasetStats = null;
		useFallbackRasterSrc = {};
		rasterPreviewFailed = {};
	});

	function handleRasterPreviewError(chartId: string) {
		if (!useFallbackRasterSrc[chartId]) {
			// thumbnail.png failed, reactively switch src to render.png
			useFallbackRasterSrc[chartId] = true;
		} else {
			// render.png also failed, show placeholder
			rasterPreviewFailed[chartId] = true;
		}
	}
</script>

<div class="space-y-6">
	<!-- Header -->
	<div class="flex flex-wrap items-start justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold text-[var(--text-primary)]">Chart Explorer</h1>
			<p class="text-[var(--text-primary)]/40">
				{selectedDataset?.description ||
					'Browse and explore dataset charts and their implementations'}
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-4">
			<div class="flex items-center gap-2">
				<Database class="h-4 w-4 text-[var(--text-muted)]" />
				<span class="text-xs text-[var(--text-muted)]">Dataset:</span>
				{#if datasetsState.loading && datasetsState.datasets.length === 0}
					<span class="text-xs text-[var(--text-muted)] opacity-70">Loading...</span>
				{:else if datasetsState.datasets.length === 0}
					<span class="text-xs text-[var(--text-muted)] opacity-70">No datasets found</span>
				{:else}
					<select
						class="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-primary)] transition-colors outline-none focus:border-[var(--color-aurora-cyan)]/50"
						value={datasetId}
						onchange={(e) => {
							const next = e.currentTarget.value;
							if (next && next !== datasetId) goto(`/charts/${next}`);
						}}
					>
						{#each datasetsState.datasets as ds (ds.dataset_id)}
							<option value={ds.dataset_id}>{ds.name} ({ds.chart_count})</option>
						{/each}
					</select>
				{/if}
			</div>
			<div class="text-sm text-[var(--text-primary)]/40">
				{filteredCharts.length} of {chartsState.datasetId === datasetId
					? chartsState.charts.length
					: 0} charts
			</div>
		</div>
	</div>

	<!-- Dataset statistical summary -->
	{#if !datasetMissing && statsLoading}
		<div class="glass animate-shimmer h-48 rounded-xl p-6"></div>
	{:else if !datasetMissing && datasetStats}
		<div class="glass overflow-hidden rounded-xl">
			<button
				type="button"
				class="flex w-full items-center justify-between gap-3 p-6 text-left transition-colors hover:bg-[var(--bg-hover)]/40"
				onclick={() => (datasetStatsExpanded = !datasetStatsExpanded)}
				aria-expanded={datasetStatsExpanded}
				aria-controls="dataset-stats-panel"
				id="dataset-stats-heading"
			>
				<h2 class="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
					<BarChart3 class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
					Dataset statistics
				</h2>
				<ChevronDown
					class="h-5 w-5 shrink-0 text-[var(--text-muted)] transition-transform duration-200 {datasetStatsExpanded
						? 'rotate-180'
						: ''}"
					aria-hidden="true"
				/>
			</button>

			{#if datasetStatsExpanded}
				<div
					id="dataset-stats-panel"
					class="space-y-6 border-t border-[var(--border-subtle)] px-6 pt-6 pb-6"
					role="region"
					aria-labelledby="dataset-stats-heading"
				>
					<!-- KPIs -->
					<div class="grid grid-cols-2 gap-4 sm:grid-cols-4">
						<div class="rounded-lg bg-[var(--bg-input)] p-4">
							<div class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
								<ChartColumn class="h-4 w-4" />
								Charts
							</div>
							<p class="mt-1 text-2xl font-bold text-[var(--text-primary)]">
								{datasetStats.total_charts}
							</p>
						</div>
						<div class="rounded-lg bg-[var(--bg-input)] p-4">
							<div class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
								<ListChecks class="h-4 w-4" />
								Tasks
							</div>
							<p class="mt-1 text-2xl font-bold text-[var(--text-primary)]">
								{datasetStats.total_tasks}
							</p>
						</div>
						<div class="rounded-lg bg-[var(--bg-input)] p-4">
							<div class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
								<Layers class="h-4 w-4" />
								Input formats
							</div>
							<p class="mt-1 text-2xl font-bold text-[var(--text-primary)]">
								{Object.entries(datasetStats.format_counts).filter(([, n]) => n > 0).length}
							</p>
						</div>
						<div class="rounded-lg bg-[var(--bg-input)] p-4">
							<div class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
								<Tag class="h-4 w-4" />
								Tag types
							</div>
							<p class="mt-1 text-2xl font-bold text-[var(--text-primary)]">
								{Object.keys(datasetStats.tag_counts).length}
							</p>
						</div>
					</div>

					<div class="grid gap-6 md:grid-cols-2">
						<!-- Input format distribution -->
						<div class="space-y-3">
							<h3 class="text-sm font-medium text-[var(--text-primary)]/70">
								Input format counts (charts)
							</h3>
							<div class="space-y-2">
								{#each formatOrder as format}
									{@const count = datasetStats.format_counts[format] ?? 0}
									{#if count > 0}
										<div class="flex items-center gap-3">
											<span class="w-20 text-xs text-[var(--text-muted)] capitalize"
												>{formatLabels[format] ?? format}</span
											>
											<div class="h-5 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
												<div
													class="h-full rounded-full bg-[var(--color-aurora-cyan)]/70 transition-all"
													style="width: {maxFormatCount ? (100 * count) / maxFormatCount : 0}%"
												></div>
											</div>
											<span class="w-8 text-sm font-medium text-[var(--text-primary)]">{count}</span
											>
										</div>
									{/if}
								{/each}
							</div>
						</div>

						<!-- Prompt level distribution -->
						<div class="space-y-3">
							<h3 class="text-sm font-medium text-[var(--text-primary)]/70">
								Tasks by prompt level
							</h3>
							<div class="space-y-2">
								{#each promptLevelOrder as level}
									{@const count = datasetStats.prompt_level_counts[level] ?? 0}
									{#if count > 0}
										<div class="flex items-center gap-3">
											<span class="w-20 text-xs text-[var(--text-muted)] capitalize">{level}</span>
											<div class="h-5 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
												<div
													class="h-full rounded-full transition-all"
													style="width: {maxPromptLevelCount
														? (100 * count) / maxPromptLevelCount
														: 0}%; background: {level === 'Intent'
														? 'var(--color-aurora-green)'
														: 'var(--color-aurora-purple)'}"
												></div>
											</div>
											<span class="w-8 text-sm font-medium text-[var(--text-primary)]">{count}</span
											>
										</div>
									{/if}
								{/each}
							</div>
						</div>
					</div>

					<!-- Tag distribution: one section per group (single-word = one bar per tag; prefix groups = one stacked bar per group) -->
					{#if tagDistributions.singleWord.length > 0 || tagDistributions.prefixGroups.length > 0}
						<div class="space-y-5">
							<h3 class="text-sm font-medium text-[var(--text-primary)]/70">
								Tag distribution (tasks)
							</h3>

							<!-- Single-word tags: one progress bar per tag (count / total tasks) -->
							{#if tagDistributions.singleWord.length > 0}
								<div class="space-y-2">
									<p class="text-xs text-[var(--text-muted)]">Other</p>
									<div class="space-y-2">
										{#each tagDistributions.singleWord as { tag, count }}
											{@const pct = totalTasks ? (100 * count) / totalTasks : 0}
											<div class="flex items-center gap-3">
												<span
													class="w-24 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
													style="background: {getTagColor(tag)}18; color: {getTagColor(tag)}"
													>{tag}</span
												>
												<div
													class="h-4 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]"
												>
													<div
														class="h-full min-w-0 rounded-full transition-all"
														style="width: {pct}%; background: {getTagColor(tag)}"
													></div>
												</div>
												<span class="w-10 text-xs text-[var(--text-muted)]"
													>{count} / {totalTasks}</span
												>
											</div>
										{/each}
									</div>
								</div>
							{/if}

							<!-- Prefix groups: one stacked bar per group (each segment = count / total tasks) -->
							{#each tagDistributions.prefixGroups as { groupLabel, entries }}
								<div class="space-y-2">
									<p class="text-xs text-[var(--text-muted)]">{groupLabel}</p>
									<div class="flex items-center gap-2">
										<div
											class="flex h-5 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]"
										>
											{#each entries as { tag, count }}
												{@const pct = totalTasks ? (100 * count) / totalTasks : 0}
												<div
													class="h-full shrink-0 transition-all"
													style="width: max({pct}%, 2px); background: {getTagColor(tag)}"
													title="{getTagLabel(tag)}: {count} / {totalTasks}"
												></div>
											{/each}
										</div>
										<span class="shrink-0 text-xs text-[var(--text-muted)]">{totalTasks} tasks</span
										>
									</div>
									<div class="flex flex-wrap gap-x-3 gap-y-1">
										{#each entries as { tag, count }}
											<span
												class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
												style="background: {getTagColor(tag)}18; color: {getTagColor(tag)}"
												title="{count} tasks"
											>
												<span
													class="h-2 w-2 shrink-0 rounded-full"
													style="background: {getTagColor(tag)}"
												></span>
												{getTagLabel(tag)} ({count})
											</span>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					{/if}

					<!-- Chart types distribution (stacked bar, same style as tag distribution) -->
					{#if chartTypeDistributionEntries.length > 0}
						<div class="space-y-3">
							<h3 class="text-sm font-medium text-[var(--text-primary)]/70">Chart types</h3>
							<div class="flex items-center gap-2">
								<div class="flex h-5 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
									{#each chartTypeDistributionEntries as [chartType, count]}
										{@const pct = totalCharts ? (100 * count) / totalCharts : 0}
										<div
											class="h-full shrink-0 transition-all"
											style="width: max({pct}%, 2px); background: {getTagColor(chartType)}"
											title="{formatChartType(chartType)}: {count} / {totalCharts}"
										></div>
									{/each}
								</div>
								<span class="shrink-0 text-xs text-[var(--text-muted)]">{totalCharts} charts</span>
							</div>
							<div class="flex flex-wrap gap-x-3 gap-y-1">
								{#each chartTypeDistributionEntries as [chartType, count]}
									<span
										class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
										style="background: {getTagColor(chartType)}18; color: {getTagColor(chartType)}"
										title="{count} charts"
									>
										<span
											class="h-2 w-2 shrink-0 rounded-full"
											style="background: {getTagColor(chartType)}"
										></span>
										{formatChartType(chartType)} ({count})
									</span>
								{/each}
							</div>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	{/if}

	<!-- Funnels -->
	{#if !datasetMissing}
		<div class="flex flex-wrap gap-4">
			<!-- Search -->
			<div class="relative min-w-[300px] flex-1">
				<Search
					class="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-[var(--text-primary)]/30"
				/>
				<input
					type="text"
					placeholder="Search charts..."
					bind:value={searchQuery}
					class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] py-2.5 pr-4 pl-10 text-[var(--text-primary)] placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-cyan)] focus:ring-1 focus:ring-[var(--color-aurora-cyan)] focus:outline-none"
				/>
			</div>

			<!-- Type Funnel -->
			<div class="flex items-center gap-2">
				<Funnel class="h-5 w-5 text-[var(--text-primary)]/30" />
				<select
					bind:value={selectedType}
					class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2.5 text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)] focus:outline-none"
				>
					<option value={null}>All Types</option>
					{#each chartTypes as type}
						<option value={type}>{formatChartType(type)}</option>
					{/each}
				</select>
			</div>
		</div>

		<!-- Tag Filters (from backend tag_counts, grouped by prefix) -->
		{#if availableTags.length > 0}
			<div class="glass space-y-3 rounded-xl p-4">
				<div class="flex items-center justify-between">
					<span class="text-xs font-medium tracking-wider text-[var(--text-primary)]/50 uppercase"
						>Filter by Tags</span
					>
					{#if selectedTags.size > 0}
						<button
							onclick={clearTags}
							class="text-xs text-[var(--text-primary)]/40 transition-colors hover:text-[var(--text-primary)]"
							>Clear ({selectedTags.size})</button
						>
					{/if}
				</div>
				{#each tagGroupsForFilter as { groupLabel, tags }}
					<div class="flex flex-wrap items-center gap-2">
						<span class="w-24 shrink-0 text-[11px] text-[var(--text-primary)]/30">{groupLabel}</span
						>
						{#each tags as tag}
							<button
								onclick={() => toggleTag(tag)}
								class="cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-all {selectedTags.has(
									tag
								)
									? 'ring-1 ring-[var(--border-strong)]'
									: ''}"
								style="background: {getTagColor(tag)}{selectedTags.has(tag)
									? '30'
									: '12'}; color: {getTagColor(tag)}; opacity: {selectedTags.has(tag) ? 1 : 0.7}"
							>
								{getTagLabel(tag)}
							</button>
						{/each}
					</div>
				{/each}
			</div>
		{/if}
	{/if}

	<!-- Charts Grid -->
	{#if datasetMissing}
		<div class="glass rounded-xl p-8 text-center">
			<Database class="mx-auto h-12 w-12 text-[var(--text-primary)]/20" />
			<p class="mt-4 text-[var(--text-primary)]">Dataset not found</p>
			<p class="mt-1 text-sm text-[var(--text-muted)]">
				Choose a dataset above to browse its charts.
			</p>
		</div>
	{:else if chartsState.loading || chartsState.datasetId !== datasetId}
		<div class="charts-grid">
			{#each Array(6) as _, i (i)}
				<div class="glass animate-shimmer h-64 rounded-xl"></div>
			{/each}
		</div>
	{:else if chartsState.error}
		<div class="glass rounded-xl p-8 text-center">
			<p class="text-red-400">{chartsState.error}</p>
			<button
				onclick={() => loadCharts(datasetId)}
				class="mt-4 rounded-lg bg-[var(--bg-input)] px-4 py-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
			>
				Retry
			</button>
		</div>
	{:else if filteredCharts.length === 0}
		<div class="glass rounded-xl p-8 text-center">
			<ChartColumn class="mx-auto h-12 w-12 text-[var(--text-primary)]/20" />
			<p class="mt-4 text-[var(--text-primary)]/40">No charts found matching your criteria</p>
		</div>
	{:else}
		<div class="charts-grid">
			{#each filteredCharts as chart}
				<a
					href="/charts/{datasetId}/{chart.chart_id}"
					class="glass group relative overflow-hidden rounded-xl transition-all hover:scale-[1.02] hover:border-[var(--color-aurora-cyan)]/30"
				>
					<!-- Chart Preview -->
					<div class="relative aspect-video overflow-hidden bg-[var(--bg-elevated)]">
						<img
							src="{chartApiBase}/charts/{chart.chart_id}/file/{useFallbackRasterSrc[chart.chart_id]
								? 'render.png'
								: 'thumbnail.png'}"
							alt={chart.chart_id}
							class="h-full w-full rounded bg-white object-contain transition-transform group-hover:scale-105"
							class:hidden={rasterPreviewFailed[chart.chart_id]}
							onerror={() => handleRasterPreviewError(chart.chart_id)}
						/>
						{#if rasterPreviewFailed[chart.chart_id]}
							<div class="absolute inset-0 flex h-full items-center justify-center">
								<ChartColumn class="h-16 w-16 text-[var(--text-primary)]/20" />
							</div>
						{/if}

						<!-- Type Badge -->
						<div class="absolute top-3 left-3">
							<span
								class="rounded-full bg-black/50 px-3 py-1 text-xs font-medium text-[var(--text-primary)] backdrop-blur-sm"
							>
								{formatChartType(chart.chart_type)}
							</span>
						</div>
					</div>

					<!-- Chart Info -->
					<div class="p-4">
						<h3
							class="mb-1 font-semibold text-[var(--text-primary)] group-hover:text-[var(--color-aurora-cyan)]"
						>
							{chart.chart_id}
						</h3>
						<p class="mb-3 line-clamp-2 text-sm text-[var(--text-primary)]/40">
							{chart.description || 'No description available'}
						</p>

						<!-- Formats -->
						<div class="mb-3 flex flex-wrap gap-1.5">
							{#each chart.available_formats as format}
								{@const Icon = getFormatIcon(format)}
								<span
									class="inline-flex items-center gap-1 rounded-md bg-[var(--bg-input)] px-2 py-1 text-xs text-[var(--text-primary)]/60"
								>
									<Icon class="h-3 w-3" />
									{format}
								</span>
							{/each}
						</div>

						<!-- Task Counts & Tags -->
						{#if tasksCache[chart.chart_id]}
							{@const summary = tasksCache[chart.chart_id]}
							<div class="flex items-center gap-3 text-xs text-[var(--text-primary)]/40">
								{#if summary.qa > 0}
									<span class="flex items-center gap-1">
										<FileQuestionMark class="h-3.5 w-3.5 text-[var(--color-aurora-cyan)]" />
										{summary.qa} Q&A
									</span>
								{/if}
								{#if summary.annotation > 0}
									<span class="flex items-center gap-1">
										<Sparkles class="h-3.5 w-3.5 text-[var(--color-aurora-purple)]" />
										{summary.annotation} Annotation
									</span>
								{/if}
								{#if resultCounts[chart.chart_id]?.results}
									<span class="flex items-center gap-1">
										<FlaskConical class="h-3.5 w-3.5 text-[var(--color-aurora-green)]" />
										{resultCounts[chart.chart_id].results} Results
									</span>
								{/if}
								{#if resultCounts[chart.chart_id]?.manual_evaluations}
									<span class="flex items-center gap-1">
										<ClipboardCheck class="h-3.5 w-3.5 text-[var(--color-aurora-amber)]" />
										{resultCounts[chart.chart_id].manual_evaluations} Manual Evals
									</span>
								{/if}
							</div>
							<div class="mt-2 flex flex-wrap gap-1">
								{#each summary.tags as tag}
									<span
										class="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
										style="background: {getTagColor(tag)}15; color: {getTagColor(tag)}"
										>{getTagLabel(tag)}</span
									>
								{/each}
							</div>
						{/if}
					</div>

					<!-- Hover Glow -->
					<div
						class="absolute -right-1/2 -bottom-1/2 h-32 w-32 rounded-full bg-[var(--color-aurora-cyan)] opacity-0 blur-3xl transition-opacity group-hover:opacity-20"
					></div>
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
