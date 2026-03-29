<script lang="ts">
	import { untrack } from 'svelte';
	import {
		Loader2,
		Check,
		Filter,
		Eye,
		ListChecks,
		ChevronDown,
		ChevronRight,
		Activity
	} from 'lucide-svelte';
	import type { AnalysisResult, RunSummary } from '$lib/stores.svelte';
	import { taskResultKey, taskResultKeyFromResult } from '$lib/utils';

	let {
		results,
		runs = [],
		runsLoading = false,
		runsError = null as string | null,
		filteredResults = $bindable<AnalysisResult[]>([]),
		runFilteredResults = $bindable<AnalysisResult[]>([]),
		selectedResults = $bindable<AnalysisResult[]>([]),
		selectedRunIds = $bindable<Set<string>>(new Set()),
		selectionMode = $bindable<'all' | 'manual'>('all')
	}: {
		results: AnalysisResult[];
		runs: RunSummary[];
		runsLoading?: boolean;
		runsError?: string | null;
		filteredResults?: AnalysisResult[];
		runFilteredResults?: AnalysisResult[];
		selectedResults?: AnalysisResult[];
		selectedRunIds?: Set<string>;
		selectionMode?: 'all' | 'manual';
	} = $props();

	// ── Filter state ──────────────────────────────────────────────────
	let filterModels = $state<string[]>([]);
	let filterDatasets = $state<string[]>([]);
	let filterInputTypes = $state<string[]>([]);
	let filterOutputTypes = $state<string[]>([]);
	let filterIoPairs = $state<string[]>([]);
	let filterPromptLevels = $state<string[]>([]);
	let filterDescLevels = $state<string[]>([]);

	// ── Selection state ───────────────────────────────────────────────
	let selectedKeys = $state<Set<string>>(new Set());
	let runsHistoryExpanded = $state(true);

	// ── Section collapse state ────────────────────────────────────────
	let filtersExpanded = $state(true);
	let resultsListExpanded = $state(true);

	// ── Helpers ───────────────────────────────────────────────────────

	function toggleFilter<T>(arr: T[], value: T): T[] {
		return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
	}

	function resultKey(r: AnalysisResult): string {
		return taskResultKeyFromResult(r);
	}

	function descLevelKey(r: AnalysisResult): string {
		if (!r.chart_description_levels || r.chart_description_levels.length === 0) return 'none';
		return `level ${r.chart_description_levels.length}`;
	}

	function runDescLevelKey(run: RunSummary): string {
		const cdl = run.chart_description_levels;
		if (!cdl || cdl.length === 0) return 'none';
		return `level ${cdl.length}`;
	}

	function rowMatchesInputTypeFilter(r: AnalysisResult): boolean {
		if (filterInputTypes.length === 0) return true;
		const used = r.inputs_used ?? [];
		if (used.length === 0) return false;
		return used.every((i) => filterInputTypes.includes(i));
	}

	function inputsLabel(r: AnalysisResult): string {
		return r.inputs_used.join('+');
	}

	/** Same string as analysis charts' "Input → Output" dimension (`input_output`). */
	function ioPairKeyFromResult(r: AnalysisResult): string {
		return `[${r.inputs_used.slice().sort().join('+')}]->${r.output_type || '?'}`;
	}

	function ioPairKeyFromRun(run: RunSummary): string {
		const ins = (run.input_types ?? []).slice().sort().join('+');
		return `[${ins}]->${run.output_type || '?'}`;
	}

	function vlmJudgeModelsForResult(r: AnalysisResult): string[] {
		return (r.vlm_evaluations ?? []).map((e) => e.judge_model.model_name);
	}

	// ── Unique values from all results ────────────────────────────────
	const allModelNames = $derived([...new Set(results.map((r) => r.model_name))].sort());
	const allDatasetIds = $derived([...new Set(results.map((r) => r.dataset_id))].sort());
	const allInputTypes = $derived([...new Set(results.flatMap((r) => r.inputs_used))].sort());
	const allOutputTypes = $derived(
		[...new Set(results.map((r) => r.output_type).filter(Boolean))].sort()
	);
	const allIoPairs = $derived(
		[...new Set(results.map((r) => ioPairKeyFromResult(r)))].sort()
	);
	const allPromptLevels = $derived(
		[
			...new Set(
				results.map((r) => r.prompt_level).filter(Boolean) as string[]
			)
		].sort()
	);
	const allDescLevels = $derived.by(() => {
		const levels = new Set<string>();
		for (const r of results) {
			if (r.chart_description_levels) {
				const key =
					r.chart_description_levels.length === 0
						? 'none'
						: `level ${r.chart_description_levels.length}`;
				levels.add(key);
			} else {
				levels.add('none');
			}
		}
		return [...levels].sort();
	});

	// ── Filtered results (before manual row / run selection) ──────────
	const _filteredResults = $derived.by(() => {
		return results.filter((r) => {
			if (filterModels.length > 0 && !filterModels.includes(r.model_name)) return false;
			if (filterDatasets.length > 0 && !filterDatasets.includes(r.dataset_id)) return false;
			if (!rowMatchesInputTypeFilter(r)) return false;
			if (filterOutputTypes.length > 0 && !filterOutputTypes.includes(r.output_type))
				return false;
			if (filterIoPairs.length > 0 && !filterIoPairs.includes(ioPairKeyFromResult(r)))
				return false;
			if (filterPromptLevels.length > 0 && !filterPromptLevels.includes(r.prompt_level ?? ''))
				return false;
			if (filterDescLevels.length > 0 && !filterDescLevels.includes(descLevelKey(r)))
				return false;
			return true;
		});
	});

	// ── Run task-result key set (full matching) ────────────────────

	function buildRunTaskResultKeySet(run: RunSummary): Set<string> {
		const keys = new Set<string>();
		const inputs = run.input_types ?? [];
		const output = run.output_type ?? '';
		const prompt = run.prompt_level ?? '';
		const cdl = run.chart_description_levels ?? [];
		for (const [ds, ch, tid, model] of run.task_keys ?? []) {
			keys.add(taskResultKey(ds, ch, tid, model, inputs, output, prompt, cdl));
		}
		return keys;
	}

	/** A run is visible when its config overlaps the active filters.
	 *  Models use OR (run has at least one selected model).
	 *  Other dimensions use superset (run covers every selected value). */
	function runIsSupersetOfFilters(run: RunSummary): boolean {
		if (filterModels.length > 0) {
			const names = run.model_names ?? [run.model_name];
			if (!filterModels.some((m) => names.includes(m))) return false;
		}

		if (filterDatasets.length > 0) {
			const ds = run.dataset_ids ?? [];
			if (!filterDatasets.every((d) => ds.includes(d))) return false;
		}

		if (filterInputTypes.length > 0) {
			const ri = run.input_types ?? [];
			if (!filterInputTypes.every((i) => ri.includes(i))) return false;
		}

		if (filterOutputTypes.length > 0) {
			if (!run.output_type || !filterOutputTypes.includes(run.output_type)) return false;
		}

		if (filterIoPairs.length > 0) {
			if (!filterIoPairs.includes(ioPairKeyFromRun(run))) return false;
		}

		if (filterPromptLevels.length > 0) {
			if (!run.prompt_level || !filterPromptLevels.includes(run.prompt_level)) return false;
		}

		if (filterDescLevels.length > 0) {
			const cdl = run.chart_description_levels;
			const key = !cdl || cdl.length === 0 ? 'none' : `level ${cdl.length}`;
			if (!filterDescLevels.includes(key)) return false;
		}

		return true;
	}

	const runsVisibleInFilters = $derived.by(() => runs.filter((run) => runIsSupersetOfFilters(run)));

	$effect(() => {
		const visible = new Set(runsVisibleInFilters.map((run) => run.run_id));
		const next = new Set<string>();
		for (const id of selectedRunIds) {
			if (visible.has(id)) next.add(id);
		}
		if (next.size !== selectedRunIds.size) {
			selectedRunIds = next;
		}
	});

	const selectedRunSummaries = $derived.by(() => {
		if (selectedRunIds.size === 0) return [];
		return runsVisibleInFilters.filter((run) => selectedRunIds.has(run.run_id));
	});

	// Pre-compute merged key set for all selected runs.
	const selectedRunKeySet = $derived.by(() => {
		if (selectedRunSummaries.length === 0) return new Set<string>();
		const merged = new Set<string>();
		for (const run of selectedRunSummaries) {
			for (const k of buildRunTaskResultKeySet(run)) merged.add(k);
		}
		return merged;
	});

	// Results shown in the Results List: narrowed by selected runs if any.
	const _runFilteredResults = $derived.by(() => {
		if (selectedRunIds.size === 0) return _filteredResults;
		return _filteredResults.filter((r) => selectedRunKeySet.has(taskResultKeyFromResult(r)));
	});

	function countFilteredResultsForRun(summary: RunSummary): number {
		const keySet = buildRunTaskResultKeySet(summary);
		let n = 0;
		for (const r of _filteredResults) {
			if (keySet.has(taskResultKeyFromResult(r))) n++;
		}
		return n;
	}

	// ── Clear Results List selection when benchmark run selection changes ─
	let _prevRunSelectionSig = '';
	$effect(() => {
		const sig = [...selectedRunIds].sort().join('|');
		if (sig !== _prevRunSelectionSig) {
			const wasEmpty = _prevRunSelectionSig === '';
			_prevRunSelectionSig = sig;
			if (!wasEmpty) {
				untrack(() => {
					selectedKeys = new Set();
				});
			}
		}
	});

	// ── Selected results ──────────────────────────────────────────────
	// All Filtered: return all filtered results.
	// Manual: if user picked items in Results List → only those.
	//         else if runs are selected (narrowing the list) → all items in list.
	//         else → empty (nothing selected).
	const _selectedResults = $derived.by(() => {
		if (selectionMode === 'all') return _filteredResults;
		if (selectedKeys.size > 0) {
			return _runFilteredResults.filter((r) => selectedKeys.has(resultKey(r)));
		}
		if (selectedRunIds.size > 0) {
			return _runFilteredResults;
		}
		return [];
	});

	const resultsListSelectedCount = $derived(
		_runFilteredResults.filter((r) => selectedKeys.has(resultKey(r))).length
	);

	// ── Sync bindable props ───────────────────────────────────────────
	$effect(() => {
		filteredResults = _filteredResults;
	});
	$effect(() => {
		runFilteredResults = _runFilteredResults;
	});
	$effect(() => {
		selectedResults = _selectedResults;
	});

	// ── Run toggle/select/clear ──────────────────────────────────────
	function toggleRunFilter(runId: string) {
		const next = new Set(selectedRunIds);
		if (next.has(runId)) next.delete(runId);
		else next.add(runId);
		selectedRunIds = next;
	}

	function selectAllRunFilters() {
		selectedRunIds = new Set(runsVisibleInFilters.map((x) => x.run_id));
	}

	function clearRunFilters() {
		selectedRunIds = new Set();
	}

	// ── Manual selection helpers ──────────────────────────────────────
	function selectAll() {
		selectedKeys = new Set(_runFilteredResults.map(resultKey));
	}

	function deselectAll() {
		selectedKeys = new Set();
	}

	function invertSelection() {
		const next = new Set<string>();
		for (const r of _runFilteredResults) {
			const k = resultKey(r);
			if (!selectedKeys.has(k)) next.add(k);
		}
		selectedKeys = next;
	}

	function toggleResult(r: AnalysisResult) {
		const k = resultKey(r);
		const next = new Set(selectedKeys);
		if (next.has(k)) next.delete(k);
		else next.add(k);
		selectedKeys = next;
	}
