<script lang="ts">
	import type { FacetStackedBarSpec } from '$lib/rubricScoreFacetChart';
	import { HEATMAP_HUMAN_BASE_HEX, HEATMAP_VLM_BASE_HEX } from '$lib/rubricScoreFacetChart';

	let {
		spec,
		svgEl = $bindable<SVGSVGElement | undefined>(undefined)
	}: {
		spec: FacetStackedBarSpec;
		svgEl?: SVGSVGElement | undefined;
	} = $props();

	const yMidHuman = $derived((spec.humanBandY0 + spec.humanBandY1) / 2);
	const yMidVlm = $derived((spec.vlmBandY0 + spec.vlmBandY1) / 2);
	const bandTitleFont = $derived(Math.max(spec.fontSizeHumanVlm, spec.fontSizeYAxisTitle - 1));
	const tickTopOffset = $derived(Math.min(12, spec.fontSizeScoreTick * 0.85));

	function segmentPctFontSize(w: number, h: number): number {
		return Math.max(7, Math.min(12, Math.min(w * 0.36, h * 0.5)));
	}
</script>

<svg
	bind:this={svgEl}
	class="block h-auto max-w-full"
	width={spec.width}
	height={spec.height}
	viewBox="0 0 {spec.width} {spec.height}"
	role="img"
	aria-label="Faceted rubric score stacked bar chart · Human band above · VLM-Judge band below"
	style="font-family: system-ui, 'Segoe UI', Roboto, sans-serif;"
