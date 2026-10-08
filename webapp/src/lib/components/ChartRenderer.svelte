<script lang="ts">
	import { AlertTriangle, Loader2 } from '@lucide/svelte';
	import { datasetApiBase } from '#lib/utils.js';

	interface Props {
		format: 'svg' | 'vegalite' | 'vega' | 'd3' | 'ggplot2';
		chartId: string;
		datasetId: string;
		width?: number;
		height?: number;
		class?: string;
	}

	let {
		format,
		chartId,
		datasetId,
		width = 800,
		height = 600,
		class: className = ''
	}: Props = $props();

	let chartApiBase = $derived(datasetId ? datasetApiBase(datasetId) : '');

	// Direct URL to the rendered chart raster (thumbnail / preview)
	const rasterUrl = $derived(
		`${chartApiBase}/charts/${chartId}/render/${format}?width=${width}&height=${height}`
	);

	let loadedUrl = $state('');
	let failedUrl = $state('');
	const loading = $derived(loadedUrl !== rasterUrl && failedUrl !== rasterUrl);
	const error = $derived(
		failedUrl === rasterUrl
			? `Failed to render ${format} chart. The renderer may not be available.`
			: null
	);

	function handleLoad() {
		loadedUrl = rasterUrl;
	}

	function handleError() {
		failedUrl = rasterUrl;
	}
</script>

<div class="chart-renderer relative overflow-hidden rounded-lg bg-[var(--bg-elevated)] {className}">
	{#if !chartApiBase}
		<div class="flex h-[300px] items-center justify-center">
			<div
				class="flex max-w-md flex-col items-center gap-3 px-4 text-center text-[var(--text-muted)]"
			>
				<AlertTriangle class="h-8 w-8 text-amber-400" />
				<span class="text-sm">Dataset unavailable</span>
			</div>
		</div>
	{:else if error}
		<div class="flex h-[300px] items-center justify-center">
			<div
				class="flex max-w-md flex-col items-center gap-3 px-4 text-center text-[var(--text-muted)]"
			>
				<AlertTriangle class="h-8 w-8 text-amber-400" />
				<span class="text-sm">{error}</span>
			</div>
		</div>
	{:else}
		{#if loading}
			<div class="absolute inset-0 z-10 flex items-center justify-center">
				<div class="flex flex-col items-center gap-3 text-[var(--text-muted)]">
					<Loader2 class="h-8 w-8 animate-spin" />
					<span class="text-sm">Rendering {format} chart...</span>
				</div>
			</div>
		{/if}
		<div
			class="flex min-h-[300px] items-center justify-center rounded-lg bg-[var(--bg-elevated)] p-4"
		>
			<img
				src={rasterUrl}
				alt="{format} Chart - {chartId}"
				class="max-h-[500px] max-w-full rounded bg-white object-contain"
				class:opacity-0={loading}
				onload={handleLoad}
				onerror={handleError}
			/>
		</div>
	{/if}
</div>

<style>
	.chart-renderer img {
		display: block;
		margin: 0 auto;
		transition: opacity 0.2s ease-in-out;
	}
</style>
