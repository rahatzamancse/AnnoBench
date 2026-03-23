<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Package,
		Download,
		Loader2,
		ChevronDown,
		ChevronRight,
		X
	} from 'lucide-svelte';
	import {
		analysisState,
		loadAnalysisResults,
		type AnalysisResult
	} from '$lib/stores.svelte';
	import { API_BASE } from '$lib/utils';

	interface ConfigGroup {
		key: string;
		model_name: string;
		model_info: Record<string, unknown>;
		benchmark_config: Record<string, unknown>;
		tasks: { dataset_id: string; chart_id: string; task_id: string; task_type: string }[];
		timestamp: string;
	}

	interface ConfigSelection {
		expanded: boolean;
		selectedKeys: Set<string>;
	}

	let selectedConfigs = $state<Record<string, ConfigSelection>>({});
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

	function configKey(r: AnalysisResult): string {
		const mi = (r.model_info ?? {}) as Record<string, unknown>;
		const bc = (r.benchmark_config ?? {}) as Record<string, unknown>;
		const cfg = (mi.config ?? {}) as Record<string, unknown>;
		return `${mi.model_name ?? ''}::${cfg.temperature ?? ''}::${[...(bc.input_types as string[] ?? [])].sort().join(',')}::${bc.output_type ?? ''}::${bc.prompt_level ?? ''}::${[...(bc.chart_description_levels as string[] ?? [])].sort().join(',')}`;
	}

	const configGroups = $derived.by((): ConfigGroup[] => {
		const grouped = new Map<string, ConfigGroup>();
		for (const r of analysisState.results) {
			const ck = configKey(r);
			if (!grouped.has(ck)) {
				grouped.set(ck, {
					key: ck,
					model_name: r.model_name,
					model_info: r.model_info,
					benchmark_config: r.benchmark_config,
					tasks: [],
					timestamp: r.timestamp ?? '',
				});
			}
			const group = grouped.get(ck)!;
			group.tasks.push({
				dataset_id: r.dataset_id,
				chart_id: r.chart_id,
				task_id: r.task_id,
				task_type: r.task_type,
			});
			if ((r.timestamp ?? '') > group.timestamp) {
				group.timestamp = r.timestamp ?? '';
			}
		}
		return [...grouped.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
	});

	const selectedConfigKeys = $derived(Object.keys(selectedConfigs));
	const totalSelectedTasks = $derived(
		Object.values(selectedConfigs).reduce((sum, c) => sum + c.selectedKeys.size, 0)
	);
	const estimatedTotalSeconds = $derived(120 + totalSelectedTasks * timePerTrial);
	const numChunkedStudies = $derived(
		chunkStudies && chartsPerStudy > 0
			? Math.ceil(totalSelectedTasks / chartsPerStudy)
			: 0
	);
	const chartsPerChunkedStudy = $derived.by(() => {
		if (!chunkStudies || chartsPerStudy <= 0 || totalSelectedTasks === 0) return [];
		const n = numChunkedStudies;
		const list: number[] = [];
		let remaining = totalSelectedTasks;
		for (let i = 0; i < n; i++) {
			list.push(Math.min(chartsPerStudy, remaining));
			remaining -= chartsPerStudy;
		}
		return list;
	});

	const canExport = $derived(
		selectedConfigKeys.length > 0 &&
			totalSelectedTasks > 0 &&
			form.studyName.trim() !== '' &&
			form.title.trim() !== '' &&
			form.authors.trim() !== '' &&
			form.organizations.trim() !== '' &&
			form.description.trim() !== '' &&
			form.contactEmail.trim() !== '' &&
			!downloading &&
			(!chunkStudies || chartsPerStudy > 0)
	);

	onMount(() => {
		loadAnalysisResults();
	});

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
			return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
		} catch {
			return ts.slice(0, 10);
		}
	}

	function taskKey(chart_id: string, task_id: string): string {
		return `${chart_id}/${task_id}`;
	}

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

	async function handleExport() {
		if (!canExport) return;
		downloading = true;
		error = null;

		try {
			const selections = selectedConfigKeys.map((cfgKey) => {
				const group = configGroups.find((g) => g.key === cfgKey);
				const sel = selectedConfigs[cfgKey];
				if (!group || !sel) return null;
				const selectedTasks = group.tasks.filter((t) => sel.selectedKeys.has(taskKey(t.chart_id, t.task_id)));
				return {
					model_info: group.model_info,
					benchmark_config: group.benchmark_config,
					tasks: selectedTasks.map((t) => ({
						dataset_id: t.dataset_id,
						chart_id: t.chart_id,
						task_id: t.task_id,
					})),
				};
			}).filter(Boolean);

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
			Select model configurations and tasks to export as a Revisit user study
		</p>
	</div>

	<div class="grid grid-cols-1 gap-8 lg:grid-cols-5">
		<!-- Left: Config & Task Selection -->
		<div class="space-y-4 lg:col-span-3">
			<div class="glass rounded-xl p-6">
				<h2 class="mb-4 text-lg font-semibold text-[var(--text-primary)]">Model Configurations</h2>

				{#if analysisState.loading}
					<div class="flex items-center gap-2 py-8 text-[var(--text-primary)]/40">
						<Loader2 class="h-5 w-5 animate-spin" />
						<span>Loading task results...</span>
					</div>
				{:else if configGroups.length === 0}
					<p class="py-8 text-center text-[var(--text-primary)]/40">
						No task results found. Run a benchmark first.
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
								<!-- Config header -->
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
											<svg class="h-3 w-3 text-[var(--text-primary)]" viewBox="0 0 12 12" fill="none">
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

									<div class="flex-1 min-w-0">
										<div class="flex items-center gap-2">
											<span class="font-medium text-[var(--text-primary)]">{cfg.model_name}</span>
											{#if cfg.timestamp}
												<span class="text-[10px] text-[var(--text-primary)]/30">{formatDate(cfg.timestamp)}</span>
											{/if}
										</div>
										<div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-primary)]/40">
											{#if bc.input_types}
												<span class="rounded bg-[var(--bg-input)] px-1.5 py-0.5">in: {(bc.input_types as string[]).join(', ')}</span>
											{/if}
											{#if bc.output_type}
												<span class="rounded bg-[var(--bg-input)] px-1.5 py-0.5">out: {bc.output_type}</span>
											{/if}
											{#if bc.prompt_level}
												<span class="rounded bg-[var(--bg-input)] px-1.5 py-0.5">{bc.prompt_level}</span>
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

								<!-- Expanded task list -->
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
														<span class="font-mono text-xs text-[var(--text-primary)]/70">
															{task.chart_id}
														</span>
														<span class="text-xs text-[var(--text-primary)]/40">/</span>
														<span class="text-xs text-[var(--text-primary)]/60">{task.task_id}</span>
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
		</div>

		<!-- Right: Metadata & Export -->
		<div class="space-y-4 lg:col-span-2">
			<!-- Summary -->
			{#if selectedConfigKeys.length > 0}
				<div
					class="rounded-xl border border-[var(--color-aurora-purple)]/20 bg-[var(--color-aurora-purple)]/5 p-4"
				>
					<div class="mb-3 text-sm font-medium text-[var(--text-primary)]">Selection Summary</div>
					<div class="space-y-1 text-xs text-[var(--text-primary)]/60">
						<p>
							<span class="text-[var(--text-primary)]">{selectedConfigKeys.length}</span> config{selectedConfigKeys.length !==
							1
								? 's'
								: ''} selected
						</p>
						<p>
							<span class="text-[var(--text-primary)]">{totalSelectedTasks}</span> total task{totalSelectedTasks !==
							1
								? 's'
								: ''}
						</p>
					</div>

					<div class="mt-3 border-t border-[var(--color-aurora-purple)]/15 pt-3">
						<div class="flex items-center gap-2">
							<label for="time-per-trial" class="text-xs text-[var(--text-primary)]/50">Time per trial</label>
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
							<span class="font-medium text-[var(--text-primary)]">{formatDuration(estimatedTotalSeconds)}</span>
						</p>
						<p class="mt-0.5 text-[10px] text-[var(--text-muted)]">
							2 min (intro/instructions) + {totalSelectedTasks} &times; {timePerTrial}s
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
								<ul class="mt-1 max-h-24 space-y-0.5 overflow-y-auto text-[10px] text-[var(--text-primary)]/50">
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
						<label for="rv-study-name" class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60">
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
						<label for="rv-title" class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60">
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
							<label for="rv-authors" class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60">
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
							<label for="rv-orgs" class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60">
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
						<label for="rv-desc" class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60">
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
						<label for="rv-email" class="mb-1 block text-xs font-medium text-[var(--text-primary)]/60">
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
					{#if totalSelectedTasks > 0}
						({totalSelectedTasks} task{totalSelectedTasks !== 1 ? 's' : ''})
					{/if}
				{/if}
			</button>
		</div>
	</div>
</div>
