<script lang="ts">
	import { Download } from '@lucide/svelte';
	import type { RubricScoreFacetModel } from '#lib/rubricScoreFacetData.js';
	import { downloadChartSvg } from '#lib/d3/exportChartSvg.js';
	import { buildFacetChartSpec } from '#lib/rubricScoreFacetChart.js';
	import RubricScoreFacetHeatmapSvg from '#lib/components/RubricScoreFacetHeatmapSvg.svelte';

	let {
		model,
		rubricColors,
		heatmapColorBy = 'rubric',
		isDark,
		dimensionTitle,
		exportFilename = 'rubric-score-facet-heatmap',
		showExport = true
	}: {
		model: RubricScoreFacetModel | null;
		rubricColors: string[];
		heatmapColorBy?: 'rubric' | 'feature';
		isDark: boolean;
		dimensionTitle: string;
		exportFilename?: string;
		showExport?: boolean;
	} = $props();

	let facetSvgEl: SVGSVGElement | undefined = $state();

	let transposeHeatmap = $state(false);
	let heatmapInnerTranspose = $state(false);
	let humanVlmCellHue = $state(false);
	let splitEvaluatorRows = $state(false);

	function exportFacetSvg() {
		if (!facetSvgEl) return;
		downloadChartSvg(facetSvgEl, exportFilename);
	}

	const baseOpts = $derived({
		heatmapColorBy,
		transpose: transposeHeatmap,
		humanVlmCellColors: humanVlmCellHue,
		heatmapInnerTranspose,
		stackHumanVlmBands: splitEvaluatorRows
	});

	const spec = $derived(
		model && model.rows.length > 0
			? buildFacetChartSpec(model, rubricColors, isDark, dimensionTitle, baseOpts)
			: null
	);

	/** none | percent-only (smaller, not bold) | percentage + n (original) */
	type CellLabelMode = 'none' | 'percent' | 'n';
	let cellLabelMode = $state<CellLabelMode>('n');
</script>

