<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import {
		Play,
		Loader2,
		Zap,
		Pencil,
		Trash2,
		Plus,
		ChartColumn,
		Check,
		ChevronDown,
		ChevronRight
	} from '@lucide/svelte';
	import {
		API_BASE,
		benchmarkTaskRowUiKey,
		buildTaskConfigKey,
		datasetApiBase,
		lightbox,
		naturalCompare
	} from '#lib/utils.js';
	import {
		datasetsState,
		loadDatasets,
		loadProviders,
		loadScoringRubrics,
		configState,
		loadConfig,
		hydrateResultsWithInputCode,
		globalVlmJudgeState,
		vlmJudgeState,
		vlmJudgeSelectionsState,
		vlmJudgeTaskRunningState,
		setVlmJudgeSelection,
		rerunPlaygroundTask,
		rerunPlaygroundTaskWithErrorFeed,
		runPlaygroundVlmJudgeApi,
		type TaskResult,
		type LLMConfig,
		type ChartInfo
	} from '#lib/stores.svelte.js';
	import TaskResultRow from '#lib/components/TaskResultRow.svelte';
	import ModelConfigModal from '#lib/components/ModelConfigModal.svelte';
	import FullPromptModal from '#lib/components/FullPromptModal.svelte';
	import VLMJudgeModal from '#lib/components/VLMJudgeModal.svelte';

	const PLAYGROUND_RUN_ID = 'playground';

	function humanizeLevel(level: string): string {
		return level
			.split('-')
			.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
			.join(' ');
	}

	const DESCRIPTION_LEVELS = $derived(
		(configState.config?.description_levels ?? []).map((dl) => ({
			level: dl.level,
			name: humanizeLevel(dl.level)
		}))
	);

	let chartDescriptionSlider = $state(0);
	const chartDescriptionLevels = $derived(
		DESCRIPTION_LEVELS.slice(0, chartDescriptionSlider).map((l) => l.level)
	);

	let selectedDatasetId = $state('');
	let localCharts = $state<ChartInfo[]>([]);
	let chartsLoading = $state(false);
	let selectedChartId = $state('');

	let playgroundModels = $state<LLMConfig[]>([]);
	let inputTypes = $state<string[]>(['vegalite']);
	let outputType = $state('d3');
	let userPrompt = $state('');

	let showModelConfigModal = $state(false);
	let editingModelIndex = $state<number | null>(null);

	let running = $state(false);
	let runError = $state<string | null>(null);
	let runErrors = $state<{ model_name: string; error: string }[]>([]);
	let playgroundResults = $state<TaskResult[]>([]);

	let fullPromptModalTask = $state<TaskResult | null>(null);
	let showVlmJudgeModal = $state(false);
	let vlmPendingResult = $state<TaskResult | null>(null);

	let rerunningTaskKey = $state<string | null>(null);
	let rerunningErrorFeedTaskKey = $state<string | null>(null);
	let rerunApiKeyModal = $state<{ result: TaskResult; mode: 'standard' | 'errorFeed' } | null>(
		null
	);
	let rerunApiKeyValue = $state('');
	let rerunApiKeyError = $state('');

	let taskRowExpandTick = $state(0);
	let taskRowCollapseTick = $state(0);

	const availableInputTypes = $derived(configState.config?.input_types ?? []);
	const availableOutputTypes = $derived(configState.config?.input_types ?? []);

	const chartPreviewBase = $derived(
		selectedDatasetId && selectedChartId
			? `${datasetApiBase(selectedDatasetId)}/charts/${encodeURIComponent(selectedChartId)}/file`
			: ''
	);

	/** Set from ?chart= in onMount only; cleared after first apply when charts load */
	let urlChartPending = $state<string | null>(null);

	const hasAnnotationTasks = $derived(playgroundResults.some((r) => r.task_type === 'annotation'));

	const resultsGridClass = $derived.by(() => {
		const n = playgroundResults.length;
		if (n <= 1) return 'grid-cols-1';
		if (n === 2) return 'md:grid-cols-2';
		if (n === 3) return 'md:grid-cols-2 lg:grid-cols-3';
		return 'md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';
	});

	function toggleInputType(type: string) {
		if (inputTypes.includes(type)) {
			if (inputTypes.length > 1) inputTypes = inputTypes.filter((t) => t !== type);
		} else {
			inputTypes = [...inputTypes, type];
		}
	}

	function openAddModel() {
		editingModelIndex = null;
		showModelConfigModal = true;
	}
	function openEditModel(index: number) {
		editingModelIndex = index;
		showModelConfigModal = true;
	}
	function handleModelSave(config: LLMConfig) {
		if (editingModelIndex !== null) {
			playgroundModels = playgroundModels.map((m, i) => (i === editingModelIndex ? config : m));
		} else {
			playgroundModels = [...playgroundModels, config];
		}
		showModelConfigModal = false;
		editingModelIndex = null;
	}
	function handleModelCancel() {
		showModelConfigModal = false;
		editingModelIndex = null;
	}
	function removePlaygroundModel(index: number) {
		playgroundModels = playgroundModels.filter((_, i) => i !== index);
	}

	async function refreshCharts() {
		if (!selectedDatasetId) {
			localCharts = [];
			return;
		}
		chartsLoading = true;
		try {
			const response = await fetch(`${datasetApiBase(selectedDatasetId)}/charts`);
			if (!response.ok) throw new Error('Failed to load charts');
			const charts: ChartInfo[] = await response.json();
			localCharts = charts.sort((a, b) => naturalCompare(a.chart_id, b.chart_id));
		} catch {
			localCharts = [];
		} finally {
			chartsLoading = false;
		}
	}

	function orderResultsByModels(results: TaskResult[], models: LLMConfig[]): TaskResult[] {
		const order = models.map((m) => m.model_name);
		return [...results].sort((a, b) => {
			const ia = order.indexOf(a.model_name ?? '');
			const ib = order.indexOf(b.model_name ?? '');
			return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
		});
	}

	function patchPlaygroundResult(prev: TaskResult, updated: TaskResult) {
		const k = buildTaskConfigKey(prev.model_info, prev.benchmark_config);
		playgroundResults = playgroundResults.map((r) =>
			buildTaskConfigKey(r.model_info, r.benchmark_config) === k ? updated : r
		);
	}

	function playgroundRerunUiKey(r: TaskResult): string {
		return `${PLAYGROUND_RUN_ID}::${buildTaskConfigKey(r.model_info, r.benchmark_config)}`;
	}

	async function runPlayground() {
		runError = null;
		runErrors = [];
		if (!selectedDatasetId || !selectedChartId) {
			runError = 'Select a dataset and chart.';
			return;
		}
		if (playgroundModels.length === 0) {
			runError = 'Add at least one model.';
			return;
		}
		const trimmed = userPrompt.trim();
		if (!trimmed) {
			runError = 'Enter a task prompt.';
			return;
		}
		running = true;
		try {
			const response = await fetch(`${API_BASE}/benchmark/playground/run`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					dataset_id: selectedDatasetId,
					chart_id: selectedChartId,
					user_prompt: trimmed,
					llm_configs: playgroundModels,
					input_types: inputTypes,
					output_type: outputType,
					chart_description_levels:
						chartDescriptionLevels.length > 0 ? chartDescriptionLevels : null
				})
			});
			if (!response.ok) {
				const err = await response.json().catch(() => ({ detail: 'Playground run failed' }));
				throw new Error(typeof err.detail === 'string' ? err.detail : 'Playground run failed');
			}
			const data = (await response.json()) as {
				results?: TaskResult[];
				errors?: { model_name: string; error: string }[];
			};
			runErrors = data.errors ?? [];
			const hydrated = await hydrateResultsWithInputCode(data.results ?? []);
			playgroundResults = orderResultsByModels(hydrated, playgroundModels);
		} catch (e) {
			runError = e instanceof Error ? e.message : 'Playground run failed';
			playgroundResults = [];
		} finally {
			running = false;
		}
	}

	async function handlePlaygroundRerun(r: TaskResult) {
		const trimmed = userPrompt.trim();
		if (!trimmed) {
			runError = 'Enter a task prompt before rerun.';
			return;
		}
		const key = playgroundRerunUiKey(r);
		rerunningTaskKey = key;
		rerunApiKeyError = '';
		try {
			const out = await rerunPlaygroundTask(trimmed, r);
			if (out.success && out.updated) {
				patchPlaygroundResult(r, out.updated);
				return;
			}
			if (out.needsApiKey) {
				rerunApiKeyModal = { result: r, mode: 'standard' };
				rerunApiKeyValue = '';
			} else if (out.error) {
				runError = out.error;
			}
		} finally {
			rerunningTaskKey = null;
		}
	}

	async function handlePlaygroundRerunWithErrorFeed(r: TaskResult) {
		const trimmed = userPrompt.trim();
		if (!trimmed) {
			runError = 'Enter a task prompt before rerun.';
			return;
		}
		const key = playgroundRerunUiKey(r);
		rerunningErrorFeedTaskKey = key;
		try {
			const out = await rerunPlaygroundTaskWithErrorFeed(trimmed, r);
			if (out.success && out.updated) {
				patchPlaygroundResult(r, out.updated);
				return;
			}
			if (out.needsApiKey) {
				rerunApiKeyModal = { result: r, mode: 'errorFeed' };
				rerunApiKeyValue = '';
			} else if (out.error) {
				runError = out.error;
			}
		} finally {
			rerunningErrorFeedTaskKey = null;
		}
	}

	function closeRerunApiKeyModal() {
		rerunApiKeyModal = null;
		rerunApiKeyValue = '';
		rerunApiKeyError = '';
	}

	async function submitPlaygroundRerunWithApiKey() {
		if (!rerunApiKeyModal) return;
		const { result: r, mode } = rerunApiKeyModal;
		const trimmed = userPrompt.trim();
		if (!trimmed) {
			rerunApiKeyError = 'Enter a task prompt first.';
			return;
		}
		const apiKey = rerunApiKeyValue || undefined;
		closeRerunApiKeyModal();
		if (mode === 'errorFeed') rerunningErrorFeedTaskKey = playgroundRerunUiKey(r);
		else rerunningTaskKey = playgroundRerunUiKey(r);
		try {
			const out =
				mode === 'errorFeed'
					? await rerunPlaygroundTaskWithErrorFeed(trimmed, r, apiKey)
					: await rerunPlaygroundTask(trimmed, r, apiKey);
			if (out.success && out.updated) {
				patchPlaygroundResult(r, out.updated);
			} else if (out.error) {
				runError = out.error;
			}
		} finally {
			rerunningTaskKey = null;
			rerunningErrorFeedTaskKey = null;
		}
	}

	async function executePlaygroundVlmJudge(result: TaskResult, config: LLMConfig) {
		const mi = result.model_info;
		const bc = result.benchmark_config;
		if (!mi || !bc || !result.dataset_id) return;
		const key = benchmarkTaskRowUiKey(mi, bc, result.chart_id, result.task_id);
		vlmJudgeTaskRunningState[key] = true;
		try {
			const vlmEval = await runPlaygroundVlmJudgeApi(result, config);
			vlmJudgeSelectionsState[key] = vlmEval.judge_model.model_name;
			patchPlaygroundResult(result, {
				...result,
				vlm_evaluations: [...(result.vlm_evaluations ?? []), vlmEval]
			});
		} catch (e) {
			console.error('VLM judge failed:', e);
		} finally {
			delete vlmJudgeTaskRunningState[key];
		}
	}

	async function handleRunVlmJudgeForTask(result: TaskResult) {
		const cfg = vlmJudgeState.lastConfig;
		if (!cfg) {
			vlmPendingResult = result;
			showVlmJudgeModal = true;
			return;
		}
		await executePlaygroundVlmJudge(result, cfg);
	}

	async function handleVlmJudgeModalConfirm(config: LLMConfig) {
		showVlmJudgeModal = false;
		const pending = vlmPendingResult;
		vlmPendingResult = null;
		vlmJudgeState.lastConfig = config;
		if (pending?.model_info && pending.benchmark_config) {
			await executePlaygroundVlmJudge(pending, config);
		}
	}

	function openFullPromptModal(task: TaskResult) {
		fullPromptModalTask = task;
	}
	function closeFullPromptModal() {
		fullPromptModalTask = null;
	}

	onMount(async () => {
		await loadDatasets();
		loadProviders();
		loadScoringRubrics();
		loadConfig();

		applyPlaygroundSearchParams();
		if (datasetsState.datasets.length > 0 && !selectedDatasetId) {
			selectedDatasetId = datasetsState.datasets[0].dataset_id;
		}
	});

	function applyPlaygroundSearchParams() {
		const params = page.url.searchParams;
		const dsParam = params.get('dataset');
		const chartParam = params.get('chart');
		if (dsParam) {
			selectedDatasetId = dsParam;
		}
		if (chartParam) {
			urlChartPending = chartParam;
		}
	}

	afterNavigate(({ to, shallow, type }) => {
		if (shallow && type === 'goto') return;
		if (to?.url.pathname !== '/playground') return;
		applyPlaygroundSearchParams();
	});

	$effect(() => {
		void selectedDatasetId;
		selectedChartId = '';
		void refreshCharts();
	});

	$effect(() => {
		const want = urlChartPending;
		if (!want) return;
		if (localCharts.length === 0) return;
		if (localCharts.some((c) => c.chart_id === want)) {
			selectedChartId = want;
		}
		urlChartPending = null;
	});
