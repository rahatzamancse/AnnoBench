<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { chartsHomeHref, loadDatasets } from '#lib/stores.svelte.js';

	let missing = $state(false);

	onMount(() => {
		loadDatasets().then(() => {
			const target = chartsHomeHref();
			if (target === '/charts') {
				missing = true;
				return;
			}
			goto(target, { replace: true });
		});
	});
</script>

<div class="flex items-center justify-center py-16">
	<p class="text-[var(--text-muted)]">
		{missing ? 'No datasets found.' : 'Redirecting to charts...'}
	</p>
</div>
