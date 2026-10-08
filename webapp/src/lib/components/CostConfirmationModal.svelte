<script lang="ts">
	import { DollarSign, X, Play, Image, FileText, Cpu, Zap } from '@lucide/svelte';
	import type { CostEstimate, LLMConfig } from '#lib/stores.svelte.js';
	import {
		getModelPricing,
		getRasterGenPricing,
		calculateCost,
		type CostBreakdown
	} from '#lib/pricing.js';

	interface Props {
		estimates: CostEstimate[];
		llmConfigs: LLMConfig[];
		onConfirm: () => void;
		onCancel: () => void;
	}

	let { estimates, llmConfigs, onConfirm, onCancel }: Props = $props();

	interface PerModelCost {
		config: LLMConfig;
		estimate: CostEstimate;
		customInputPer1M: number;
		customOutputPer1M: number;
		customRasterGenPrice: number;
	}

	function initPerModelCosts(): PerModelCost[] {
		return llmConfigs.map((config, i) => {
			const est = estimates[i] ?? estimates[0];
			const mp = getModelPricing(config.model_name);
			const rasterPrice = getRasterGenPricing(
				config.raster_generation_model,
				config.raster_generation_quality ?? 'high',
				est.raster_output_size_counts ?? '1024x1024'
			);
			return {
				config,
				estimate: est,
				customInputPer1M: mp?.input_per_1m ?? 0,
				customOutputPer1M: mp?.output_per_1m ?? 0,
				customRasterGenPrice: rasterPrice ?? 0
			};
		});
	}

	let perModelCosts = $state<PerModelCost[]>(initPerModelCosts());

	function getCostBreakdown(pmc: PerModelCost): CostBreakdown {
		const mp = getModelPricing(pmc.config.model_name);
		const rasterInputTokensPerRaster = mp?.raster_input_tokens ?? 0;
		return calculateCost(
			pmc.estimate.estimated_prompt_tokens,
			pmc.estimate.estimated_completion_tokens,
			pmc.estimate.tasks_with_raster_input,
			pmc.estimate.tasks_with_raster_output,
			pmc.customInputPer1M,
			pmc.customOutputPer1M,
			rasterInputTokensPerRaster,
			pmc.customRasterGenPrice
		);
	}

	const totalCost = $derived(
		perModelCosts.reduce((sum, pmc) => sum + getCostBreakdown(pmc).totalCost, 0)
	);

	const firstEstimate = $derived(
		estimates[0] ?? { total_charts: 0, total_tasks: 0, task_type_counts: {}, input_type_counts: {} }
	);

	function formatTokens(n: number): string {
		if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
		if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
		return n.toLocaleString();
	}

	function formatCost(n: number): string {
		if (n < 0.01 && n > 0) return `< $0.01`;
		return `$${n.toFixed(4)}`;
	}
</script>

<div
	class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
	role="dialog"
