<script lang="ts">
	import { onMount } from 'svelte';
	import { API_BASE } from '$lib/utils';
	import {
		AlertTriangle,
		Trash2,
		RefreshCw,
		CheckSquare,
		Square,
		Filter
	} from 'lucide-svelte';

	interface ErrorEntry {
		dataset_id: string;
		chart_id: string;
		task_id: string;
		index: number;
		model_name: string;
		model_type: string;
		input_types: string[];
		output_type: string;
		prompt_level: string;
		eval_error: string;
		meta_error: string;
		duration_seconds: number;
	}

	let errors = $state<ErrorEntry[]>([]);
	let loading = $state(true);
	let removing = $state(false);
	let selected = $state<Set<string>>(new Set());
	let filterModel = $state<string>('all');
	let filterErrorType = $state<string>('all');
	let removeResult = $state<{ removed: number; failed: number } | null>(null);

	function entryKey(e: ErrorEntry): string {
		return `${e.dataset_id}/${e.chart_id}/${e.task_id}@${e.index}`;
	}

	function classifyError(e: ErrorEntry): string {
		const text = (e.meta_error || e.eval_error).toLowerCase();
		if (text.includes('insufficient_quota') || text.includes('429')) return 'Quota Exceeded (429)';
		if (text.includes('503') || text.includes('unavailable')) return 'Service Unavailable (503)';
		if (text.includes('500') || text.includes('internal')) return 'Internal Error (500)';
		if (text.includes('moderation_blocked') || text.includes('safety')) return 'Moderation Blocked (400)';
		if (text.includes('bad_format')) return 'Bad Format';
		if (text.includes('no image data')) return 'No Image Data';
		return 'Other';
	}

	const models = $derived([...new Set(errors.map((e) => e.model_name))].sort());
	const errorTypes = $derived([...new Set(errors.map(classifyError))].sort());

	const filtered = $derived(
		errors.filter((e) => {
			if (filterModel !== 'all' && e.model_name !== filterModel) return false;
			if (filterErrorType !== 'all' && classifyError(e) !== filterErrorType) return false;
			return true;
		})
	);

	const grouped = $derived.by(() => {
		const map = new Map<string, { type: string; entries: ErrorEntry[] }>();
		for (const e of filtered) {
			const type = classifyError(e);
			if (!map.has(type)) map.set(type, { type, entries: [] });
			map.get(type)!.entries.push(e);
		}
		return [...map.values()].sort((a, b) => b.entries.length - a.entries.length);
	});

	const allFilteredSelected = $derived(
		filtered.length > 0 && filtered.every((e) => selected.has(entryKey(e)))
	);

	async function fetchErrors() {
		loading = true;
		removeResult = null;
		try {
			const res = await fetch(`${API_BASE}/errors`);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = await res.json();
			errors = data.errors ?? [];
		} catch {
			errors = [];
		} finally {
			loading = false;
		}
	}

	function toggleSelect(e: ErrorEntry) {
		const key = entryKey(e);
		const next = new Set(selected);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		selected = next;
	}

	function toggleAll() {
		if (allFilteredSelected) {
			const next = new Set(selected);
			for (const e of filtered) next.delete(entryKey(e));
			selected = next;
		} else {
			const next = new Set(selected);
			for (const e of filtered) next.add(entryKey(e));
			selected = next;
		}
	}

	async function removeSelected() {
		if (selected.size === 0) return;
		removing = true;
		removeResult = null;
		const entries = errors
			.filter((e) => selected.has(entryKey(e)))
			.map((e) => ({
				dataset_id: e.dataset_id,
				chart_id: e.chart_id,
				task_id: e.task_id,
				index: e.index
			}));
		try {
			const res = await fetch(`${API_BASE}/errors/remove`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ entries })
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = await res.json();
			removeResult = { removed: data.removed, failed: data.failed };
			selected = new Set();
			await fetchErrors();
		} catch {
			removeResult = { removed: 0, failed: entries.length };
		} finally {
			removing = false;
		}
	}

	onMount(fetchErrors);

	function errorTypeColor(type: string): string {
		if (type.includes('429') || type.includes('Quota')) return 'text-amber-500';
		if (type.includes('503') || type.includes('Unavailable')) return 'text-orange-500';
		if (type.includes('500') || type.includes('Internal')) return 'text-red-500';
		if (type.includes('Moderation')) return 'text-rose-400';
		if (type.includes('Bad Format')) return 'text-violet-400';
		if (type.includes('No Image')) return 'text-sky-400';
		return 'text-[var(--text-muted)]';
	}

	function errorTypeBg(type: string): string {
		if (type.includes('429') || type.includes('Quota')) return 'bg-amber-500/10 border-amber-500/20';
		if (type.includes('503') || type.includes('Unavailable')) return 'bg-orange-500/10 border-orange-500/20';
		if (type.includes('500') || type.includes('Internal')) return 'bg-red-500/10 border-red-500/20';
		if (type.includes('Moderation')) return 'bg-rose-400/10 border-rose-400/20';
		if (type.includes('Bad Format')) return 'bg-violet-400/10 border-violet-400/20';
		if (type.includes('No Image')) return 'bg-sky-400/10 border-sky-400/20';
		return 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]';
	}
</script>

