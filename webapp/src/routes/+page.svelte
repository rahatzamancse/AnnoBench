<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import {
		ChartColumn,
		Database,
		FileQuestionMark,
		Sparkles,
		TrendingUp,
		Play,
		ArrowRight,
		History,
		Clock,
		Loader2,
		Square,
		ClipboardList,
		Bot,
		Gavel,
		Users,
		FlaskConical
	} from '@lucide/svelte';
	import {
		chartsHomeHref,
		datasetsState,
		runsState,
		activeRunsState,
		loadRunsList,
		loadActiveRuns,
		stopActiveRun
	} from '#lib/stores.svelte.js';
	import {
		API_BASE,
		formatSeconds,
		formatTimestamp,
		batchParentBenchmarkRunId
	} from '#lib/utils.js';
	import RunConfigTags from '#lib/components/RunConfigTags.svelte';

	type DashboardAggregate = {
		run_model_names: string[];
		vlm_judge_model_names: string[];
		manual_evaluator_ids: string[];
	};

	let dashboardAggregate = $state<DashboardAggregate | null>(null);
	let dashboardAggregateError = $state<string | null>(null);
	let pollingInterval: ReturnType<typeof setInterval> | null = null;

	async function loadDashboardAggregate() {
		try {
			const response = await fetch(`${API_BASE}/benchmark/dashboard-aggregate`);
			if (!response.ok) throw new Error('Failed to load dashboard aggregate');
			dashboardAggregate = await response.json();
			dashboardAggregateError = null;
		} catch (e) {
			dashboardAggregateError = e instanceof Error ? e.message : 'Unknown error';
		}
	}

	onMount(() => {
		loadRunsList();
		loadActiveRuns();
		loadDashboardAggregate();
		pollingInterval = setInterval(() => {
			loadActiveRuns();
		}, 5000);
	});

	onDestroy(() => {
		if (pollingInterval) {
			clearInterval(pollingInterval);
			pollingInterval = null;
		}
	});

	const chartsHref = $derived(chartsHomeHref());
	const datasetCount = $derived(datasetsState.datasets.length);
	const statsLoading = $derived(datasetsState.loading && datasetCount === 0);
	const acrossLabel = $derived(
		datasetCount === 1 ? 'across 1 dataset' : `across ${datasetCount} datasets`
	);

	const totalCharts = $derived(datasetsState.datasets.reduce((sum, ds) => sum + ds.chart_count, 0));
	const totalTasks = $derived(datasetsState.datasets.reduce((sum, ds) => sum + ds.task_count, 0));
	const qaTasks = $derived(datasetsState.datasets.reduce((sum, ds) => sum + ds.qa_task_count, 0));
	const annotationTasks = $derived(
		datasetsState.datasets.reduce((sum, ds) => sum + ds.annotation_task_count, 0)
	);

	const headlineStats = $derived([
		{
			label: 'Total Charts',
			value: statsLoading ? '…' : totalCharts,
			icon: ChartColumn,
			color: 'var(--color-aurora-cyan)'
		},
		{
			label: 'Total Tasks',
			value: statsLoading ? '…' : totalTasks,
			icon: FileQuestionMark,
			color: 'var(--color-aurora-purple)'
		}
	]);

	const tailStats = $derived([
		{
			label: 'Q&A Tasks',
			value: statsLoading ? '…' : qaTasks,
			icon: TrendingUp,
			color: 'var(--color-aurora-green)'
		},
		{
			label: 'Annotation Tasks',
			value: statsLoading ? '…' : annotationTasks,
			icon: Sparkles,
			color: 'var(--color-aurora-pink)'
		}
	]);
</script>

