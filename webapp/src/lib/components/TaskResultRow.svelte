<script lang="ts">
	import {
		Check,
		X,
		Loader2,
		ChevronRight,
		ChevronDown,
		ChevronUp,
		Sparkles,
		FileQuestionMark,
		Zap,
		ClipboardCheck,
		User,
		Image,
		Layers,
		Clock,
		Eye,
		EyeOff,
		AlertTriangle,
		CheckCircle2,
		XCircle
	} from 'lucide-svelte';
	import { API_BASE, lightbox } from '$lib/utils';
	import type { TaskResult, ProcessingStep } from '$lib/stores.svelte';

	interface Props {
		result: TaskResult;
		runId: string;
		chartApiBase?: string;
		onOpenManualEval?: (result: TaskResult) => void;
		showChartId?: boolean;
	}

	let { result, runId, chartApiBase = '', onOpenManualEval, showChartId = true }: Props = $props();

	let expanded = $state(false);
	let expandedSteps = $state<Set<string>>(new Set());
	let expandedStepImages = $state<Set<string>>(new Set());

	const rowKey = $derived(`${result.chart_id}-${result.task_id}-${runId}`);

	function toggleStep(stepIndex: number) {
		const key = `${rowKey}-${stepIndex}`;
		expandedSteps = new Set(expandedSteps.has(key) ? [...expandedSteps].filter((k) => k !== key) : [...expandedSteps, key]);
	}

	function isStepExpanded(stepIndex: number): boolean {
		return expandedSteps.has(`${rowKey}-${stepIndex}`);
	}

	function toggleStepImage(stepIndex: number, imageKey: string) {
		const key = `${rowKey}-${stepIndex}-${imageKey}`;
		expandedStepImages = new Set(
			expandedStepImages.has(key) ? [...expandedStepImages].filter((k) => k !== key) : [...expandedStepImages, key]
		);
	}

	function isStepImageExpanded(stepIndex: number, imageKey: string): boolean {
		return expandedStepImages.has(`${rowKey}-${stepIndex}-${imageKey}`);
	}

	function getStepStatusIcon(status: string) {
		switch (status) {
			case 'success':
				return CheckCircle2;
			case 'warning':
				return AlertTriangle;
			case 'error':
				return XCircle;
			default:
				return CheckCircle2;
		}
	}

	function getStepStatusColor(status: string) {
		switch (status) {
			case 'success':
				return 'var(--color-aurora-green)';
			case 'warning':
				return 'var(--color-aurora-amber)';
			case 'error':
				return 'var(--color-aurora-pink)';
			default:
				return 'var(--color-aurora-cyan)';
		}
	}

	function formatDuration(ms: number | undefined): string {
		if (!ms) return '';
		if (ms < 1) return '<1ms';
		if (ms < 1000) return `${ms.toFixed(0)}ms`;
		return `${(ms / 1000).toFixed(2)}s`;
	}

	function formatDataValue(value: unknown): string {
		if (value === null || value === undefined) return 'null';
		if (typeof value === 'object') return JSON.stringify(value, null, 2);
		return String(value);
	}

	function isImageAnnotationTask(r: TaskResult): boolean {
		if (r.task_type === 'annotation' && r.task_id.endsWith('_image')) return true;
		if (r.model_output === '[IMAGE_OUTPUT]') return true;
		if (r.processing_steps?.some((step) => step.name === 'image_loading' && step.images?.annotated)) return true;
		return false;
	}

	function getAnnotatedImageUrl(r: TaskResult): string | null {
		if (!r.processing_steps) return null;
		const imageLoadingStep = r.processing_steps.find((step) => step.name === 'image_loading');
		if (!imageLoadingStep?.images?.annotated) return null;
		const imagePath = imageLoadingStep.images.annotated;
		if (imagePath.startsWith('/') && chartApiBase) {
			return `${chartApiBase}/charts/${r.chart_id}/file/${imagePath.split('/').pop()}`;
		}
		return `${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/images/${imagePath}`;
	}

	function getStepImageUrl(imagePath: string): string {
		return `${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/images/${imagePath}`;
	}

	function getInputFormat(r: TaskResult): string {
		return r.inputs_used?.length ? r.inputs_used.join(', ') : 'unknown';
	}

	function getOutputFormat(r: TaskResult): string {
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
					<span class="font-medium text-white">{result.task_id}</span>
					{#if result.task_type === 'annotation'}
						<Sparkles class="h-4 w-4 text-[var(--color-aurora-purple)]" />
					{:else}
						<FileQuestionMark class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
					{/if}
				</div>
				<div class="flex items-center gap-2 mt-0.5">
					{#if showChartId}
						<span class="text-sm text-white/40">{result.chart_id}</span>
						<span class="text-white/20">•</span>
					{/if}
					<span class="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/50">
						<span class="text-white/30">in:</span>
						<span class="text-[var(--color-aurora-cyan)]">{getInputFormat(result)}</span>
					</span>
					<span class="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/50">
						<span class="text-white/30">out:</span>
						<span class="text-[var(--color-aurora-purple)]">{getOutputFormat(result)}</span>
					</span>
				</div>
			</div>
		</div>
		<div class="flex items-center gap-4">
			{#if result.duration_seconds}
				<span class="text-xs text-white/40">{result.duration_seconds.toFixed(1)}s</span>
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
			{#if result.score_source !== 'none' && result.effective_score !== undefined}
				<span class="text-sm text-white/60">
					{result.effective_score.toFixed(1)}/{result.effective_max_score}
				</span>
			{:else if typeof result.evaluation?.score === 'number'}
				<span class="text-sm text-white/40">
					{result.evaluation.score.toFixed(1)}/{result.evaluation.max_score}
				</span>
			{/if}
			<ChevronRight class="h-5 w-5 text-white/40 transition-transform {expanded ? 'rotate-90' : ''}" />
		</div>
	</button>

	{#if expanded}
		<div class="mt-4 space-y-4 border-t border-white/10 pt-4">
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
								<span class="text-sm font-medium text-white">Manual Evaluation</span>
								<p class="text-xs text-white/40">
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
							<ChevronRight class="h-5 w-5 text-white/40" />
						</div>
					</button>
				</div>
			{/if}

			<div>
				<p class="mb-1 text-xs font-medium uppercase tracking-wider text-white/30">Prompt</p>
				<p class="text-sm text-white/60">{result.prompt}</p>
			</div>

			<div>
				<p class="mb-1 text-xs font-medium uppercase tracking-wider text-white/30">Inputs</p>
				<div class="flex gap-2">
					{#each result.inputs_used ?? [] as input}
						<span class="rounded bg-white/10 px-2 py-0.5 text-xs text-white/60">{input}</span>
					{/each}
				</div>
			</div>

			<div>
				<p class="mb-1 text-xs font-medium uppercase tracking-wider text-white/30">Model Output</p>
				{#if isImageAnnotationTask(result)}
					{@const annotatedImageUrl = getAnnotatedImageUrl(result)}
					{#if annotatedImageUrl}
						<div class="mb-4">
							<div class="rounded-lg border border-[var(--color-aurora-purple)]/30 bg-[var(--color-aurora-purple)]/5 p-4">
								<div class="flex items-center gap-2 mb-3">
									<Image class="h-4 w-4 text-[var(--color-aurora-purple)]" />
									<span class="text-sm font-medium text-[var(--color-aurora-purple)]">Generated Image Output</span>
								</div>
								<div class="rounded-lg overflow-hidden bg-black/20 p-2">
									<img
										src={annotatedImageUrl}
										alt="Annotated chart output"
										class="w-full h-auto max-h-96 object-contain rounded bg-white"
										use:lightbox
									/>
								</div>
							</div>
						</div>
						{#if result.model_output && result.model_output !== '[IMAGE_OUTPUT]'}
							<details class="group">
								<summary class="cursor-pointer text-xs text-white/40 hover:text-white/60 flex items-center gap-1">
									<ChevronRight class="h-3 w-3 group-open:rotate-90 transition-transform" />
									Show raw model output
								</summary>
								<pre class="mt-2 max-h-48 overflow-auto rounded-lg bg-black/20 p-3 text-xs"><code class="text-white/60">{result.model_output}</code></pre>
							</details>
						{/if}
					{:else if result.model_output === '[IMAGE_OUTPUT]'}
						<div class="rounded-lg border border-[var(--color-aurora-amber)]/30 bg-[var(--color-aurora-amber)]/5 p-4">
							<p class="text-sm text-[var(--color-aurora-amber)]">Image was generated but could not be loaded.</p>
						</div>
					{:else}
						<pre class="max-h-64 overflow-auto rounded-lg bg-black/20 p-3 text-xs"><code class="text-white/60">{result.model_output}</code></pre>
					{/if}
				{:else}
					<pre class="max-h-64 overflow-auto rounded-lg bg-black/20 p-3 text-xs"><code class="text-white/60">{result.model_output}</code></pre>
				{/if}
			</div>

			{#if result.processing_steps && result.processing_steps.length > 0}
				<div>
					<div class="mb-2 flex items-center gap-2">
						<Layers class="h-4 w-4 text-[var(--color-aurora-purple)]" />
						<p class="text-xs font-medium uppercase tracking-wider text-white/30">
							Processing Pipeline ({result.processing_steps.length} steps)
						</p>
					</div>
					<div class="space-y-2">
						{#each result.processing_steps as step, stepIndex}
							{@const StepIcon = getStepStatusIcon(step.status)}
							{@const stepColor = getStepStatusColor(step.status)}
							{@const hasImages = step.images && Object.keys(step.images).length > 0}
							{@const hasData = step.data && Object.keys(step.data).length > 0}
							{@const isExpanded = isStepExpanded(stepIndex)}
							<div class="rounded-lg border border-white/10 bg-white/5 overflow-hidden">
								<button
									onclick={() => toggleStep(stepIndex)}
									class="flex w-full items-center gap-3 p-3 hover:bg-white/5 transition-colors"
								>
									<div
										class="flex h-6 w-6 items-center justify-center rounded-full"
										style="background: {stepColor}20"
									>
										<StepIcon class="h-3.5 w-3.5" style="color: {stepColor}" />
									</div>
									<div class="flex-1 text-left">
										<div class="flex items-center gap-2">
											<span class="text-sm font-medium text-white">{step.name.replace(/_/g, ' ')}</span>
											{#if step.duration_ms}
												<span class="flex items-center gap-1 text-xs text-white/30">
													<Clock class="h-3 w-3" />
													{formatDuration(step.duration_ms)}
												</span>
											{/if}
											{#if hasImages}
												<span class="flex items-center gap-1 text-xs text-[var(--color-aurora-cyan)]">
													<Image class="h-3 w-3" />
													{Object.keys(step.images).length}
												</span>
											{/if}
										</div>
										<p class="text-xs text-white/40 mt-0.5">{step.description}</p>
									</div>
									{#if isExpanded}
										<ChevronUp class="h-4 w-4 text-white/40" />
									{:else}
										<ChevronDown class="h-4 w-4 text-white/40" />
									{/if}
								</button>
								{#if isExpanded}
									<div class="border-t border-white/10 p-3 space-y-3">
										{#if hasData}
											<div>
												<p class="text-xs font-medium text-white/30 mb-2">Data</p>
												<div class="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
													{#each Object.entries(step.data) as [key, value]}
														<div class="rounded bg-black/20 p-2">
															<p class="text-xs text-white/40 font-mono">{key}</p>
															{#if typeof value === 'object' && value !== null}
																<pre class="text-xs text-white/60 mt-1 overflow-auto max-h-32"><code>{formatDataValue(value)}</code></pre>
															{:else}
																<p class="text-sm text-white/80 font-mono mt-0.5">{formatDataValue(value)}</p>
															{/if}
														</div>
													{/each}
												</div>
											</div>
										{/if}
										{#if hasImages}
											<div>
												<p class="text-xs font-medium text-white/30 mb-2">Images</p>
												<div class="grid gap-3 md:grid-cols-2">
													{#each Object.entries(step.images) as [imageKey, imageData]}
														{@const isImageExpanded = isStepImageExpanded(stepIndex, imageKey)}
														{#if imageData}
															<div class="rounded-lg border border-white/10 overflow-hidden">
																<button
																	onclick={() => toggleStepImage(stepIndex, imageKey)}
																	class="flex w-full items-center justify-between p-2 bg-white/5 hover:bg-white/10 transition-colors"
																>
																	<span class="text-xs font-medium text-white/60">{imageKey.replace(/_/g, ' ')}</span>
																	{#if isImageExpanded}
																		<EyeOff class="h-3.5 w-3.5 text-white/40" />
																	{:else}
																		<Eye class="h-3.5 w-3.5 text-white/40" />
																	{/if}
																</button>
																{#if isImageExpanded}
																	<div class="p-2 bg-black/30">
																		<img
																			src={getStepImageUrl(imageData)}
																			alt={imageKey}
																			class="w-full h-auto rounded"
																			use:lightbox
																		/>
																	</div>
																{/if}
															</div>
														{/if}
													{/each}
												</div>
											</div>
										{/if}
									</div>
								{/if}
							</div>
						{/each}
					</div>
				</div>
			{/if}

			{#if result.evaluation}
				<div>
					<div class="flex items-center gap-2 mb-2">
						<Zap class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
						<p class="text-xs font-medium uppercase tracking-wider text-white/30">Automatic Evaluation</p>
						{#if result.score_source === 'automatic'}
							<span class="rounded-full bg-[var(--color-aurora-cyan)]/20 px-2 py-0.5 text-xs text-[var(--color-aurora-cyan)]">Active</span>
						{:else if result.score_source === 'manual'}
							<span class="rounded-full bg-white/10 px-2 py-0.5 text-xs text-white/40">Overridden</span>
						{/if}
					</div>
					{#if result.evaluation.subscores}
						<div class="grid gap-2 md:grid-cols-5">
							{#each Object.entries(result.evaluation.subscores as Record<string, number>) as [name, score]}
								<div class="rounded-lg bg-white/5 p-2 text-center">
									<p class="text-xs text-white/40 capitalize">{name}</p>
									<p class="text-sm font-medium text-white">{(Number(score) * 100).toFixed(0)}%</p>
								</div>
							{/each}
						</div>
					{/if}
					{#if result.evaluation.explanation}
						<p class="mt-2 text-sm text-white/40">{result.evaluation.explanation}</p>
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
