<script lang="ts">
	import {
		Check,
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
		Image,
		Code,
		ScrollText,
		RotateCcw,
		Repeat2,
		Play
	} from 'lucide-svelte';
	import { API_BASE, lightbox } from '$lib/utils';
	import type { TaskResult, StoredVLMEvaluation } from '$lib/stores.svelte';

	interface Props {
		result: TaskResult;
		runId: string;
		chartApiBase?: string;
		onOpenManualEval?: (result: TaskResult) => void;
		onOpenFullPrompt?: (result: TaskResult) => void;
		onRerunTask?: (result: TaskResult) => void;
		isRerunning?: boolean;
		showChartId?: boolean;
		selectedVlmModel?: string;
		onSelectVlmModel?: (modelName: string) => void;
		onRunVlmJudge?: (result: TaskResult) => void;
		vlmJudgeRunning?: boolean;
	}

	let { result, runId, chartApiBase = '', onOpenManualEval, onOpenFullPrompt, onRerunTask, isRerunning = false, showChartId = true, selectedVlmModel, onSelectVlmModel, onRunVlmJudge, vlmJudgeRunning = false }: Props = $props();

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

	let expanded = $state(false);
	let expandedInputCodes = $state<number[]>([]);
	let copiedOutput = $state(false);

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

	function getImageUrl(relativePath: string): string {
		const dsId = result.dataset_id ?? '';
		return `${API_BASE}/benchmark/results/${encodeURIComponent(dsId)}/${encodeURIComponent(result.chart_id)}/${encodeURIComponent(result.task_id)}/images/${relativePath}`;
	}

	function hasInputCode(r: TaskResult): boolean {
		return !!(r.input_code && r.input_code.length > 0);
	}

function hasInputContent(r: TaskResult): boolean {
	const hasRasterInput = r.inputs_used?.includes('image') && r.annotation_images?.original;
	const hasInputImages = r.annotation_images?.input_images && Object.keys(r.annotation_images.input_images).length > 0;
	return !!(hasRasterInput || hasInputImages || hasInputCode(r));
}

function hasOutputVisual(r: TaskResult): boolean {
	return !!(r.annotation_images?.annotated || r.output_render_error);
}

	function getInputFormat(r: TaskResult): string {
		return r.inputs_used?.length ? r.inputs_used.join(', ') : 'unknown';
	}

	function getOutputFormat(r: TaskResult): string {
		if (r.output_type) return r.output_type;
		if (r.task_type === 'qa') return 'text';
		if (r.task_id.endsWith('_image')) return 'image';
		const codeFormats = r.inputs_used?.filter((f) => f !== 'image') ?? [];
		if (codeFormats.length > 0) return codeFormats[0];
		return 'json';
	}

	function getResultIcon(r: TaskResult) {
		if (r.status === 'running') return Loader2;
		if (r.status === 'error') return X;
		if (r.score_source === 'manual' || r.score_source === 'automatic') {
			const effectiveScore = r.effective_score ?? 0;
			const effectiveMax = r.effective_max_score ?? 100;
			if (effectiveMax > 0 && effectiveScore / effectiveMax >= 0.6) return Check;
		}
		if (r.evaluation?.correct) return Check;
		return X;
	}

	function getResultColor(r: TaskResult) {
		if (r.status === 'running') return 'var(--color-aurora-amber)';
		if (r.status === 'error') return 'var(--color-aurora-pink)';
		if (r.score_source === 'manual' || r.score_source === 'automatic') {
			const effectiveScore = r.effective_score ?? 0;
			const effectiveMax = r.effective_max_score ?? 100;
			if (effectiveMax > 0 && effectiveScore / effectiveMax >= 0.6) return 'var(--color-aurora-green)';
			return 'var(--color-aurora-pink)';
		}
		if (r.evaluation?.correct) return 'var(--color-aurora-green)';
		return 'var(--color-aurora-pink)';
	}

	function getManualEvalScore(r: TaskResult): { score: number; maxScore: number } | null {
		const evalResult = r.manual_evaluation?.manual_evaluation_result;
		if (evalResult && typeof evalResult.score === 'number') {
			return { score: evalResult.score, maxScore: evalResult.max_score ?? 100 };
		}
		return null;
	}

	function getScoreSourceLabel(source: string | undefined): string {
		switch (source) {
			case 'manual':
				return 'Manual';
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
			case 'automatic':
				return 'var(--color-aurora-cyan)';
			default:
				return 'var(--color-aurora-amber)';
		}
	}

	const Icon = $derived(getResultIcon(result));
	const manualScore = $derived(getManualEvalScore(result));
