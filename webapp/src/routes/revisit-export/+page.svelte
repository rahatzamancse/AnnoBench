<script lang="ts">
	import { onMount } from 'svelte';
	import { Package, Download, Loader2, X } from 'lucide-svelte';
	import {
		analysisState,
		loadAnalysisResults,
		runsState,
		loadRunsList,
		type AnalysisResult
	} from '$lib/stores.svelte';
	import { API_BASE, taskResultKeyFromResult } from '$lib/utils';
	import FilterSelection from '$lib/components/FilterSelection.svelte';

	// ── Bound state from FilterSelection ─────────────────────────────
	let selectedResults = $state<AnalysisResult[]>([]);

	// ── Export state ─────────────────────────────────────────────────
	let downloading = $state(false);
	let error = $state<string | null>(null);

	let form = $state({
		studyName: 'annobench',
		title: 'AnnoBench Chart Benchmark Evaluation',
		authors: '',
		description: 'Human evaluation of LLM chart benchmark results',
		organizations: '',
		contactEmail: 'contact@example.com'
	});

	let timePerTrial = $state(10);
	let chunkStudies = $state(false);
	let chartsPerStudy = $state(20);

	// ── Helpers ──────────────────────────────────────────────────────


	function formatDuration(totalSec: number): string {
		const h = Math.floor(totalSec / 3600);
		const m = Math.floor((totalSec % 3600) / 60);
		const s = totalSec % 60;
		if (h > 0) return `${h}h ${m}m`;
		if (m > 0) return `${m}m ${s}s`;
		return `${s}s`;
	}

	// ── Deduplicated export tasks from selectedResults ────────────────

	interface ExportTask {
		model_info: Record<string, unknown>;
		benchmark_config: Record<string, unknown>;
		dataset_id: string;
		chart_id: string;
		task_id: string;
		task_type: string;
		cfgKey: string;
	}

	const mergedTasks = $derived.by((): Map<string, ExportTask> => {
		const tasks = new Map<string, ExportTask>();
		for (const r of selectedResults) {
			const dk = taskResultKeyFromResult(r);
			if (!tasks.has(dk)) {
				tasks.set(dk, {
					model_info: r.model_info ?? {},
					benchmark_config: r.benchmark_config ?? {},
					dataset_id: r.dataset_id,
					chart_id: r.chart_id,
					task_id: r.task_id,
					task_type: r.task_type,
					cfgKey: dk
				});
			}
		}
		return tasks;
	});

	const totalMergedTasks = $derived(mergedTasks.size);
	const mergedConfigCount = $derived(
		new Set([...mergedTasks.values()].map((t) => t.cfgKey)).size
	);

	const estimatedTotalSeconds = $derived(120 + totalMergedTasks * timePerTrial);
	const numChunkedStudies = $derived(
		chunkStudies && chartsPerStudy > 0 ? Math.ceil(totalMergedTasks / chartsPerStudy) : 0
	);
	const chartsPerChunkedStudy = $derived.by(() => {
		if (!chunkStudies || chartsPerStudy <= 0 || totalMergedTasks === 0) return [];
		const n = numChunkedStudies;
		const list: number[] = [];
		let remaining = totalMergedTasks;
		for (let i = 0; i < n; i++) {
			list.push(Math.min(chartsPerStudy, remaining));
			remaining -= chartsPerStudy;
		}
		return list;
	});

	const canExport = $derived(
		totalMergedTasks > 0 &&
			form.studyName.trim() !== '' &&
			form.title.trim() !== '' &&
			form.authors.trim() !== '' &&
			form.organizations.trim() !== '' &&
			form.description.trim() !== '' &&
			form.contactEmail.trim() !== '' &&
			!downloading &&
			(!chunkStudies || chartsPerStudy > 0)
	);

	// ── Lifecycle ────────────────────────────────────────────────────

	onMount(() => {
		loadRunsList();
		loadAnalysisResults();
	});

	// ── Export ────────────────────────────────────────────────────────

	async function handleExport() {
		if (!canExport) return;
		downloading = true;
		error = null;

		try {
			const groupedByConfig = new Map<
				string,
				{
					model_info: Record<string, unknown>;
					benchmark_config: Record<string, unknown>;
					tasks: { dataset_id: string; chart_id: string; task_id: string }[];
				}
			>();

			for (const task of mergedTasks.values()) {
				if (!groupedByConfig.has(task.cfgKey)) {
					groupedByConfig.set(task.cfgKey, {
						model_info: task.model_info,
						benchmark_config: task.benchmark_config,
						tasks: []
					});
				}
				groupedByConfig.get(task.cfgKey)!.tasks.push({
					dataset_id: task.dataset_id,
					chart_id: task.chart_id,
					task_id: task.task_id
				});
			}

			const selections = [...groupedByConfig.values()];

			const body: Record<string, unknown> = {
				selections,
				study_name: form.studyName.trim()
			};
			if (form.title.trim()) body.title = form.title.trim();
			if (form.authors.trim())
				body.authors = form.authors
					.split(',')
					.map((a: string) => a.trim())
					.filter(Boolean);
			if (form.description.trim()) body.description = form.description.trim();
			if (form.organizations.trim())
				body.organizations = form.organizations
					.split(',')
					.map((o: string) => o.trim())
					.filter(Boolean);
			if (form.contactEmail.trim()) body.contact_email = form.contactEmail.trim();
			if (chunkStudies) {
				body.chunk_studies = true;
				body.charts_per_study = chartsPerStudy;
			}

			const response = await fetch(`${API_BASE}/benchmark/revisit-study`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});

			if (!response.ok) {
				const err = await response.json().catch(() => ({ detail: 'Download failed' }));
				const msg =
					typeof err.detail === 'string'
						? err.detail
						: err.detail?.message || 'Download failed';
				error = msg;
				return;
			}

			const blob = await response.blob();
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `${form.studyName.trim()}.zip`;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			URL.revokeObjectURL(url);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Export failed';
		} finally {
			downloading = false;
		}
	}
