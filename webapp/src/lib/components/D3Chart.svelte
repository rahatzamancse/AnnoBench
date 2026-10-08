<script lang="ts">
	import { onMount } from 'svelte';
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

	let container: HTMLDivElement | undefined = $state();
	let tooltip: HTMLDivElement | undefined = $state();
	let mounted = $state(false);

	function paint(animate: boolean) {
		if (container && tooltip) mountChart(container, tooltip, spec, animate);
	}

	function exportSvg() {
		const svg = container?.querySelector('svg');
		if (!svg) return;
		downloadChartSvg(svg, exportFilename);
	}

	onMount(() => {
		mounted = true;
	});

	$effect(() => {
		if (!container) return;
		const ro = new ResizeObserver(() => paint(false));
		ro.observe(container);
		return () => ro.disconnect();
	});

	$effect(() => {
		void spec;
		void mounted;
		if (!mounted || !container || !tooltip) return;
		paint(true);
	});
</script>

<div class="relative w-full overflow-hidden" style:height>
	<div bind:this={container} class="absolute inset-0 z-0 min-h-[1px] min-w-[1px]"></div>
	<div bind:this={tooltip} class="pointer-events-none absolute inset-0 z-[25]"></div>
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