>
	<div
		class="glass mx-4 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[var(--border-strong)] p-6 shadow-2xl"
	>
		<div class="mb-6 flex items-center justify-between">
			<div class="flex items-center gap-3">
				<div
					class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-amber)]/20"
				>
					<DollarSign class="h-5 w-5 text-[var(--color-aurora-amber)]" />
				</div>
				<div>
					<h3 class="text-lg font-semibold text-[var(--text-primary)]">Confirm Benchmark Run</h3>
					<p class="text-xs text-[var(--text-muted)]">
						{llmConfigs.length} model{llmConfigs.length > 1 ? 's' : ''} &middot; review estimated cost
					</p>
				</div>
			</div>
			<button
				onclick={onCancel}
				class="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
			>
				<X class="h-5 w-5" />
			</button>
		</div>

		<!-- Shared Summary -->
		<div class="mb-5 grid grid-cols-2 gap-3">
			<div class="rounded-lg bg-[var(--bg-input)] p-3 text-center">
				<p class="text-xs text-[var(--text-muted)]">Charts</p>
				<p class="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
					{firstEstimate.total_charts}
				</p>
			</div>
			<div class="rounded-lg bg-[var(--bg-input)] p-3 text-center">
				<p class="text-xs text-[var(--text-muted)]">Tasks</p>
				<p class="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
					{firstEstimate.total_tasks}
				</p>
			</div>
		</div>

		{#if Object.keys(firstEstimate.task_type_counts).length > 0}
			<div class="mb-4 flex flex-wrap gap-2">
				{#each Object.entries(firstEstimate.task_type_counts) as [type, count]}
					<span
						class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs
						{type === 'annotation'
							? 'bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
							: 'bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)]'}"
					>
						{type}: {count}
					</span>
				{/each}
				{#each Object.entries(firstEstimate.input_type_counts) as [type, count]}
					<span
						class="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-input)] px-2.5 py-1 text-xs text-[var(--text-muted)]"
					>
						{type}: {count} charts
					</span>
				{/each}
			</div>
		{/if}

		<!-- Per-Model Cost Sections -->
		{#each perModelCosts as pmc, i}
			{@const breakdown = getCostBreakdown(pmc)}
			<div class="mb-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-4">
				<div class="mb-3 flex items-center justify-between">
					<h4 class="text-sm font-medium text-[var(--color-aurora-cyan)]">
						{pmc.config.model_name}
					</h4>
					<span class="text-xs text-[var(--text-muted)]">{pmc.config.provider}</span>
				</div>

				<div class="space-y-1.5 text-xs">
					<div class="flex justify-between">
						<span class="flex items-center gap-1 text-[var(--text-muted)]"
							><FileText class="h-3 w-3" />Prompt tokens</span
						>
						<span class="font-mono text-[var(--text-primary)]"
							>~{formatTokens(pmc.estimate.estimated_prompt_tokens)}</span
						>
					</div>
					<div class="flex justify-between">
						<span class="flex items-center gap-1 text-[var(--text-muted)]"
							><Cpu class="h-3 w-3" />Output tokens (max)</span
						>
						<span class="font-mono text-[var(--text-primary)]"
							>~{formatTokens(pmc.estimate.estimated_completion_tokens)}</span
						>
					</div>
					{#if pmc.estimate.tasks_with_raster_input > 0}
						<div class="flex justify-between">
							<span class="flex items-center gap-1 text-[var(--text-muted)]"
								><Image class="h-3 w-3" />Raster inputs</span
							>
							<span class="font-mono text-[var(--text-primary)]"
								>{pmc.estimate.tasks_with_raster_input}</span
							>
						</div>
					{/if}
					{#if pmc.estimate.tasks_with_raster_output > 0}
						<div class="flex justify-between">
							<span class="flex items-center gap-1 text-[var(--color-aurora-purple)]"
								><Image class="h-3 w-3" />Rasters to generate</span
							>
							<span class="font-mono text-[var(--color-aurora-purple)]"
								>{pmc.estimate.tasks_with_raster_output}</span
							>
						</div>
					{/if}
				</div>

				<!-- Editable pricing -->
				<div class="mt-3 grid grid-cols-2 gap-2">
					<div>
						<label for="cost-input-{i}" class="mb-0.5 block text-[10px] text-[var(--text-muted)]"
							>$/1M input</label
						>
						<input
							id="cost-input-{i}"
							type="number"
							step="0.01"
							min="0"
							bind:value={pmc.customInputPer1M}
							class="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-input)] px-2 py-1 text-xs text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)]/50 focus:outline-none"
						/>
					</div>
					<div>
						<label for="cost-output-{i}" class="mb-0.5 block text-[10px] text-[var(--text-muted)]"
							>$/1M output</label
						>
						<input
							id="cost-output-{i}"
							type="number"
							step="0.01"
							min="0"
							bind:value={pmc.customOutputPer1M}
							class="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-input)] px-2 py-1 text-xs text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)]/50 focus:outline-none"
						/>
					</div>
				</div>

				<div
					class="mt-2 flex justify-between border-t border-[var(--border-strong)] pt-2 text-sm font-semibold"
				>
					<span class="text-[var(--text-muted)]">Subtotal</span>
					<span class="font-mono text-[var(--color-aurora-amber)]"
						>{formatCost(breakdown.totalCost)}</span
					>
				</div>
			</div>
		{/each}

		<!-- Grand Total -->
		<div
			class="mb-4 flex items-center justify-between rounded-lg bg-[var(--color-aurora-amber)]/10 px-4 py-3 text-sm font-semibold"
		>
			<span class="flex items-center gap-1.5 text-[var(--color-aurora-amber)]">
				<Zap class="h-4 w-4" />
				Estimated Total ({llmConfigs.length} model{llmConfigs.length > 1 ? 's' : ''})
			</span>
			<span class="font-mono text-lg text-[var(--color-aurora-amber)]">{formatCost(totalCost)}</span
			>
		</div>

		<p class="mb-4 text-[10px] leading-relaxed text-[var(--text-muted)]">
			This is a rough estimate. Actual costs depend on tokenizer, model response length, and image
			sizes.
		</p>

		<div class="flex items-center justify-end gap-3">
			<button
				onclick={onCancel}
				class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
			>
				Cancel
			</button>
			<button
				onclick={onConfirm}
				class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-5 py-2 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-105"
			>
				<Play class="h-4 w-4" />
				Run Benchmark
			</button>
		</div>
	</div>
</div>