</script>

<div class="space-y-8">
	<!-- Header -->
	<div>
		<h1 class="flex items-center gap-3 text-2xl font-bold text-[var(--text-primary)]">
			<Package class="h-7 w-7 text-[var(--color-aurora-purple)]" />
			Revisit Export
		</h1>
		<p class="mt-1 text-[var(--text-primary)]/40">
			Filter and select benchmark results, then export as a Revisit user study
		</p>
	</div>

	<!-- Shared Filters & Selection -->
	<FilterSelection
		results={analysisState.results}
		runs={runsState.runs}
		runsLoading={runsState.loading}
		runsError={runsState.error}
		bind:selectedResults
	/>

	<div class="grid grid-cols-1 gap-8 lg:grid-cols-5">
		<!-- Left: Selection Summary + Export options -->
		<div class="space-y-4 lg:col-span-3">
			{#if totalMergedTasks > 0 || selectedResults.length > 0}
				<div
					class="rounded-xl border border-[var(--color-aurora-purple)]/20 bg-[var(--color-aurora-purple)]/5 p-4"
				>
					<div class="mb-3 text-sm font-medium text-[var(--text-primary)]">
						Selection Summary
					</div>

					<div class="space-y-1 text-xs text-[var(--text-primary)]/60">
						<p>
							<span class="text-[var(--color-aurora-cyan)]"
								>{selectedResults.length}</span
							>
							result{selectedResults.length !== 1 ? 's' : ''} selected
						</p>
						<div class="mt-2 border-t border-[var(--color-aurora-purple)]/15 pt-2">
							<p>
								<span class="text-lg font-semibold text-[var(--text-primary)]"
									>{totalMergedTasks}</span
								>
								<span class="text-[var(--text-primary)]/60">
									unique task{totalMergedTasks !== 1 ? 's' : ''} to export
								</span>
							</p>
							{#if mergedConfigCount > 1}
								<p class="text-[10px] text-[var(--text-primary)]/40">
									{mergedConfigCount} model setups in export (deduplicated by task)
								</p>
							{/if}
						</div>
					</div>

					<div class="mt-3 border-t border-[var(--color-aurora-purple)]/15 pt-3">
						<div class="flex items-center gap-2">
							<label for="time-per-trial" class="text-xs text-[var(--text-primary)]/50"
								>Time per trial</label
							>
							<input
								id="time-per-trial"
								type="number"
								min="1"
								max="600"
								bind:value={timePerTrial}
								class="w-16 rounded border border-[var(--border-strong)] bg-[var(--bg-input)] px-2 py-1 text-center text-xs text-[var(--text-primary)] focus:border-[var(--color-aurora-purple)]/50 focus:outline-none"
							/>
							<span class="text-xs text-[var(--text-primary)]/40">sec</span>
						</div>
						<p class="mt-2 text-xs text-[var(--text-primary)]/60">
							Estimated study time:
							<span class="font-medium text-[var(--text-primary)]"
								>{formatDuration(estimatedTotalSeconds)}</span
							>
						</p>
						<p class="mt-0.5 text-[10px] text-[var(--text-muted)]">
							2 min (intro/instructions) + {totalMergedTasks} &times; {timePerTrial}s
						</p>
					</div>

					<div class="mt-3 border-t border-[var(--color-aurora-purple)]/15 pt-3">
						<label class="flex cursor-pointer items-center gap-2">
							<input
								type="checkbox"
								bind:checked={chunkStudies}
								class="accent-[var(--color-aurora-purple)]"
							/>
							<span class="text-xs text-[var(--text-primary)]/70">Chunk studies</span>
						</label>
						{#if chunkStudies}
							<div class="mt-2 flex items-center gap-2">
								<label
									for="charts-per-study"
									class="text-xs text-[var(--text-primary)]/50"
									>Charts per study</label
								>
								<input
									id="charts-per-study"
									type="number"
									min="1"
									max="1000"
									bind:value={chartsPerStudy}
									class="w-16 rounded border border-[var(--border-strong)] bg-[var(--bg-input)] px-2 py-1 text-center text-xs text-[var(--text-primary)] focus:border-[var(--color-aurora-purple)]/50 focus:outline-none"
								/>
							</div>
							{#if numChunkedStudies > 0}
								<p class="mt-2 text-xs text-[var(--text-primary)]/60">
									{numChunkedStudies} study config{numChunkedStudies !== 1
										? 's'
										: ''}:
									config-1.json … config-{numChunkedStudies}.json
								</p>
								<ul
									class="mt-1 max-h-24 space-y-0.5 overflow-y-auto text-[10px] text-[var(--text-primary)]/50"
								>
									{#each chartsPerChunkedStudy as count, i}
										<li>
											Study {i + 1}: {count} chart{count !== 1 ? 's' : ''}
										</li>
									{/each}
								</ul>
							{/if}
						{/if}
					</div>
				</div>
			{/if}
		</div>

		<!-- Right: Metadata & Export -->
		<div class="space-y-4 lg:col-span-2">
			<!-- Metadata form -->
			<div class="glass rounded-xl p-6">
				<h2 class="mb-4 text-lg font-semibold text-[var(--text-primary)]">Study Metadata</h2>
				<div class="space-y-4">
					<div>
						<label
							for="rv-study-name"
							class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60"
						>
							Study Name <span class="text-[var(--color-aurora-pink)]">*</span>
						</label>
						<input
							id="rv-study-name"
							type="text"
							required
							bind:value={form.studyName}
							class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
						/>
						<p class="mt-1 text-[10px] text-[var(--text-muted)]">
							Used as the directory name in the ZIP
						</p>
					</div>

					<div>
						<label
							for="rv-title"
							class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60"
						>
							Title <span class="text-[var(--color-aurora-pink)]">*</span>
						</label>
						<input
							id="rv-title"
							type="text"
							required
							bind:value={form.title}
							class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
						/>
					</div>

					<div class="grid grid-cols-2 gap-3">
						<div>
							<label
								for="rv-authors"
								class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60"
							>
								Authors <span class="text-[var(--color-aurora-pink)]">*</span>
							</label>
							<input
								id="rv-authors"
								type="text"
								required
								bind:value={form.authors}
								class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
							/>
							<p class="mt-1 text-[10px] text-[var(--text-muted)]">Comma-separated</p>
						</div>
						<div>
							<label
								for="rv-orgs"
								class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60"
							>
								Organizations <span class="text-[var(--color-aurora-pink)]">*</span>
							</label>
							<input
								id="rv-orgs"
								type="text"
								required
								bind:value={form.organizations}
								class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
							/>
							<p class="mt-1 text-[10px] text-[var(--text-muted)]">Comma-separated</p>
						</div>
					</div>

					<div>
						<label
							for="rv-desc"
							class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60"
						>
							Description <span class="text-[var(--color-aurora-pink)]">*</span>
						</label>
						<textarea
							id="rv-desc"
							rows="2"
							required
							bind:value={form.description}
							class="w-full resize-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
						></textarea>
					</div>

					<div>
						<label
							for="rv-email"
							class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60"
						>
							Contact Email <span class="text-[var(--color-aurora-pink)]">*</span>
						</label>
						<input
							id="rv-email"
							type="email"
							required
							bind:value={form.contactEmail}
							class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-purple)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-purple)]/50"
						/>
					</div>
				</div>
			</div>

			<!-- Error -->
			{#if error}
				<div
					class="flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300"
				>
					<X class="mt-0.5 h-4 w-4 flex-shrink-0" />
					<span>{error}</span>
				</div>
			{/if}

			<!-- Export button -->
			<button
				type="button"
				disabled={!canExport}
				onclick={handleExport}
				class="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-purple)] to-[var(--color-aurora-cyan)] px-6 py-3 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100"
			>
				{#if downloading}
					<Loader2 class="h-4 w-4 animate-spin" />
					Exporting...
				{:else}
					<Download class="h-5 w-5" />
					Export Revisit Study
					{#if totalMergedTasks > 0}
						({totalMergedTasks} task{totalMergedTasks !== 1 ? 's' : ''})
					{/if}
				{/if}
			</button>
		</div>
	</div>
</div>