<div class="mx-auto max-w-7xl space-y-6">
	<!-- Header -->
	<div class="flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-[var(--text-primary)]">Error Results</h1>
			<p class="mt-1 text-sm text-[var(--text-muted)]">
				Task results that failed due to API errors, format issues, or other problems.
				Remove them to allow re-running.
			</p>
		</div>
		<button
			onclick={fetchErrors}
			disabled={loading}
			class="flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-input)] disabled:opacity-50"
		>
			<RefreshCw class="h-4 w-4 {loading ? 'animate-spin' : ''}" />
			Refresh
		</button>
	</div>

	{#if loading}
		<div class="flex items-center justify-center py-20">
			<div class="flex items-center gap-3 text-[var(--text-muted)]">
				<RefreshCw class="h-5 w-5 animate-spin" />
				<span>Scanning result files for errors...</span>
			</div>
		</div>
	{:else if errors.length === 0}
		<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center">
			<div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10">
				<CheckSquare class="h-8 w-8 text-emerald-500" />
			</div>
			<h2 class="text-lg font-semibold text-[var(--text-primary)]">No Errors Found</h2>
			<p class="mt-2 text-sm text-[var(--text-muted)]">All task results are clean.</p>
		</div>
	{:else}
		<!-- Summary bar -->
		<div class="flex flex-wrap items-center gap-3">
			<div class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2">
				<span class="text-sm text-[var(--text-muted)]">Total errors:</span>
				<span class="ml-1 font-semibold text-red-400">{errors.length}</span>
			</div>

			<!-- Filters -->
			<div class="flex items-center gap-2">
				<Filter class="h-4 w-4 text-[var(--text-muted)]" />
				<select
					bind:value={filterModel}
					class="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--color-aurora-cyan)]/50"
				>
					<option value="all">All models</option>
					{#each models as m}
						<option value={m}>{m}</option>
					{/each}
				</select>
				<select
					bind:value={filterErrorType}
					class="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--color-aurora-cyan)]/50"
				>
					<option value="all">All error types</option>
					{#each errorTypes as t}
						<option value={t}>{t}</option>
					{/each}
				</select>
			</div>

			<div class="ml-auto flex items-center gap-3">
				{#if removeResult}
					<span class="text-sm {removeResult.failed > 0 ? 'text-amber-400' : 'text-emerald-400'}">
						Removed {removeResult.removed}{removeResult.failed > 0 ? `, ${removeResult.failed} failed` : ''}
					</span>
				{/if}

				<button
					onclick={toggleAll}
					class="flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-input)]"
				>
					{#if allFilteredSelected}
						<CheckSquare class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
						Deselect all
					{:else}
						<Square class="h-4 w-4" />
						Select all ({filtered.length})
					{/if}
				</button>

				<button
					onclick={removeSelected}
					disabled={selected.size === 0 || removing}
					class="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
				>
					{#if removing}
						<RefreshCw class="h-4 w-4 animate-spin" />
						Removing...
					{:else}
						<Trash2 class="h-4 w-4" />
						Remove selected ({selected.size})
					{/if}
				</button>
			</div>
		</div>

		<!-- Grouped error list -->
		<div class="space-y-4">
			{#each grouped as group}
				<div class="rounded-xl border {errorTypeBg(group.type)} overflow-hidden">
					<!-- Group header -->
					<div class="flex items-center gap-3 border-b border-[var(--border-subtle)] px-5 py-3">
						<AlertTriangle class="h-5 w-5 {errorTypeColor(group.type)}" />
						<span class="font-semibold {errorTypeColor(group.type)}">{group.type}</span>
						<span class="rounded-full bg-[var(--bg-input)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]">
							{group.entries.length}
						</span>
					</div>

					<!-- Entries table -->
					<div class="overflow-x-auto">
						<table class="w-full text-sm">
							<thead>
								<tr class="border-b border-[var(--border-subtle)] text-left text-xs uppercase tracking-wider text-[var(--text-muted)]">
									<th class="w-10 px-5 py-2.5"></th>
									<th class="px-3 py-2.5">Model</th>
									<th class="px-3 py-2.5">Chart</th>
									<th class="px-3 py-2.5">Task</th>
									<th class="px-3 py-2.5">I/O</th>
									<th class="px-3 py-2.5">Error</th>
									<th class="px-3 py-2.5 text-right">Duration</th>
								</tr>
							</thead>
							<tbody>
								{#each group.entries as entry}
									{@const key = entryKey(entry)}
									{@const isSelected = selected.has(key)}
									<tr
										class="border-b border-[var(--border-subtle)]/50 transition-colors {isSelected ? 'bg-[var(--color-aurora-cyan)]/5' : 'hover:bg-[var(--bg-hover)]'} cursor-pointer"
										onclick={() => toggleSelect(entry)}
									>
										<td class="px-5 py-2.5">
											{#if isSelected}
												<CheckSquare class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
											{:else}
												<Square class="h-4 w-4 text-[var(--text-muted)]" />
											{/if}
										</td>
										<td class="px-3 py-2.5">
											<span class="font-mono text-xs text-[var(--text-secondary)]">{entry.model_name}</span>
										</td>
										<td class="px-3 py-2.5">
											<span class="font-mono text-xs text-[var(--text-muted)]">{entry.chart_id}</span>
										</td>
										<td class="px-3 py-2.5">
											<span class="font-mono text-xs text-[var(--text-muted)]">{entry.task_id}</span>
										</td>
										<td class="px-3 py-2.5">
											<span class="rounded bg-[var(--bg-input)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-muted)]">
												{entry.input_types.join(',')} &rarr; {entry.output_type}
											</span>
										</td>
										<td class="max-w-xs truncate px-3 py-2.5">
											<span class="text-xs text-[var(--text-muted)]" title={entry.meta_error || entry.eval_error}>
												{entry.meta_error || entry.eval_error}
											</span>
										</td>
										<td class="px-3 py-2.5 text-right">
											<span class="font-mono text-xs text-[var(--text-muted)]">
												{entry.duration_seconds.toFixed(1)}s
											</span>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