</script>

<svelte:head>
	<title>Playground — AnnoBench</title>
</svelte:head>

<div class="space-y-8 pb-16">
	<div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<h1 class="text-2xl font-bold text-[var(--text-primary)]">Playground</h1>
			<p class="mt-1 text-[var(--text-muted)]">
				Compare multiple models on one chart. Your prompt is the task instruction. Runs are
				ephemeral: nothing is written to benchmark results on disk.
			</p>
		</div>
		{#if playgroundResults.length > 0}
			<div class="flex flex-wrap gap-2">
				<button
					type="button"
					onclick={() => {
						taskRowExpandTick += 1;
					}}
					class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
				>
					<ChevronDown class="h-3.5 w-3.5" />
					Expand all
				</button>
				<button
					type="button"
					onclick={() => {
						taskRowCollapseTick += 1;
					}}
					class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
				>
					<ChevronRight class="h-3.5 w-3.5" />
					Collapse all
				</button>
			</div>
		{/if}
	</div>

	<!-- Models -->
	<div class="glass rounded-xl p-6">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<div class="flex items-center gap-2">
				<div
					class="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--color-aurora-cyan)]/30 to-[var(--color-aurora-purple)]/30"
				>
					<Zap class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
				</div>
				<h2 class="text-sm font-semibold tracking-wider text-[var(--text-muted)] uppercase">
					Models
				</h2>
			</div>
			<button
				type="button"
				onclick={openAddModel}
				class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)]/20 to-[var(--color-aurora-purple)]/20 px-3 py-2 text-sm font-medium text-[var(--color-aurora-cyan)] ring-1 ring-[var(--color-aurora-cyan)]/25 transition ring-inset hover:scale-[1.02]"
			>
				<Plus class="h-4 w-4" />
				Add model
			</button>
		</div>
		{#if playgroundModels.length === 0}
			<p
				class="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-input)]/50 py-8 text-center text-sm text-[var(--text-muted)]"
			>
				No models yet. Add at least one to run the playground.
			</p>
		{:else}
			<div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
				{#each playgroundModels as model, i}
					<div
						class="flex min-h-full gap-2 rounded-lg bg-[var(--bg-input)] p-3 ring-1 ring-[var(--border-subtle)]"
					>
						<div class="flex min-w-0 flex-1 items-start gap-3">
							<div
								class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-aurora-purple)]/20"
							>
								<Zap class="h-4 w-4 text-[var(--color-aurora-purple)]" />
							</div>
							<div class="min-w-0 pt-0.5">
								<p class="truncate text-sm font-medium text-[var(--text-primary)]">
									{model.model_name}
								</p>
								<p class="text-xs text-[var(--text-muted)]">
									{model.provider} · {model.supports_vision ? 'Vision' : 'Text'}
									{#if model.supports_raster_generation}
										· Raster gen
									{/if}
								</p>
							</div>
						</div>
						<div class="flex shrink-0 items-center gap-1 self-end">
							<button
								type="button"
								onclick={() => openEditModel(i)}
								class="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
							>
								<Pencil class="h-3.5 w-3.5" />
							</button>
							<button
								type="button"
								onclick={() => removePlaygroundModel(i)}
								class="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-400"
							>
								<Trash2 class="h-3.5 w-3.5" />
							</button>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<div class="grid gap-6 lg:grid-cols-2">
		<!-- Target -->
		<div class="glass space-y-5 rounded-xl p-6">
			<h2 class="text-sm font-semibold tracking-wider text-[var(--text-muted)] uppercase">
				Target
			</h2>
			<div>
				<p class="mb-2 text-xs font-medium text-[var(--text-muted)]">Dataset</p>
				{#if datasetsState.loading}
					<div class="flex justify-center py-4">
						<Loader2 class="h-5 w-5 animate-spin text-[var(--text-muted)]" />
					</div>
				{:else}
					<div
						class="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-1"
					>
						{#each datasetsState.datasets as ds}
							<button
								type="button"
								onclick={() => (selectedDatasetId = ds.dataset_id)}
								class="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition
									{selectedDatasetId === ds.dataset_id
									? 'bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)]'
									: 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
							>
								<ChartColumn class="h-4 w-4 shrink-0 opacity-60" />
								<span class="min-w-0 flex-1 truncate">{ds.name}</span>
								{#if selectedDatasetId === ds.dataset_id}<Check class="h-4 w-4 shrink-0" />{/if}
							</button>
						{/each}
					</div>
				{/if}
			</div>
			<div>
				<p class="mb-2 text-xs font-medium text-[var(--text-muted)]">Chart</p>
				{#if chartsLoading}
					<Loader2 class="h-5 w-5 animate-spin text-[var(--text-muted)]" />
				{:else if localCharts.length === 0}
					<p class="text-sm text-[var(--text-muted)]">No charts (pick a dataset).</p>
				{:else}
					<select
						bind:value={selectedChartId}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
					>
						<option value="">Select chart…</option>
						{#each localCharts as ch}
							<option value={ch.chart_id}>{ch.chart_id}</option>
						{/each}
					</select>
				{/if}
			</div>
			{#if chartPreviewBase}
				<div
					class="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] shadow-inner"
				>
					{#key `${selectedDatasetId}::${selectedChartId}`}
						<img
							use:lightbox
							src="{chartPreviewBase}/thumbnail.png"
							alt="Chart {selectedChartId} preview"
							class="mx-auto max-h-56 w-full cursor-zoom-in object-contain object-center md:max-h-72"
							onerror={(e) => {
								const el = e.currentTarget as HTMLImageElement;
								if (el.dataset.fallback === '1') return;
								el.dataset.fallback = '1';
								el.src = `${chartPreviewBase}/render.png`;
							}}
						/>
					{/key}
					<p
						class="border-t border-[var(--border-subtle)] px-3 py-2 text-center text-[10px] text-[var(--text-muted)]"
					>
						Click image to enlarge
					</p>
				</div>
			{/if}
		</div>

		<!-- I/O + description -->
		<div class="glass space-y-5 rounded-xl p-6">
			<h2 class="text-sm font-semibold tracking-wider text-[var(--text-muted)] uppercase">
				Inputs & description
			</h2>
			<div>
				<p class="mb-2 text-xs text-[var(--text-muted)]">Input types</p>
				<div class="flex flex-wrap gap-2">
					{#each availableInputTypes as type}
						<button
							type="button"
							onclick={() => toggleInputType(type)}
							class="rounded-lg border px-3 py-1.5 text-sm transition
								{inputTypes.includes(type)
								? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
						>
							{type}
						</button>
					{/each}
				</div>
			</div>
			<div>
				<p class="mb-2 text-xs text-[var(--text-muted)]">Output type (visualization tasks)</p>
				<div class="flex flex-wrap gap-2">
					{#each availableOutputTypes as type}
						<button
							type="button"
							onclick={() => (outputType = type)}
							class="rounded-lg border px-3 py-1.5 text-sm transition
								{outputType === type
								? 'border-[var(--color-aurora-green)]/50 bg-[var(--color-aurora-green)]/10 text-[var(--color-aurora-green)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
						>
							{type}
						</button>
					{/each}
				</div>
			</div>
			<div>
				<p class="mb-2 text-xs text-[var(--text-muted)]">Chart description depth</p>
				<input
					type="range"
					min="0"
					max={DESCRIPTION_LEVELS.length}
					step="1"
					bind:value={chartDescriptionSlider}
					class="description-slider w-full"
				/>
				<div class="mt-2 flex text-[10px] text-[var(--text-muted)]">
					<span class="flex-1 text-center">None</span>
					{#each DESCRIPTION_LEVELS as dl}<span class="flex-1 text-center whitespace-nowrap"
							>{dl.name}</span
						>{/each}
				</div>
			</div>
		</div>
	</div>

	<!-- Prompt + run -->
	<div class="glass space-y-4 rounded-xl p-6">
		<h2 class="text-sm font-semibold tracking-wider text-[var(--text-muted)] uppercase">
			Task prompt
		</h2>
		<p class="text-xs text-[var(--text-muted)]">
			This is the only task instruction sent to the model (the task line in the composed prompt).
			Chart inputs and optional descriptions are added like in the benchmark runner. Dataset task
			definitions for this chart are not used.
		</p>
		<textarea
			bind:value={userPrompt}
			rows={6}
			placeholder="Describe what the model should do with the chart..."
			class="w-full resize-y rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/50 focus:border-[var(--color-aurora-cyan)]/40 focus:ring-2 focus:ring-[var(--color-aurora-cyan)]/20 focus:outline-none"
		></textarea>
		{#if runError}
			<p class="text-sm text-red-400">{runError}</p>
		{/if}
		{#if runErrors.length > 0}
			<div
				class="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-sm text-amber-200/90"
			>
				<p class="mb-1 font-medium">Some models failed:</p>
				<ul class="list-inside list-disc space-y-1 text-xs">
					{#each runErrors as e}
						<li><span class="font-medium">{e.model_name}:</span> {e.error}</li>
					{/each}
				</ul>
			</div>
		{/if}
		<button
			type="button"
			onclick={runPlayground}
			disabled={running}
			class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] py-3 text-sm font-semibold text-[var(--text-primary)] shadow-[var(--color-aurora-cyan)]/10 shadow-lg transition hover:scale-[1.01] disabled:opacity-50 sm:w-auto sm:px-10"
		>
			{#if running}
				<Loader2 class="h-4 w-4 animate-spin" />
				Running...
			{:else}
				<Play class="h-4 w-4" />
				Run
			{/if}
		</button>
	</div>

	{#if playgroundResults.length > 0}
		<div>
			<h2 class="mb-4 text-sm font-semibold tracking-wider text-[var(--text-muted)] uppercase">
				Results
			</h2>
			<div class="grid gap-4 {resultsGridClass}">
				{#each playgroundResults as result (buildTaskConfigKey(result.model_info, result.benchmark_config))}
					{@const vlmRowKey = benchmarkTaskRowUiKey(
						result.model_info,
						result.benchmark_config,
						result.chart_id,
						result.task_id
					)}
					{@const rerunRowKey = playgroundRerunUiKey(result)}
					<div
						class="min-w-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
					>
						<div
							class="border-b border-[var(--border-subtle)] bg-gradient-to-r from-[var(--color-aurora-cyan)]/10 to-transparent px-3 py-2"
						>
							<p class="truncate text-xs font-semibold text-[var(--text-primary)]">
								{result.model_name ?? 'Model'}
							</p>
						</div>
						<TaskResultRow
							{result}
							showChartId={true}
							expandByDefault={true}
							onOpenFullPrompt={openFullPromptModal}
							onRerunTask={handlePlaygroundRerun}
							onRerunWithErrorFeed={handlePlaygroundRerunWithErrorFeed}
							isRerunning={rerunningTaskKey === rerunRowKey}
							isRerunningWithErrorFeed={rerunningErrorFeedTaskKey === rerunRowKey}
							selectedVlmModel={vlmJudgeSelectionsState[vlmRowKey] ??
								globalVlmJudgeState.model ??
								undefined}
							globalVlmModel={globalVlmJudgeState.model}
							onSelectVlmModel={(modelName) =>
								setVlmJudgeSelection(
									result.model_info ?? {},
									result.benchmark_config ?? {},
									result.chart_id,
									result.task_id,
									modelName
								)}
							onRunVlmJudge={(r) => handleRunVlmJudgeForTask(r)}
							vlmJudgeRunning={vlmJudgeTaskRunningState[vlmRowKey] ?? false}
							expandAllTick={taskRowExpandTick}
							collapseAllTick={taskRowCollapseTick}
						/>
					</div>
				{/each}
			</div>
		</div>
	{/if}
</div>

{#if showModelConfigModal}
	<ModelConfigModal
		config={editingModelIndex !== null ? playgroundModels[editingModelIndex] : null}
		onSave={handleModelSave}
		onCancel={handleModelCancel}
	/>
{/if}

{#if fullPromptModalTask}
	<FullPromptModal task={fullPromptModalTask} onClose={closeFullPromptModal} />
{/if}

{#if showVlmJudgeModal}
	<VLMJudgeModal
		onConfirm={handleVlmJudgeModalConfirm}
		onCancel={() => {
			showVlmJudgeModal = false;
			vlmPendingResult = null;
		}}
		{hasAnnotationTasks}
	/>
{/if}

{#if rerunApiKeyModal}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
		<div class="glass max-w-md rounded-xl p-6 shadow-xl">
			<h3 class="text-lg font-semibold text-[var(--text-primary)]">API key</h3>
			<p class="mt-2 text-sm text-[var(--text-muted)]">Enter an API key for this rerun.</p>
			<input
				type="password"
				bind:value={rerunApiKeyValue}
				class="mt-4 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm"
				placeholder="API key"
			/>
			{#if rerunApiKeyError}
				<p class="mt-2 text-sm text-red-400">{rerunApiKeyError}</p>
			{/if}
			<div class="mt-6 flex justify-end gap-2">
				<button
					type="button"
					onclick={closeRerunApiKeyModal}
					class="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-sm"
				>
					Cancel
				</button>
				<button
					type="button"
					onclick={() => void submitPlaygroundRerunWithApiKey()}
					class="rounded-lg bg-[var(--color-aurora-cyan)]/20 px-4 py-2 text-sm text-[var(--color-aurora-cyan)]"
				>
					Rerun
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.description-slider {
		-webkit-appearance: none;
		appearance: none;
		height: 6px;
		border-radius: 3px;
		background: var(--border-strong);
		outline: none;
		cursor: pointer;
	}
	.description-slider::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--color-aurora-green);
		border: 2px solid var(--bg-primary);
		box-shadow: 0 0 0 2px var(--color-aurora-green);
		cursor: pointer;
	}
</style>
