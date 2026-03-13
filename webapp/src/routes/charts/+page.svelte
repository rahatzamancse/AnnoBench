<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { datasetsState, loadDatasets } from '$lib/stores.svelte';

	onMount(() => {
		loadDatasets().then(() => {
			const target = datasetsState.selectedDatasetId ?? datasetsState.datasets[0]?.dataset_id;
			if (target) {
				goto(`/charts/${target}`, { replaceState: true });
			}
		});
	});
</script>

<div class="flex items-center justify-center py-16">
	<p class="text-[var(--text-muted)]">Redirecting to charts...</p>
</div>
