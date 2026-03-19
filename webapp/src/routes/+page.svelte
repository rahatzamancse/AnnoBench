<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { ChartColumn, FileQuestionMark, Sparkles, TrendingUp, Play, ArrowRight, History, Clock, Loader2, Square } from 'lucide-svelte';
	import { chartsState, datasetsState, runsState, activeRunsState, loadRunsList, loadActiveRuns, stopActiveRun } from '$lib/stores.svelte';
	import { datasetApiBase } from '$lib/utils';
	import RunConfigTags from '$lib/components/RunConfigTags.svelte';

	let totalTasks = $state(0);
	let annotationTasks = $state(0);
	let qaTasks = $state(0);
	let pollingInterval: ReturnType<typeof setInterval> | null = null;

	onMount(() => {
		loadRunsList();
		loadActiveRuns();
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

	// Load/reload task counts when dataset changes
	$effect(() => {
		const datasetId = datasetsState.selectedDatasetId;
		if (!datasetId) return;

		(async () => {
			try {
				const response = await fetch(`${datasetApiBase(datasetId)}/tasks`);
				if (response.ok) {
					const tasks = await response.json();
					totalTasks = tasks.length;
					annotationTasks = tasks.filter((t: { task_type: string }) => t.task_type === 'annotation').length;
					qaTasks = totalTasks - annotationTasks;
				}
			} catch (e) {
				console.error('Failed to load tasks:', e);
			}
		})();
	});

	function formatTimestamp(timestamp: string): string {
		try {
			const date = new Date(timestamp);
			return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
		} catch {
			return timestamp;
		}
	}

	function formatSeconds(seconds: number): string {
		if (seconds < 60) return `${seconds.toFixed(0)}s`;
		const minutes = Math.floor(seconds / 60);
		const secs = seconds % 60;
		return `${minutes}m ${secs.toFixed(0)}s`;
	}

	const chartsHref = $derived(
		datasetsState.selectedDatasetId ?? datasetsState.datasets[0]?.dataset_id
			? `/charts/${datasetsState.selectedDatasetId ?? datasetsState.datasets[0]?.dataset_id}`
			: '/charts'
	);

	const stats = $derived([
		{
			label: 'Total Charts',
			value: chartsState.charts.length,
			icon: ChartColumn,
			color: 'var(--color-aurora-cyan)'
		},
		{
			label: 'Total Tasks',
			value: totalTasks,
			icon: FileQuestionMark,
			color: 'var(--color-aurora-purple)'
		},
		{
			label: 'Q&A Tasks',
			value: qaTasks,
			icon: TrendingUp,
			color: 'var(--color-aurora-green)'
		},
		{
			label: 'Annotation Tasks',
			value: annotationTasks,
			icon: Sparkles,
			color: 'var(--color-aurora-pink)'
		}
	]);
</script>

<div class="space-y-8">
	<!-- Hero Section -->
	<div class="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[var(--bg-elevated)] to-[var(--bg-surface)] p-8">
		<div class="relative z-10">
			<h1 class="mb-2 text-4xl font-bold text-[var(--text-primary)]">
				Welcome to <span class="gradient-text">AnnoBench</span>
			</h1>
			<p class="mb-6 max-w-2xl text-lg text-[var(--text-muted)]">
				Evaluate LLM capabilities in understanding and annotating charts. Explore datasets, configure
				models, and run comprehensive benchmarks with beautiful visualizations.
			</p>
			<div class="flex gap-4">
				<a
					href="/benchmark"
					class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-6 py-3 font-medium text-white shadow-lg transition-all hover:scale-105 hover:shadow-[var(--glow-cyan)]"
				>
					<Play class="h-5 w-5" />
					Start Benchmark
				</a>
				<a
					href={chartsHref}
					class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-6 py-3 font-medium text-[var(--text-primary)] transition-all hover:bg-[var(--bg-hover)]"
				>
					Explore Charts
					<ArrowRight class="h-5 w-5" />
				</a>
			</div>
		</div>

		<!-- Decorative elements -->
		<div class="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[var(--color-aurora-cyan)]/10 blur-3xl"></div>
		<div class="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-[var(--color-aurora-purple)]/10 blur-3xl"></div>
	</div>

	<!-- Stats Grid -->
	<div class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
		{#each stats as stat}
			<div
				class="glass group relative overflow-hidden rounded-xl p-6 transition-all hover:scale-[1.02] hover:border-[color:var(--stat-color)]/30"
				style="--stat-color: {stat.color}"
			>
				<div class="flex items-start justify-between">
					<div>
						<p class="text-sm font-medium text-[var(--text-muted)]">{stat.label}</p>
						<p class="mt-2 text-3xl font-bold text-[var(--text-primary)]">{stat.value}</p>
					</div>
					<div
						class="flex h-12 w-12 items-center justify-center rounded-xl transition-colors"
						style="background: linear-gradient(135deg, {stat.color}20, {stat.color}10)"
					>
						<stat.icon class="h-6 w-6" style="color: {stat.color}" />
					</div>
				</div>

				<!-- Hover glow effect -->
				<div
					class="absolute -bottom-1/2 -right-1/2 h-32 w-32 rounded-full opacity-0 blur-2xl transition-opacity group-hover:opacity-100"
					style="background: {stat.color}"
				></div>
			</div>
		{/each}
	</div>

	<!-- Currently Running Benchmarks -->
	{#if activeRunsState.runs.length > 0}
		<div class="glass rounded-xl p-6">
			<div class="flex items-center justify-between mb-4">
				<h2 class="text-xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
					<Loader2 class="h-5 w-5 animate-spin text-[var(--color-aurora-amber)]" />
					Currently Running
				</h2>
			</div>
			<div class="space-y-3">
				{#each activeRunsState.runs as run}
					{@const pct = Math.round(run.progress * 100)}
					<div class="rounded-lg bg-[var(--bg-input)] p-4 transition-colors hover:bg-[var(--bg-hover)]">
						<div class="flex items-center justify-between mb-3">
							<div class="flex items-center gap-4">
								<div class="h-12 w-12 rounded-lg flex items-center justify-center bg-[var(--color-aurora-amber)]/20">
									<Loader2 class="h-6 w-6 animate-spin text-[var(--color-aurora-amber)]" />
								</div>
								<div>
									<div class="flex items-center gap-2">
										<p class="font-medium text-[var(--text-primary)]">{run.model_name}</p>
										<span class="text-xs bg-[var(--color-aurora-amber)]/20 text-[var(--color-aurora-amber)] px-2 py-0.5 rounded-full capitalize">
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
									href="/benchmark?run={encodeURIComponent(run.run_id)}"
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
								class="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-[var(--color-aurora-amber)] to-[var(--color-aurora-pink)] transition-all duration-300"
								style="width: {pct}%"
							></div>
							<div class="absolute inset-0 animate-pulse bg-[var(--bg-input)]"></div>
						</div>
						<div class="mt-1 flex items-center justify-between gap-2">
							<div class="flex flex-wrap gap-1 text-[10px]">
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
			<div class="flex items-center justify-between mb-4">
				<h2 class="text-xl font-semibold text-[var(--text-primary)] flex items-center gap-2">
					<History class="h-5 w-5 text-[var(--color-aurora-purple)]" />
					Recent Benchmark Runs
				</h2>
				<a href="/benchmark" class="text-sm text-[var(--color-aurora-cyan)] hover:underline">
					View all →
				</a>
			</div>
			<div class="space-y-3">
				{#each runsState.runs.slice(0, 5) as run}
					<a
						href="/benchmark?run={encodeURIComponent(run.run_id)}"
						class="flex items-center justify-between rounded-lg bg-[var(--bg-input)] p-4 transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
					>
						<div class="flex items-center gap-4">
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
						<div>
							<p class="font-medium text-[var(--text-primary)]">
								{run.model_name}
								{#if run.dataset_ids?.length}
									<span class="font-normal text-[var(--text-muted)]">
										· {run.dataset_ids.map((id: string) => datasetsState.datasets.find((d) => d.dataset_id === id)?.name ?? id).join(', ')}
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
						<div class="flex items-center gap-4">
							<div class="text-right">
								<p class="text-sm text-[var(--text-muted)]">
									{run.total_correct}/{run.total_tasks} correct
								</p>
								<p class="text-xs text-[var(--text-muted)]">
									{run.score_percentage.toFixed(1)}% score
								</p>
							</div>
							<ArrowRight class="h-5 w-5 text-[var(--text-muted)]" />
						</div>
					</a>
				{/each}
			</div>
		</div>
	{/if}
</div>
