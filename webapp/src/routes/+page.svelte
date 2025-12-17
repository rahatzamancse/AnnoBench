<script lang="ts">
	import { onMount } from 'svelte';
	import { ChartColumn, FileQuestionMark, Sparkles, TrendingUp, Play, ArrowRight } from 'lucide-svelte';
	import { chartsState, loadCharts, benchmarkState, loadSavedResults } from '$lib/stores.svelte';
	import { API_BASE } from '$lib/utils';

	let totalTasks = $state(0);
	let annotationTasks = $state(0);
	let qaTasks = $state(0);

	onMount(async () => {
		await loadCharts();
		
		// Load saved benchmark results if no results currently in state
		if (benchmarkState.results.length === 0) {
			await loadSavedResults();
		}

		// Load task counts
		try {
			const response = await fetch(`${API_BASE}/tasks`);
			if (response.ok) {
				const tasks = await response.json();
				totalTasks = tasks.length;
				annotationTasks = tasks.filter((t: { task_type: string }) => t.task_type === 'annotation').length;
				qaTasks = totalTasks - annotationTasks;
			}
		} catch (e) {
			console.error('Failed to load tasks:', e);
		}
	});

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
	<div class="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[var(--color-midnight-700)] to-[var(--color-midnight-800)] p-8">
		<div class="relative z-10">
			<h1 class="mb-2 text-4xl font-bold text-white">
				Welcome to <span class="gradient-text">ChartBench</span>
			</h1>
			<p class="mb-6 max-w-2xl text-lg text-white/60">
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
					href="/charts"
					class="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-6 py-3 font-medium text-white transition-all hover:bg-white/10"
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
						<p class="text-sm font-medium text-white/40">{stat.label}</p>
						<p class="mt-2 text-3xl font-bold text-white">{stat.value}</p>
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

	<!-- Recent Results Section -->
	{#if benchmarkState.results.length > 0}
		<div class="glass rounded-xl p-6">
			<h2 class="mb-4 text-xl font-semibold text-white">Recent Benchmark Results</h2>
			<div class="space-y-3">
				{#each benchmarkState.results.slice(-5) as result}
					<div
						class="flex items-center justify-between rounded-lg bg-white/5 p-4 transition-colors hover:bg-white/10"
					>
						<div class="flex items-center gap-4">
							<div
								class="h-10 w-10 rounded-lg flex items-center justify-center"
								style="background: {result.task_type === 'annotation' ? 'var(--color-aurora-purple)' : 'var(--color-aurora-cyan)'}20"
							>
								{#if result.task_type === 'annotation'}
									<Sparkles class="h-5 w-5 text-[var(--color-aurora-purple)]" />
								{:else}
									<FileQuestionMark class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
								{/if}
							</div>
							<div>
								<p class="font-medium text-white">{result.task_id}</p>
								<p class="text-sm text-white/40">{result.chart_id}</p>
							</div>
						</div>
						<div class="flex items-center gap-4">
							<span
								class="rounded-full px-3 py-1 text-sm font-medium {result.status === 'completed' && result.evaluation?.correct ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}"
							>
								{result.status === 'completed' ? (result.evaluation?.correct ? 'Correct' : 'Incorrect') : result.status}
							</span>
							{#if result.evaluation?.score !== undefined}
								<span class="text-sm text-white/60">
									{Number(result.evaluation.score).toFixed(1)}/{result.evaluation.max_score}
								</span>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Quick Start Guide -->
	<div class="glass rounded-xl p-6">
		<h2 class="mb-4 text-xl font-semibold text-white">Quick Start Guide</h2>
		<div class="grid gap-4 md:grid-cols-3">
			<div class="rounded-lg bg-white/5 p-4">
				<div class="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/20 text-[var(--color-aurora-cyan)]">
					1
				</div>
				<h3 class="mb-1 font-medium text-white">Explore Charts</h3>
				<p class="text-sm text-white/40">
					Browse the dataset charts and see their different implementations (specs, code, images).
				</p>
			</div>
			<div class="rounded-lg bg-white/5 p-4">
				<div class="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-aurora-purple)]/20 text-[var(--color-aurora-purple)]">
					2
				</div>
				<h3 class="mb-1 font-medium text-white">Configure LLM</h3>
				<p class="text-sm text-white/40">
					Set up your OpenAI or Ollama model with API keys and parameters.
				</p>
			</div>
			<div class="rounded-lg bg-white/5 p-4">
				<div class="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-aurora-green)]/20 text-[var(--color-aurora-green)]">
					3
				</div>
				<h3 class="mb-1 font-medium text-white">Run Benchmark</h3>
				<p class="text-sm text-white/40">
					Execute benchmarks and watch results stream in with live visualizations.
				</p>
			</div>
		</div>
	</div>
</div>
