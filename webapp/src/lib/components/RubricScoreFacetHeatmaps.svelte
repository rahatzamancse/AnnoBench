<script lang="ts">
	import { Download } from 'lucide-svelte';
	import type { RubricScoreFacetModel } from '$lib/rubricScoreFacetData';
	import { downloadChartSvg } from '$lib/d3/exportChartSvg';
	import {
		buildFacetChartSpec,
		HEATMAP_HUMAN_BASE_HEX,
		HEATMAP_VLM_BASE_HEX
	} from '$lib/rubricScoreFacetChart';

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

	function exportFacetSvg() {
		if (!facetSvgEl) return;
		downloadChartSvg(facetSvgEl, exportFilename);
	}

	let transposeHeatmap = $state(false);
	let heatmapInnerTranspose = $state(false);
	let humanVlmCellHue = $state(false);

	const spec = $derived(
		model && model.rows.length > 0
			? buildFacetChartSpec(model, rubricColors, isDark, dimensionTitle, {
					heatmapColorBy,
					transpose: transposeHeatmap,
					humanVlmCellColors: humanVlmCellHue,
					heatmapInnerTranspose
				})
			: null
	);

	const yMid = $derived(spec ? (spec.plotY0 + spec.plotY1) / 2 : 0);

	/** none | percent-only (smaller, not bold) | percentage + n (original) */
	type CellLabelMode = 'none' | 'percent' | 'n';
	let cellLabelMode = $state<CellLabelMode>('n');

	const cellPctOnlyFontSize = $derived(
		spec ? Math.max(8, Math.round(spec.fontSizeCellMain * 0.88)) : 10
	);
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
				Score distribution (Human vs VLM-Judge). Facet transpose swaps rubrics vs features; heatmap transpose flips each facet cell to score rows and Human/VLM columns (works with either facet layout).
			</p>
			<div class="relative mx-auto w-fit max-w-full">
				{#if showExport}
					<button
						type="button"
						class="absolute right-1 top-1 z-10 flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 text-[var(--text-muted)] shadow-sm backdrop-blur-sm transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
						onclick={exportFacetSvg}
						title="Download as SVG"
						aria-label="Export heatmap as SVG"
					>
						<Download class="h-4 w-4" />
					</button>
				{/if}
				<svg
					bind:this={facetSvgEl}
					class="block h-auto max-w-full"
					width={spec.width}
					height={spec.height}
					viewBox="0 0 {spec.width} {spec.height}"
					role="img"
					aria-label="Faceted rubric score heatmap"
					style="font-family: system-ui, 'Segoe UI', Roboto, sans-serif;"
				>
			<text
				x={spec.xYAxisTitle}
				y={yMid}
				fill={spec.labelMuted}
				font-size={spec.fontSizeYAxisTitle}
				font-weight="600"
				text-anchor="middle"
				transform="rotate(-90, {spec.xYAxisTitle}, {yMid})"
			>
				{spec.yAxisLabel}
			</text>

			{#each spec.dimBlocks as d, dimRowIdx (d.dimensionValue)}
				{@const leftUsesPalette =
					spec.transposed ? heatmapColorBy === 'rubric' : heatmapColorBy === 'feature'}
				<text
					x={spec.dimLabelX}
					y={d.yCenter}
					fill={!humanVlmCellHue && leftUsesPalette
						? rubricColors[dimRowIdx % rubricColors.length]
						: spec.labelMain}
					font-size={spec.fontSizeDimValue}
					font-weight="600"
					text-anchor="end"
					dominant-baseline="middle"
				>
					{d.displayDim}
				</text>
				{#if spec.heatmapInnerTranspose && d.scoreRowTicks}
					{#each d.scoreRowTicks as t, ti (`${d.dimensionValue}-${ti}`)}
						<text
							x={spec.subAxisLabelX}
							y={t.y}
							fill={spec.labelMuted}
							font-size={spec.fontSizeHumanVlm}
							text-anchor="middle"
							dominant-baseline="middle"
						>
							{t.label}
						</text>
					{/each}
				{:else}
					<text
						x={spec.subAxisLabelX}
						y={d.yHuman}
						fill={humanVlmCellHue ? HEATMAP_HUMAN_BASE_HEX : spec.labelMuted}
						font-size={spec.fontSizeHumanVlm}
						text-anchor="middle"
						dominant-baseline="middle"
					>
						Human
					</text>
					<text
						x={spec.subAxisLabelX}
						y={d.yVlm}
						fill={humanVlmCellHue ? HEATMAP_VLM_BASE_HEX : spec.labelMuted}
						font-size={spec.fontSizeHumanVlm}
						text-anchor="middle"
						dominant-baseline="middle"
					>
						VLM
					</text>
				{/if}
			{/each}

			{#each spec.rubricGroups as g (g.rubric)}
				{@const cx = g.x0 + g.width / 2}
				{@const topUsesPalette =
					spec.transposed ? heatmapColorBy === 'feature' : heatmapColorBy === 'rubric'}
				<text
					x={cx}
					y={spec.yRubricTitle}
					fill={!humanVlmCellHue && topUsesPalette
						? rubricColors[g.rubricIndex % rubricColors.length]
						: spec.labelMain}
					font-size={spec.fontSizeRubric}
					font-weight="700"
					text-anchor="middle"
				>
					{g.rubric}
				</text>
				{#each g.scores as s, si (`${g.rubric}-${si}`)}
					<text
						x={s.cx}
						y={spec.yScoreTick}
						fill={spec.heatmapInnerTranspose && humanVlmCellHue
							? s.label === 'Human'
								? HEATMAP_HUMAN_BASE_HEX
								: s.label === 'VLM'
									? HEATMAP_VLM_BASE_HEX
									: spec.labelMuted
							: spec.labelMuted}
						font-size={spec.fontSizeScoreTick}
						text-anchor="middle"
					>
						{s.label}
					</text>
				{/each}
				<line
					x1={g.x0}
					y1={spec.plotY0 - 2}
					x2={g.x0 + g.width}
					y2={spec.plotY0 - 2}
					stroke={spec.axisMinor}
					stroke-width="0.75"
					opacity="0.55"
				/>
			{/each}

			<text
				x={(spec.plotX0 + spec.plotX1) / 2}
				y={spec.yFooterCaption}
				fill={spec.labelMuted}
				font-size={spec.fontSizeFooter}
				font-weight="600"
				text-anchor="middle"
			>
				{spec.footerCaption}
			</text>

			<rect
				x={spec.plotX0}
				y={spec.plotY0}
				width={spec.plotX1 - spec.plotX0}
				height={spec.plotY1 - spec.plotY0}
				fill={spec.plotBackground}
				stroke="none"
			/>

			{#each spec.cells as c, i (i)}
				<rect
					x={c.x}
					y={c.y}
					width={c.w}
					height={c.h}
					fill={c.fill}
					stroke={c.stroke}
					stroke-width={spec.strokeCell}
				/>
				{#if cellLabelMode === 'percent'}
					<text
						x={c.x + c.w / 2}
						y={c.y + c.h / 2}
						fill={spec.labelMain}
						font-size={cellPctOnlyFontSize}
						font-weight="400"
						text-anchor="middle"
						dominant-baseline="middle"
					>
						{c.textMain}
					</text>
				{:else if cellLabelMode === 'n'}
					<text
						x={c.x + c.w / 2}
						y={c.y + c.h * 0.38}
						fill={spec.labelMain}
						font-size={spec.fontSizeCellMain}
						font-weight="700"
						text-anchor="middle"
						dominant-baseline="middle"
					>
						{c.textMain}
					</text>
					<text
						x={c.x + c.w / 2}
						y={c.y + c.h * 0.72}
						fill={spec.labelMuted}
						font-size={spec.fontSizeCellSub}
						text-anchor="middle"
						dominant-baseline="middle"
					>
						{c.textSub}
					</text>
				{/if}
			{/each}

			<line
				x1={spec.plotX0}
				y1={spec.plotY0}
				x2={spec.plotX0}
				y2={spec.plotY1}
				stroke={spec.axisMajor}
				stroke-width={spec.strokeAxis}
			/>
			<line
				x1={spec.plotX0}
				y1={spec.plotY1}
				x2={spec.plotX1}
				y2={spec.plotY1}
				stroke={spec.axisMajor}
				stroke-width={spec.strokeAxis}
			/>
				</svg>
			</div>
		</div>
		<div
			class="sticky top-2 flex w-[10.5rem] shrink-0 flex-col items-stretch gap-4 border-l border-[var(--border-subtle)] pl-4 pt-6 sm:pt-10"
		>
			<div class="flex flex-col items-center gap-1.5">
				<span
					class="text-center text-[11px] font-medium leading-tight text-[var(--text-muted)]"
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
						class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:bg-[var(--color-aurora-purple)]/50 peer-checked:after:translate-x-full peer-checked:after:bg-[var(--color-aurora-purple)] peer-focus:outline-none"
					></div>
				</label>
			</div>
			<div class="flex flex-col items-center gap-1.5">
				<span
					class="text-center text-[11px] font-medium leading-tight text-[var(--text-muted)]"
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
						class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:bg-[var(--color-aurora-purple)]/50 peer-checked:after:translate-x-full peer-checked:after:bg-[var(--color-aurora-purple)] peer-focus:outline-none"
					></div>
				</label>
			</div>
			<div class="flex flex-col items-center gap-1.5">
				<span
					class="text-center text-[11px] font-medium leading-tight text-[var(--text-muted)]"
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
						class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:bg-[var(--color-aurora-purple)]/50 peer-checked:after:translate-x-full peer-checked:after:bg-[var(--color-aurora-purple)] peer-focus:outline-none"
					></div>
				</label>
			</div>
			<div class="flex flex-col items-stretch gap-1.5" role="group" aria-label="Cell label mode">
				<span
					class="text-center text-[11px] font-medium leading-tight text-[var(--text-muted)]"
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
