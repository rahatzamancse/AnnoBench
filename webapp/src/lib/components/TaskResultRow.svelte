<script lang="ts">
	import {
		X,
		Loader2,
		ChevronRight,
		ChevronDown,
		Sparkles,
		FileQuestionMark,
		Zap,
		ClipboardCheck,
		Copy,
		User,
		Code,
		ScrollText,
		RotateCcw,
		Repeat2,
		Play,
		Trash2,
		MessageSquare,
		BarChart3
	} from '@lucide/svelte';
	import { API_BASE, lightbox, GOD_MODE } from '#lib/utils.js';
	import { scoringRubricsState, participantState, normalizeVlmScores } from '#lib/stores.svelte.js';
	import type {
		TaskResult,
		StoredVLMEvaluation,
		ManualEvaluationResponse
	} from '#lib/stores.svelte.js';

	interface Props {
		result: TaskResult;
		onOpenManualEval?: (result: TaskResult) => void;
		onDeleteManualEval?: (result: TaskResult) => Promise<void>;
		onSaveGodModeEval?: (
			result: TaskResult,
			participantId: string,
			responses: ManualEvaluationResponse[]
		) => Promise<void>;
		onOpenFullPrompt?: (result: TaskResult) => void;
		onRerunTask?: (result: TaskResult) => void;
		onRerunWithErrorFeed?: (result: TaskResult) => void;
		isRerunning?: boolean;
		isRerunningWithErrorFeed?: boolean;
		showChartId?: boolean;
		selectedVlmModel?: string;
		globalVlmModel?: string | null;
		onSelectVlmModel?: (modelName: string) => void;
		onRunVlmJudge?: (result: TaskResult) => void;
		vlmJudgeRunning?: boolean;
		/** Increment from parent to expand this row (bulk control). */
		expandAllTick?: number;
		/** Increment from parent to collapse this row (bulk control). */
		collapseAllTick?: number;
		/** When true, the row starts expanded (e.g. playground). Other pages omit this. */
		expandByDefault?: boolean;
		/** Link to /charts/{dataset}/{chart}. Set false on the chart detail page. */
		showChartPageLink?: boolean;
	}

	let {
		result,
		onOpenManualEval,
		onDeleteManualEval,
		onSaveGodModeEval,
		onOpenFullPrompt,
		onRerunTask,
		onRerunWithErrorFeed,
		isRerunning = false,
		isRerunningWithErrorFeed = false,
		showChartId = true,
		selectedVlmModel,
		globalVlmModel = null,
		onSelectVlmModel,
		onRunVlmJudge,
		vlmJudgeRunning = false,
		expandAllTick = 0,
		collapseAllTick = 0,
		expandByDefault = false,
		showChartPageLink = true
	}: Props = $props();

	const chartPageHref = $derived.by(() => {
		const ds = result.dataset_id?.trim();
		const ch = result.chart_id?.trim();
		if (!ds || !ch) return '';
		return `/charts/${encodeURIComponent(ds)}/${encodeURIComponent(ch)}`;
	});

	const vlmEvals = $derived(result.vlm_evaluations ?? []);

	const vlmModels = $derived.by(() => {
		const byModel = new Map<string, StoredVLMEvaluation>();
		for (const e of vlmEvals) {
			byModel.set(e.judge_model.model_name, e);
		}
		return Array.from(byModel.entries()).map(([name, ev]) => ({ name, eval: ev }));
	});

	const activeVlm = $derived.by((): StoredVLMEvaluation | undefined => {
		if (vlmModels.length === 0) return undefined;
		if (selectedVlmModel) {
			const found = vlmModels.find((m) => m.name === selectedVlmModel);
			if (found) return found.eval;
		}
		return vlmModels[vlmModels.length - 1]?.eval;
	});

	const displayedScores = $derived.by((): Record<string, number> => {
		if (globalVlmModel && activeVlm && Object.keys(activeVlm.scores).length > 0) {
			const scores = normalizeVlmScores(result, activeVlm);
			if (Object.keys(scores).length > 0) return scores;
		}
		return result.effective_rubric_scores ?? {};
	});

	const displayedScoreSource = $derived.by((): string | undefined => {
		if (globalVlmModel && activeVlm && Object.keys(activeVlm.scores).length > 0) {
			return 'vlm_judge';
		}
		return result.score_source;
	});

	let expanded = $state(false);
	let expandedInputCodes = $state<number[]>([]);
	let copiedOutput = $state(false);
	let diffExpanded = $state(false);

	$effect(() => {
		if (expandByDefault) expanded = true;
	});

	let prevExpandAllTick: number | null = null;
	let prevCollapseAllTick: number | null = null;

	$effect(() => {
		const t = expandAllTick;
		if (prevExpandAllTick !== null && t > prevExpandAllTick) {
			expanded = true;
		}
		prevExpandAllTick = t;
	});

	$effect(() => {
		const t = collapseAllTick;
		if (prevCollapseAllTick !== null && t > prevCollapseAllTick) {
			expanded = false;
		}
		prevCollapseAllTick = t;
	});

	async function copyModelOutput(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			copiedOutput = true;
			setTimeout(() => (copiedOutput = false), 1500);
		} catch {
			const ta = document.createElement('textarea');
			ta.value = text;
			ta.style.position = 'fixed';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.select();
			document.execCommand('copy');
			document.body.removeChild(ta);
			copiedOutput = true;
			setTimeout(() => (copiedOutput = false), 1500);
		}
	}

	function getRasterUrl(relativePath: string): string {
		if (
			relativePath.startsWith('data:') ||
			relativePath.startsWith('http://') ||
			relativePath.startsWith('https://')
		) {
			return relativePath;
		}
		const dsId = result.dataset_id ?? '';
		return `${API_BASE}/benchmark/results/${encodeURIComponent(dsId)}/${encodeURIComponent(result.chart_id)}/${encodeURIComponent(result.task_id)}/rasters/${relativePath}`;
	}

	function hasInputCode(r: TaskResult): boolean {
		return !!(r.input_code && r.input_code.length > 0);
	}

	function hasInputContent(r: TaskResult): boolean {
		const hasRasterInput = r.inputs_used?.includes('raster') && r.annotation_rasters?.original;
		const hasInputRasters =
			r.annotation_rasters?.input_rasters &&
			Object.keys(r.annotation_rasters.input_rasters).length > 0;
		return !!(hasRasterInput || hasInputRasters || hasInputCode(r));
	}

	function hasOutputVisual(r: TaskResult): boolean {
		return !!(r.annotation_rasters?.annotated || r.output_render_error);
	}

	function getInputFormat(r: TaskResult): string {
		return r.inputs_used?.length ? r.inputs_used.join(', ') : 'unknown';
	}

	function getOutputFormat(r: TaskResult): string {
		if (r.output_type) return r.output_type;
		if (r.task_type === 'qa') return 'text';
		if (r.task_id.endsWith('_raster')) return 'raster';
		const codeFormats = r.inputs_used?.filter((f) => f !== 'raster') ?? [];
		if (codeFormats.length > 0) return codeFormats[0];
		return 'json';
	}

	function hasManualEvaluation(r: TaskResult): boolean {
		return Object.keys(r.manual_evaluations ?? {}).length > 0;
	}

	const manualEvalCount = $derived(Object.keys(result.manual_evaluations ?? {}).length);
	const manualEvalEntries = $derived(Object.entries(result.manual_evaluations ?? {}));

	const hasDisagreement = $derived.by(() => {
		if (manualEvalEntries.length < 2) return false;
		for (let i = 0; i < manualEvalEntries.length; i++) {
			const responses1 = manualEvalEntries[i][1].manual_evaluation_results?.responses ?? [];
			for (let j = i + 1; j < manualEvalEntries.length; j++) {
				const responses2 = manualEvalEntries[j][1].manual_evaluation_results?.responses ?? [];
				for (const r1 of responses1) {
					const r2 = responses2.find((r) => r.question_id === r1.question_id);
					if (r2 && r1.value != null && r2.value != null) {
						const v1 = Number(r1.value);
						const v2 = Number(r2.value);
						if (!isNaN(v1) && !isNaN(v2) && Math.abs(v1 - v2) > 1) return true;
					}
				}
			}
		}
		return false;
	});
	let deletingEval = $state(false);

	function getScoreSourceLabel(source: string | undefined): string {
		switch (source) {
			case 'manual':
				return 'Manual';
			case 'vlm_judge':
				return 'VLM';
			case 'automatic':
				return 'Auto';
			default:
				return 'Pending';
		}
	}

	function getScoreSourceColor(source: string | undefined): string {
		switch (source) {
			case 'manual':
				return 'var(--color-aurora-purple)';
			case 'vlm_judge':
				return 'var(--color-aurora-amber)';
			case 'automatic':
				return 'var(--color-aurora-cyan)';
			default:
				return 'var(--color-aurora-amber)';
		}
	}

	const hasManualEval = $derived(hasManualEvaluation(result));

	const godModeEnabled = $derived(GOD_MODE && !!onSaveGodModeEval);
	let godModeEdits = $state<Record<string, Record<string, string>>>({});
	let godModeSaving = $state(false);

	function getGodModeValue(pid: string, questionId: string, originalValue: unknown): string {
		return godModeEdits[pid]?.[questionId] ?? String(originalValue ?? '');
	}

	function setGodModeValue(pid: string, questionId: string, value: string) {
		if (!godModeEdits[pid]) godModeEdits[pid] = {};
		godModeEdits[pid][questionId] = value;
	}

	function parseGodModeValue(val: string): unknown {
		const num = Number(val);
		return isNaN(num) ? val : num;
	}

	async function saveGodModeEdits() {
		if (!onSaveGodModeEval) return;
		godModeSaving = true;
		try {
			for (const [pid, evalData] of manualEvalEntries) {
				const mer = evalData.manual_evaluation_results;
				if (!mer?.responses) continue;
				const responses: ManualEvaluationResponse[] = mer.responses.map((resp) => ({
					question_id: resp.question_id,
					value: parseGodModeValue(getGodModeValue(pid, resp.question_id, resp.value))
				}));
				await onSaveGodModeEval(result, pid, responses);
			}
			godModeEdits = {};
		} finally {
			godModeSaving = false;
		}
	}
