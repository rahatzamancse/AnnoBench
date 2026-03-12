<script lang="ts">
	import type { RunSummary } from '$lib/stores.svelte';

	interface Props {
		run: RunSummary;
	}

	let { run }: Props = $props();

	const hasConfig = $derived(
		(run.input_types && run.input_types.length > 0) ||
		run.output_type ||
	(run.chart_description_levels && run.chart_description_levels.length > 0) ||
	run.prompt_level
	);
</script>

{#if hasConfig}
	<div class="mt-1.5 flex flex-wrap gap-1">
		{#if run.input_types}
			{#each run.input_types as inputType}
				<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium bg-[var(--color-aurora-purple)]/15 text-[var(--color-aurora-purple)] ring-1 ring-inset ring-[var(--color-aurora-purple)]/25">
					in:{inputType}
				</span>
			{/each}
		{/if}
		{#if run.output_type}
			<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium bg-[var(--color-aurora-green)]/15 text-[var(--color-aurora-green)] ring-1 ring-inset ring-[var(--color-aurora-green)]/25">
				out:{run.output_type}
			</span>
		{/if}
		{#if run.prompt_level}
			<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium bg-[var(--color-aurora-amber)]/15 text-[var(--color-aurora-amber)] ring-1 ring-inset ring-[var(--color-aurora-amber)]/25">
				prompt:{run.prompt_level}
			</span>
		{/if}
		{#if run.chart_description_levels && run.chart_description_levels.length > 0}
			{#each run.chart_description_levels as level}
				<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium bg-[var(--color-aurora-cyan)]/15 text-[var(--color-aurora-cyan)] ring-1 ring-inset ring-[var(--color-aurora-cyan)]/25">
					desc:{level}
				</span>
			{/each}
		{/if}
	</div>
{/if}
