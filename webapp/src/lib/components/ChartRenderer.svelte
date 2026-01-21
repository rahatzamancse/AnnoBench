<script lang="ts">
	import { AlertTriangle, Loader2 } from 'lucide-svelte';
	import { API_BASE } from '$lib/utils';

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

	// Direct URL to the rendered image
	const imageUrl = $derived(
		`${API_BASE}/charts/${chartId}/render/${format}?width=${width}&height=${height}`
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

<div class="chart-renderer relative rounded-lg overflow-hidden bg-[var(--color-midnight-700)] {className}">
	{#if loading}
		<div class="absolute inset-0 flex items-center justify-center z-10">
			<div class="flex flex-col items-center gap-3 text-white/60">
				<Loader2 class="h-8 w-8 animate-spin" />
				<span class="text-sm">Rendering {format} chart...</span>
			</div>
		</div>
	{/if}

	{#if error}
		<div class="flex items-center justify-center h-[300px]">
			<div class="flex flex-col items-center gap-3 text-white/60 max-w-md text-center px-4">
				<AlertTriangle class="h-8 w-8 text-amber-400" />
				<span class="text-sm">{error}</span>
			</div>
		</div>
	{:else}
		<div class="flex items-center justify-center p-4 bg-white rounded-lg min-h-[300px]">
			<img
				src={imageUrl}
				alt="{format} Chart - {chartId}"
				class="max-w-full max-h-[500px] object-contain"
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