</script>

<div class="px-4 py-3">
	<button
		onclick={() => (expanded = !expanded)}
		class="flex w-full items-center justify-between text-left"
	>
		<div class="flex items-center gap-4">
			<div>
				<div class="flex items-center gap-2">
					<span class="font-medium text-[var(--text-primary)]">{result.task_id}</span>
					{#if result.task_type === 'annotation'}
						<Sparkles class="h-4 w-4 text-[var(--color-aurora-purple)]" />
					{:else}
						<FileQuestionMark class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
					{/if}
				</div>
				<div class="mt-0.5 flex items-center gap-2">
					{#if showChartId}
						{#if result.dataset_id}
							<span
								class="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]"
								>{result.dataset_id}</span
							>
						{/if}
						<span class="text-sm text-[var(--text-muted)]">{result.chart_id}</span>
						<span class="text-[var(--text-primary)]/20">•</span>
					{/if}
					<span
						class="inline-flex items-center gap-1 rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]"
					>
						<span class="text-[var(--text-primary)]/30">in:</span>
						<span class="text-[var(--color-aurora-cyan)]">{getInputFormat(result)}</span>
					</span>
					<span
						class="inline-flex items-center gap-1 rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]"
					>
						<span class="text-[var(--text-primary)]/30">out:</span>
						<span class="text-[var(--color-aurora-purple)]">{getOutputFormat(result)}</span>
					</span>
				</div>
			</div>
		</div>
		<div class="flex items-center gap-4">
			{#if result.duration_seconds}
				<span class="text-xs text-[var(--text-muted)]">{result.duration_seconds.toFixed(1)}s</span>
			{/if}
			<span
				class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
				style="background: {getScoreSourceColor(
					displayedScoreSource
				)}20; color: {getScoreSourceColor(displayedScoreSource)}"
			>
				{#if displayedScoreSource === 'manual'}
					<User class="h-3 w-3" />
				{:else if displayedScoreSource === 'automatic'}
					<Zap class="h-3 w-3" />
				{:else}
					<ClipboardCheck class="h-3 w-3" />
				{/if}
				{getScoreSourceLabel(displayedScoreSource)}
			</span>
			{#if result.output_render_error}
				<span
					class="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-medium text-red-300"
					title={result.output_render_error}
				>
					<X class="h-3 w-3" />
					Render failed
				</span>
			{/if}
			{#if result.reused}
				<span
					class="inline-flex items-center gap-1 rounded-full bg-[var(--color-aurora-cyan)]/15 px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-cyan)]/70"
					title="Reused from a previous run"
				>
					<Repeat2 class="h-3 w-3" />
					Reused
				</span>
			{/if}
			{#if GOD_MODE && hasDisagreement}
				<span
					class="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-medium text-red-400"
					title="Rubric score differs by more than 1 between evaluators"
				>
					Disagreement
				</span>
			{/if}
			{#if isRerunning}
				<span
					class="inline-flex items-center gap-1 rounded-full bg-[var(--color-aurora-amber)]/20 px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-amber)]"
				>
					<Loader2 class="h-3 w-3 animate-spin" />
					Rerunning…
				</span>
			{/if}
			{#if Object.keys(displayedScores).length > 0}
				<span class="inline-flex flex-wrap items-center gap-1.5">
					{#each Object.entries(displayedScores) as [kw, val]}
						<span
							class="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-medium {val >=
							0.6
								? 'bg-[var(--color-aurora-green)]/15 text-[var(--color-aurora-green)]'
								: 'bg-[var(--color-aurora-pink)]/15 text-[var(--color-aurora-pink)]'}"
						>
							{kw}: {(val * 100).toFixed(0)}%
						</span>
					{/each}
				</span>
			{/if}
			{#if activeVlm}
				{@const isOtherVlm =
					!!globalVlmModel && activeVlm.judge_model.model_name !== globalVlmModel}
				<span
					class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium {isOtherVlm
						? 'bg-[var(--text-muted)]/10 text-[var(--text-muted)]'
						: 'bg-[var(--color-aurora-amber)]/20 text-[var(--color-aurora-amber)]'}"
					title="VLM Judge: {activeVlm.judge_model.model_name}"
				>
					<Zap class="h-3 w-3" />
					{isOtherVlm ? 'Other VLM' : 'VLM'}
				</span>
			{/if}
			{#if vlmJudgeRunning}
				<span
					class="inline-flex items-center gap-1 rounded-full bg-[var(--color-aurora-amber)]/20 px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-amber)]"
				>
					<Loader2 class="h-3 w-3 animate-spin" />
					Judging…
				</span>
			{/if}
			<ChevronRight
				class="h-5 w-5 text-[var(--text-muted)] transition-transform {expanded ? 'rotate-90' : ''}"
			/>
		</div>
	</button>

	{#if expanded}
		<div class="mt-4 space-y-4 border-t border-[var(--border-strong)] pt-4">
			{#if showChartPageLink && chartPageHref}
				<div>
					<a
						href={chartPageHref}
						class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)]/70 transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
					>
						<BarChart3 class="h-3.5 w-3.5" />
						Open chart page
					</a>
				</div>
			{/if}
			{#if onOpenManualEval}
				<div class="flex items-start gap-4">
					{#if manualEvalEntries.length > 0}
						<div class="flex min-w-0 flex-1 flex-col gap-1.5">
							{#each manualEvalEntries as [pid, evalData]}
								{@const mer = evalData.manual_evaluation_results}
								{@const isCurrent = pid === participantState.participantId}
								<div
									class="flex items-center gap-2 overflow-hidden rounded-md px-2.5 py-1.5 text-xs {isCurrent
										? 'bg-[var(--color-aurora-green)]/15 ring-1 ring-[var(--color-aurora-green)]/40'
										: 'bg-[var(--bg-hover)]'}"
								>
									<span
										class="shrink-0 font-mono font-semibold {isCurrent
											? 'text-[var(--color-aurora-green)]'
											: 'text-[var(--color-aurora-cyan)]'}">{pid}</span
									>
									{#if mer?.responses}
										<span class="shrink-0 text-[var(--text-primary)]/20">|</span>
										<div class="flex flex-wrap gap-x-2.5 gap-y-0.5 overflow-hidden">
											{#each mer.responses as resp}
												{#if resp.value != null}
													{#if godModeEnabled}
														<span
															class="inline-flex items-center gap-0.5 whitespace-nowrap text-[var(--text-muted)]"
														>
															{resp.question_id}:
															<input
																type="number"
																step="any"
																value={getGodModeValue(pid, resp.question_id, resp.value)}
																oninput={(e) =>
																	setGodModeValue(
																		pid,
																		resp.question_id,
																		(e.target as HTMLInputElement).value
																	)}
																onclick={(e) => e.stopPropagation()}
																class="w-12 [appearance:textfield] rounded border border-[var(--border-strong)] bg-[var(--bg-input)] px-1 py-0 text-center text-xs text-[var(--text-primary)] focus:border-[var(--color-aurora-green)]/50 focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
															/>
														</span>
													{:else}
														<span class="whitespace-nowrap text-[var(--text-muted)]"
															>{resp.question_id}:<span class="ml-0.5 text-[var(--text-primary)]"
																>{resp.value}</span
															></span
														>
													{/if}
												{/if}
											{/each}
										</div>
									{/if}
									{#if isCurrent && onDeleteManualEval}
										<button
											type="button"
											class="ml-auto shrink-0 rounded p-0.5 text-[var(--text-muted)] transition-colors hover:bg-red-500/20 hover:text-red-400"
											title="Remove my evaluation"
											disabled={deletingEval}
											onclick={async (e: MouseEvent) => {
												e.stopPropagation();
												deletingEval = true;
												try {
													await onDeleteManualEval(result);
												} finally {
													deletingEval = false;
												}
											}}
										>
											{#if deletingEval}
												<Loader2 class="h-3.5 w-3.5 animate-spin" />
											{:else}
												<Trash2 class="h-3.5 w-3.5" />
											{/if}
										</button>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
					<div class="flex shrink-0 items-center gap-2">
						{#if hasManualEval}
							<span
								class="rounded-full bg-[var(--color-aurora-green)]/20 px-2 py-0.5 text-[10px] font-medium text-[var(--color-aurora-green)]"
							>
								{manualEvalCount}
								{manualEvalCount === 1 ? 'eval' : 'evals'}
							</span>
						{/if}
						<button
							type="button"
							onclick={() => onOpenManualEval(result)}
							class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-aurora-purple)]/30 bg-[var(--color-aurora-purple)]/10 px-3 py-1.5 text-xs text-[var(--color-aurora-purple)] transition-colors hover:bg-[var(--color-aurora-purple)]/20"
						>
							<ClipboardCheck class="h-3.5 w-3.5" />
							{hasManualEval ? 'Edit Evaluation' : 'Evaluate'}
						</button>
						{#if godModeEnabled && hasManualEval}
							<button
								type="button"
								onclick={saveGodModeEdits}
								disabled={godModeSaving}
								class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-aurora-green)]/30 bg-[var(--color-aurora-green)]/10 px-3 py-1.5 text-xs text-[var(--color-aurora-green)] transition-colors hover:bg-[var(--color-aurora-green)]/20 disabled:cursor-not-allowed disabled:opacity-50"
							>
								{#if godModeSaving}
									<Loader2 class="h-3.5 w-3.5 animate-spin" />
									Saving…
								{:else}
									Save
								{/if}
							</button>
						{/if}
					</div>
				</div>
			{/if}

			{#if result.chart_description}
				<div>
					<p
						class="mb-1 text-xs font-medium tracking-wider text-[var(--text-primary)]/30 uppercase"
					>
						Chart Description
					</p>
					<p class="text-sm whitespace-pre-wrap text-[var(--text-primary)]/60">
						{result.chart_description}
					</p>
				</div>
			{/if}

			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<p
						class="mb-1 text-xs font-medium tracking-wider text-[var(--text-primary)]/30 uppercase"
					>
						Prompt
					</p>
					<p class="text-sm text-[var(--text-primary)]/60">{result.prompt}</p>
				</div>
				<div class="flex shrink-0 items-center gap-2">
					{#if onRerunTask}
						<button
							type="button"
							onclick={() => onRerunTask(result)}
							disabled={isRerunning || isRerunningWithErrorFeed}
							class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)]/60 transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
						>
							{#if isRerunning}
								<Loader2 class="h-3.5 w-3.5 animate-spin" />
								<span>Rerunning…</span>
							{:else}
								<RotateCcw class="h-3.5 w-3.5" />
								<span>Rerun</span>
							{/if}
						</button>
					{/if}
					{#if onRerunWithErrorFeed && (result.output_render_error || result.error)}
						<button
							type="button"
							onclick={() => onRerunWithErrorFeed(result)}
							disabled={isRerunning || isRerunningWithErrorFeed}
							class="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-400 transition-colors hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50"
							title="Rerun with previous output and error fed back to the model"
						>
							{#if isRerunningWithErrorFeed}
								<Loader2 class="h-3.5 w-3.5 animate-spin" />
								<span>Rerunning…</span>
							{:else}
								<MessageSquare class="h-3.5 w-3.5" />
								<span>Rerun w/ error feed</span>
							{/if}
						</button>
					{/if}
					{#if onOpenFullPrompt}
						<button
							type="button"
							onclick={() => onOpenFullPrompt(result)}
							class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)]/60 transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
						>
							<ScrollText class="h-3.5 w-3.5" />
							Full Prompt
						</button>
					{/if}
				</div>
			</div>

			<!-- Input / Output: always two columns; scroll horizontally if the row is narrower than the pair -->
			{#if hasInputContent(result)}
				<div class="min-w-0 overflow-x-auto overscroll-x-contain">
					<div class="grid min-w-[max(100%,28rem)] grid-cols-2 gap-3">
						<div class="min-w-0 overflow-hidden">
							<div
								class="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-md border border-[var(--border-strong)]"
							>
								<div class="flex items-center gap-2 bg-[var(--color-aurora-cyan)]/5 px-3 py-2">
									<span
										class="text-xs font-medium tracking-wider text-[var(--color-aurora-cyan)] uppercase"
										>Input</span
									>
									<span
										class="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-[var(--color-aurora-cyan)]"
										>{getInputFormat(result)}</span
									>
								</div>

								{#if result.inputs_used?.includes('raster') && result.annotation_rasters?.original}
									<div>
										<div class="bg-[var(--bg-input)]/80 px-3 py-1.5">
											<span
												class="text-[10px] font-medium tracking-wider text-[var(--text-muted)] uppercase"
												>raster</span
											>
										</div>
										<div class="p-3">
											<div class="rounded bg-black/20 p-2">
												<img
													src={getRasterUrl(result.annotation_rasters.original)}
													alt="Raster input"
													class="h-auto w-full rounded bg-white object-contain"
													use:lightbox
												/>
											</div>
										</div>
									</div>
								{/if}

								{#each result.input_code ?? [] as entry, idx}
									{@const inputRaster = result.annotation_rasters?.input_rasters?.[entry.type]}
									{@const renderError = result.input_render_errors?.[entry.type]}
									<div>
										<div class="bg-[var(--bg-input)]/80 px-3 py-1.5">
											<span
												class="text-[10px] font-medium tracking-wider text-[var(--text-muted)] uppercase"
												>{entry.type}</span
											>
										</div>
										<div class="space-y-2 p-3">
											{#if inputRaster}
												<div class="rounded bg-black/20 p-2">
													<img
														src={getRasterUrl(inputRaster)}
														alt="{entry.type} rendered"
														class="h-auto w-full rounded bg-white object-contain"
														use:lightbox
													/>
												</div>
											{:else if renderError}
												<div class="rounded border border-red-500/20 bg-red-500/10 p-3">
													<p class="mb-1 text-xs font-medium text-red-400">Render failed</p>
													<p class="text-[11px] break-words text-red-400/70">{renderError}</p>
												</div>
											{/if}
											<button
												onclick={() =>
													(expandedInputCodes = expandedInputCodes.includes(idx)
														? expandedInputCodes.filter((i) => i !== idx)
														: [...expandedInputCodes, idx])}
												class="flex w-full items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]/60"
											>
												<Code class="h-3 w-3" />
												<span>{entry.type} code</span>
												{#if expandedInputCodes.includes(idx)}
													<ChevronDown class="ml-auto h-3 w-3" />
												{:else}
													<ChevronRight class="ml-auto h-3 w-3" />
												{/if}
											</button>
											{#if expandedInputCodes.includes(idx)}
												<pre
													class="max-h-64 overflow-auto rounded bg-black/30 p-2 text-[11px]"><code
														class="text-[var(--text-muted)]">{entry.content}</code
													></pre>
											{/if}
										</div>
									</div>
								{/each}
							</div>
						</div>

						<div class="min-w-0 overflow-hidden">
							<div
								class="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-md border border-[var(--border-strong)]"
							>
								<div class="flex items-center gap-2 bg-[var(--color-aurora-purple)]/5 px-3 py-2">
									<span
										class="text-xs font-medium tracking-wider text-[var(--color-aurora-purple)] uppercase"
										>Output</span
									>
									<span
										class="rounded bg-[var(--color-aurora-purple)]/20 px-1.5 py-0.5 text-[10px] text-[var(--color-aurora-purple)]"
										>{getOutputFormat(result)}</span
									>
								</div>
								<div class="space-y-3 p-3">
									{#if result.annotation_rasters?.annotated}
										<div class="rounded bg-black/20 p-2">
											<img
												src={getRasterUrl(result.annotation_rasters.annotated)}
												alt="Model output rendered"
												class="h-auto w-full rounded bg-white object-contain"
												use:lightbox
											/>
										</div>
									{:else if result.output_render_error}
										<div class="rounded border border-red-500/20 bg-red-500/10 p-3">
											<p class="mb-1 text-xs font-medium text-red-400">Render failed</p>
											<p class="text-[11px] break-words text-red-400/70">
												{result.output_render_error}
											</p>
										</div>
									{/if}
									{#if result.model_output}
										<div>
											<div class="mb-1 flex items-center justify-between gap-2">
												<p
													class="text-xs font-medium tracking-wider text-[var(--text-primary)]/30 uppercase"
												>
													Model Output
												</p>
												<button
													type="button"
													onclick={() => copyModelOutput(result.model_output!)}
													class="inline-flex items-center gap-1.5 rounded border border-[var(--border-strong)] bg-[var(--bg-input)] px-2 py-1 text-[10px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
													title="Copy to clipboard"
												>
													{#if copiedOutput}
														<ClipboardCheck class="h-3 w-3 text-[var(--color-aurora-green)]" />
														<span class="text-[var(--color-aurora-green)]">Copied</span>
													{:else}
														<Copy class="h-3 w-3" />
														<span>Copy</span>
													{/if}
												</button>
											</div>
											<pre class="max-h-64 overflow-auto rounded bg-black/30 p-2 text-[11px]"><code
													class="text-[var(--text-muted)]">{result.model_output}</code
												></pre>
										</div>
									{/if}
								</div>
							</div>
						</div>
					</div>
				</div>
			{:else if hasOutputVisual(result) || result.model_output}
				<div
					class="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-md border border-[var(--border-strong)]"
				>
					<div class="flex items-center gap-2 bg-[var(--color-aurora-purple)]/5 px-3 py-2">
						<span
							class="text-xs font-medium tracking-wider text-[var(--color-aurora-purple)] uppercase"
							>Output</span
						>
						<span
							class="rounded bg-[var(--color-aurora-purple)]/20 px-1.5 py-0.5 text-[10px] text-[var(--color-aurora-purple)]"
							>{getOutputFormat(result)}</span
						>
					</div>
					<div class="space-y-3 p-3">
						{#if result.annotation_rasters?.annotated}
							<div class="rounded bg-black/20 p-2">
								<img
									src={getRasterUrl(result.annotation_rasters.annotated)}
									alt="Model output rendered"
									class="h-auto w-full rounded bg-white object-contain"
									use:lightbox
								/>
							</div>
						{:else if result.output_render_error}
							<div class="rounded border border-red-500/20 bg-red-500/10 p-3">
								<p class="mb-1 text-xs font-medium text-red-400">Render failed</p>
								<p class="text-[11px] break-words text-red-400/70">{result.output_render_error}</p>
							</div>
						{/if}
						{#if result.model_output}
							<div>
								<div class="mb-1 flex items-center justify-between gap-2">
									<p
										class="text-xs font-medium tracking-wider text-[var(--text-primary)]/30 uppercase"
									>
										Model Output
									</p>
									<button
										type="button"
										onclick={() => copyModelOutput(result.model_output!)}
										class="inline-flex items-center gap-1.5 rounded border border-[var(--border-strong)] bg-[var(--bg-input)] px-2 py-1 text-[10px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
										title="Copy to clipboard"
									>
										{#if copiedOutput}
											<ClipboardCheck class="h-3 w-3 text-[var(--color-aurora-green)]" />
											<span class="text-[var(--color-aurora-green)]">Copied</span>
										{:else}
											<Copy class="h-3 w-3" />
											<span>Copy</span>
										{/if}
									</button>
								</div>
								<pre class="max-h-64 overflow-auto rounded bg-black/30 p-2 text-[11px]"><code
										class="text-[var(--text-muted)]">{result.model_output}</code
									></pre>
							</div>
						{/if}
					</div>
				</div>
			{/if}

			{#if result.annotation_rasters?.diff}
				<div class="overflow-hidden rounded-lg border border-[var(--color-aurora-cyan)]/30">
					<button
						onclick={() => (diffExpanded = !diffExpanded)}
						class="flex w-full items-center justify-between bg-[var(--color-aurora-cyan)]/10 px-3 py-1.5 text-xs font-medium tracking-wider text-[var(--color-aurora-cyan)] uppercase transition-colors hover:bg-[var(--color-aurora-cyan)]/15"
					>
						<span>Diff</span>
						{#if diffExpanded}
							<ChevronDown class="h-3.5 w-3.5" />
						{:else}
							<ChevronRight class="h-3.5 w-3.5" />
						{/if}
					</button>
					{#if diffExpanded}
						<div class="bg-black/20 p-2">
							<img
								src={getRasterUrl(result.annotation_rasters.diff)}
								alt="Diff between input and output"
								class="mx-auto h-auto max-h-72 rounded bg-white object-contain"
								use:lightbox
							/>
						</div>
					{/if}
				</div>
			{/if}

			{#if result.evaluation}
				<div>
					<div class="mb-2 flex items-center gap-2">
						<Zap class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
						<p class="text-xs font-medium tracking-wider text-[var(--text-primary)]/30 uppercase">
							Automatic Evaluation
						</p>
						{#if result.score_source === 'automatic'}
							<span
								class="rounded-full bg-[var(--color-aurora-cyan)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-cyan)]"
								>Active</span
							>
						{:else if result.score_source === 'manual'}
							<span
								class="rounded-full bg-[var(--bg-hover)] px-2 py-0.5 text-xs text-[var(--text-muted)]"
								>Overridden</span
							>
						{/if}
					</div>
					{#if result.evaluation.subscores}
						<div
							class="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-md border border-[var(--border-strong)]"
						>
							{#each Object.entries(result.evaluation.subscores as Record<string, number>) as [name, score]}
								<div
									class="flex items-center justify-between gap-3 bg-[var(--bg-input)]/40 px-3 py-2"
								>
									<p class="text-xs text-[var(--text-muted)] capitalize">{name}</p>
									<p class="text-sm font-medium text-[var(--text-primary)] tabular-nums">
										{(Number(score) * 100).toFixed(0)}%
									</p>
								</div>
							{/each}
						</div>
					{/if}
					{#if result.evaluation.explanation}
						<p class="mt-2 text-sm text-[var(--text-muted)]">{result.evaluation.explanation}</p>
					{/if}
				</div>
			{/if}

			{#if activeVlm || onRunVlmJudge}
				<div>
					<div class="mb-2 flex flex-wrap items-center gap-2">
						<Zap class="h-4 w-4 text-[var(--color-aurora-amber)]" />
						<p class="text-xs font-medium tracking-wider text-[var(--text-primary)]/30 uppercase">
							VLM Judge
						</p>
						{#if vlmModels.length > 1}
							<select
								onchange={(e) => {
									const val = (e.target as HTMLSelectElement).value;
									if (onSelectVlmModel) onSelectVlmModel(val);
								}}
								class="ml-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-2 py-1 text-xs text-[var(--text-primary)] focus:border-[var(--color-aurora-amber)]/50 focus:outline-none"
							>
								{#each vlmModels as model}
									<option
										value={model.name}
										selected={model.name === activeVlm?.judge_model.model_name}
									>
										{model.name}
									</option>
								{/each}
							</select>
						{:else if activeVlm}
							<span class="ml-auto text-xs text-[var(--text-muted)]">
								{activeVlm.judge_model.model_name}
							</span>
						{/if}
						{#if onRunVlmJudge}
							<button
								type="button"
								onclick={() => onRunVlmJudge(result)}
								disabled={vlmJudgeRunning}
								class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-aurora-amber)]/30 bg-[var(--color-aurora-amber)]/10 px-2.5 py-1 text-xs text-[var(--color-aurora-amber)] hover:bg-[var(--color-aurora-amber)]/20 disabled:cursor-not-allowed disabled:opacity-50"
							>
								{#if vlmJudgeRunning}
									<Loader2 class="h-3 w-3 animate-spin" />
									Judging…
								{:else}
									<Play class="h-3 w-3" />
									Run VLM Judge
								{/if}
							</button>
						{/if}
					</div>
					{#if activeVlm}
						{@const scoreEntries = Object.entries(activeVlm.scores)}
						{@const taskType = result.task_type ?? 'qa'}
						{@const rubric = scoringRubricsState.rubrics?.[taskType]}
						{@const maxByKw = Object.fromEntries(
							(rubric ?? []).map((q: { keyword: string; total_score: number }) => [
								q.keyword,
								q.total_score
							])
						)}
						<div
							class="divide-y divide-[var(--color-aurora-amber)]/15 overflow-hidden rounded-md border border-[var(--color-aurora-amber)]/20"
						>
							{#each scoreEntries as [name, score]}
								<div
									class="flex items-center justify-between gap-3 bg-[var(--color-aurora-amber)]/5 px-3 py-2"
								>
									<p class="text-xs text-[var(--text-muted)]">{name}</p>
									<p class="text-sm font-medium text-[var(--color-aurora-amber)] tabular-nums">
										{Number(score).toFixed(1)}/{maxByKw[name] ?? '?'}
									</p>
								</div>
							{/each}
						</div>
						{#if activeVlm.explanation}
							<p class="mt-2 text-sm text-[var(--text-muted)]">{activeVlm.explanation}</p>
						{/if}
						{#if activeVlm.issues.length > 0}
							<div class="mt-2 space-y-1">
								{#each activeVlm.issues as issue}
									<p class="text-xs text-[var(--color-aurora-amber)]/70">- {issue}</p>
								{/each}
							</div>
						{/if}
					{:else}
						<p class="text-xs text-[var(--text-muted)]">
							No VLM evaluation yet. Click "Run VLM Judge" to evaluate this task.
						</p>
					{/if}
				</div>
			{/if}

			{#if result.error}
				<div class="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
					{result.error}
				</div>
			{/if}
		</div>
	{/if}
</div>
