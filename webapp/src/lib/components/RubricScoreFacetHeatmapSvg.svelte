<script lang="ts">
	import type { FacetChartSpec } from '#lib/rubricScoreFacetChart.js';
	import { HEATMAP_HUMAN_BASE_HEX, HEATMAP_VLM_BASE_HEX } from '#lib/rubricScoreFacetChart.js';

	let {
		spec,
		rubricColors,
		heatmapColorBy,
		humanVlmCellHue,
		cellLabelMode,
		svgEl = $bindable<SVGSVGElement | undefined>(undefined)
	}: {
		spec: FacetChartSpec;
		rubricColors: string[];
		heatmapColorBy: 'rubric' | 'feature';
		humanVlmCellHue: boolean;
		cellLabelMode: 'none' | 'percent' | 'n';
		svgEl?: SVGSVGElement | undefined;
	} = $props();

	const yMid = $derived((spec.plotY0 + spec.plotY1) / 2);
	const cellPctOnlyFontSize = $derived(Math.max(8, Math.round(spec.fontSizeCellMain * 0.88)));

	const stacked = $derived(
		spec.stackedHumanVlm === true &&
			spec.xStackedBandAxisLabelX != null &&
			(spec.stackedBandAxisLabels?.length ?? 0) > 0
	);
	const xBandAxis = $derived(spec.xStackedBandAxisLabelX ?? 0);
</script>

<svg
	bind:this={svgEl}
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

	{#if stacked}
		{#each spec.stackedBandAxisLabels ?? [] as bl (`${bl.text}-${bl.y}`)}
			<text
				x={xBandAxis}
				y={bl.y}
				fill={bl.isHuman
					? humanVlmCellHue
						? HEATMAP_HUMAN_BASE_HEX
						: spec.labelMuted
					: humanVlmCellHue
						? HEATMAP_VLM_BASE_HEX
						: spec.labelMuted}
				font-size={spec.fontSizeYAxisTitle}
				font-weight="600"
				text-anchor="middle"
				dominant-baseline="middle"
				transform="rotate(-90, {xBandAxis}, {bl.y})"
			>
				{bl.text}
			</text>
		{/each}
	{/if}

	{#each spec.dimBlocks as d, dimRowIdx (d.dimensionValue)}
		{@const pi = spec.stackedHumanVlm ? (d.featurePaletteIndex ?? 0) : dimRowIdx}
		{@const leftUsesPalette = spec.transposed
			? heatmapColorBy === 'rubric'
			: heatmapColorBy === 'feature'}
		<text
			x={spec.dimLabelX}
			y={d.yCenter}
			fill={!humanVlmCellHue && leftUsesPalette
				? rubricColors[pi % rubricColors.length]
				: spec.labelMain}
			font-size={spec.fontSizeDimValue}
			font-weight="600"
			text-anchor="end"
			dominant-baseline="middle"
		>
			{d.displayDim}
		</text>
		{#if spec.heatmapInnerTranspose && d.scoreRowTicks && d.stackedShowLeftScoreTicks !== false}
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
		{:else if !stacked && spec.evaluatorSlice === 'both'}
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
		{:else if !stacked}
			<text
				x={spec.subAxisLabelX}
				y={d.yCenter}
				fill={humanVlmCellHue
					? spec.evaluatorSlice === 'human'
						? HEATMAP_HUMAN_BASE_HEX
						: HEATMAP_VLM_BASE_HEX
					: spec.labelMuted}
				font-size={spec.fontSizeHumanVlm}
				text-anchor="middle"
				dominant-baseline="middle"
			>
				{spec.evaluatorSlice === 'human' ? 'Human' : 'VLM'}
			</text>
		{/if}
	{/each}

	{#each spec.rubricGroups as g (g.rubric)}
		{@const cx = g.x0 + g.width / 2}
		{@const topUsesPalette = spec.transposed
			? heatmapColorBy === 'feature'
			: heatmapColorBy === 'rubric'}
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
