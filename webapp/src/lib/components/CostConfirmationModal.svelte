<script lang="ts">
	import { DollarSign, X, Play, Image, FileText, Cpu, Zap } from 'lucide-svelte';
	import type { CostEstimate } from '$lib/stores.svelte';
	import type { LLMConfig } from '$lib/stores.svelte';
	import {
		getModelPricing,
		getImageGenPricing,
		calculateCost,
		type CostBreakdown
	} from '$lib/pricing';

	interface Props {
		estimate: CostEstimate;
		llmConfig: LLMConfig;
		onConfirm: () => void;
		onCancel: () => void;
	}

	let { estimate, llmConfig, onConfirm, onCancel }: Props = $props();

	// Editable pricing (initialized from provider defaults when available)
	let customInputPer1M = $state(0);
	let customOutputPer1M = $state(0);
	let customImageGenPrice = $state(0);

	const modelPricing = $derived(getModelPricing(llmConfig.model_name));

	// Seed editable fields from known pricing when modal opens / config changes
	$effect(() => {
		const mp = getModelPricing(llmConfig.model_name);
		if (mp) {
			customInputPer1M = mp.input_per_1m;
			customOutputPer1M = mp.output_per_1m;
		}
		const imgPrice = getImageGenPricing(
			llmConfig.image_generation_model,
			llmConfig.image_generation_quality ?? 'high',
			estimate.image_output_size_counts ?? '1024x1024'
		);
		if (imgPrice != null) {
			customImageGenPrice = imgPrice;
		}
	});

	// Image input token count stays from model lookup (not a price)
	const imageInputTokensPerImage = $derived(modelPricing?.image_input_tokens ?? 0);

	const costBreakdown: CostBreakdown = $derived.by(() => {
		return calculateCost(
			estimate.estimated_prompt_tokens,
			estimate.estimated_completion_tokens,
			estimate.tasks_with_image_input,
			estimate.tasks_with_image_output,
			customInputPer1M,
			customOutputPer1M,
			imageInputTokensPerImage,
			customImageGenPrice
		);
	});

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
	<div class="glass mx-4 w-full max-w-xl rounded-2xl border border-[var(--border-strong)] p-6 shadow-2xl">
		<!-- Header -->
		<div class="mb-6 flex items-center justify-between">
			<div class="flex items-center gap-3">
				<div
					class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-amber)]/20"
				>
					<DollarSign class="h-5 w-5 text-[var(--color-aurora-amber)]" />
				</div>
				<div>
					<h3 class="text-lg font-semibold text-[var(--text-primary)]">Confirm Benchmark Run</h3>
					<p class="text-xs text-[var(--text-primary)]/40">Review estimated cost before running</p>
				</div>
			</div>
			<button
				onclick={onCancel}
				class="rounded-lg p-1.5 text-[var(--text-primary)]/40 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
			>
				<X class="h-5 w-5" />
			</button>
		</div>

		<!-- Summary -->
		<div class="mb-5 grid grid-cols-3 gap-3">
			<div class="rounded-lg bg-[var(--bg-input)] p-3 text-center">
				<p class="text-xs text-[var(--text-primary)]/40">Charts</p>
				<p class="mt-0.5 text-lg font-bold text-[var(--text-primary)]">{estimate.total_charts}</p>
			</div>
			<div class="rounded-lg bg-[var(--bg-input)] p-3 text-center">
				<p class="text-xs text-[var(--text-primary)]/40">Tasks</p>
				<p class="mt-0.5 text-lg font-bold text-[var(--text-primary)]">{estimate.total_tasks}</p>
			</div>
			<div class="rounded-lg bg-[var(--bg-input)] p-3 text-center">
				<p class="text-xs text-[var(--text-primary)]/40">Model</p>
				<p class="mt-0.5 truncate text-sm font-bold text-[var(--color-aurora-cyan)]">
					{llmConfig.model_name}
				</p>
			</div>
		</div>

		<!-- Task breakdown by type -->
		{#if Object.keys(estimate.task_type_counts).length > 0}
			<div class="mb-4 flex flex-wrap gap-2">
				{#each Object.entries(estimate.task_type_counts) as [type, count]}
					<span
						class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs
						{type === 'annotation'
							? 'bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
							: 'bg-[var(--color-aurora-cyan)]/10 text-[var(--color-aurora-cyan)]'}"
					>
						{type}: {count}
					</span>
				{/each}
				{#each Object.entries(estimate.input_type_counts) as [type, count]}
					<span
						class="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-input)] px-2.5 py-1 text-xs text-[var(--text-primary)]/50"
					>
						{type}: {count} charts
					</span>
				{/each}
			</div>
		{/if}

		<!-- Detailed Breakdown -->
		<div class="mb-5 space-y-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-4">
			<h4 class="mb-3 text-sm font-medium text-[var(--text-primary)]/60">Token & Image Breakdown</h4>

			<div class="flex items-center justify-between text-sm">
				<span class="flex items-center gap-2 text-[var(--text-primary)]/50">
					<FileText class="h-3.5 w-3.5" />
					Estimated prompt tokens
				</span>
				<span class="font-mono text-[var(--text-primary)]">
					~{formatTokens(estimate.estimated_prompt_tokens)}
				</span>
			</div>

			{#if estimate.tasks_with_image_input > 0}
				<div class="flex items-center justify-between text-sm">
					<span class="flex items-center gap-2 text-[var(--text-primary)]/50">
						<Image class="h-3.5 w-3.5" />
						Image inputs (vision)
					</span>
					<span class="font-mono text-[var(--text-primary)]">
						{estimate.tasks_with_image_input} images
						{#if modelPricing}
							<span class="text-[var(--text-primary)]/30">
								(~{formatTokens(modelPricing.image_input_tokens)} tok each)
							</span>
						{/if}
					</span>
				</div>
			{/if}

			<div class="flex items-center justify-between text-sm">
				<span class="flex items-center gap-2 text-[var(--text-primary)]/50">
					<Cpu class="h-3.5 w-3.5" />
					Estimated output tokens (max)
				</span>
				<span class="font-mono text-[var(--text-primary)]">
					~{formatTokens(estimate.estimated_completion_tokens)}
				</span>
			</div>

			{#if estimate.tasks_with_image_output > 0}
				<div class="flex items-center justify-between text-sm">
					<span class="flex items-center gap-2 text-[var(--text-primary)]/50">
						<Image class="h-3.5 w-3.5 text-[var(--color-aurora-purple)]" />
						Images to generate
					</span>
					<span class="font-mono text-[var(--color-aurora-purple)]">
						{estimate.tasks_with_image_output} images
					</span>
				</div>
			{/if}
		</div>

		<!-- Pricing Section (always editable; defaults from provider when available) -->
		<div class="mb-5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] p-4">
			<h4 class="mb-1 text-sm font-medium text-[var(--text-primary)]/60">Pricing</h4>
			{#if modelPricing}
				<p class="mb-3 text-[10px] text-[var(--text-primary)]/30">
					Defaults from provider pricing. You can edit any value below.
				</p>
			{:else}
				<p class="mb-3 text-[10px] text-[var(--text-primary)]/30">
					Enter your provider’s price per 1M tokens and per image (if applicable).
				</p>
			{/if}

			<div class="mb-4 grid grid-cols-2 gap-3">
				<div>
					<label for="cost-input-rate" class="mb-1 block text-xs text-[var(--text-primary)]/50">
						$/1M input tokens
					</label>
					<input
						id="cost-input-rate"
						type="number"
						step="0.01"
						min="0"
						bind:value={customInputPer1M}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-white/20 focus:border-[var(--color-aurora-cyan)]/50 focus:outline-none"
						placeholder="0.00"
					/>
				</div>
				<div>
					<label for="cost-output-rate" class="mb-1 block text-xs text-[var(--text-primary)]/50">
						$/1M output tokens
					</label>
					<input
						id="cost-output-rate"
						type="number"
						step="0.01"
						min="0"
						bind:value={customOutputPer1M}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-white/20 focus:border-[var(--color-aurora-cyan)]/50 focus:outline-none"
						placeholder="0.00"
					/>
				</div>
				{#if estimate.tasks_with_image_output > 0}
					<div class="col-span-2">
						<label for="cost-image-rate" class="mb-1 block text-xs text-[var(--text-primary)]/50">
							$ per generated image
						</label>
						<input
							id="cost-image-rate"
							type="number"
							step="0.001"
							min="0"
							bind:value={customImageGenPrice}
							class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-white/20 focus:border-[var(--color-aurora-cyan)]/50 focus:outline-none"
							placeholder="0.00"
						/>
					</div>
				{/if}
			</div>

			<!-- Cost breakdown rows -->
			<div class="space-y-2 border-t border-[var(--border-strong)] pt-3">
				<div class="flex items-center justify-between text-sm">
					<span class="text-[var(--text-primary)]/50">Text input cost</span>
					<span class="font-mono text-[var(--text-primary)]">{formatCost(costBreakdown.textInputCost)}</span>
				</div>
				<div class="flex items-center justify-between text-sm">
					<span class="text-[var(--text-primary)]/50">Text output cost</span>
					<span class="font-mono text-[var(--text-primary)]">{formatCost(costBreakdown.textOutputCost)}</span>
				</div>
				{#if estimate.tasks_with_image_output > 0}
					<div class="flex items-center justify-between text-sm">
						<span class="text-[var(--text-primary)]/50">Image generation cost</span>
						<span class="font-mono text-[var(--text-primary)]">{formatCost(costBreakdown.imageGenCost)}</span>
					</div>
				{/if}
				<div
					class="flex items-center justify-between border-t border-[var(--border-strong)] pt-2 text-sm font-semibold"
				>
					<span class="flex items-center gap-1.5 text-[var(--color-aurora-amber)]">
						<Zap class="h-4 w-4" />
						Estimated Total
					</span>
					<span class="font-mono text-lg text-[var(--color-aurora-amber)]">
						{formatCost(costBreakdown.totalCost)}
					</span>
				</div>
			</div>
		</div>

		<!-- Disclaimer -->
		<p class="mb-4 text-[10px] leading-relaxed text-[var(--text-primary)]/25">
			This is a rough estimate. Actual prompt tokens depend on the tokenizer; output tokens depend
			on model response length (capped at max_tokens = {llmConfig.max_tokens}). Image generation
			costs are estimated from selected image model quality and predicted output sizes.
		</p>

		<!-- Footer -->
		<div class="flex items-center justify-end gap-3">
			<button
				onclick={onCancel}
				class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-primary)]/60 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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
