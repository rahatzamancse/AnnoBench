<script lang="ts">
	import type { AgreementResult } from '#lib/agreement.js';
	import {
		agreementCoefficientClass,
		agreementMadClass,
		buildAgreementHeatmapSpec
	} from '#lib/agreementCharts.js';
	import D3Chart from '#lib/components/D3Chart.svelte';
	import type { ChartTheme } from '#lib/d3/chartTypes.js';

	let {
		title,
		agreement,
		chartTheme,
		raterPlural = 'evaluators',
		heatmapExportFilename = 'pairwise-mad-heatmap'
	}: {
		title: string;
		agreement: AgreementResult;
		chartTheme: ChartTheme;
		raterPlural?: string;
		heatmapExportFilename?: string;
	} = $props();

	let selectedHeatmapDim = $state<string | null>(null);

	const activeHeatmapDim = $derived(
		selectedHeatmapDim && agreement.dimensions.includes(selectedHeatmapDim)
			? selectedHeatmapDim
			: (agreement.dimensions[0] ?? null)
	);

	const heatmapSpec = $derived(
		buildAgreementHeatmapSpec(agreement, activeHeatmapDim, chartTheme, true)
	);

	const showHeatmap = $derived(agreement.numRaters > 2 && heatmapSpec !== null);
</script>

<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
	<div class="mb-4">
		<h2 class="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
		<p class="text-xs text-[var(--text-muted)]">
			{agreement.numRaters}
			{raterPlural} &middot; {agreement.commonItems} common items &middot;
			{agreement.perDimension[agreement.dimensions[0]]?.coefficientName ?? ''}
		</p>
	</div>

	<div class="flex flex-col gap-4 {showHeatmap ? 'lg:flex-row lg:items-start lg:gap-6' : ''}">
		<div class="min-w-0 flex-1 space-y-3">
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead>
						<tr
							class="border-b border-[var(--border-subtle)] text-left text-xs text-[var(--text-muted)]"
						>
							<th class="pr-4 pb-2 font-medium">Dimension</th>
							<th class="pr-4 pb-2 font-medium">
								{agreement.numRaters === 2 ? "Cohen's \u03BA" : "Krippendorff's \u03B1"}
							</th>
							<th class="pb-2 font-medium">MAD</th>
						</tr>
					</thead>
					<tbody>
						{#each agreement.dimensions as dim}
							{@const d = agreement.perDimension[dim]}
							<tr class="border-b border-[var(--border-subtle)]/30">
								<td class="py-2 pr-4 font-medium text-[var(--text-primary)]">{dim}</td>
								<td class="py-2 pr-4 font-mono {agreementCoefficientClass(d.coefficient)}">
									{isNaN(d.coefficient) ? 'N/A' : d.coefficient.toFixed(3)}
								</td>
								<td class="py-2 font-mono {agreementMadClass(d.mad)}">
									{isNaN(d.mad) ? 'N/A' : d.mad.toFixed(3)}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<div class="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-[var(--text-muted)]">
				<span>
					<span class="inline-block h-1.5 w-1.5 rounded-full bg-green-400"></span>
					{agreement.numRaters === 2 ? '\u03BA' : '\u03B1'} &ge; 0.8 good
				</span>
				<span>
					<span class="inline-block h-1.5 w-1.5 rounded-full bg-yellow-400"></span>
					0.667&ndash;0.8 tentative
				</span>
				<span>
					<span class="inline-block h-1.5 w-1.5 rounded-full bg-red-400"></span>
					&lt; 0.667 poor
				</span>
			</div>
		</div>

		{#if showHeatmap && heatmapSpec}
			<div
				class="w-full shrink-0 border-t border-[var(--border-subtle)] pt-4 lg:w-72 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6 xl:w-80"
			>
				<h3 class="mb-2 text-sm font-medium text-[var(--text-primary)]">Pairwise MAD Heatmap</h3>
				<div class="mb-2 flex flex-wrap gap-1.5">
					{#each agreement.dimensions as dim}
						<button
							type="button"
							class="rounded-lg border px-2.5 py-1 text-xs font-medium transition-all
								{activeHeatmapDim === dim
								? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
								: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
							onclick={() => (selectedHeatmapDim = dim)}
						>
							{dim}
						</button>
					{/each}
				</div>
				<div class="mx-auto aspect-square w-full max-w-sm lg:max-w-none">
					<D3Chart spec={heatmapSpec} height="100%" exportFilename={heatmapExportFilename} />
				</div>
			</div>
		{/if}
	</div>
</div>
