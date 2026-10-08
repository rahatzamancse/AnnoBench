<script lang="ts">
	import { onMount } from 'svelte';
	import { API_BASE } from '#lib/utils.js';
	import {
		AlertTriangle,
		Trash2,
		RefreshCw,
		CheckSquare,
		Square,
		Filter,
		Eye,
		Play,
		MessageSquare
	} from '@lucide/svelte';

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
		model_info: Record<string, unknown>;
		benchmark_config: Record<string, unknown>;
	}

	interface VlmJudgeError {
		dataset_id: string;
		chart_id: string;
		task_id: string;
		entry_index: number;
		vlm_eval_index: number;
		model_name: string;
		model_type: string;
		input_types: string[];
		output_type: string;
		prompt_level: string;
		judge_provider: string;
		judge_model: string;
		explanation: string;
		issues: string[];
	}

	let errors = $state<ErrorEntry[]>([]);
	let vlmErrors = $state<VlmJudgeError[]>([]);
	let loading = $state(true);
	let vlmLoading = $state(true);
	let removing = $state(false);
	let vlmRemoving = $state(false);
	let selected = $state<Set<string>>(new Set());
	let vlmSelected = $state<Set<string>>(new Set());
	let filterModel = $state<string>('all');
	let filterErrorType = $state<string>('all');
	let vlmFilterModel = $state<string>('all');
	let vlmFilterJudge = $state<string>('all');
	let removeResult = $state<{ removed: number; failed: number } | null>(null);
	let vlmRemoveResult = $state<{ removed: number; failed: number } | null>(null);
	let activeTab = $state<'task' | 'vlm'>('task');
	let rerunning = $state<Set<string>>(new Set());
	let rerunResults = $state<Map<string, { ok: boolean; message: string }>>(new Map());

	function entryKey(e: ErrorEntry): string {
		return `${e.dataset_id}/${e.chart_id}/${e.task_id}@${e.index}`;
	}

	function vlmEntryKey(e: VlmJudgeError): string {
		return `${e.dataset_id}/${e.chart_id}/${e.task_id}@${e.entry_index}:${e.vlm_eval_index}`;
	}

	function classifyError(e: ErrorEntry): string {
		const text = (e.meta_error || e.eval_error).toLowerCase();
		if (text.includes('insufficient_quota') || text.includes('429')) return 'Quota Exceeded (429)';
		if (text.includes('503') || text.includes('unavailable')) return 'Service Unavailable (503)';
		if (text.includes('500') || text.includes('internal')) return 'Internal Error (500)';
		if (text.includes('moderation_blocked') || text.includes('safety'))
			return 'Moderation Blocked (400)';
		if (text.includes('bad_format')) return 'Bad Format';
		if (text.includes('no raster data')) return 'No Raster Data';
		return 'Other';
	}

	function classifyVlmError(e: VlmJudgeError): string {
		const text = (e.explanation + ' ' + e.issues.join(' ')).toLowerCase();
		if (text.includes('500') || text.includes('internal')) return 'Internal Error (500)';
		if (text.includes('503') || text.includes('unavailable')) return 'Service Unavailable (503)';
		if (text.includes('429') || text.includes('quota')) return 'Quota Exceeded (429)';
		if (text.includes('could not parse')) return 'Parse Error';
		if (text.includes('invalid json')) return 'Invalid JSON';
		if (text.includes('missing annotation')) return 'Missing Rasters';
		if (text.includes('could not load')) return 'Missing Rasters';
		return 'Other';
	}

	const models = $derived([...new Set(errors.map((e) => e.model_name))].sort());
	const errorTypes = $derived([...new Set(errors.map(classifyError))].sort());

	const vlmModels = $derived([...new Set(vlmErrors.map((e) => e.model_name))].sort());
	const vlmJudges = $derived([...new Set(vlmErrors.map((e) => e.judge_model))].sort());

	const filtered = $derived(
		errors.filter((e) => {
			if (filterModel !== 'all' && e.model_name !== filterModel) return false;
			if (filterErrorType !== 'all' && classifyError(e) !== filterErrorType) return false;
			return true;
		})
	);

	const vlmFiltered = $derived(
		vlmErrors.filter((e) => {
			if (vlmFilterModel !== 'all' && e.model_name !== vlmFilterModel) return false;
			if (vlmFilterJudge !== 'all' && e.judge_model !== vlmFilterJudge) return false;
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

	const vlmGrouped = $derived.by(() => {
		const map = new Map<string, { type: string; entries: VlmJudgeError[] }>();
		for (const e of vlmFiltered) {
			const type = classifyVlmError(e);
			if (!map.has(type)) map.set(type, { type, entries: [] });
			map.get(type)!.entries.push(e);
		}
		return [...map.values()].sort((a, b) => b.entries.length - a.entries.length);
	});

	const allFilteredSelected = $derived(
		filtered.length > 0 && filtered.every((e) => selected.has(entryKey(e)))
	);

	const allVlmFilteredSelected = $derived(
		vlmFiltered.length > 0 && vlmFiltered.every((e) => vlmSelected.has(vlmEntryKey(e)))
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

	async function fetchVlmErrors() {
		vlmLoading = true;
		vlmRemoveResult = null;
		try {
			const res = await fetch(`${API_BASE}/errors/vlm-judge`);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = await res.json();
			vlmErrors = data.errors ?? [];
		} catch {
			vlmErrors = [];
		} finally {
			vlmLoading = false;
		}
	}

	async function fetchAll() {
		await Promise.all([fetchErrors(), fetchVlmErrors()]);
	}

	function toggleSelect(e: ErrorEntry) {
		const key = entryKey(e);
		const next = new Set(selected);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		selected = next;
	}

	function toggleVlmSelect(e: VlmJudgeError) {
		const key = vlmEntryKey(e);
		const next = new Set(vlmSelected);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		vlmSelected = next;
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

	function toggleAllVlm() {
		if (allVlmFilteredSelected) {
			const next = new Set(vlmSelected);
			for (const e of vlmFiltered) next.delete(vlmEntryKey(e));
			vlmSelected = next;
		} else {
			const next = new Set(vlmSelected);
			for (const e of vlmFiltered) next.add(vlmEntryKey(e));
			vlmSelected = next;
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

	async function removeVlmSelected() {
		if (vlmSelected.size === 0) return;
		vlmRemoving = true;
		vlmRemoveResult = null;
		const entries = vlmErrors
			.filter((e) => vlmSelected.has(vlmEntryKey(e)))
			.map((e) => ({
				dataset_id: e.dataset_id,
				chart_id: e.chart_id,
				task_id: e.task_id,
				entry_index: e.entry_index,
				vlm_eval_index: e.vlm_eval_index
			}));
		try {
			const res = await fetch(`${API_BASE}/errors/vlm-judge/remove`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ entries })
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = await res.json();
			vlmRemoveResult = { removed: data.removed, failed: data.failed };
			vlmSelected = new Set();
			await fetchVlmErrors();
		} catch {
			vlmRemoveResult = { removed: 0, failed: entries.length };
		} finally {
			vlmRemoving = false;
		}
	}

	async function rerunEntry(entry: ErrorEntry, withErrorFeed: boolean) {
		const key = entryKey(entry);
		const variant = withErrorFeed ? 'error-feed' : 'normal';
		const runKey = `${key}:${variant}`;
		if (rerunning.has(runKey)) return;

		const next = new Set(rerunning);
		next.add(runKey);
		rerunning = next;
		rerunResults = new Map(rerunResults);
		rerunResults.delete(runKey);

		const endpoint = withErrorFeed
			? `${API_BASE}/benchmark/tasks/${entry.dataset_id}/${entry.chart_id}/${entry.task_id}/rerun-with-error-feed`
			: `${API_BASE}/benchmark/tasks/${entry.dataset_id}/${entry.chart_id}/${entry.task_id}/rerun`;

		try {
			const res = await fetch(endpoint, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model_info: entry.model_info,
					benchmark_config: entry.benchmark_config
				})
			});
			const data = await res.json();
			if (res.ok) {
				rerunResults.set(runKey, { ok: true, message: data.message ?? 'Rerun started' });
			} else {
				rerunResults.set(runKey, {
					ok: false,
					message: data.detail ?? `HTTP ${res.status}`
				});
			}
		} catch (err) {
			rerunResults.set(runKey, { ok: false, message: String(err) });
		} finally {
			const done = new Set(rerunning);
			done.delete(runKey);
			rerunning = done;
			rerunResults = new Map(rerunResults);
		}
	}

	onMount(fetchAll);

	function errorTypeColor(type: string): string {
		if (type.includes('429') || type.includes('Quota')) return 'text-amber-500';
		if (type.includes('503') || type.includes('Unavailable')) return 'text-orange-500';
		if (type.includes('500') || type.includes('Internal')) return 'text-red-500';
		if (type.includes('Moderation')) return 'text-rose-400';
		if (type.includes('Bad Format') || type.includes('Parse') || type.includes('JSON'))
			return 'text-violet-400';
		if (type.includes('No Raster') || type.includes('Missing')) return 'text-sky-400';
		return 'text-[var(--text-muted)]';
	}

	function errorTypeBg(type: string): string {
		if (type.includes('429') || type.includes('Quota'))
			return 'bg-amber-500/10 border-amber-500/20';
		if (type.includes('503') || type.includes('Unavailable'))
			return 'bg-orange-500/10 border-orange-500/20';
		if (type.includes('500') || type.includes('Internal')) return 'bg-red-500/10 border-red-500/20';
		if (type.includes('Moderation')) return 'bg-rose-400/10 border-rose-400/20';
		if (type.includes('Bad Format') || type.includes('Parse') || type.includes('JSON'))
			return 'bg-violet-400/10 border-violet-400/20';
		if (type.includes('No Raster') || type.includes('Missing'))
			return 'bg-sky-400/10 border-sky-400/20';
		return 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]';
	}
</script>

<div class="mx-auto max-w-7xl space-y-6">
	<!-- Header -->
	<div class="flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-[var(--text-primary)]">Error Results</h1>
			<p class="mt-1 text-sm text-[var(--text-muted)]">
				Task results and VLM judge evaluations that failed. Remove them to allow re-running.
			</p>
		</div>
		<button
			onclick={fetchAll}
			disabled={loading || vlmLoading}
			class="flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-input)] disabled:opacity-50"
		>
			<RefreshCw class="h-4 w-4 {loading || vlmLoading ? 'animate-spin' : ''}" />
			Refresh
		</button>
	</div>

	<!-- Tabs -->
	<div
		class="flex gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
	>
		<button
			onclick={() => (activeTab = 'task')}
			class="flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors {activeTab ===
			'task'
				? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
				: 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
		>
			<AlertTriangle class="h-4 w-4" />
			Task Errors
			{#if errors.length > 0}
				<span class="rounded-full bg-red-500/15 px-2 py-0.5 text-xs font-semibold text-red-400"
					>{errors.length}</span
				>
			{/if}
		</button>
		<button
			onclick={() => (activeTab = 'vlm')}
			class="flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors {activeTab ===
			'vlm'
				? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
				: 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
		>
			<Eye class="h-4 w-4" />
			VLM Judge Errors
			{#if vlmErrors.length > 0}
				<span
					class="rounded-full bg-violet-500/15 px-2 py-0.5 text-xs font-semibold text-violet-400"
					>{vlmErrors.length}</span
				>
			{/if}
		</button>
	</div>

	<!-- Task Errors Tab -->
	{#if activeTab === 'task'}
		{#if loading}
			<div class="flex items-center justify-center py-20">
				<div class="flex items-center gap-3 text-[var(--text-muted)]">
					<RefreshCw class="h-5 w-5 animate-spin" />
					<span>Scanning result files for errors...</span>
				</div>
			</div>
		{:else if errors.length === 0}
			<div
				class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center"
			>
				<div
					class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10"
				>
					<CheckSquare class="h-8 w-8 text-emerald-500" />
				</div>
				<h2 class="text-lg font-semibold text-[var(--text-primary)]">No Task Errors Found</h2>
				<p class="mt-2 text-sm text-[var(--text-muted)]">All task results are clean.</p>
			</div>
		{:else}
			<!-- Summary bar -->
			<div class="flex flex-wrap items-center gap-3">
				<div
					class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2"
				>
					<span class="text-sm text-[var(--text-muted)]">Total errors:</span>
					<span class="ml-1 font-semibold text-red-400">{errors.length}</span>
				</div>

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
							Removed {removeResult.removed}{removeResult.failed > 0
								? `, ${removeResult.failed} failed`
								: ''}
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
						class="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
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

			<div class="space-y-4">
				{#each grouped as group}
					<div class="rounded-xl border {errorTypeBg(group.type)} overflow-hidden">
						<div class="flex items-center gap-3 border-b border-[var(--border-subtle)] px-5 py-3">
							<AlertTriangle class="h-5 w-5 {errorTypeColor(group.type)}" />
							<span class="font-semibold {errorTypeColor(group.type)}">{group.type}</span>
							<span
								class="rounded-full bg-[var(--bg-input)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]"
							>
								{group.entries.length}
							</span>
						</div>

						<div class="overflow-x-auto">
							<table class="w-full text-sm">
								<thead>
									<tr
										class="border-b border-[var(--border-subtle)] text-left text-xs tracking-wider text-[var(--text-muted)] uppercase"
									>
										<th class="w-10 px-5 py-2.5"></th>
										<th class="px-3 py-2.5">Model</th>
										<th class="px-3 py-2.5">Chart</th>
										<th class="px-3 py-2.5">Task</th>
										<th class="px-3 py-2.5">I/O</th>
										<th class="px-3 py-2.5">Error</th>
										<th class="px-3 py-2.5 text-right">Duration</th>
										<th class="px-3 py-2.5 text-right">Actions</th>
									</tr>
								</thead>
								<tbody>
									{#each group.entries as entry}
										{@const key = entryKey(entry)}
										{@const isSelected = selected.has(key)}
										{@const rerunKey = `${key}:normal`}
										{@const errorFeedKey = `${key}:error-feed`}
										{@const isRerunning = rerunning.has(rerunKey)}
										{@const isErrorFeedRunning = rerunning.has(errorFeedKey)}
										{@const rerunResult = rerunResults.get(rerunKey)}
										{@const errorFeedResult = rerunResults.get(errorFeedKey)}
										<tr
											class="border-b border-[var(--border-subtle)]/50 transition-colors {isSelected
												? 'bg-[var(--color-aurora-cyan)]/5'
												: 'hover:bg-[var(--bg-hover)]'}"
										>
											<td class="cursor-pointer px-5 py-2.5" onclick={() => toggleSelect(entry)}>
												{#if isSelected}
													<CheckSquare class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
												{:else}
													<Square class="h-4 w-4 text-[var(--text-muted)]" />
												{/if}
											</td>
											<td class="cursor-pointer px-3 py-2.5" onclick={() => toggleSelect(entry)}>
												<span class="font-mono text-xs text-[var(--text-secondary)]"
													>{entry.model_name}</span
												>
											</td>
											<td class="cursor-pointer px-3 py-2.5" onclick={() => toggleSelect(entry)}>
												<span class="font-mono text-xs text-[var(--text-muted)]"
													>{entry.chart_id}</span
												>
											</td>
											<td class="cursor-pointer px-3 py-2.5" onclick={() => toggleSelect(entry)}>
												<span class="font-mono text-xs text-[var(--text-muted)]"
													>{entry.task_id}</span
												>
											</td>
											<td class="cursor-pointer px-3 py-2.5" onclick={() => toggleSelect(entry)}>
												<span
													class="rounded bg-[var(--bg-input)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-muted)]"
												>
													{entry.input_types.join(',')} &rarr; {entry.output_type}
												</span>
											</td>
											<td
												class="max-w-xs cursor-pointer truncate px-3 py-2.5"
												onclick={() => toggleSelect(entry)}
											>
												<span
													class="text-xs text-[var(--text-muted)]"
													title={entry.meta_error || entry.eval_error}
												>
													{entry.meta_error || entry.eval_error}
												</span>
											</td>
											<td
												class="cursor-pointer px-3 py-2.5 text-right"
												onclick={() => toggleSelect(entry)}
											>
												<span class="font-mono text-xs text-[var(--text-muted)]">
													{entry.duration_seconds.toFixed(1)}s
												</span>
											</td>
											<td class="px-3 py-2.5">
												<div class="flex items-center justify-end gap-1.5">
													<button
														onclick={(e) => {
															e.stopPropagation();
															rerunEntry(entry, false);
														}}
														disabled={isRerunning}
														class="flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-1 text-[10px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-input)] disabled:cursor-not-allowed disabled:opacity-40"
														title="Rerun this task"
													>
														{#if isRerunning}
															<RefreshCw class="h-3 w-3 animate-spin" />
														{:else if rerunResult?.ok}
															<CheckSquare class="h-3 w-3 text-emerald-400" />
														{:else}
															<Play class="h-3 w-3" />
														{/if}
														Rerun
													</button>
													<button
														onclick={(e) => {
															e.stopPropagation();
															rerunEntry(entry, true);
														}}
														disabled={isErrorFeedRunning}
														class="flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-medium text-amber-400 transition-colors hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40"
														title="Rerun with previous output and error fed back to the model"
													>
														{#if isErrorFeedRunning}
															<RefreshCw class="h-3 w-3 animate-spin" />
														{:else if errorFeedResult?.ok}
															<CheckSquare class="h-3 w-3 text-emerald-400" />
														{:else}
															<MessageSquare class="h-3 w-3" />
														{/if}
														Rerun w/ error feed
													</button>
												</div>
												{#if rerunResult && !rerunResult.ok}
													<div
														class="mt-1 text-right text-[10px] text-red-400"
														title={rerunResult.message}
													>
														{rerunResult.message.slice(0, 60)}
													</div>
												{/if}
												{#if errorFeedResult && !errorFeedResult.ok}
													<div
														class="mt-1 text-right text-[10px] text-red-400"
														title={errorFeedResult.message}
													>
														{errorFeedResult.message.slice(0, 60)}
													</div>
												{/if}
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
	{/if}

	<!-- VLM Judge Errors Tab -->
	{#if activeTab === 'vlm'}
		{#if vlmLoading}
			<div class="flex items-center justify-center py-20">
				<div class="flex items-center gap-3 text-[var(--text-muted)]">
					<RefreshCw class="h-5 w-5 animate-spin" />
					<span>Scanning VLM judge evaluations for errors...</span>
				</div>
			</div>
		{:else if vlmErrors.length === 0}
			<div
				class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center"
			>
				<div
					class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10"
				>
					<CheckSquare class="h-8 w-8 text-emerald-500" />
				</div>
				<h2 class="text-lg font-semibold text-[var(--text-primary)]">No VLM Judge Errors Found</h2>
				<p class="mt-2 text-sm text-[var(--text-muted)]">All VLM judge evaluations are clean.</p>
			</div>
		{:else}
			<div class="flex flex-wrap items-center gap-3">
				<div
					class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2"
				>
					<span class="text-sm text-[var(--text-muted)]">Total VLM errors:</span>
					<span class="ml-1 font-semibold text-violet-400">{vlmErrors.length}</span>
				</div>

				<div class="flex items-center gap-2">
					<Filter class="h-4 w-4 text-[var(--text-muted)]" />
					<select
						bind:value={vlmFilterModel}
						class="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--color-aurora-cyan)]/50"
					>
						<option value="all">All models</option>
						{#each vlmModels as m}
							<option value={m}>{m}</option>
						{/each}
					</select>
					<select
						bind:value={vlmFilterJudge}
						class="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--color-aurora-cyan)]/50"
					>
						<option value="all">All judges</option>
						{#each vlmJudges as j}
							<option value={j}>{j}</option>
						{/each}
					</select>
				</div>

				<div class="ml-auto flex items-center gap-3">
					{#if vlmRemoveResult}
						<span
							class="text-sm {vlmRemoveResult.failed > 0 ? 'text-amber-400' : 'text-emerald-400'}"
						>
							Removed {vlmRemoveResult.removed}{vlmRemoveResult.failed > 0
								? `, ${vlmRemoveResult.failed} failed`
								: ''}
						</span>
					{/if}

					<button
						onclick={toggleAllVlm}
						class="flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-input)]"
					>
						{#if allVlmFilteredSelected}
							<CheckSquare class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
							Deselect all
						{:else}
							<Square class="h-4 w-4" />
							Select all ({vlmFiltered.length})
						{/if}
					</button>

					<button
						onclick={removeVlmSelected}
						disabled={vlmSelected.size === 0 || vlmRemoving}
						class="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
					>
						{#if vlmRemoving}
							<RefreshCw class="h-4 w-4 animate-spin" />
							Removing...
						{:else}
							<Trash2 class="h-4 w-4" />
							Remove selected ({vlmSelected.size})
						{/if}
					</button>
				</div>
			</div>

			<p class="text-xs text-[var(--text-muted)]">
				Removing a VLM judge error deletes only that specific judge evaluation, not the entire task
				result or other judge evaluations.
			</p>

			<div class="space-y-4">
				{#each vlmGrouped as group}
					<div class="rounded-xl border {errorTypeBg(group.type)} overflow-hidden">
						<div class="flex items-center gap-3 border-b border-[var(--border-subtle)] px-5 py-3">
							<Eye class="h-5 w-5 {errorTypeColor(group.type)}" />
							<span class="font-semibold {errorTypeColor(group.type)}">{group.type}</span>
							<span
								class="rounded-full bg-[var(--bg-input)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]"
							>
								{group.entries.length}
							</span>
						</div>

						<div class="overflow-x-auto">
							<table class="w-full text-sm">
								<thead>
									<tr
										class="border-b border-[var(--border-subtle)] text-left text-xs tracking-wider text-[var(--text-muted)] uppercase"
									>
										<th class="w-10 px-5 py-2.5"></th>
										<th class="px-3 py-2.5">Model</th>
										<th class="px-3 py-2.5">Judge</th>
										<th class="px-3 py-2.5">Chart</th>
										<th class="px-3 py-2.5">Task</th>
										<th class="px-3 py-2.5">I/O</th>
										<th class="px-3 py-2.5">Error</th>
									</tr>
								</thead>
								<tbody>
									{#each group.entries as entry}
										{@const key = vlmEntryKey(entry)}
										{@const isSelected = vlmSelected.has(key)}
										<tr
											class="border-b border-[var(--border-subtle)]/50 transition-colors {isSelected
												? 'bg-[var(--color-aurora-cyan)]/5'
												: 'hover:bg-[var(--bg-hover)]'} cursor-pointer"
											onclick={() => toggleVlmSelect(entry)}
										>
											<td class="px-5 py-2.5">
												{#if isSelected}
													<CheckSquare class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
												{:else}
													<Square class="h-4 w-4 text-[var(--text-muted)]" />
												{/if}
											</td>
											<td class="px-3 py-2.5">
												<span class="font-mono text-xs text-[var(--text-secondary)]"
													>{entry.model_name}</span
												>
											</td>
											<td class="px-3 py-2.5">
												<div class="flex flex-col">
													<span class="font-mono text-xs text-[var(--text-secondary)]"
														>{entry.judge_model}</span
													>
													<span class="font-mono text-[10px] text-[var(--text-muted)]"
														>{entry.judge_provider}</span
													>
												</div>
											</td>
											<td class="px-3 py-2.5">
												<span class="font-mono text-xs text-[var(--text-muted)]"
													>{entry.chart_id}</span
												>
											</td>
											<td class="px-3 py-2.5">
												<span class="font-mono text-xs text-[var(--text-muted)]"
													>{entry.task_id}</span
												>
											</td>
											<td class="px-3 py-2.5">
												<span
													class="rounded bg-[var(--bg-input)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-muted)]"
												>
													{entry.input_types.join(',')} &rarr; {entry.output_type}
												</span>
											</td>
											<td class="max-w-xs truncate px-3 py-2.5">
												<span class="text-xs text-[var(--text-muted)]" title={entry.explanation}>
													{entry.issues.join('; ')} — {entry.explanation.slice(0, 120)}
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
	{/if}
</div>
