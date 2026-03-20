<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import * as echarts from 'echarts';

	interface Props {
		option: echarts.EChartsOption;
		height?: string;
	}

	let { option, height = '450px' }: Props = $props();

	let container: HTMLDivElement | undefined = $state();
	let chart: echarts.ECharts | undefined;
	let mounted = false;

	function ensureChart() {
		if (!container || !mounted) return;
		if (!chart) {
			chart = echarts.init(container, undefined, { renderer: 'canvas' });
		}
		chart.setOption(option, { notMerge: true });
	}

	$effect(() => {
		void option;
		ensureChart();
	});

	onMount(() => {
		mounted = true;
		ensureChart();
		const ro = new ResizeObserver(() => chart?.resize());
		if (container) ro.observe(container);
		return () => ro.disconnect();
	});

	onDestroy(() => {
		chart?.dispose();
		chart = undefined;
	});
</script>

<div bind:this={container} style="width:100%;height:{height};"></div>
