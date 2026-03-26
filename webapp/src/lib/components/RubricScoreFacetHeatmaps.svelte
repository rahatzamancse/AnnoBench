<script lang="ts">
	import type { RubricScoreFacetModel } from '$lib/rubricScoreFacetData';
	import { buildFacetChartSpec } from '$lib/rubricScoreFacetChart';

	let {
		model,
		rubricColors,
		heatmapColorBy = 'rubric',
		isDark,
		dimensionTitle
	}: {
		model: RubricScoreFacetModel | null;
		rubricColors: string[];
		heatmapColorBy?: 'rubric' | 'feature';
		isDark: boolean;
		dimensionTitle: string;
	} = $props();

	const spec = $derived(
		model && model.rows.length > 0
			? buildFacetChartSpec(model, rubricColors, isDark, dimensionTitle, {
					heatmapColorBy
				})
			: null
	);

	const yMid = $derived(spec ? (spec.plotY0 + spec.plotY1) / 2 : 0);

	let showCellText = $state(true);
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
				Score distribution by rubric and score (Human vs VLM-Judge). Cell fill follows row %; 
			</p>
			<svg
				class="mx-auto block h-auto max-w-full"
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
				{spec.dimensionTitle}
			</text>

			{#each spec.dimBlocks as d (d.dimensionValue)}
				<text
					x={spec.dimLabelX}
					y={d.yCenter}
					fill={spec.labelMain}
					font-size={spec.fontSizeDimValue}
					font-weight="600"
					text-anchor="end"
					dominant-baseline="middle"
				>
					{d.displayDim}
				</text>
				<text
					x={spec.subAxisLabelX}
					y={d.yHuman}
					fill={spec.labelMuted}
					font-size={spec.fontSizeHumanVlm}
					text-anchor="middle"
					dominant-baseline="middle"
				>
					Human
				</text>
				<text
					x={spec.subAxisLabelX}
					y={d.yVlm}
					fill={spec.labelMuted}
					font-size={spec.fontSizeHumanVlm}
					text-anchor="middle"
					dominant-baseline="middle"
				>
					VLM
				</text>
			{/each}

			{#each spec.rubricGroups as g (g.rubric)}
				{@const cx = g.x0 + g.width / 2}
				<text
					x={cx}
					y={spec.yRubricTitle}
					fill={rubricColors[g.rubricIndex % rubricColors.length]}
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
						fill={spec.labelMuted}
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
				Rubric → score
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
				{#if showCellText}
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
		<div
			class="sticky top-2 flex shrink-0 flex-col items-center gap-2 border-l border-[var(--border-subtle)] pl-4 pt-6 sm:pt-10"
		>
			<span
				class="max-w-[5rem] text-center text-[11px] font-medium leading-tight text-[var(--text-muted)]"
				style="font-family: system-ui, sans-serif;"
			>
				Cell text
			</span>
			<label class="relative inline-flex cursor-pointer items-center">
				<input
					type="checkbox"
					bind:checked={showCellText}
					class="peer sr-only"
					aria-label="Show or hide count text inside each heatmap cell"
				/>
				<div
					class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:bg-[var(--color-aurora-purple)]/50 peer-checked:after:translate-x-full peer-checked:after:bg-[var(--color-aurora-purple)] peer-focus:outline-none"
				></div>
			</label>
		</div>
	</div>
{:else}
	<div
		class="mx-auto max-w-lg rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-input)] px-4 py-6 text-center text-sm text-[var(--text-muted)]"
	>
		No rubric score data for the current selection.
	</div>
{/if}
