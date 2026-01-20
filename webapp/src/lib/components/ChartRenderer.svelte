<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { AlertTriangle, Loader2, Code2 } from 'lucide-svelte';
	import { API_BASE } from '$lib/utils';

	interface Props {
		format: 'svg' | 'vegalite' | 'vega' | 'd3' | 'ggplot2';
		content: string;
		chartId: string;
		class?: string;
	}

	let { format, content, chartId, class: className = '' }: Props = $props();

	// State for ggplot2 rendered image
	let ggplotImageUrl = $state<string | null>(null);

	let containerEl: HTMLDivElement;
	let iframeEl: HTMLIFrameElement;
	let loading = $state(true);
	let error = $state<string | null>(null);
	let vegaView: unknown = null;

	onMount(async () => {
		await renderChart();
	});

	onDestroy(() => {
		// Clean up vega view if exists
		if (vegaView && typeof (vegaView as { finalize?: () => void }).finalize === 'function') {
			(vegaView as { finalize: () => void }).finalize();
		}
	});

	async function renderChart() {
		loading = true;
		error = null;

		try {
			switch (format) {
				case 'svg':
					renderSvg();
					break;
				case 'vegalite':
				case 'vega':
					await renderVega();
					break;
				case 'd3':
					renderD3();
					break;
				case 'ggplot2':
					await renderGgplot2();
					break;
				default:
					error = `Unknown format: ${format}`;
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to render chart';
		} finally {
			loading = false;
		}
	}

	function renderSvg() {
		if (!containerEl) return;
		
		try {
			// Create wrapper div with proper styling
			const wrapper = document.createElement('div');
			wrapper.style.cssText = 'display: flex; justify-content: center; align-items: center; padding: 1rem; background: white; border-radius: 8px; min-height: 200px;';
			
			// Insert SVG directly as innerHTML (browsers handle this well)
			wrapper.innerHTML = content;
			
			// Find and style the SVG element
			const svgEl = wrapper.querySelector('svg');
			if (!svgEl) {
				error = 'Invalid SVG content - no SVG element found';
				return;
			}
			
			// Get original dimensions
			const originalWidth = svgEl.getAttribute('width') || '800';
			const originalHeight = svgEl.getAttribute('height') || '600';
			
			// Ensure SVG has proper viewBox for scaling
			if (!svgEl.getAttribute('viewBox')) {
				svgEl.setAttribute('viewBox', `0 0 ${parseFloat(originalWidth)} ${parseFloat(originalHeight)}`);
			}
			
			// Make SVG responsive
			svgEl.style.maxWidth = '100%';
			svgEl.style.maxHeight = '500px';
			svgEl.style.height = 'auto';
			svgEl.style.display = 'block';
			
			containerEl.innerHTML = '';
			containerEl.appendChild(wrapper);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to render SVG';
		}
	}

	async function renderVega() {
		if (!containerEl) return;

		// Dynamically import vega-embed to avoid SSR issues
		const vegaEmbed = (await import('vega-embed')).default;
		
		let spec: object;
		try {
			spec = JSON.parse(content);
		} catch {
			error = 'Invalid JSON in Vega spec';
			return;
		}

		// Clear container
		containerEl.innerHTML = '';

		// Create a div for vega to render into
		const vegaContainer = document.createElement('div');
		containerEl.appendChild(vegaContainer);

		// Check if spec has background (don't override colors if spec has light background)
		// Vega-Lite: background is in spec.config.background
		// Vega: background can be at spec.background (root level)
		const specObj = spec as Record<string, unknown>;
		const specConfigObj = specObj.config as Record<string, unknown> | undefined;
		const specBackground = (specObj.background as string | undefined) || (specConfigObj?.background as string | undefined);
		const hasLightBackground = specBackground && (specBackground === 'white' || specBackground === '#fff' || specBackground === '#ffffff' || specBackground.startsWith('rgb(255'));

		// If spec has light background, don't override text colors - let spec's own styling work
		const embedConfig = hasLightBackground ? {
			actions: false,
			renderer: 'svg' as const
		} : {
			actions: false, // Hide export buttons
			renderer: 'svg' as const, // Use SVG for better quality
			config: {
				background: 'transparent',
				view: { stroke: 'transparent' },
				axis: {
					labelColor: 'rgba(255, 255, 255, 0.7)',
					titleColor: 'rgba(255, 255, 255, 0.9)',
					gridColor: 'rgba(255, 255, 255, 0.1)',
					domainColor: 'rgba(255, 255, 255, 0.3)',
					tickColor: 'rgba(255, 255, 255, 0.3)'
				},
				legend: {
					labelColor: 'rgba(255, 255, 255, 0.7)',
					titleColor: 'rgba(255, 255, 255, 0.9)'
				},
				title: {
					color: 'rgba(255, 255, 255, 0.9)',
					subtitleColor: 'rgba(255, 255, 255, 0.7)',
					fontSize: 16,
					fontWeight: 'bold',
					anchor: 'start',
					offset: 10
				},
				style: {
					'guide-title': {
						fill: 'rgba(255, 255, 255, 0.9)'
					},
					'guide-label': {
						fill: 'rgba(255, 255, 255, 0.7)'
					}
				},
				text: {
					color: 'rgba(255, 255, 255, 0.8)'
				}
			}
		};

		try {
			const result = await vegaEmbed(vegaContainer, spec as object, embedConfig);
			vegaView = result.view;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to render Vega chart';
		}
	}

	function renderD3() {
		if (!iframeEl) return;

		// Create an isolated HTML document for D3
		const html = `
<!DOCTYPE html>
<html>
<head>
	<meta charset="utf-8">
	<style>
		* { margin: 0; padding: 0; box-sizing: border-box; }
		body { 
			background: transparent; 
			display: flex; 
			justify-content: center; 
			align-items: center;
			min-height: 100vh;
			padding: 20px;
		}
		svg {
			max-width: 100%;
			height: auto;
		}
		/* Dark theme styles for D3 charts */
		text { fill: rgba(255, 255, 255, 0.8); }
		.axis path, .axis line { stroke: rgba(255, 255, 255, 0.3); }
		.axis text { fill: rgba(255, 255, 255, 0.7); }
		.grid line { stroke: rgba(255, 255, 255, 0.1); }
	</style>
	<script src="https://d3js.org/d3.v7.min.js"><\/script>
</head>
<body>
	<div id="chart"></div>
	<script>
		try {
			// Wrap the D3 code to target our container
			const container = d3.select("#chart");
			${content}
		} catch (e) {
			document.body.innerHTML = '<div style="color: #f87171; padding: 20px; font-family: monospace;">Error: ' + e.message + '</div>';
		}
	<\/script>
</body>
</html>`;

		// Use srcdoc for sandboxed iframe
		iframeEl.srcdoc = html;
	}

	async function renderGgplot2() {
		if (!containerEl) return;

		// Call the backend API to render ggplot2 code
		try {
			const response = await fetch(`${API_BASE}/render/ggplot2`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({
					code: content,
					width: 800,
					height: 600,
				}),
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ detail: 'Unknown error' }));
				if (response.status === 503) {
					error = 'ggplot2 renderer is not available. Make sure R and ggplot2 are installed on the server.';
				} else if (response.status === 404) {
					error = 'ggplot2 renderer not found. The server may not support this format.';
				} else {
					error = errorData.detail || `Server error: ${response.status}`;
				}
				return;
			}

			const result = await response.json();

			if (!result.success) {
				error = result.error || 'Failed to render ggplot2 chart';
				if (result.logs) {
					console.error('ggplot2 render logs:', result.logs);
				}
				return;
			}

			// Create image from base64 data
			ggplotImageUrl = `data:image/png;base64,${result.image_base64}`;

			// Create and display the image
			const img = document.createElement('img');
			img.src = ggplotImageUrl;
			img.alt = `ggplot2 Chart - ${chartId}`;
			img.style.maxWidth = '100%';
			img.style.maxHeight = '500px';
			img.style.objectFit = 'contain';
			img.style.display = 'block';
			img.style.margin = '0 auto';

			containerEl.innerHTML = '';
			containerEl.appendChild(img);
		} catch (e) {
			if (e instanceof TypeError && e.message.includes('fetch')) {
				error = 'Cannot connect to the server. Make sure the API is running.';
			} else {
				error = e instanceof Error ? e.message : 'Failed to render ggplot2 chart';
			}
		}
	}

	// Re-render when content or format changes
	$effect(() => {
		if (content && format && (containerEl || iframeEl)) {
			renderChart();
		}
	});
