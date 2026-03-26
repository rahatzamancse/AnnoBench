<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Package,
		Download,
		Loader2,
		ChevronDown,
		ChevronRight,
		X,
		Filter,
		History
	} from 'lucide-svelte';
	import {
		analysisState,
		loadAnalysisResults,
		runsState,
		loadRunsList,
		type AnalysisResult,
		type RunSummary
	} from '$lib/stores.svelte';
	import { API_BASE } from '$lib/utils';

	interface TaskRef {
		dataset_id: string;
		chart_id: string;
		task_id: string;
		task_type: string;
	}

	interface ConfigGroup {
		key: string;
		model_name: string;
		model_info: Record<string, unknown>;
		benchmark_config: Record<string, unknown>;
		tasks: TaskRef[];
		timestamp: string;
	}

	interface ConfigSelection {
		expanded: boolean;
		selectedKeys: Set<string>;
	}

	interface LoadedRunSlice {
		model_info: Record<string, unknown>;
		benchmark_config: Record<string, unknown>;
		tasks: TaskRef[];
	}

	interface LoadedRun {
		run_id: string;
		/** One entry for a normal run; one per model for `batch` API responses. */
		slices: LoadedRunSlice[];
	}

	interface ExportTask {
		model_info: Record<string, unknown>;
		benchmark_config: Record<string, unknown>;
		dataset_id: string;
		chart_id: string;
		task_id: string;
		task_type: string;
		cfgKey: string;
	}

	// ── Run selection state ──────────────────────────────────────────
	let selectedRunIds = $state<Set<string>>(new Set());
	let runDetailsCache = $state<Record<string, LoadedRun>>({});
	let loadingRunIds = $state<Set<string>>(new Set());

	// ── Filter state ─────────────────────────────────────────────────
	let filterInputTypes = $state<string[]>([]);
	let filterOutputTypes = $state<string[]>([]);
	let filterPromptLevels = $state<string[]>([]);
	let filterDescLevels = $state<string[]>([]);

	// ── Config selection state ───────────────────────────────────────
	let selectedConfigs = $state<Record<string, ConfigSelection>>({});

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

	// ── Section collapse state ───────────────────────────────────────
	let runsExpanded = $state(true);
	let filtersExpanded = $state(true);
	let configsExpanded = $state(true);

	// ── Helpers ──────────────────────────────────────────────────────

	function buildConfigKey(mi: Record<string, unknown>, bc: Record<string, unknown>): string {
		const cfg = (mi.config ?? {}) as Record<string, unknown>;
		return `${mi.model_name ?? ''}::${cfg.temperature ?? ''}::${[...((bc.input_types as string[]) ?? [])].sort().join(',')}::${bc.output_type ?? ''}::${bc.prompt_level ?? ''}::${[...((bc.chart_description_levels as string[]) ?? [])].sort().join(',')}`;
	}

	function configKeyFromResult(r: AnalysisResult): string {
		return buildConfigKey(r.model_info ?? {}, r.benchmark_config ?? {});
	}

	function descLevelKey(descLevels: string[] | null | undefined): string {
		if (!descLevels || descLevels.length === 0) return 'none';
		return `level ${descLevels.length}`;
	}

	function taskKey(chart_id: string, task_id: string): string {
		return `${chart_id}/${task_id}`;
	}

	function taskDedupeKey(cfgKey: string, chart_id: string, task_id: string): string {
		return `${cfgKey}::${chart_id}::${task_id}`;
	}

	function formatDuration(totalSec: number): string {
		const h = Math.floor(totalSec / 3600);
		const m = Math.floor((totalSec % 3600) / 60);
		const s = totalSec % 60;
		if (h > 0) return `${h}h ${m}m`;
		if (m > 0) return `${m}m ${s}s`;
		return `${s}s`;
	}

	function formatDate(ts: string): string {
		if (!ts) return '';
		try {
			const d = new Date(ts);
			if (isNaN(d.getTime())) return ts.slice(0, 10);
			return d.toLocaleDateString(undefined, {
				year: 'numeric',
				month: 'short',
				day: 'numeric'
			});
		} catch {
			return ts.slice(0, 10);
		}
	}

	function formatRunDuration(secs: number): string {
		if (secs < 60) return `${Math.round(secs)}s`;
		if (secs < 3600) return `${Math.round(secs / 60)}m`;
		return `${(secs / 3600).toFixed(1)}h`;
	}

	function toggleFilter(arr: string[], value: string): string[] {
		return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
	}

	// ── Available filter values (union of both data sources) ─────────

	const allInputTypes = $derived.by(() => {
		const s = new Set<string>();
		for (const run of runsState.runs) for (const t of run.input_types ?? []) s.add(t);
		for (const r of analysisState.results) for (const t of r.inputs_used ?? []) s.add(t);
		return [...s].sort();
	});

	const allOutputTypes = $derived.by(() => {
		const s = new Set<string>();
		for (const run of runsState.runs) if (run.output_type) s.add(run.output_type);
		for (const r of analysisState.results) if (r.output_type) s.add(r.output_type);
		return [...s].sort();
	});

	const allPromptLevels = $derived.by(() => {
		const s = new Set<string>();
		for (const run of runsState.runs) if (run.prompt_level) s.add(run.prompt_level);
		for (const r of analysisState.results) if (r.prompt_level) s.add(r.prompt_level);
		return [...s].sort();
	});

	const allDescLevels = $derived.by(() => {
		const s = new Set<string>();
		for (const run of runsState.runs) s.add(descLevelKey(run.chart_description_levels));
		for (const r of analysisState.results) s.add(descLevelKey(r.chart_description_levels));
		return [...s].sort();
	});

	const hasActiveFilters = $derived(
		filterInputTypes.length > 0 ||
			filterOutputTypes.length > 0 ||
			filterPromptLevels.length > 0 ||
			filterDescLevels.length > 0
	);

	// ── Filtered runs ────────────────────────────────────────────────

	const filteredRuns = $derived.by(() => {
		return runsState.runs.filter((r) => {
			if (
				filterInputTypes.length > 0 &&
				!(r.input_types ?? []).some((i) => filterInputTypes.includes(i))
			)
				return false;
			if (filterOutputTypes.length > 0 && !filterOutputTypes.includes(r.output_type ?? ''))
				return false;
			if (filterPromptLevels.length > 0 && !filterPromptLevels.includes(r.prompt_level ?? ''))
				return false;
			if (
				filterDescLevels.length > 0 &&
				!filterDescLevels.includes(descLevelKey(r.chart_description_levels))
			)
				return false;
			return true;
		});
	});

	const filteredRunIdSet = $derived(new Set(filteredRuns.map((r) => r.run_id)));

	// ── Filtered analysis results & config groups ────────────────────

	const filteredAnalysisResults = $derived.by(() => {
		return analysisState.results.filter((r) => {
			if (
				filterInputTypes.length > 0 &&
				!r.inputs_used.some((i) => filterInputTypes.includes(i))
			)
				return false;
			if (filterOutputTypes.length > 0 && !filterOutputTypes.includes(r.output_type))
				return false;
			if (
				filterPromptLevels.length > 0 &&
				!filterPromptLevels.includes(r.prompt_level ?? '')
			)
				return false;
			if (
				filterDescLevels.length > 0 &&
				!filterDescLevels.includes(descLevelKey(r.chart_description_levels))
			)
				return false;
			return true;
		});
	});

	const configGroups = $derived.by((): ConfigGroup[] => {
		const grouped = new Map<string, ConfigGroup>();
		for (const r of filteredAnalysisResults) {
			const ck = configKeyFromResult(r);
			if (!grouped.has(ck)) {
				grouped.set(ck, {
					key: ck,
					model_name: r.model_name,
					model_info: r.model_info,
					benchmark_config: r.benchmark_config,
					tasks: [],
					timestamp: r.timestamp ?? ''
				});
			}
			const group = grouped.get(ck)!;
			group.tasks.push({
				dataset_id: r.dataset_id,
				chart_id: r.chart_id,
				task_id: r.task_id,
				task_type: r.task_type
			});
			if ((r.timestamp ?? '') > group.timestamp) {
				group.timestamp = r.timestamp ?? '';
			}
		}
		return [...grouped.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
	});

	// ── Merged + deduplicated tasks for export ───────────────────────

	const mergedTasks = $derived.by((): Map<string, ExportTask> => {
		const tasks = new Map<string, ExportTask>();

		for (const runId of selectedRunIds) {
			if (!filteredRunIdSet.has(runId)) continue;
			const loaded = runDetailsCache[runId];
			if (!loaded) continue;
			for (const slice of loaded.slices) {
				const ck = buildConfigKey(slice.model_info, slice.benchmark_config);
				for (const t of slice.tasks) {
					const dk = taskDedupeKey(ck, t.chart_id, t.task_id);
					if (!tasks.has(dk)) {
						tasks.set(dk, {
							model_info: slice.model_info,
							benchmark_config: slice.benchmark_config,
							dataset_id: t.dataset_id,
							chart_id: t.chart_id,
							task_id: t.task_id,
							task_type: t.task_type,
							cfgKey: ck
						});
					}
				}
			}
		}

		for (const [cfgKey, sel] of Object.entries(selectedConfigs)) {
			const group = configGroups.find((g) => g.key === cfgKey);
			if (!group) continue;
			for (const t of group.tasks) {
				if (!sel.selectedKeys.has(taskKey(t.chart_id, t.task_id))) continue;
				const dk = taskDedupeKey(cfgKey, t.chart_id, t.task_id);
				if (!tasks.has(dk)) {
					tasks.set(dk, {
						model_info: group.model_info,
						benchmark_config: group.benchmark_config,
						dataset_id: t.dataset_id,
						chart_id: t.chart_id,
						task_id: t.task_id,
						task_type: t.task_type,
						cfgKey: cfgKey
					});
				}
			}
		}

		return tasks;
	});

	const totalMergedTasks = $derived(mergedTasks.size);
	const mergedConfigCount = $derived(
		new Set([...mergedTasks.values()].map((t) => t.cfgKey)).size
	);

	const effectiveSelectedRunCount = $derived(
		[...selectedRunIds].filter((id) => filteredRunIdSet.has(id)).length
	);

	const configGroupKeySet = $derived(new Set(configGroups.map((g) => g.key)));
	const effectiveSelectedConfigCount = $derived(
		Object.keys(selectedConfigs).filter((k) => configGroupKeySet.has(k)).length
	);

	const runsStillLoading = $derived(
		[...selectedRunIds].some(
			(id) => filteredRunIdSet.has(id) && !runDetailsCache[id] && loadingRunIds.has(id)
		)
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
			!runsStillLoading &&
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

	// ── Run selection functions ───────────────────────────────────────

	function resultsToTaskRefs(results: Record<string, unknown>[]): TaskRef[] {
		return results.map((r) => ({
			dataset_id: (r.dataset_id as string) ?? '',
			chart_id: r.chart_id as string,
			task_id: r.task_id as string,
			task_type: r.task_type as string
		}));
	}

	async function fetchRunDetails(runId: string): Promise<LoadedRun | null> {
		try {
			const response = await fetch(
				`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}`
			);
			if (!response.ok) return null;
			const data = await response.json();
			const bc = data.benchmark_config as Record<string, unknown>;

			if (data.batch && Array.isArray(data.model_runs) && data.model_runs.length > 0) {
				const slices: LoadedRunSlice[] = data.model_runs.map(
					(mr: Record<string, unknown>) => ({
						model_info: (mr.model_info as Record<string, unknown>) ?? {},
						benchmark_config: bc,
						tasks: resultsToTaskRefs((mr.results as Record<string, unknown>[]) ?? [])
					})
				);
				return { run_id: data.run_id, slices };
			}

			return {
				run_id: data.run_id,
				slices: [
					{
						model_info: (data.model_info as Record<string, unknown>) ?? {},
						benchmark_config: bc,
						tasks: resultsToTaskRefs((data.results as Record<string, unknown>[]) ?? [])
					}
				]
			};
		} catch {
			return null;
		}
	}

	async function fetchAndCacheRun(runId: string) {
		if (runDetailsCache[runId]) return;
		loadingRunIds = new Set([...loadingRunIds, runId]);
		const details = await fetchRunDetails(runId);
		const next = new Set(loadingRunIds);
		next.delete(runId);
		loadingRunIds = next;
		if (details) {
			runDetailsCache = { ...runDetailsCache, [runId]: details };
		}
	}

	async function toggleRun(run: RunSummary) {
		const next = new Set(selectedRunIds);
		if (next.has(run.run_id)) {
			next.delete(run.run_id);
			selectedRunIds = next;
			return;
		}
		next.add(run.run_id);
		selectedRunIds = next;
		fetchAndCacheRun(run.run_id);
	}

	function selectAllRuns() {
		selectedRunIds = new Set(filteredRuns.map((r) => r.run_id));
		for (const run of filteredRuns) fetchAndCacheRun(run.run_id);
	}

	function clearRuns() {
		selectedRunIds = new Set();
	}

	// ── Config selection functions ────────────────────────────────────

	function toggleConfig(cfg: ConfigGroup) {
		if (selectedConfigs[cfg.key]) {
			const { [cfg.key]: _, ...rest } = selectedConfigs;
			selectedConfigs = rest;
			return;
		}
		const allKeys = new Set(cfg.tasks.map((t) => taskKey(t.chart_id, t.task_id)));
		selectedConfigs = {
			...selectedConfigs,
			[cfg.key]: { expanded: true, selectedKeys: allKeys }
		};
	}

	function toggleExpanded(key: string) {
		const sel = selectedConfigs[key];
		if (!sel) return;
		selectedConfigs = {
			...selectedConfigs,
			[key]: { ...sel, expanded: !sel.expanded }
		};
	}

	function toggleTask(cfgKey: string, chart_id: string, task_id: string) {
		const sel = selectedConfigs[cfgKey];
		if (!sel) return;
		const key = taskKey(chart_id, task_id);
		const next = new Set(sel.selectedKeys);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		selectedConfigs = {
			...selectedConfigs,
			[cfgKey]: { ...sel, selectedKeys: next }
		};
	}

	function selectAllTasks(cfgKey: string) {
		const group = configGroups.find((g) => g.key === cfgKey);
		const sel = selectedConfigs[cfgKey];
		if (!sel || !group) return;
		selectedConfigs = {
			...selectedConfigs,
			[cfgKey]: {
				...sel,
				selectedKeys: new Set(group.tasks.map((t) => taskKey(t.chart_id, t.task_id)))
			}
		};
	}

	function deselectAllTasks(cfgKey: string) {
		const sel = selectedConfigs[cfgKey];
		if (!sel) return;
		selectedConfigs = {
			...selectedConfigs,
			[cfgKey]: { ...sel, selectedKeys: new Set() }
		};
	}

	function selectAllConfigs() {
		const next: Record<string, ConfigSelection> = {};
		for (const cfg of configGroups) {
			next[cfg.key] = {
				expanded: false,
				selectedKeys: new Set(cfg.tasks.map((t) => taskKey(t.chart_id, t.task_id)))
			};
		}
		selectedConfigs = next;
	}

	function clearConfigs() {
		selectedConfigs = {};
	}

	// ── Filter helpers ───────────────────────────────────────────────

	function clearAllFilters() {
		filterInputTypes = [];
		filterOutputTypes = [];
		filterPromptLevels = [];
		filterDescLevels = [];
	}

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
			Select runs and model configurations to export as a Revisit user study
		</p>
	</div>

	<div class="grid grid-cols-1 gap-8 lg:grid-cols-5">
		<!-- Left: Selection panels -->
		<div class="space-y-4 lg:col-span-3">
			<!-- ═══ Runs Section ═══ -->
			<div class="glass rounded-xl p-6">
				<button
					type="button"
					class="flex w-full items-center justify-between"
					onclick={() => (runsExpanded = !runsExpanded)}
				>
					<h2 class="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
						<History class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
						Benchmark Runs
						{#if selectedRunIds.size > 0}
							<span class="text-xs font-normal text-[var(--color-aurora-cyan)]">
								{selectedRunIds.size} selected
							</span>
						{/if}
					</h2>
					{#if runsExpanded}
						<ChevronDown class="h-4 w-4 text-[var(--text-primary)]/40" />
					{:else}
						<ChevronRight class="h-4 w-4 text-[var(--text-primary)]/40" />
					{/if}
				</button>

				{#if runsExpanded}
					<div class="mt-4">
						{#if runsState.loading}
							<div class="flex items-center gap-2 py-6 text-[var(--text-primary)]/40">
								<Loader2 class="h-5 w-5 animate-spin" />
								<span>Loading runs...</span>
							</div>
						{:else if filteredRuns.length === 0}
							<p class="py-6 text-center text-[var(--text-primary)]/40">
								{#if runsState.runs.length === 0}
									No benchmark runs found. Run a benchmark first.
								{:else}
									No runs match the current filters.
								{/if}
							</p>
						{:else}
							<div class="mb-3 flex items-center justify-between">
								<span class="text-xs text-[var(--text-primary)]/40">
									{filteredRuns.length} run{filteredRuns.length !== 1 ? 's' : ''}
								</span>
								<div class="flex gap-2">
									<button
										type="button"
										class="text-xs text-[var(--color-aurora-cyan)] hover:underline"
										onclick={selectAllRuns}
									>
										Select all
									</button>
									<button
										type="button"
										class="text-xs text-[var(--text-primary)]/40 hover:text-[var(--text-primary)] hover:underline"
										onclick={clearRuns}
									>
										Clear
									</button>
								</div>
							</div>
							<div class="max-h-80 space-y-1.5 overflow-y-auto">
								{#each filteredRuns as run (run.run_id)}
									{@const isSelected = selectedRunIds.has(run.run_id)}
									{@const isLoading = loadingRunIds.has(run.run_id)}
									{@const cached = runDetailsCache[run.run_id]}
									<button
										type="button"
										class="flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors {isSelected
											? 'border-[var(--color-aurora-cyan)]/40 bg-[var(--color-aurora-cyan)]/5'
											: 'border-white/5 bg-white/[0.02] hover:bg-[var(--bg-input)]'}"
										onclick={() => toggleRun(run)}
									>
										<div
											class="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border transition-colors {isSelected
												? 'border-[var(--color-aurora-cyan)] bg-[var(--color-aurora-cyan)]'
												: 'border-white/20'}"
										>
											{#if isSelected}
												<svg
													class="h-3 w-3 text-[var(--text-primary)]"
													viewBox="0 0 12 12"
													fill="none"
												>
													<path
														d="M2 6l3 3 5-5"
														stroke="currentColor"
														stroke-width="2"
														stroke-linecap="round"
														stroke-linejoin="round"
													/>
												</svg>
											{/if}
										</div>

										<div class="min-w-0 flex-1">
											<div class="flex items-center gap-2">
												<span class="font-medium text-[var(--text-primary)]"
													>{run.model_name}</span
												>
												<span class="text-[10px] text-[var(--text-primary)]/30"
													>{formatDate(run.timestamp)}</span
												>
												{#if run.status && run.status !== 'completed'}
													<span
														class="rounded px-1.5 py-0.5 text-[10px] bg-[var(--color-aurora-amber)]/15 text-[var(--color-aurora-amber)]"
													>
														{run.status}
													</span>
												{/if}
											</div>
											<div
												class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-primary)]/40"
											>
												<span>{run.total_tasks} tasks</span>
												<span class="text-[var(--text-primary)]/20">|</span>
												<span>{formatRunDuration(run.duration_seconds)}</span>
												{#if run.input_types}
													{#each run.input_types as inputType}
														<span
															class="rounded-md bg-[var(--color-aurora-purple)]/15 px-1.5 py-0.5 text-[var(--color-aurora-purple)] ring-1 ring-inset ring-[var(--color-aurora-purple)]/25"
															>in:{inputType}</span
														>
													{/each}
												{/if}
												{#if run.output_type}
													<span
														class="rounded-md bg-[var(--color-aurora-green)]/15 px-1.5 py-0.5 text-[var(--color-aurora-green)] ring-1 ring-inset ring-[var(--color-aurora-green)]/25"
														>out:{run.output_type}</span
													>
												{/if}
												{#if run.prompt_level}
													<span
														class="rounded-md bg-[var(--color-aurora-amber)]/15 px-1.5 py-0.5 text-[var(--color-aurora-amber)] ring-1 ring-inset ring-[var(--color-aurora-amber)]/25"
														>prompt:{run.prompt_level}</span
													>
												{/if}
												{#if run.chart_description_levels && run.chart_description_levels.length > 0}
													{#each run.chart_description_levels as descLevel}
														<span
															class="rounded-md bg-[var(--color-aurora-pink)]/15 px-1.5 py-0.5 text-[var(--color-aurora-pink)] ring-1 ring-inset ring-[var(--color-aurora-pink)]/25"
															>desc:{descLevel}</span
														>
													{/each}
												{/if}
											</div>
										</div>

										{#if isSelected && isLoading}
											<Loader2 class="h-4 w-4 flex-shrink-0 animate-spin text-[var(--color-aurora-cyan)]/60" />
										{:else if isSelected && cached}
											<span class="text-xs text-[var(--color-aurora-cyan)]">
												{cached.slices.reduce((n, s) => n + s.tasks.length, 0)} tasks
											</span>
										{/if}
									</button>
								{/each}
							</div>
						{/if}
					</div>
				{/if}
			</div>

			<!-- ═══ Filters Section ═══ -->
			{#if allInputTypes.length > 0 || allOutputTypes.length > 0 || allPromptLevels.length > 0 || allDescLevels.length > 0}
				<div class="glass rounded-xl p-6">
				<div class="flex w-full items-center justify-between">
					<button
						type="button"
						class="flex flex-1 items-center gap-2"
						onclick={() => (filtersExpanded = !filtersExpanded)}
					>
						<h2
							class="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]"
						>
							<Filter class="h-5 w-5 text-[var(--color-aurora-amber)]" />
							Filters
							{#if hasActiveFilters}
								<span class="text-xs font-normal text-[var(--color-aurora-amber)]"
									>active</span
								>
							{/if}
						</h2>
					</button>
					<div class="flex items-center gap-2">
						{#if hasActiveFilters}
							<button
								type="button"
								class="text-xs text-[var(--text-primary)]/40 hover:text-[var(--text-primary)] hover:underline"
								onclick={clearAllFilters}
							>
								Clear all
							</button>
						{/if}
						<button
							type="button"
							onclick={() => (filtersExpanded = !filtersExpanded)}
						>
							{#if filtersExpanded}
								<ChevronDown class="h-4 w-4 text-[var(--text-primary)]/40" />
							{:else}
								<ChevronRight class="h-4 w-4 text-[var(--text-primary)]/40" />
							{/if}
						</button>
					</div>
				</div>

					{#if filtersExpanded}
						<div class="mt-4 space-y-3">
							{#if allInputTypes.length > 0}
								<div>
									<div class="mb-1.5 flex items-center justify-between">
										<span class="text-xs font-medium text-[var(--text-primary)]/50"
											>Input Types</span
										>
										{#if filterInputTypes.length > 0}
											<button
												type="button"
												class="text-[10px] text-[var(--text-primary)]/30 hover:text-[var(--text-primary)]"
												onclick={() => (filterInputTypes = [])}
											>
												Clear
											</button>
										{/if}
									</div>
									<div class="flex flex-wrap gap-1.5">
										{#each allInputTypes as t}
											{@const active = filterInputTypes.includes(t)}
											<button
												type="button"
												class="rounded-md px-2 py-1 text-[11px] font-medium transition-colors {active
													? 'bg-[var(--color-aurora-purple)] text-white ring-1 ring-[var(--color-aurora-purple)]'
													: 'bg-white/[0.04] text-[var(--text-primary)]/50 ring-1 ring-white/10 hover:bg-white/[0.08]'}"
												onclick={() =>
													(filterInputTypes = toggleFilter(filterInputTypes, t))}
											>
												{t}
											</button>
										{/each}
									</div>
								</div>
							{/if}

							{#if allOutputTypes.length > 0}
								<div>
									<div class="mb-1.5 flex items-center justify-between">
										<span class="text-xs font-medium text-[var(--text-primary)]/50"
											>Output Type</span
										>
										{#if filterOutputTypes.length > 0}
											<button
												type="button"
												class="text-[10px] text-[var(--text-primary)]/30 hover:text-[var(--text-primary)]"
												onclick={() => (filterOutputTypes = [])}
											>
												Clear
											</button>
										{/if}
									</div>
									<div class="flex flex-wrap gap-1.5">
										{#each allOutputTypes as t}
											{@const active = filterOutputTypes.includes(t)}
											<button
												type="button"
												class="rounded-md px-2 py-1 text-[11px] font-medium transition-colors {active
													? 'bg-[var(--color-aurora-green)] text-white ring-1 ring-[var(--color-aurora-green)]'
													: 'bg-white/[0.04] text-[var(--text-primary)]/50 ring-1 ring-white/10 hover:bg-white/[0.08]'}"
												onclick={() =>
													(filterOutputTypes = toggleFilter(filterOutputTypes, t))}
											>
												{t}
											</button>
										{/each}
									</div>
								</div>
							{/if}

							{#if allPromptLevels.length > 0}
								<div>
									<div class="mb-1.5 flex items-center justify-between">
										<span class="text-xs font-medium text-[var(--text-primary)]/50"
											>Prompt Level</span
										>
										{#if filterPromptLevels.length > 0}
											<button
												type="button"
												class="text-[10px] text-[var(--text-primary)]/30 hover:text-[var(--text-primary)]"
												onclick={() => (filterPromptLevels = [])}
											>
												Clear
											</button>
										{/if}
									</div>
									<div class="flex flex-wrap gap-1.5">
										{#each allPromptLevels as t}
											{@const active = filterPromptLevels.includes(t)}
											<button
												type="button"
												class="rounded-md px-2 py-1 text-[11px] font-medium transition-colors {active
													? 'bg-[var(--color-aurora-amber)] text-white ring-1 ring-[var(--color-aurora-amber)]'
													: 'bg-white/[0.04] text-[var(--text-primary)]/50 ring-1 ring-white/10 hover:bg-white/[0.08]'}"
												onclick={() =>
													(filterPromptLevels = toggleFilter(
														filterPromptLevels,
														t
													))}
											>
												{t}
											</button>
										{/each}
									</div>
								</div>
							{/if}

							{#if allDescLevels.length > 0}
								<div>
									<div class="mb-1.5 flex items-center justify-between">
										<span class="text-xs font-medium text-[var(--text-primary)]/50"
											>Description Level</span
										>
										{#if filterDescLevels.length > 0}
											<button
												type="button"
												class="text-[10px] text-[var(--text-primary)]/30 hover:text-[var(--text-primary)]"
												onclick={() => (filterDescLevels = [])}
											>
												Clear
											</button>
										{/if}
									</div>
									<div class="flex flex-wrap gap-1.5">
										{#each allDescLevels as t}
											{@const active = filterDescLevels.includes(t)}
											<button
												type="button"
												class="rounded-md px-2 py-1 text-[11px] font-medium transition-colors {active
													? 'bg-[var(--color-aurora-cyan)] text-white ring-1 ring-[var(--color-aurora-cyan)]'
													: 'bg-white/[0.04] text-[var(--text-primary)]/50 ring-1 ring-white/10 hover:bg-white/[0.08]'}"
												onclick={() =>
													(filterDescLevels = toggleFilter(filterDescLevels, t))}
											>
												{t}
											</button>
										{/each}
									</div>
								</div>
							{/if}
						</div>
					{/if}
				</div>
			{/if}

			<!-- ═══ Model Configurations Section ═══ -->
			<div class="glass rounded-xl p-6">
				<div class="flex w-full items-center justify-between">
					<button
						type="button"
						class="flex flex-1 items-center gap-2"
						onclick={() => (configsExpanded = !configsExpanded)}
					>
						<h2
							class="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]"
						>
							<Package class="h-5 w-5 text-[var(--color-aurora-purple)]" />
							Model Configurations
							{#if Object.keys(selectedConfigs).length > 0}
								<span class="text-xs font-normal text-[var(--color-aurora-purple)]">
									{Object.keys(selectedConfigs).length} selected
								</span>
							{/if}
						</h2>
					</button>
					<div class="flex items-center gap-2">
						{#if configsExpanded && configGroups.length > 0}
							<button
								type="button"
								class="text-xs text-[var(--color-aurora-cyan)] hover:underline"
								onclick={selectAllConfigs}
							>
								Select all
							</button>
							<button
								type="button"
								class="text-xs text-[var(--text-primary)]/40 hover:text-[var(--text-primary)] hover:underline"
								onclick={clearConfigs}
							>
								Clear
							</button>
						{/if}
						<button
							type="button"
							onclick={() => (configsExpanded = !configsExpanded)}
						>
							{#if configsExpanded}
								<ChevronDown class="h-4 w-4 text-[var(--text-primary)]/40" />
							{:else}
								<ChevronRight class="h-4 w-4 text-[var(--text-primary)]/40" />
							{/if}
						</button>
					</div>
				</div>

				{#if configsExpanded}
					<div class="mt-4">
						{#if analysisState.loading}
							<div class="flex items-center gap-2 py-6 text-[var(--text-primary)]/40">
								<Loader2 class="h-5 w-5 animate-spin" />
								<span>Loading task results...</span>
							</div>
						{:else if configGroups.length === 0}
							<p class="py-6 text-center text-[var(--text-primary)]/40">
								{#if analysisState.results.length === 0}
									No task results found. Run a benchmark first.
								{:else}
									No configurations match the current filters.
								{/if}
							</p>
						{:else}
							<div class="space-y-2">
								{#each configGroups as cfg (cfg.key)}
									{@const isSelected = !!selectedConfigs[cfg.key]}
									{@const sel = selectedConfigs[cfg.key]}
									{@const bc = cfg.benchmark_config as Record<string, unknown>}
									<div
										class="rounded-lg border transition-colors {isSelected
											? 'border-[var(--color-aurora-purple)]/40 bg-[var(--color-aurora-purple)]/5'
											: 'border-white/5 bg-white/[0.02] hover:bg-[var(--bg-input)]'}"
									>
										<button
											type="button"
											class="flex w-full items-center gap-3 px-4 py-3 text-left"
											onclick={() => toggleConfig(cfg)}
										>
											<div
												class="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border transition-colors {isSelected
													? 'border-[var(--color-aurora-purple)] bg-[var(--color-aurora-purple)]'
													: 'border-white/20'}"
											>
												{#if isSelected}
													<svg
														class="h-3 w-3 text-[var(--text-primary)]"
														viewBox="0 0 12 12"
														fill="none"
													>
														<path
															d="M2 6l3 3 5-5"
															stroke="currentColor"
															stroke-width="2"
															stroke-linecap="round"
															stroke-linejoin="round"
														/>
													</svg>
												{/if}
											</div>

											<div class="min-w-0 flex-1">
												<div class="flex items-center gap-2">
													<span class="font-medium text-[var(--text-primary)]"
														>{cfg.model_name}</span
													>
													{#if cfg.timestamp}
														<span class="text-[10px] text-[var(--text-primary)]/30"
															>{formatDate(cfg.timestamp)}</span
														>
													{/if}
												</div>
												<div
													class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-primary)]/40"
												>
													{#if bc.input_types}
														<span
															class="rounded bg-[var(--bg-input)] px-1.5 py-0.5"
															>in: {(bc.input_types as string[]).join(', ')}</span
														>
													{/if}
													{#if bc.output_type}
														<span
															class="rounded bg-[var(--bg-input)] px-1.5 py-0.5"
															>out: {bc.output_type}</span
														>
													{/if}
													{#if bc.prompt_level}
														<span
															class="rounded bg-[var(--bg-input)] px-1.5 py-0.5"
															>{bc.prompt_level}</span
														>
													{/if}
													<span>{cfg.tasks.length} tasks</span>
												</div>
											</div>

											{#if isSelected}
												<span class="text-xs text-[var(--color-aurora-purple)]">
													{sel?.selectedKeys.size ?? 0}/{cfg.tasks.length} tasks
												</span>
											{/if}
										</button>

										{#if isSelected && sel}
											<div class="border-t border-white/5 px-4 py-3">
												<div class="mb-2 flex items-center justify-between">
													<button
														type="button"
														class="flex items-center gap-1 text-xs text-[var(--text-primary)]/50 hover:text-[var(--text-primary)]"
														onclick={() => toggleExpanded(cfg.key)}
													>
														{#if sel.expanded}
															<ChevronDown class="h-3.5 w-3.5" />
														{:else}
															<ChevronRight class="h-3.5 w-3.5" />
														{/if}
														{cfg.tasks.length} tasks
													</button>
													<div class="flex gap-2">
														<button
															type="button"
															class="text-xs text-[var(--color-aurora-cyan)] hover:underline"
															onclick={() => selectAllTasks(cfg.key)}
														>
															Select all
														</button>
														<button
															type="button"
															class="text-xs text-[var(--text-primary)]/40 hover:text-[var(--text-primary)] hover:underline"
															onclick={() => deselectAllTasks(cfg.key)}
														>
															Deselect all
														</button>
													</div>
												</div>

												{#if sel.expanded}
													<div
														class="max-h-60 space-y-0.5 overflow-y-auto rounded-lg bg-black/20 p-2"
													>
														{#each cfg.tasks as task}
															{@const key = taskKey(task.chart_id, task.task_id)}
															{@const checked = sel.selectedKeys.has(key)}
															<label
																class="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm transition-colors hover:bg-[var(--bg-input)]"
															>
																<input
																	type="checkbox"
																	checked={checked}
																	onchange={() =>
																		toggleTask(
																			cfg.key,
																			task.chart_id,
																			task.task_id
																		)}
																	class="accent-[var(--color-aurora-purple)]"
																/>
																<span
																	class="font-mono text-xs text-[var(--text-primary)]/70"
																>
																	{task.chart_id}
																</span>
																<span
																	class="text-xs text-[var(--text-primary)]/40"
																	>/</span
																>
																<span
																	class="text-xs text-[var(--text-primary)]/60"
																	>{task.task_id}</span
																>
																<span
																	class="ml-auto rounded px-1.5 py-0.5 text-[10px] {task.task_type ===
																	'annotation'
																		? 'bg-[var(--color-aurora-purple)]/15 text-[var(--color-aurora-purple)]'
																		: 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)]'}"
																>
																	{task.task_type}
																</span>
															</label>
														{/each}
													</div>
												{/if}
											</div>
										{/if}
									</div>
								{/each}
							</div>
						{/if}
					</div>
				{/if}
			</div>
		</div>

		<!-- Right: Summary, Metadata & Export -->
		<div class="space-y-4 lg:col-span-2">
			<!-- Selection Summary -->
			{#if totalMergedTasks > 0 || selectedRunIds.size > 0 || Object.keys(selectedConfigs).length > 0}
				<div
					class="rounded-xl border border-[var(--color-aurora-purple)]/20 bg-[var(--color-aurora-purple)]/5 p-4"
				>
					<div class="mb-3 text-sm font-medium text-[var(--text-primary)]">
						Selection Summary
					</div>

					<div class="space-y-1 text-xs text-[var(--text-primary)]/60">
						{#if selectedRunIds.size > 0}
							<p>
								<span class="text-[var(--color-aurora-cyan)]"
									>{effectiveSelectedRunCount}</span
								>
								run{effectiveSelectedRunCount !== 1 ? 's' : ''} selected
							</p>
						{/if}
						{#if effectiveSelectedConfigCount > 0}
							<p>
								<span class="text-[var(--color-aurora-purple)]"
									>{effectiveSelectedConfigCount}</span
								>
								config{effectiveSelectedConfigCount !== 1 ? 's' : ''} selected
							</p>
						{/if}
						<div class="mt-2 border-t border-[var(--color-aurora-purple)]/15 pt-2">
							<p>
								<span class="text-lg font-semibold text-[var(--text-primary)]"
									>{totalMergedTasks}</span
								>
								<span class="text-[var(--text-primary)]/60">
									unique task{totalMergedTasks !== 1 ? 's' : ''} to export
								</span>
							</p>
							{#if mergedConfigCount > 0}
								<p class="text-[10px] text-[var(--text-primary)]/40">
									across {mergedConfigCount} config{mergedConfigCount !== 1 ? 's' : ''}
									(deduplicated)
								</p>
							{/if}
							{#if runsStillLoading}
								<p
									class="mt-1 flex items-center gap-1 text-[10px] text-[var(--color-aurora-amber)]"
								>
									<Loader2 class="h-3 w-3 animate-spin" />
									Loading run details...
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
								<label for="charts-per-study" class="text-xs text-[var(--text-primary)]/50"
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
									{numChunkedStudies} study config{numChunkedStudies !== 1 ? 's' : ''}:
									config-1.json … config-{numChunkedStudies}.json
								</p>
								<ul
									class="mt-1 max-h-24 space-y-0.5 overflow-y-auto text-[10px] text-[var(--text-primary)]/50"
								>
									{#each chartsPerChunkedStudy as count, i}
										<li>Study {i + 1}: {count} chart{count !== 1 ? 's' : ''}</li>
									{/each}
								</ul>
							{/if}
						{/if}
					</div>
				</div>
			{/if}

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
