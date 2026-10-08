<script lang="ts">
	import { Download } from '@lucide/svelte';
	import type { RubricScoreFacetModel } from '#lib/rubricScoreFacetData.js';
	import { downloadChartSvg } from '#lib/d3/exportChartSvg.js';
	import { buildFacetStackedBarSpec } from '#lib/rubricScoreFacetChart.js';
	import RubricScoreFacetStackedBarSvg from '#lib/components/RubricScoreFacetStackedBarSvg.svelte';

	let {
		model,
		rubricColors,
		isDark,
		dimensionTitle,
		exportFilename = 'rubric-score-facet-stacked-bars',
		showExport = true,
		humanBandTitle = 'Human',
		vlmBandTitle = 'VLM-Judge',
		heatmapColorBy = 'rubric'
	}: {
		model: RubricScoreFacetModel | null;
		rubricColors: string[];
		isDark: boolean;
		dimensionTitle: string;
		exportFilename?: string;
		showExport?: boolean;
		humanBandTitle?: string;
		/** Shown as rotated left label on the VLM band (e.g. VLM-Judge · scope, mode). */
		vlmBandTitle?: string;
		/** Match facet heatmap: hue from rubric column vs from feature (bar) index. */
		heatmapColorBy?: 'rubric' | 'feature';
	} = $props();

	let facetSvg: SVGSVGElement | undefined = $state();

	function exportFacetSvg() {
		if (!facetSvg) return;
		downloadChartSvg(facetSvg, exportFilename);
	}

	const spec = $derived(
		model && model.rows.length > 0
			? buildFacetStackedBarSpec(model, rubricColors, isDark, dimensionTitle, {
					stackedHumanBandTitle: humanBandTitle,
					stackedVlmBandTitle: vlmBandTitle,
					heatmapColorBy
				})
			: null
	);
</script>

{#if spec && model && model.rows.length > 0}
	<div
		class="facet-stacked-svg-root mx-auto flex w-full max-w-[min(100%,160rem)] flex-row items-start gap-4"
	>
		<div class="min-w-0 flex-1 overflow-x-auto">
			<p
				class="mb-3 text-center text-sm font-medium text-[var(--text-muted)]"
				style="font-family: system-ui, sans-serif;"
			>
				Human band above, VLM-Judge below. Hue matches the facet heatmap ({heatmapColorBy ===
				'feature'
					? `by ${dimensionTitle}`
					: 'by rubric'}); within each bar, score bins use the same hue with a lightness ramp.
				Angled
				{dimensionTitle} labels under the bottom axis only.
			</p>
			{#if spec.legendScores.length > 0}
				<div
					class="mb-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] font-medium text-[var(--text-muted)]"
					style="font-family: system-ui, sans-serif;"
					role="list"
					aria-label="Score shade legend (example ramp on first palette color)"
				>
					{#each spec.legendScores as sc, sci (sc)}
						<span class="inline-flex items-center gap-1.5" role="listitem">
							<span
								class="inline-block h-3 w-3 shrink-0 rounded-sm border border-[var(--border-subtle)]"
								style:background={spec.legendScoreFills[sci]}
							></span>
							Score {sc}
						</span>
					{/each}
				</div>
			{/if}
			<div class="relative mx-auto w-fit max-w-full">
				{#if showExport}
					<button
						type="button"
						class="absolute top-1 right-1 z-10 flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 text-[var(--text-muted)] shadow-sm backdrop-blur-sm transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
						onclick={exportFacetSvg}
						title="Download as SVG"
						aria-label="Export stacked bar chart as SVG"
					>
						<Download class="h-4 w-4" />
					</button>
				{/if}
				<RubricScoreFacetStackedBarSvg bind:svgEl={facetSvg} {spec} />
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