<div class="space-y-8">
	<!-- Hero Section -->
	<div
		class="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[var(--bg-elevated)] to-[var(--bg-surface)] p-8"
	>
		<div class="relative z-10">
			<h1 class="mb-2 text-4xl font-bold text-[var(--text-primary)]">
				Welcome to <span class="gradient-text">AnnoBench</span>
			</h1>
			<p class="mb-6 max-w-2xl text-lg text-[var(--text-muted)]">
				Evaluate LLM capabilities in understanding and annotating charts. Explore datasets,
				configure models, and run comprehensive benchmarks with beautiful visualizations.
			</p>
			<div class="flex flex-wrap gap-3">
				<a
					href="/benchmark"
					class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-6 py-3 font-medium text-white shadow-lg transition-all hover:scale-105 hover:shadow-[var(--glow-cyan)]"
				>
					<Play class="h-5 w-5" />
					Start Benchmark
				</a>
				<a
					href="/playground"
					class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-6 py-3 font-medium text-[var(--text-primary)] transition-all hover:bg-[var(--bg-hover)]"
				>
					<FlaskConical class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
					Playground
				</a>
				<a
					href={chartsHref}
					class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-6 py-3 font-medium text-[var(--text-primary)] transition-all hover:bg-[var(--bg-hover)]"
				>
					Explore Charts
					<ArrowRight class="h-5 w-5" />
				</a>
				<a
					href="/analysis"
					class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-6 py-3 font-medium text-[var(--text-primary)] transition-all hover:bg-[var(--bg-hover)]"
				>
					<TrendingUp class="h-5 w-5" />
					Analysis
				</a>
				<a
					href="/rubrics"
					class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-6 py-3 font-medium text-[var(--text-primary)] transition-all hover:bg-[var(--bg-hover)]"
				>
					<ClipboardList class="h-5 w-5" />
					Rubrics
				</a>
			</div>
		</div>

		<!-- Decorative elements -->
		<div
			class="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-[var(--color-aurora-cyan)]/10 blur-3xl"
		></div>
		<div
			class="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-[var(--color-aurora-purple)]/10 blur-3xl"
		></div>
	</div>

	<!-- Headline stats: Total Charts, Total Tasks -->
	<div class="grid grid-cols-1 gap-6 md:grid-cols-2">
		{#each headlineStats as stat (stat.label)}
			<div
				class="glass group relative overflow-hidden rounded-xl p-6 transition-all hover:scale-[1.02] hover:border-[color:var(--stat-color)]/30"
				style="--stat-color: {stat.color}"
			>
				<div class="flex items-start justify-between">
					<div>
						<p class="text-sm font-medium text-[var(--text-muted)]">{stat.label}</p>
						<p class="mt-2 text-3xl font-bold text-[var(--text-primary)]">{stat.value}</p>
						{#if !statsLoading}
							<p class="mt-1 text-xs text-[var(--text-muted)]">{acrossLabel}</p>
						{/if}
					</div>
					<div
						class="flex h-12 w-12 items-center justify-center rounded-xl transition-colors"
						style="background: linear-gradient(135deg, {stat.color}20, {stat.color}10)"
					>
						<stat.icon class="h-6 w-6" style="color: {stat.color}" />
					</div>
				</div>

				<div
					class="absolute -right-1/2 -bottom-1/2 h-32 w-32 rounded-full opacity-0 blur-2xl transition-opacity group-hover:opacity-100"
					style="background: {stat.color}"
				></div>
			</div>
		{/each}
	</div>

	<!-- Models & evaluators (from stored runs and task results) -->
	<div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
		<div class="glass rounded-xl p-6">
			<h3 class="mb-1 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
				<Bot class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
				Models in benchmark runs
			</h3>
			<p class="mb-4 text-sm text-[var(--text-muted)]">
				Unique model names from saved benchmark runs (run index).
			</p>
			{#if dashboardAggregateError}
				<p class="text-sm text-red-400">{dashboardAggregateError}</p>
			{:else if !dashboardAggregate}
				<p class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
					<Loader2 class="h-4 w-4 animate-spin" />
					Loading…
				</p>
			{:else if dashboardAggregate.run_model_names.length === 0}
				<p class="text-sm text-[var(--text-muted)]">No runs recorded yet.</p>
			{:else}
				<ul class="max-h-56 space-y-2 overflow-y-auto text-sm">
					{#each dashboardAggregate.run_model_names as name (name)}
						<li
							class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)]"
						>
							{name}
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		<div class="glass rounded-xl p-6">
			<h3 class="mb-1 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
				<Gavel class="h-5 w-5 text-[var(--color-aurora-purple)]" />
				VLM judge models
			</h3>
			<p class="mb-4 text-sm text-[var(--text-muted)]">
				Models that appear in stored VLM-Judge evaluations across task results.
			</p>
			{#if dashboardAggregateError}
				<p class="text-sm text-red-400">{dashboardAggregateError}</p>
			{:else if !dashboardAggregate}
				<p class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
					<Loader2 class="h-4 w-4 animate-spin" />
					Loading…
				</p>
			{:else if dashboardAggregate.vlm_judge_model_names.length === 0}
				<p class="text-sm text-[var(--text-muted)]">No VLM judge evaluations found.</p>
			{:else}
				<ul class="max-h-56 space-y-2 overflow-y-auto text-sm">
					{#each dashboardAggregate.vlm_judge_model_names as name (name)}
						<li
							class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)]"
						>
							{name}
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		<div class="glass rounded-xl p-6">
			<h3 class="mb-1 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
				<Users class="h-5 w-5 text-[var(--color-aurora-green)]" />
				Manual evaluators
			</h3>
			<p class="mb-4 text-sm text-[var(--text-muted)]">
				One entry per person who submitted a manual evaluation: your Evaluator ID from
				<a href="/settings" class="text-[var(--color-aurora-cyan)] underline hover:no-underline"
					>Settings</a
				>
				when set, otherwise the anonymous participant key stored with each submission.
			</p>
			{#if dashboardAggregateError}
				<p class="text-sm text-red-400">{dashboardAggregateError}</p>
			{:else if !dashboardAggregate}
				<p class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
					<Loader2 class="h-4 w-4 animate-spin" />
					Loading…
				</p>
			{:else if dashboardAggregate.manual_evaluator_ids.length === 0}
				<p class="text-sm text-[var(--text-muted)]">
					No completed manual evaluations found in stored results yet.
				</p>
			{:else}
				<ul class="max-h-56 space-y-2 overflow-y-auto text-sm">
					{#each dashboardAggregate.manual_evaluator_ids as id (id)}
						<li
							class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-mono text-[var(--text-primary)]"
						>
							{id}
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</div>

	<!-- Q&A / Annotation task counts -->
	<div class="grid grid-cols-1 gap-6 md:grid-cols-2">
		{#each tailStats as stat (stat.label)}
			<div
				class="glass group relative overflow-hidden rounded-xl p-6 transition-all hover:scale-[1.02] hover:border-[color:var(--stat-color)]/30"
				style="--stat-color: {stat.color}"
			>
				<div class="flex items-start justify-between">
					<div>
						<p class="text-sm font-medium text-[var(--text-muted)]">{stat.label}</p>
						<p class="mt-2 text-3xl font-bold text-[var(--text-primary)]">{stat.value}</p>
						{#if !statsLoading}
							<p class="mt-1 text-xs text-[var(--text-muted)]">{acrossLabel}</p>
						{/if}
					</div>
					<div
						class="flex h-12 w-12 items-center justify-center rounded-xl transition-colors"
						style="background: linear-gradient(135deg, {stat.color}20, {stat.color}10)"
					>
						<stat.icon class="h-6 w-6" style="color: {stat.color}" />
					</div>
				</div>

				<div
					class="absolute -right-1/2 -bottom-1/2 h-32 w-32 rounded-full opacity-0 blur-2xl transition-opacity group-hover:opacity-100"
					style="background: {stat.color}"
				></div>
			</div>
		{/each}
	</div>

	<!-- Per-dataset breakdown -->
	<div class="glass rounded-xl p-6">
		<h2 class="mb-1 flex items-center gap-2 text-xl font-semibold text-[var(--text-primary)]">
			<Database class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
			Datasets
		</h2>
		<p class="mb-4 text-sm text-[var(--text-muted)]">Chart and task counts for every dataset.</p>
		{#if datasetsState.loading && datasetsState.datasets.length === 0}
			<p class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
				<Loader2 class="h-4 w-4 animate-spin" />
				Loading…
			</p>
		{:else if datasetsState.error}
			<p class="text-sm text-red-400">{datasetsState.error}</p>
		{:else if datasetsState.datasets.length === 0}
			<p class="text-sm text-[var(--text-muted)]">No datasets found.</p>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead>
						<tr class="border-b border-[var(--border-subtle)] text-left text-[var(--text-muted)]">
							<th class="pr-4 pb-2 font-medium">Dataset</th>
							<th class="px-4 pb-2 text-right font-medium">Charts</th>
							<th class="px-4 pb-2 text-right font-medium">Tasks</th>
							<th class="px-4 pb-2 text-right font-medium">Q&A</th>
							<th class="pb-2 pl-4 text-right font-medium">Annotation</th>
						</tr>
					</thead>
					<tbody>
						{#each datasetsState.datasets as ds (ds.dataset_id)}
							<tr class="border-b border-[var(--border-subtle)] last:border-0">
								<td class="py-3 pr-4">
									<a
										href="/charts/{ds.dataset_id}"
										class="font-medium text-[var(--color-aurora-cyan)] hover:underline"
									>
										{ds.name}
									</a>
									{#if ds.description}
										<p class="mt-0.5 text-xs text-[var(--text-muted)]">{ds.description}</p>
									{/if}
								</td>
								<td class="px-4 py-3 text-right text-[var(--text-primary)]">{ds.chart_count}</td>
								<td class="px-4 py-3 text-right text-[var(--text-primary)]">{ds.task_count}</td>
								<td class="px-4 py-3 text-right text-[var(--text-primary)]">{ds.qa_task_count}</td>
								<td class="py-3 pl-4 text-right text-[var(--text-primary)]"
									>{ds.annotation_task_count}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</div>

	<!-- Currently Running Benchmarks -->
	{#if activeRunsState.runs.length > 0}
		<div class="glass rounded-xl p-6">
			<div class="mb-4 flex items-center justify-between">
				<h2 class="flex items-center gap-2 text-xl font-semibold text-[var(--text-primary)]">
					<Loader2 class="h-5 w-5 animate-spin text-[var(--color-aurora-amber)]" />
					Currently Running
				</h2>
			</div>
			<div class="space-y-3">
				{#each activeRunsState.runs as run (run.run_id)}
					{@const pct = Math.round(run.progress * 100)}
					<div
						class="rounded-lg bg-[var(--bg-input)] p-4 transition-colors hover:bg-[var(--bg-hover)]"
					>
						<div class="mb-3 flex items-center justify-between">
							<div class="flex items-center gap-4">
								<div
									class="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--color-aurora-amber)]/20"
								>
									<Loader2 class="h-6 w-6 animate-spin text-[var(--color-aurora-amber)]" />
								</div>
								<div>
									<div class="flex items-center gap-2">
										<p class="font-medium text-[var(--text-primary)]">{run.model_name}</p>
										<span
											class="rounded-full bg-[var(--color-aurora-amber)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-amber)] capitalize"
										>
											{run.status}
										</span>
									</div>
									<div class="flex items-center gap-3 text-sm text-[var(--text-muted)]">
										<span>{run.completed_count}/{run.total_tasks} tasks</span>
										{#if run.current_task}
											<span>•</span>
											<span>{run.current_task.chart_id}/{run.current_task.task_id}</span>
										{/if}
									</div>
								</div>
							</div>
							<div class="flex items-center gap-3">
								<a
									href="/benchmark?run={encodeURIComponent(batchParentBenchmarkRunId(run.run_id))}"
									class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
								>
									View
									<ArrowRight class="h-3 w-3" />
								</a>
								<button
									onclick={() => stopActiveRun(run.run_id)}
									class="inline-flex items-center gap-1 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/20"
								>
									<Square class="h-3 w-3" />
									Stop
								</button>
							</div>
						</div>
						<div class="relative h-2 overflow-hidden rounded-full bg-[var(--bg-hover)]">
							<div
								class="absolute top-0 left-0 h-full rounded-full bg-gradient-to-r from-[var(--color-aurora-amber)] to-[var(--color-aurora-pink)] transition-all duration-300"
								style="width: {pct}%"
							></div>
							<div class="absolute inset-0 animate-pulse bg-[var(--bg-input)]"></div>
						</div>
						<div class="mt-1 flex items-center justify-between gap-2">
							<div class="flex flex-wrap gap-1 text-[10px]">
								{#if Array.isArray(run.config?.input_types)}
									{#each run.config.input_types as inputType (inputType)}
										<span
											class="inline-flex items-center rounded-md bg-[var(--color-aurora-purple)]/15 px-1.5 py-0.5 font-medium text-[var(--color-aurora-purple)] ring-1 ring-[var(--color-aurora-purple)]/25 ring-inset"
										>
											in:{inputType}
										</span>
									{/each}
								{/if}
								{#if run.config?.output_type}
									<span
										class="inline-flex items-center rounded-md bg-[var(--color-aurora-green)]/15 px-1.5 py-0.5 font-medium text-[var(--color-aurora-green)] ring-1 ring-[var(--color-aurora-green)]/25 ring-inset"
									>
										out:{run.config.output_type}
									</span>
								{/if}
								{#if run.config?.prompt_level}
									<span
										class="inline-flex items-center rounded-md bg-[var(--color-aurora-amber)]/15 px-1.5 py-0.5 font-medium text-[var(--color-aurora-amber)] ring-1 ring-[var(--color-aurora-amber)]/25 ring-inset"
									>
										prompt:{run.config.prompt_level}
									</span>
								{/if}
								{#if Array.isArray(run.config?.chart_description_levels)}
									{#each run.config.chart_description_levels as level (level)}
										<span
											class="inline-flex items-center rounded-md bg-[var(--color-aurora-cyan)]/15 px-1.5 py-0.5 font-medium text-[var(--color-aurora-cyan)] ring-1 ring-[var(--color-aurora-cyan)]/25 ring-inset"
										>
											desc:{level}
										</span>
									{/each}
								{/if}
							</div>
							<div class="text-right text-xs text-[var(--text-muted)]">{pct}%</div>
						</div>
					</div>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Recent Benchmark Runs -->
	{#if runsState.runs.length > 0}
		<div class="glass rounded-xl p-6">
			<div class="mb-4 flex items-center justify-between">
				<h2 class="flex items-center gap-2 text-xl font-semibold text-[var(--text-primary)]">
					<History class="h-5 w-5 text-[var(--color-aurora-purple)]" />
					Recent Benchmark Runs
				</h2>
				<a href="/benchmark" class="text-sm text-[var(--color-aurora-cyan)] hover:underline">
					View all →
				</a>
			</div>
			<div class="space-y-3">
				{#each runsState.runs.slice(0, 5) as run (run.run_id)}
					<a
						href="/benchmark?run={encodeURIComponent(run.run_id)}"
						class="flex cursor-pointer items-center justify-between rounded-lg bg-[var(--bg-input)] p-4 transition-colors hover:bg-[var(--bg-hover)]"
					>
						<div class="flex items-center gap-4">
							<div>
								<p class="font-medium text-[var(--text-primary)]">
									{run.model_name}
									{#if run.dataset_ids?.length}
										<span class="font-normal text-[var(--text-muted)]">
											· {run.dataset_ids
												.map(
													(id: string) =>
														datasetsState.datasets.find((d) => d.dataset_id === id)?.name ?? id
												)
												.join(', ')}
										</span>
									{/if}
								</p>
								<div class="flex items-center gap-3 text-sm text-[var(--text-muted)]">
									<span>{formatTimestamp(run.timestamp)}</span>
									<span>•</span>
									<span>{run.total_tasks} tasks</span>
									<span>•</span>
									<span class="flex items-center gap-1">
										<Clock class="h-3 w-3" />
										{formatSeconds(run.duration_seconds)}
									</span>
								</div>
								<RunConfigTags {run} />
							</div>
						</div>
						<ArrowRight class="h-5 w-5 text-[var(--text-muted)]" />
					</a>
				{/each}
			</div>
		</div>
	{/if}
</div>