</script>

<div class="p-4">
	<button
		onclick={() => (expanded = !expanded)}
		class="flex w-full items-center justify-between text-left"
	>
		<div class="flex items-center gap-4">
			<div
				class="flex h-10 w-10 items-center justify-center rounded-lg"
				style="background: {getResultColor(result)}20"
			>
				<Icon
					class="h-5 w-5 {result.status === 'running' ? 'animate-spin' : ''}"
					style="color: {getResultColor(result)}"
				/>
			</div>
			<div>
				<div class="flex items-center gap-2">
					<span class="font-medium text-[var(--text-primary)]">{result.task_id}</span>
					{#if result.task_type === 'annotation'}
						<Sparkles class="h-4 w-4 text-[var(--color-aurora-purple)]" />
					{:else}
						<FileQuestionMark class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
					{/if}
				</div>
				<div class="flex items-center gap-2 mt-0.5">
					{#if showChartId}
						<span class="text-sm text-[var(--text-muted)]">{result.chart_id}</span>
						<span class="text-[var(--text-primary)]/20">•</span>
					{/if}
					<span class="inline-flex items-center gap-1 rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
						<span class="text-[var(--text-primary)]/30">in:</span>
						<span class="text-[var(--color-aurora-cyan)]">{getInputFormat(result)}</span>
					</span>
					<span class="inline-flex items-center gap-1 rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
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
				style="background: {getScoreSourceColor(result.score_source)}20; color: {getScoreSourceColor(result.score_source)}"
			>
				{#if result.score_source === 'manual'}
					<User class="h-3 w-3" />
				{:else if result.score_source === 'automatic'}
					<Zap class="h-3 w-3" />
				{:else}
					<ClipboardCheck class="h-3 w-3" />
				{/if}
				{getScoreSourceLabel(result.score_source)}
			</span>
		{#if result.output_render_error}
			<span
				class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-red-500/20 text-red-300"
				title={result.output_render_error}
			>
				<X class="h-3 w-3" />
				Render failed
			</span>
		{/if}
		{#if result.reused}
			<span
				class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)]/70"
				title="Reused from a previous run"
			>
				<Repeat2 class="h-3 w-3" />
				Reused
			</span>
		{/if}
		{#if isRerunning}
				<span
					class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-[var(--color-aurora-amber)]/20 text-[var(--color-aurora-amber)]"
				>
					<Loader2 class="h-3 w-3 animate-spin" />
					Rerunning…
				</span>
			{/if}
			{#if result.score_source !== 'none' && result.effective_score !== undefined}
				<span class="text-sm text-[var(--text-primary)]/60">
					{result.effective_score.toFixed(1)}/{result.effective_max_score}
				</span>
			{:else if typeof result.evaluation?.score === 'number'}
				<span class="text-sm text-[var(--text-muted)]">
					{result.evaluation.score.toFixed(1)}/{result.evaluation.max_score}
				</span>
			{/if}
		{#if activeVlm}
			<span
				class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-[var(--color-aurora-amber)]/20 text-[var(--color-aurora-amber)]"
				title="{activeVlm.judge_model.model_name}: {(activeVlm.weighted_score * 100).toFixed(1)}%"
			>
				<Zap class="h-3 w-3" />
				VLM {(activeVlm.weighted_score * 100).toFixed(0)}%
			</span>
		{/if}
		{#if vlmJudgeRunning}
			<span
				class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-[var(--color-aurora-amber)]/20 text-[var(--color-aurora-amber)]"
			>
				<Loader2 class="h-3 w-3 animate-spin" />
				Judging…
			</span>
		{/if}
			<ChevronRight class="h-5 w-5 text-[var(--text-muted)] transition-transform {expanded ? 'rotate-90' : ''}" />
		</div>
	</button>

	{#if expanded}
		<div class="mt-4 space-y-4 border-t border-[var(--border-strong)] pt-4">
			{#if onOpenManualEval}
				<div class="manual-eval-section">
					<button
						type="button"
						onclick={() => onOpenManualEval(result)}
						class="flex w-full items-center justify-between rounded-lg bg-[var(--color-aurora-purple)]/10 p-4 transition-colors hover:bg-[var(--color-aurora-purple)]/20"
					>
						<div class="flex items-center gap-3">
							<div class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-purple)]/20">
								<ClipboardCheck class="h-5 w-5 text-[var(--color-aurora-purple)]" />
							</div>
							<div>
								<span class="text-sm font-medium text-[var(--text-primary)]">Manual Evaluation</span>
								<p class="text-xs text-[var(--text-muted)]">
									{#if manualScore}
										Score: {manualScore.score.toFixed(1)}/{manualScore.maxScore}
									{:else}
										Click to evaluate this task
									{/if}
								</p>
							</div>
						</div>
						<div class="flex items-center gap-2">
							{#if manualScore}
								<span class="rounded-full bg-[var(--color-aurora-green)]/20 px-3 py-1 text-xs font-medium text-[var(--color-aurora-green)]">
									Submitted
								</span>
							{:else}
								<span class="rounded-full bg-[var(--color-aurora-amber)]/20 px-3 py-1 text-xs font-medium text-[var(--color-aurora-amber)]">
									Pending
								</span>
							{/if}
							<ChevronRight class="h-5 w-5 text-[var(--text-muted)]" />
						</div>
					</button>
				</div>
			{/if}

		{#if result.chart_description}
			<div>
				<p class="mb-1 text-xs font-medium uppercase tracking-wider text-[var(--text-primary)]/30">Chart Description</p>
				<p class="whitespace-pre-wrap text-sm text-[var(--text-primary)]/60">{result.chart_description}</p>
			</div>
		{/if}

		<div class="flex items-start justify-between gap-3">
			<div class="min-w-0">
				<p class="mb-1 text-xs font-medium uppercase tracking-wider text-[var(--text-primary)]/30">Prompt</p>
				<p class="text-sm text-[var(--text-primary)]/60">{result.prompt}</p>
			</div>
			<div class="flex shrink-0 items-center gap-2">
				{#if onRerunTask}
					<button
						type="button"
						onclick={() => onRerunTask(result)}
						disabled={isRerunning}
						class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)]/60 transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50 disabled:cursor-not-allowed"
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

			<!-- Input / Output layout -->
			{#if hasInputContent(result)}
				<div class="grid gap-4 grid-cols-1 md:grid-cols-2">
					<div class="space-y-3">
						<div class="flex items-center gap-2 px-1">
							<span class="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">Input</span>
							<span class="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10px] text-[var(--color-aurora-cyan)]">{getInputFormat(result)}</span>
						</div>

						{#if result.inputs_used?.includes('image') && result.annotation_images?.original}
							<div class="rounded-lg border border-[var(--border-strong)] overflow-hidden">
								<div class="bg-[var(--bg-input)] px-3 py-1.5">
									<span class="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">raster</span>
								</div>
								<div class="p-3">
									<div class="rounded bg-black/20 p-2">
										<img
											src={getImageUrl(result.annotation_images.original)}
											alt="Raster input"
											class="w-full h-auto rounded bg-white object-contain"
											use:lightbox
										/>
									</div>
								</div>
							</div>
						{/if}

						{#each result.input_code ?? [] as entry, idx}
							{@const inputImage = result.annotation_images?.input_images?.[entry.type]}
							{@const renderError = result.input_render_errors?.[entry.type]}
							<div class="rounded-lg border border-[var(--border-strong)] overflow-hidden">
								<div class="bg-[var(--bg-input)] px-3 py-1.5">
									<span class="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{entry.type}</span>
								</div>
								<div class="space-y-2 p-3">
									{#if inputImage}
										<div class="rounded bg-black/20 p-2">
											<img
												src={getImageUrl(inputImage)}
												alt="{entry.type} rendered"
												class="w-full h-auto rounded bg-white object-contain"
												use:lightbox
											/>
										</div>
									{:else if renderError}
										<div class="rounded bg-red-500/10 border border-red-500/20 p-3">
											<p class="text-xs font-medium text-red-400 mb-1">Render failed</p>
											<p class="text-[11px] text-red-400/70 break-words">{renderError}</p>
										</div>
									{/if}
									<button
										onclick={() => expandedInputCodes = expandedInputCodes.includes(idx) ? expandedInputCodes.filter(i => i !== idx) : [...expandedInputCodes, idx]}
										class="flex w-full items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]/60"
									>
										<Code class="h-3 w-3" />
										<span>{entry.type} code</span>
										{#if expandedInputCodes.includes(idx)}
											<ChevronDown class="h-3 w-3 ml-auto" />
										{:else}
											<ChevronRight class="h-3 w-3 ml-auto" />
										{/if}
									</button>
									{#if expandedInputCodes.includes(idx)}
										<pre class="max-h-64 overflow-auto rounded bg-black/30 p-2 text-[11px]"><code class="text-[var(--text-muted)]">{entry.content}</code></pre>
									{/if}
								</div>
							</div>
						{/each}
					</div>

					<div class="rounded-lg border border-[var(--color-aurora-purple)]/30 overflow-hidden">
						<div class="flex items-center gap-2 bg-[var(--color-aurora-purple)]/10 px-3 py-2">
							<span class="text-xs font-medium uppercase tracking-wider text-[var(--color-aurora-purple)]">Output</span>
							<span class="rounded bg-[var(--color-aurora-purple)]/20 px-1.5 py-0.5 text-[10px] text-[var(--color-aurora-purple)]">{getOutputFormat(result)}</span>
						</div>
						<div class="space-y-3 p-3">
							{#if result.annotation_images?.annotated}
								<div class="rounded bg-black/20 p-2">
									<img
										src={getImageUrl(result.annotation_images.annotated)}
										alt="Model output rendered"
										class="w-full h-auto rounded bg-white object-contain"
										use:lightbox
									/>
								</div>
							{:else if result.output_render_error}
								<div class="rounded bg-red-500/10 border border-red-500/20 p-3">
									<p class="text-xs font-medium text-red-400 mb-1">Render failed</p>
									<p class="text-[11px] text-red-400/70 break-words">{result.output_render_error}</p>
								</div>
							{/if}
							{#if result.model_output}
								<div>
									<div class="mb-1 flex items-center justify-between gap-2">
										<p class="text-xs font-medium uppercase tracking-wider text-[var(--text-primary)]/30">Model Output</p>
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
									<pre class="max-h-64 overflow-auto rounded bg-black/30 p-2 text-[11px]"><code class="text-[var(--text-muted)]">{result.model_output}</code></pre>
								</div>
							{/if}
						</div>
					</div>
				</div>
			{:else if hasOutputVisual(result) || result.model_output}
				<div class="rounded-lg border border-[var(--color-aurora-purple)]/30 overflow-hidden">
					<div class="flex items-center gap-2 bg-[var(--color-aurora-purple)]/10 px-3 py-2">
						<span class="text-xs font-medium uppercase tracking-wider text-[var(--color-aurora-purple)]">Output</span>
						<span class="rounded bg-[var(--color-aurora-purple)]/20 px-1.5 py-0.5 text-[10px] text-[var(--color-aurora-purple)]">{getOutputFormat(result)}</span>
					</div>
					<div class="space-y-3 p-3">
						{#if result.annotation_images?.annotated}
							<div class="rounded bg-black/20 p-2">
								<img
									src={getImageUrl(result.annotation_images.annotated)}
									alt="Model output rendered"
									class="w-full h-auto rounded bg-white object-contain"
									use:lightbox
								/>
							</div>
						{:else if result.output_render_error}
							<div class="rounded bg-red-500/10 border border-red-500/20 p-3">
								<p class="text-xs font-medium text-red-400 mb-1">Render failed</p>
								<p class="text-[11px] text-red-400/70 break-words">{result.output_render_error}</p>
							</div>
						{/if}
						{#if result.model_output}
							<div>
								<div class="mb-1 flex items-center justify-between gap-2">
									<p class="text-xs font-medium uppercase tracking-wider text-[var(--text-primary)]/30">Model Output</p>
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
								<pre class="max-h-64 overflow-auto rounded bg-black/30 p-2 text-[11px]"><code class="text-[var(--text-muted)]">{result.model_output}</code></pre>
							</div>
						{/if}
					</div>
				</div>
			{/if}

			{#if result.annotation_images?.diff}
				<div class="rounded-lg border border-[var(--color-aurora-cyan)]/30 overflow-hidden">
					<div class="bg-[var(--color-aurora-cyan)]/10 px-3 py-1.5 text-xs font-medium text-[var(--color-aurora-cyan)] uppercase tracking-wider">Diff</div>
					<div class="p-2 bg-black/20">
						<img
							src={getImageUrl(result.annotation_images.diff)}
							alt="Diff between input and output"
							class="max-h-72 mx-auto h-auto rounded bg-white object-contain"
							use:lightbox
						/>
					</div>
				</div>
			{/if}

			{#if result.evaluation}
				<div>
					<div class="flex items-center gap-2 mb-2">
						<Zap class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
						<p class="text-xs font-medium uppercase tracking-wider text-[var(--text-primary)]/30">Automatic Evaluation</p>
						{#if result.score_source === 'automatic'}
							<span class="rounded-full bg-[var(--color-aurora-cyan)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-cyan)]">Active</span>
						{:else if result.score_source === 'manual'}
							<span class="rounded-full bg-[var(--bg-hover)] px-2 py-0.5 text-xs text-[var(--text-muted)]">Overridden</span>
						{/if}
					</div>
					{#if result.evaluation.subscores}
						<div class="grid gap-2 md:grid-cols-5">
							{#each Object.entries(result.evaluation.subscores as Record<string, number>) as [name, score]}
								<div class="rounded-lg bg-[var(--bg-input)] p-2 text-center">
									<p class="text-xs text-[var(--text-muted)] capitalize">{name}</p>
									<p class="text-sm font-medium text-[var(--text-primary)]">{(Number(score) * 100).toFixed(0)}%</p>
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
				<div class="flex items-center gap-2 mb-2 flex-wrap">
					<Zap class="h-4 w-4 text-[var(--color-aurora-amber)]" />
					<p class="text-xs font-medium uppercase tracking-wider text-[var(--text-primary)]/30">VLM Judge</p>
					{#if activeVlm}
						<span class="rounded-full bg-[var(--color-aurora-amber)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-amber)]">
							{(activeVlm.weighted_score * 100).toFixed(0)}%
						</span>
					{/if}
					{#if vlmModels.length > 1}
						<select
							onchange={(e) => {
								const val = (e.target as HTMLSelectElement).value;
								if (onSelectVlmModel) onSelectVlmModel(val);
							}}
							class="ml-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-2 py-1 text-xs text-[var(--text-primary)] focus:border-[var(--color-aurora-amber)]/50 focus:outline-none"
						>
							{#each vlmModels as model}
								<option value={model.name} selected={model.name === activeVlm?.judge_model.model_name}>
									{model.name} — {(model.eval.weighted_score * 100).toFixed(0)}%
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
							class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-aurora-amber)]/30 bg-[var(--color-aurora-amber)]/10 px-2.5 py-1 text-xs text-[var(--color-aurora-amber)] hover:bg-[var(--color-aurora-amber)]/20 disabled:opacity-50 disabled:cursor-not-allowed"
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
					{@const colCount = Math.min(scoreEntries.length, 5)}
					{@const perQuestionMax = scoreEntries.length > 0 ? activeVlm.max_score / scoreEntries.length : 10}
					<div class="grid gap-2" style="grid-template-columns: repeat({colCount}, minmax(0, 1fr))">
						{#each scoreEntries as [name, score]}
							<div class="rounded-lg bg-[var(--color-aurora-amber)]/5 border border-[var(--color-aurora-amber)]/10 p-2 text-center">
								<p class="text-xs text-[var(--text-muted)]">{name}</p>
								<p class="text-sm font-medium text-[var(--color-aurora-amber)]">{Number(score).toFixed(1)}/{perQuestionMax}</p>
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
					<p class="text-xs text-[var(--text-muted)]">No VLM evaluation yet. Click "Run VLM Judge" to evaluate this task.</p>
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
