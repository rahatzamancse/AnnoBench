<script lang="ts">
	import { Download } from '@lucide/svelte';
	import type { ChartSpec } from '#lib/d3/chartTypes.js';
	import { downloadChartSvg } from '#lib/d3/exportChartSvg.js';
	import { mountChart } from '#lib/d3/renderChart.js';

	let {
		spec,
		height = '450px',
		exportFilename = 'chart',
		showExport = true
	}: {
		spec: ChartSpec;
		height?: string;
		/** Base name for the downloaded file (`.svg` added if missing). */
		exportFilename?: string;
		showExport?: boolean;
	} = $props();

	let container: HTMLDivElement | undefined;
	let tooltip: HTMLDivElement | undefined;

	function paint(animate: boolean) {
		if (container && tooltip) mountChart(container, tooltip, spec, animate);
	}

	function handleWindowResize() {
		paint(false);
	}

	function exportSvg() {
		const svg = container?.querySelector('svg');
		if (!svg) return;
		downloadChartSvg(svg, exportFilename);
	}

	function setupChart(wrapper: HTMLDivElement) {
		container = wrapper.querySelector('[data-chart-container]') ?? undefined;
		tooltip = wrapper.querySelector('[data-chart-tooltip]') ?? undefined;
		if (!container || !tooltip) return;

		const observedContainer = container;
		const observedTooltip = tooltip;
		const ro = new ResizeObserver(() => paint(false));
		ro.observe(observedContainer);
		paint(true);

		return () => {
			ro.disconnect();
			if (container === observedContainer) container = undefined;
			if (tooltip === observedTooltip) tooltip = undefined;
		};
	}
</script>

<svelte:window onresize={handleWindowResize} />

<div class="relative w-full overflow-hidden" style:height {@attach setupChart}>
	<div data-chart-container class="absolute inset-0 z-0 min-h-[1px] min-w-[1px]"></div>
	<div data-chart-tooltip class="pointer-events-none absolute inset-0 z-[25]"></div>
	{#if showExport}
		<button
			type="button"
			class="pointer-events-auto absolute top-1 right-1 z-[30] flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 text-[var(--text-muted)] shadow-sm backdrop-blur-sm transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
			onclick={exportSvg}
			title="Download as SVG"
			aria-label="Export chart as SVG"
		>
			<Download class="h-4 w-4" />
		</button>
	{/if}
</div>
