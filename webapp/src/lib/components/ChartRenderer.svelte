<script lang="ts">
	import { AlertTriangle, Loader2 } from 'lucide-svelte';
	import { datasetApiBase } from '$lib/utils';
	import { datasetsState } from '$lib/stores.svelte';

	interface Props {
		format: 'svg' | 'vegalite' | 'vega' | 'd3' | 'ggplot2';
		chartId: string;
		width?: number;
		height?: number;
		class?: string;
	}

	let { format, chartId, width = 800, height = 600, class: className = '' }: Props = $props();

	let loading = $state(true);
	let error = $state<string | null>(null);

	let chartApiBase = $derived(datasetsState.selectedDatasetId ? datasetApiBase(datasetsState.selectedDatasetId) : '');

	// Direct URL to the rendered chart raster (thumbnail / preview)
	const rasterUrl = $derived(
		`${chartApiBase}/charts/${chartId}/render/${format}?width=${width}&height=${height}`
	);

	function handleLoad() {
		loading = false;
		error = null;
	}

	function handleError() {
		loading = false;
		error = `Failed to render ${format} chart. The renderer may not be available.`;
	}
</script>

<div class="chart-renderer relative rounded-lg overflow-hidden bg-[var(--bg-elevated)] {className}">
	{#if !chartApiBase}
		<div class="flex items-center justify-center h-[300px]">
			<div class="flex flex-col items-center gap-3 text-[var(--text-muted)] max-w-md text-center px-4">
				<AlertTriangle class="h-8 w-8 text-amber-400" />
				<span class="text-sm">No dataset selected</span>
			</div>
		</div>
	{:else if error}
		<div class="flex items-center justify-center h-[300px]">
			<div class="flex flex-col items-center gap-3 text-[var(--text-muted)] max-w-md text-center px-4">
				<AlertTriangle class="h-8 w-8 text-amber-400" />
				<span class="text-sm">{error}</span>
			</div>
		</div>
	{:else}
		{#if loading}
			<div class="absolute inset-0 flex items-center justify-center z-10">
				<div class="flex flex-col items-center gap-3 text-[var(--text-muted)]">
					<Loader2 class="h-8 w-8 animate-spin" />
					<span class="text-sm">Rendering {format} chart...</span>
				</div>
			</div>
		{/if}
		<div class="flex items-center justify-center p-4 bg-[var(--bg-elevated)] rounded-lg min-h-[300px]">
			<img
				src={rasterUrl}
				alt="{format} Chart - {chartId}"
				class="max-w-full max-h-[500px] object-contain bg-white rounded"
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