>
	<text
		x={spec.xScoreShareTitle}
		y={spec.yScoreShareTitle}
		fill={spec.labelMuted}
		font-size={spec.fontSizeYAxisTitle}
		font-weight="600"
		text-anchor="middle"
		transform="rotate(-90, {spec.xScoreShareTitle}, {spec.yScoreShareTitle})"
	>
		{spec.yAxisLabel}
	</text>

	<text
		x={spec.xEvaluatorBandTitle}
		y={yMidHuman}
		fill={HEATMAP_HUMAN_BASE_HEX}
		font-size={bandTitleFont}
		font-weight="600"
		text-anchor="middle"
		transform="rotate(-90, {spec.xEvaluatorBandTitle}, {yMidHuman})"
	>
		{spec.humanBandTitle}
	</text>

	<text
		x={spec.xEvaluatorBandTitle}
		y={yMidVlm}
		fill={HEATMAP_VLM_BASE_HEX}
		font-size={bandTitleFont}
		font-weight="600"
		text-anchor="middle"
		transform="rotate(-90, {spec.xEvaluatorBandTitle}, {yMidVlm})"
	>
		{spec.vlmBandTitle}
	</text>

	{#if spec.dimBlocks.length > 0}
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
		{/each}
	{/if}

	{#each spec.rubricGroups as g (g.rubric)}
		{@const cx = g.x0 + g.width / 2}
		{@const rubricHeaderFill = g.titleFill ?? spec.labelMain}
		<text
			x={cx}
			y={spec.yRubricTitle}
			fill={rubricHeaderFill}
			font-size={spec.fontSizeRubric}
			font-weight="700"
			text-anchor="middle"
		>
			{g.rubric}
		</text>
		<line
			x1={g.x0}
			y1={spec.humanBandY0 - 2}
			x2={g.x0 + g.width}
			y2={spec.humanBandY0 - 2}
			stroke={rubricHeaderFill}
			stroke-width="0.75"
			opacity="0.45"
		/>
	{/each}

	<text
		x={spec.plotX0 - 6}
		y={spec.humanBandY1}
		fill={spec.labelMuted}
		font-size={spec.fontSizeScoreTick}
		font-weight="500"
		text-anchor="end"
		dominant-baseline="alphabetic"
	>
		0
	</text>
	<text
		x={spec.plotX0 - 6}
		y={spec.humanBandY0 + tickTopOffset}
		fill={spec.labelMuted}
		font-size={spec.fontSizeScoreTick}
		font-weight="500"
		text-anchor="end"
		dominant-baseline="alphabetic"
	>
		100%
	</text>

	<text
		x={spec.plotX0 - 6}
		y={spec.vlmBandY1}
		fill={spec.labelMuted}
		font-size={spec.fontSizeScoreTick}
		font-weight="500"
		text-anchor="end"
		dominant-baseline="alphabetic"
	>
		0
	</text>
	<text
		x={spec.plotX0 - 6}
		y={spec.vlmBandY0 + tickTopOffset}
		fill={spec.labelMuted}
		font-size={spec.fontSizeScoreTick}
		font-weight="500"
		text-anchor="end"
		dominant-baseline="alphabetic"
	>
		100%
	</text>

	<rect
		x={spec.plotX0}
		y={spec.humanBandY0}
		width={spec.plotX1 - spec.plotX0}
		height={spec.humanBandY1 - spec.humanBandY0}
		fill={spec.plotBackground}
		stroke="none"
	/>
	<rect
		x={spec.plotX0}
		y={spec.vlmBandY0}
		width={spec.plotX1 - spec.plotX0}
		height={spec.vlmBandY1 - spec.vlmBandY0}
		fill={spec.plotBackground}
		stroke="none"
	/>

	{#each spec.barCells as bar, bi (`${bar.barX}-${bar.barY}-${bi}`)}
		{#each bar.segments as seg, si (`${bi}-${si}-${seg.score}`)}
			<rect
				x={seg.x}
				y={seg.y}
				width={seg.w}
				height={seg.h}
				fill={seg.fill}
				stroke="none"
			>
				<title>
					{seg.score >= 0
						? `Score ${seg.score}: ${seg.pct == null ? '—' : seg.pct.toFixed(0) + '%'} (n=${seg.count})`
						: 'No data'}
				</title>
			</rect>
			{#if seg.pct != null && seg.score >= 0 && seg.h >= 8 && seg.w >= 6}
				<text
					x={seg.x + seg.w / 2}
					y={seg.y + seg.h / 2}
					fill={seg.labelFill}
					font-size={segmentPctFontSize(seg.w, seg.h)}
					font-weight="600"
					text-anchor="middle"
					dominant-baseline="central"
					style="pointer-events: none;"
				>
					{Math.round(seg.pct)}%
				</text>
			{/if}
		{/each}
		<rect
			x={bar.barX}
			y={bar.barY}
			width={bar.barW}
			height={bar.barH}
			fill="none"
			stroke={bar.stroke}
			stroke-width={spec.strokeCell}
		/>
	{/each}

	<line
		x1={spec.plotX0}
		y1={spec.humanBandY0}
		x2={spec.plotX0}
		y2={spec.vlmBandY1}
		stroke={spec.axisMajor}
		stroke-width={spec.strokeAxis}
	/>
	<line
		x1={spec.plotX0}
		y1={spec.humanBandY1}
		x2={spec.plotX1}
		y2={spec.humanBandY1}
		stroke={spec.axisMinor}
		stroke-width="0.9"
		opacity="0.4"
	/>
	<line
		x1={spec.plotX0}
		y1={spec.vlmBandY1}
		x2={spec.plotX1}
		y2={spec.vlmBandY1}
		stroke={spec.axisMajor}
		stroke-width={spec.strokeAxis}
	/>

	{#each spec.bottomFeatureLabels as lb, li (`${li}-${lb.x}-${lb.text}`)}
		<text
			x={lb.x}
			y={lb.y}
			fill={spec.labelMuted}
			font-size={spec.fontSizeDimValue}
			font-weight="500"
			text-anchor="end"
			transform="rotate(-42, {lb.x}, {lb.y})"
			style="pointer-events: none;"
		>
			{lb.text}
		</text>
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
</svg>