</script>

<div class="chart-renderer relative rounded-lg overflow-hidden bg-[var(--color-midnight-700)] {className}">
	{#if loading}
		<div class="flex items-center justify-center h-[400px]">
			<div class="flex flex-col items-center gap-3 text-white/60">
				<Loader2 class="h-8 w-8 animate-spin" />
				<span class="text-sm">Rendering {format} chart...</span>
			</div>
		</div>
	{:else if error}
		<div class="flex items-center justify-center h-[300px]">
			<div class="flex flex-col items-center gap-3 text-white/60 max-w-md text-center px-4">
				{#if format === 'ggplot2'}
					<Code2 class="h-8 w-8 text-[var(--color-aurora-purple)]" />
				{:else}
					<AlertTriangle class="h-8 w-8 text-amber-400" />
				{/if}
				<span class="text-sm">{error}</span>
			</div>
		</div>
	{/if}

	{#if format === 'd3'}
		<iframe
			bind:this={iframeEl}
			title="D3 Chart - {chartId}"
			sandbox="allow-scripts"
			class="w-full h-[500px] border-0 bg-transparent"
			class:hidden={loading || !!error}
		></iframe>
	{:else}
		<div
			bind:this={containerEl}
			class="chart-container flex items-center justify-center p-4 min-h-[300px]"
			class:hidden={loading || !!error}
		></div>
	{/if}
</div>

<style>
	.chart-renderer :global(svg) {
		max-width: 100%;
		height: auto;
	}

	.chart-container :global(.vega-embed) {
		width: 100%;
		display: flex;
		justify-content: center;
	}

	.chart-container :global(.vega-embed svg) {
		max-height: 500px;
	}
</style>