</script>

<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
	<button
		onclick={() => (filtersExpanded = !filtersExpanded)}
		class="flex w-full items-center justify-between px-6 py-4"
	>
		<div class="flex items-center gap-2">
			<Filter class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
			<h2 class="text-sm font-semibold text-[var(--text-primary)]">Filters & Selection</h2>
			<span
				class="ml-2 rounded-full bg-[var(--color-aurora-cyan)]/10 px-2 py-0.5 text-xs text-[var(--color-aurora-cyan)]"
			>
				{_runFilteredResults.length} results
			</span>
		</div>
		{#if filtersExpanded}
			<ChevronDown class="h-4 w-4 text-[var(--text-muted)]" />
		{:else}
			<ChevronRight class="h-4 w-4 text-[var(--text-muted)]" />
		{/if}
	</button>

	{#if filtersExpanded}
		<div class="space-y-5 border-t border-[var(--border-subtle)] px-6 py-5">
			<!-- Models Filter -->
			<div>
				<div class="mb-2 flex items-center justify-between">
					<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
						Models
					</h3>
					<div class="flex gap-2">
						<button
							onclick={() => (filterModels = [...allModelNames])}
							class="text-[10px] text-[var(--color-aurora-cyan)] hover:underline">All</button
						>
						<button
							onclick={() => (filterModels = [])}
							class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
							>Clear</button
						>
					</div>
				</div>
				<div class="flex flex-wrap gap-1.5">
					{#each allModelNames as model}
						{@const active = filterModels.includes(model)}
						<button
							onclick={() => (filterModels = toggleFilter(filterModels, model))}
							class="rounded-md border px-2.5 py-1 text-xs transition-all
								{active
								? 'border-blue-500/50 bg-blue-500/10 text-blue-400'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
						>
							{model}
						</button>
					{/each}
				</div>
			</div>

			<!-- Dataset Filter -->
			<div>
				<div class="mb-2 flex items-center justify-between">
					<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
						Datasets
					</h3>
					<div class="flex gap-2">
						<button
							onclick={() => (filterDatasets = [...allDatasetIds])}
							class="text-[10px] text-[var(--color-aurora-cyan)] hover:underline">All</button
						>
						<button
							onclick={() => (filterDatasets = [])}
							class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
							>Clear</button
						>
					</div>
				</div>
				<div class="flex flex-wrap gap-1.5">
					{#each allDatasetIds as dsId}
						{@const active = filterDatasets.includes(dsId)}
						<button
							onclick={() => (filterDatasets = toggleFilter(filterDatasets, dsId))}
							class="rounded-md border px-2.5 py-1 text-xs transition-all
								{active
								? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-400'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
						>
							{dsId}
						</button>
					{/each}
				</div>
			</div>

			<!-- Input Types Filter -->
			<div>
				<div class="mb-2 flex items-center justify-between">
					<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
						Input Types
					</h3>
					<button
						onclick={() => (filterInputTypes = [])}
						class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
						>Clear</button
					>
				</div>
				<div class="flex flex-wrap gap-1.5">
					{#each allInputTypes as type}
						{@const active = filterInputTypes.includes(type)}
						<button
							onclick={() => (filterInputTypes = toggleFilter(filterInputTypes, type))}
							class="rounded-md border px-2.5 py-1 text-xs transition-all
								{active
								? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
						>
							{type}
						</button>
					{/each}
				</div>
			</div>

			<!-- Output Type Filter -->
			<div>
				<div class="mb-2 flex items-center justify-between">
					<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
						Output Type
					</h3>
					<button
						onclick={() => (filterOutputTypes = [])}
						class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
						>Clear</button
					>
				</div>
				<div class="flex flex-wrap gap-1.5">
					{#each allOutputTypes as type}
						{@const active = filterOutputTypes.includes(type)}
						<button
							onclick={() => (filterOutputTypes = toggleFilter(filterOutputTypes, type))}
							class="rounded-md border px-2.5 py-1 text-xs transition-all
								{active
								? 'border-[var(--color-aurora-green)]/50 bg-[var(--color-aurora-green)]/10 text-[var(--color-aurora-green)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
						>
							{type}
						</button>
					{/each}
				</div>
			</div>

			<!-- Input → Output pair (matches analysis "Input → Output" dimension) -->
			<div>
				<div class="mb-2 flex items-center justify-between">
					<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
						Input → Output
					</h3>
					<div class="flex gap-2">
						<button
							onclick={() => (filterIoPairs = [...allIoPairs])}
							class="text-[10px] text-[var(--color-aurora-cyan)] hover:underline">All</button
						>
						<button
							onclick={() => (filterIoPairs = [])}
							class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
							>Clear</button
						>
					</div>
				</div>
				<div class="flex flex-wrap gap-1.5">
					{#each allIoPairs as pair}
						{@const active = filterIoPairs.includes(pair)}
						<button
							onclick={() => (filterIoPairs = toggleFilter(filterIoPairs, pair))}
							class="rounded-md border px-2.5 py-1 text-xs transition-all
								{active
								? 'border-teal-500/50 bg-teal-500/10 text-teal-400'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
							title={pair}
						>
							{pair}
						</button>
					{/each}
				</div>
			</div>

			<!-- Prompt Level Filter -->
			<div>
				<div class="mb-2 flex items-center justify-between">
					<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
						Prompt Level
					</h3>
					<button
						onclick={() => (filterPromptLevels = [])}
						class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
						>Clear</button
					>
				</div>
				<div class="flex flex-wrap gap-1.5">
					{#each allPromptLevels as level}
						{@const active = filterPromptLevels.includes(level)}
						<button
							onclick={() =>
								(filterPromptLevels = toggleFilter(filterPromptLevels, level))}
							class="rounded-md border px-2.5 py-1 text-xs transition-all
								{active
								? 'border-[var(--color-aurora-amber)]/50 bg-[var(--color-aurora-amber)]/10 text-[var(--color-aurora-amber)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
						>
							{level}
						</button>
					{/each}
				</div>
			</div>

			<!-- Description Level Filter -->
			<div>
				<div class="mb-2 flex items-center justify-between">
					<h3 class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
						Chart Description Level
					</h3>
					<button
						onclick={() => (filterDescLevels = [])}
						class="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
						>Clear</button
					>
				</div>
				<div class="flex flex-wrap gap-1.5">
					{#each allDescLevels as level}
						{@const active = filterDescLevels.includes(level)}
						<button
							onclick={() => (filterDescLevels = toggleFilter(filterDescLevels, level))}
							class="rounded-md border px-2.5 py-1 text-xs transition-all
								{active
								? 'border-[var(--color-aurora-pink)]/50 bg-[var(--color-aurora-pink)]/10 text-[var(--color-aurora-pink)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
						>
							{level}
						</button>
					{/each}
				</div>
			</div>

			<!-- Selection mode -->
			<div class="border-t border-[var(--border-subtle)] pt-4">
				<div class="flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div
							class="flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-0.5"
						>
							<button
								onclick={() => (selectionMode = 'all')}
								class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all
									{selectionMode === 'all'
									? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
							>
								<Eye class="h-3.5 w-3.5" />
								All Filtered
							</button>
							<button
								onclick={() => (selectionMode = 'manual')}
								class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all
									{selectionMode === 'manual'
									? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] shadow-sm'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
							>
								<ListChecks class="h-3.5 w-3.5" />
								Manual Selection
							</button>
						</div>
						<span class="text-xs text-[var(--text-muted)]">
							{_selectedResults.length} of {_filteredResults.length} results{selectionMode === 'manual' && selectedRunIds.size > 0
								? ` · ${selectedRunIds.size} run${selectedRunIds.size !== 1 ? 's' : ''} → ${_runFilteredResults.length} matching`
								: ''}
						</span>
					</div>
					{#if selectionMode === 'manual'}
						<div class="flex gap-2">
							<button
								onclick={selectAll}
								class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-cyan)] transition-colors hover:bg-[var(--color-aurora-cyan)]/10"
								>Select All</button
							>
							<button
								onclick={invertSelection}
								class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
								>Invert</button
							>
							<button
								onclick={deselectAll}
								class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
								>Clear</button
							>
						</div>
					{/if}
				</div>
			</div>

			{#if selectionMode === 'manual'}
				<div class="border-t border-[var(--border-subtle)] pt-4">
					<div
						class="overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-[0_1px_0_rgba(255,255,255,0.04)_inset]"
					>
						<div
							class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-input)]/40 px-3 py-2.5"
						>
							<button
								type="button"
								onclick={() => (runsHistoryExpanded = !runsHistoryExpanded)}
								class="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left transition-colors hover:bg-[var(--bg-hover)]/80 -m-1 p-1"
							>
								<span
									class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/12 text-[var(--color-aurora-cyan)] ring-1 ring-[var(--color-aurora-cyan)]/20"
								>
									<Activity class="h-4 w-4" />
								</span>
								<span class="min-w-0">
									<span class="flex flex-wrap items-center gap-2">
										<span class="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
											Benchmark runs
										</span>
										<span
											class="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-px text-[10px] font-medium tabular-nums text-[var(--text-muted)]"
										>
											{runsVisibleInFilters.length}
										</span>
										{#if selectedRunIds.size > 0}
											<span
												class="rounded-full bg-[var(--color-aurora-cyan)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-aurora-cyan)]"
											>
												{selectedRunIds.size} selected
											</span>
										{/if}
									</span>
									<span class="mt-0.5 block text-[10px] text-[var(--text-muted)]">
										Narrow the results list by run configuration
									</span>
								</span>
								<span class="ml-auto shrink-0 text-[var(--text-muted)]">
									{#if runsHistoryExpanded}
										<ChevronDown class="h-4 w-4" />
									{:else}
										<ChevronRight class="h-4 w-4" />
									{/if}
								</span>
							</button>
							<div
								class="flex shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-0.5"
							>
								<button
									type="button"
									onclick={selectAllRunFilters}
									class="rounded-md px-2.5 py-1 text-[10px] font-semibold text-[var(--color-aurora-cyan)] transition-colors hover:bg-[var(--color-aurora-cyan)]/10"
									>All</button
								>
								<button
									type="button"
									onclick={clearRunFilters}
									class="rounded-md px-2.5 py-1 text-[10px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
									>Clear</button
								>
							</div>
						</div>

						<div class="space-y-3 p-3">
							<p
								class="rounded-lg border border-[var(--border-subtle)] border-l-[3px] border-l-[var(--color-aurora-cyan)]/60 bg-[var(--bg-input)]/50 px-3 py-2 text-[10px] leading-relaxed text-[var(--text-muted)]"
							>
								Selected runs restrict the Results List to rows whose task configuration
								matches that run (models, inputs, output, prompt, description level). You
								can still narrow further with the list below.
							</p>
							{#if runsError}
								<p
									class="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-[10px] text-red-300"
								>
									{runsError}
								</p>
							{/if}
							{#if runsHistoryExpanded}
								{#if runsLoading}
									<div
										class="flex items-center gap-3 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-input)]/30 px-4 py-5 text-xs text-[var(--text-muted)]"
									>
										<Loader2 class="h-4 w-4 shrink-0 animate-spin text-[var(--color-aurora-cyan)]" />
										<span>Loading benchmark runs…</span>
									</div>
								{:else if runs.length === 0}
									<p
										class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)]/40 px-3 py-3 text-xs leading-relaxed text-[var(--text-muted)]"
									>
										No benchmark runs in the index yet.
									</p>
								{:else if runsVisibleInFilters.length === 0}
									<p
										class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)]/40 px-3 py-3 text-xs leading-relaxed text-[var(--text-muted)]"
									>
										No runs match the current filters. Relax filters above to see more runs.
									</p>
								{:else}
									<div
										class="max-h-80 space-y-2 overflow-y-auto pr-0.5 [scrollbar-gutter:stable]"
									>
										{#each runsVisibleInFilters as run (run.run_id)}
											{@const active = selectedRunIds.has(run.run_id)}
											{@const poolN = countFilteredResultsForRun(run)}
											<button
												type="button"
												aria-pressed={active}
												onclick={() => toggleRunFilter(run.run_id)}
												class="group/run relative flex w-full items-stretch gap-3 rounded-xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-aurora-cyan)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-elevated)]
													{active
													? 'border-[var(--color-aurora-cyan)]/35 bg-gradient-to-br from-[var(--color-aurora-cyan)]/8 to-transparent shadow-[0_0_0_1px_rgba(0,212,255,0.06)]'
													: 'border-[var(--border-subtle)] bg-[var(--bg-input)]/35 hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]/40'}"
											>
												{#if active}
													<span
														class="pointer-events-none absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-[var(--color-aurora-cyan)] opacity-90"
														aria-hidden="true"
													></span>
												{/if}
												<div
													class="flex h-[2.125rem] w-[2.125rem] shrink-0 items-center justify-center self-center rounded-lg border transition-all
														{active
														? 'border-[var(--color-aurora-cyan)]/50 bg-[var(--color-aurora-cyan)]/15 shadow-[0_0_12px_rgba(0,212,255,0.12)]'
														: 'border-[var(--border-strong)] bg-[var(--bg-elevated)] group-hover/run:border-[var(--text-muted)]/30'}"
												>
													{#if active}
														<Check class="h-3.5 w-3.5 text-[var(--color-aurora-cyan)]" />
													{/if}
												</div>
												<div class="min-w-0 flex-1">
													<div class="flex flex-wrap items-center gap-1">
														{#each (run.model_names ?? [run.model_name]) as name}
															<span
																class="inline-flex max-w-full items-center truncate rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors
																	{active
																	? 'border-[var(--color-aurora-cyan)]/25 bg-[var(--color-aurora-cyan)]/12 text-[var(--color-aurora-cyan)]'
																	: 'border-transparent bg-[var(--bg-hover)] text-[var(--text-primary)]'}"
																>{name}</span
															>
														{/each}
													</div>
													<div
														class="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--text-muted)]"
													>
														<span
															class="max-w-[min(100%,14rem)] truncate rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[var(--text-secondary)] ring-1 ring-[var(--border-subtle)]"
															title={run.run_id}>{run.run_id}</span
														>
														{#if run.timestamp}
															<span class="text-[var(--text-muted)]">·</span>
															<span class="tabular-nums">{run.timestamp}</span>
														{/if}
														<span class="text-[var(--text-muted)]">·</span>
														<span class="tabular-nums">{run.total_tasks} tasks</span>
													</div>
													<div class="mt-2 flex flex-wrap gap-1.5">
														{#if run.input_types?.length}
															<span
																class="inline-flex items-center rounded-md border border-[var(--color-aurora-purple)]/20 bg-[var(--color-aurora-purple)]/8 px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-purple)]"
															>
																{run.input_types.join('+')}
															</span>
														{/if}
														{#if run.output_type}
															<span
																class="inline-flex items-center rounded-md border border-[var(--color-aurora-amber)]/25 bg-[var(--color-aurora-amber)]/10 px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-amber)]"
															>
																→ {run.output_type}
															</span>
														{/if}
														{#if run.prompt_level}
															<span
																class="inline-flex items-center rounded-md border border-[var(--color-aurora-pink)]/20 bg-[var(--color-aurora-pink)]/8 px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-pink)]"
															>
																prompt {run.prompt_level}
															</span>
														{/if}
														<span
															class="inline-flex items-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]"
														>
															{runDescLevelKey(run)}
														</span>
													</div>
												</div>
												<div
													class="flex shrink-0 flex-col items-end justify-center gap-0.5 border-l border-[var(--border-subtle)] pl-3 text-right"
												>
													<span
														class="text-lg font-bold tabular-nums leading-none
															{active
															? 'text-[var(--color-aurora-cyan)]'
															: 'text-[var(--text-secondary)]'}"
													>
														{poolN}
													</span>
													<span
														class="text-[9px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
													>
														rows
													</span>
												</div>
											</button>
										{/each}
									</div>
								{/if}
							{/if}
							{#if selectedRunIds.size > 0 && _runFilteredResults.length === 0}
								<p
									class="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 text-[10px] leading-relaxed text-amber-200/90"
								>
									No task results match the selected runs with the current filters. Widen
									filters or choose different runs.
								</p>
							{/if}
						</div>
					</div>
				</div>
			{/if}

			<!-- Manual selection result list -->
			{#if selectionMode === 'manual'}
				<div class="border-t border-[var(--border-subtle)] pt-4">
					<div class="mb-3 flex w-full items-center justify-between">
						<button
							onclick={() => (resultsListExpanded = !resultsListExpanded)}
							class="flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]"
						>
							{#if resultsListExpanded}
								<ChevronDown class="h-3 w-3" />
							{:else}
								<ChevronRight class="h-3 w-3" />
							{/if}
							Results List ({_runFilteredResults.length})
							{#if resultsListSelectedCount > 0}
								<span
									class="ml-1 rounded-full bg-[var(--color-aurora-cyan)]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--color-aurora-cyan)]"
								>
									{resultsListSelectedCount} selected
								</span>
							{/if}
						</button>
						<div class="flex gap-2">
							<button
								type="button"
								onclick={selectAll}
								class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-cyan)] transition-colors hover:bg-[var(--color-aurora-cyan)]/10"
								>All</button
							>
							<button
								type="button"
								onclick={deselectAll}
								class="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
								>Clear</button
							>
						</div>
					</div>
					{#if resultsListExpanded}
						<div
							class="max-h-80 space-y-1 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2"
						>
							{#each _runFilteredResults as r (resultKey(r))}
								{@const isSelected = selectedKeys.has(resultKey(r))}
								<button
									onclick={() => toggleResult(r)}
									class="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left transition-all
										{isSelected
										? 'bg-[var(--color-aurora-cyan)]/5 ring-1 ring-[var(--color-aurora-cyan)]/20'
										: 'hover:bg-[var(--bg-hover)]'}"
								>
									<div
										class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all
											{isSelected
											? 'border-[var(--color-aurora-cyan)] bg-[var(--color-aurora-cyan)]/20'
											: 'border-[var(--border-strong)]'}"
									>
										{#if isSelected}
											<Check
												class="h-2.5 w-2.5 text-[var(--color-aurora-cyan)]"
											/>
										{/if}
									</div>
									<div class="min-w-0 flex-1">
										<div class="flex items-center gap-1.5">
											<span
												class="truncate text-xs font-medium text-[var(--text-primary)]"
											>
												{r.chart_id}/{r.task_id}
											</span>
										</div>
										<div class="mt-1 flex flex-wrap gap-1">
											<span
												class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-blue-500/15 text-blue-400 ring-1 ring-inset ring-blue-500/25"
											>
												{r.model_name}
											</span>
											{#if r.run_id != null && String(r.run_id).length > 0}
												<span
													class="inline-flex max-w-[min(100%,12rem)] items-center truncate rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-slate-500/15 text-slate-300 ring-1 ring-inset ring-slate-500/25"
													title={String(r.run_id)}
												>
													run:{String(r.run_id)}
												</span>
											{/if}
											<span
												class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-[var(--color-aurora-purple)]/15 text-[var(--color-aurora-purple)] ring-1 ring-inset ring-[var(--color-aurora-purple)]/25"
											>
												in:{inputsLabel(r)}
											</span>
											{#if r.output_type}
												<span
													class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-[var(--color-aurora-green)]/15 text-[var(--color-aurora-green)] ring-1 ring-inset ring-[var(--color-aurora-green)]/25"
												>
													out:{r.output_type}
												</span>
											{/if}
											{#if r.prompt_level}
												<span
													class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-[var(--color-aurora-amber)]/15 text-[var(--color-aurora-amber)] ring-1 ring-inset ring-[var(--color-aurora-amber)]/25"
												>
													prompt:{r.prompt_level}
												</span>
											{/if}
											<span
												class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-[var(--color-aurora-pink)]/15 text-[var(--color-aurora-pink)] ring-1 ring-inset ring-[var(--color-aurora-pink)]/25"
											>
												{descLevelKey(r)}
											</span>
											{#each vlmJudgeModelsForResult(r) as judge}
												<span
													class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-medium bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/25"
												>
													vlm:{judge}
												</span>
											{/each}
										</div>
									</div>
								</button>
							{/each}
						</div>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</div>