{#if spec && model && model.rows.length > 0}
	<div
		class="facet-svg-root mx-auto flex w-full max-w-[min(100%,160rem)] flex-row items-start gap-4"
	>
		<div class="min-w-0 flex-1 overflow-x-auto">
			<p
				class="mb-3 text-center text-sm font-medium text-[var(--text-muted)]"
				style="font-family: system-ui, sans-serif;"
			>
				Score distribution (Human vs VLM-Judge). Facet transpose swaps rubrics vs features; heatmap
				transpose flips each facet cell to score rows and Human/VLM columns. Group Human/VLM stacks
				two matrices in one facet: shared rubric header, rubric-sized vertical gap, then VLM cells;
				Human and VLM-Judge labels sit beside each row (rotated), with no extra gaps between rows
				inside each band.
			</p>
			<div class="relative mx-auto w-fit max-w-full">
				{#if showExport}
					<button
						type="button"
						class="absolute top-1 right-1 z-10 flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 text-[var(--text-muted)] shadow-sm backdrop-blur-sm transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
						onclick={exportFacetSvg}
						title="Download as SVG"
						aria-label="Export heatmap as SVG"
					>
						<Download class="h-4 w-4" />
					</button>
				{/if}
				<RubricScoreFacetHeatmapSvg
					bind:svgEl={facetSvgEl}
					{spec}
					{rubricColors}
					{heatmapColorBy}
					{humanVlmCellHue}
					{cellLabelMode}
				/>
			</div>
		</div>
		<div
			class="sticky top-2 flex w-[10.5rem] shrink-0 flex-col items-stretch gap-4 border-l border-[var(--border-subtle)] pt-6 pl-4 sm:pt-10"
		>
			<div class="flex flex-col items-center gap-1.5">
				<span
					class="text-center text-[11px] leading-tight font-medium text-[var(--text-muted)]"
					style="font-family: system-ui, sans-serif;"
				>
					Group Human / VLM
				</span>
				<label class="relative mx-auto inline-flex cursor-pointer items-center">
					<input
						type="checkbox"
						bind:checked={splitEvaluatorRows}
						class="peer sr-only"
						aria-label="Stack Human matrix above VLM in one facet with shared rubric header"
					/>
					<div
						class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] peer-checked:bg-[var(--color-aurora-purple)]/50 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:bg-[var(--color-aurora-purple)]"
					></div>
				</label>
			</div>
			<div class="flex flex-col items-center gap-1.5">
				<span
					class="text-center text-[11px] leading-tight font-medium text-[var(--text-muted)]"
					style="font-family: system-ui, sans-serif;"
				>
					Facet transpose
				</span>
				<label class="relative mx-auto inline-flex cursor-pointer items-center">
					<input
						type="checkbox"
						bind:checked={transposeHeatmap}
						class="peer sr-only"
						aria-label="Transpose facet: rows become rubrics, columns become features"
					/>
					<div
						class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] peer-checked:bg-[var(--color-aurora-purple)]/50 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:bg-[var(--color-aurora-purple)]"
					></div>
				</label>
			</div>
			<div class="flex flex-col items-center gap-1.5">
				<span
					class="text-center text-[11px] leading-tight font-medium text-[var(--text-muted)]"
					style="font-family: system-ui, sans-serif;"
				>
					Heatmap transpose
				</span>
				<label class="relative mx-auto inline-flex cursor-pointer items-center">
					<input
						type="checkbox"
						bind:checked={heatmapInnerTranspose}
						class="peer sr-only"
						aria-label="Transpose each facet cell: score rows, Human and VLM columns"
					/>
					<div
						class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] peer-checked:bg-[var(--color-aurora-purple)]/50 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:bg-[var(--color-aurora-purple)]"
					></div>
				</label>
			</div>
			<div class="flex flex-col items-center gap-1.5">
				<span
					class="text-center text-[11px] leading-tight font-medium text-[var(--text-muted)]"
					style="font-family: system-ui, sans-serif;"
				>
					Human / VLM hue
				</span>
				<label class="relative mx-auto inline-flex cursor-pointer items-center">
					<input
						type="checkbox"
						bind:checked={humanVlmCellHue}
						class="peer sr-only"
						aria-label="Color all Human cells emerald and all VLM cells indigo"
					/>
					<div
						class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] peer-checked:bg-[var(--color-aurora-purple)]/50 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:bg-[var(--color-aurora-purple)]"
					></div>
				</label>
			</div>
			<div class="flex flex-col items-stretch gap-1.5" role="group" aria-label="Cell label mode">
				<span
					class="text-center text-[11px] leading-tight font-medium text-[var(--text-muted)]"
					style="font-family: system-ui, sans-serif;"
				>
					Cell labels
				</span>
				<div class="flex flex-col gap-1">
					<button
						type="button"
						onclick={() => (cellLabelMode = 'none')}
						class="rounded-lg border px-2 py-1 text-[10px] font-medium transition-all
							{cellLabelMode === 'none'
							? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
							: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
					>
						No label
					</button>
					<button
						type="button"
						onclick={() => (cellLabelMode = 'percent')}
						class="rounded-lg border px-2 py-1 text-[10px] font-medium transition-all
							{cellLabelMode === 'percent'
							? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
							: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
					>
						Show %
					</button>
					<button
						type="button"
						onclick={() => (cellLabelMode = 'n')}
						class="rounded-lg border px-2 py-1 text-[10px] font-medium transition-all
							{cellLabelMode === 'n'
							? 'border-[var(--color-aurora-purple)]/50 bg-[var(--color-aurora-purple)]/10 text-[var(--color-aurora-purple)]'
							: 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'}"
					>
						Show N
					</button>
				</div>
			</div>
		</div>
	</div>
{:else}
	<div
		class="mx-auto max-w-lg rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-input)] px-4 py-6 text-center text-sm text-[var(--text-muted)]"
	>
		No rubric score data for the current selection.
	</div>
{/if}
