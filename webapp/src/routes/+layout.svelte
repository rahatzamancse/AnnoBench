<script lang="ts">
	import './layout.css';
	import { page } from '$app/state';
	import {
		ChartColumn,
		Database,
		FileCode,
		Package,
		Play,
		Settings,
		Sparkles,
		ChevronRight,
		AlertTriangle
	} from 'lucide-svelte';
	import { SiGithub } from '@icons-pack/svelte-simple-icons';
	import { goto } from '$app/navigation';
	import { datasetsState, loadDatasets, selectDataset, modelAvailabilityState, checkModelAvailability } from '$lib/stores.svelte';
	import { onMount } from 'svelte';

	let { children } = $props();

	const chartsHref = $derived(
		datasetsState.selectedDatasetId
			? `/charts/${datasetsState.selectedDatasetId}`
			: '/charts'
	);

	const navItems = $derived([
		{ href: '/', label: 'Dashboard', icon: Sparkles },
		{ href: chartsHref, label: 'Charts', icon: ChartColumn },
		{ href: '/benchmark', label: 'Benchmark', icon: Play },
		{ href: '/revisit-export', label: 'Revisit Export', icon: Package },
		{ href: '/settings', label: 'Settings', icon: Settings }
	]);

	let currentPath = $derived(page.url.pathname);

	onMount(() => {
		loadDatasets();
		checkModelAvailability();
	});
</script>

<svelte:head>
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link
		href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
		rel="stylesheet"
	/>
</svelte:head>

<div class="flex min-h-screen bg-[var(--color-midnight-900)]">
	<!-- Sidebar -->
	<aside
		class="fixed left-0 top-0 z-40 flex h-screen w-64 flex-col border-r border-white/5 bg-[var(--color-midnight-800)]"
	>
		<!-- Logo -->
		<div class="flex h-16 items-center gap-3 border-b border-white/5 px-6">
			<div
				class="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)]"
			>
				<ChartColumn class="h-5 w-5 text-white" />
			</div>
			<div>
				<h1 class="text-lg font-semibold text-white">AnnoBench</h1>
				<p class="text-xs text-white/40">Annotation Benchmark</p>
			</div>
		</div>

		<!-- Navigation -->
		<nav class="flex-1 space-y-1 p-4">
			{#each navItems as item}
				{@const isActive = item.href.startsWith('/charts')
					? (currentPath === '/charts' || currentPath.startsWith('/charts/'))
					: (currentPath === item.href || (item.href !== '/' && currentPath.startsWith(item.href)))}
				<a
					href={item.href}
					class="group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all
						{isActive
						? 'bg-gradient-to-r from-[var(--color-aurora-cyan)]/20 to-transparent text-[var(--color-aurora-cyan)] shadow-[inset_0_0_20px_rgba(0,212,255,0.1)]'
						: 'text-white/60 hover:bg-white/5 hover:text-white'}"
				>
					<item.icon
						class="h-5 w-5 transition-transform group-hover:scale-110
							{isActive ? 'text-[var(--color-aurora-cyan)]' : ''}"
					/>
					<span>{item.label}</span>
					{#if isActive}
						<ChevronRight class="ml-auto h-4 w-4 text-[var(--color-aurora-cyan)]/50" />
					{/if}
				</a>
			{/each}
		</nav>

		<!-- Model availability warning -->
		{#if modelAvailabilityState.loading}
			<div class="border-t border-white/5 px-4 py-3">
				<div class="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs text-white/50">
					<span class="inline-block h-2 w-2 animate-pulse rounded-full bg-[var(--color-aurora-cyan)]"></span>
					Checking model…
				</div>
			</div>
		{:else if modelAvailabilityState.available === false}
			<div class="border-t border-white/5 px-4 py-3">
				<div class="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
					<AlertTriangle class="h-4 w-4 shrink-0 text-amber-400" />
					<div>
						<p class="font-medium">Model not available</p>
						{#if modelAvailabilityState.error}
							<p class="mt-0.5 text-amber-200/80">{modelAvailabilityState.error}</p>
						{/if}
						<a href="/settings" class="mt-1 inline-block text-[var(--color-aurora-cyan)] hover:underline">Check Settings</a>
					</div>
				</div>
			</div>
		{/if}

		<!-- Footer -->
		<div class="border-t border-white/5 p-4">
			<a
				href="https://github.com"
				target="_blank"
				rel="noopener noreferrer"
				class="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/40 transition-colors hover:bg-white/5 hover:text-white"
			>
				<SiGithub size={16} color="currentColor" />
				<span>View on GitHub</span>
			</a>
		</div>
	</aside>

	<!-- Main Content -->
	<main class="ml-64 flex-1">
		<!-- Top bar -->
		<header
			class="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/5 bg-[var(--color-midnight-900)]/80 px-8 backdrop-blur-xl"
		>
			<div class="flex items-center gap-2 text-sm text-white/40">
				<FileCode class="h-4 w-4" />
				<span>Chart Annotation Benchmark Visualization</span>
			</div>

			<!-- Dataset selector -->
			<div class="flex items-center gap-2">
				<Database class="h-4 w-4 text-white/40" />
				<span class="text-xs text-white/40">Dataset:</span>
				{#if datasetsState.loading}
					<span class="text-xs text-white/30">Loading...</span>
				{:else if datasetsState.datasets.length === 0}
					<span class="text-xs text-white/30">No datasets found</span>
				{:else}
					<select
						class="rounded-md border border-white/10 bg-[var(--color-midnight-700)] px-3 py-1.5 text-sm text-white/90 outline-none transition-colors focus:border-[var(--color-aurora-cyan)]/50"
						value={datasetsState.selectedDatasetId ?? ''}
					onchange={(e) => {
						const target = e.target as HTMLSelectElement;
						if (target.value) {
							selectDataset(target.value);
							// If on a charts page, navigate to the new dataset URL
							// so the URL-driven state stays in sync
							if (currentPath.startsWith('/charts')) {
								goto(`/charts/${target.value}`, { replaceState: true });
							}
						}
					}}
					>
						{#each datasetsState.datasets as ds}
							<option value={ds.dataset_id}>{ds.name}</option>
						{/each}
					</select>
				{/if}
			</div>
		</header>

		<!-- Page Content -->
		<div class="p-8">
			{@render children()}
		</div>
	</main>
</div>

<!-- Background gradient effects -->
<div class="pointer-events-none fixed inset-0 z-0 overflow-hidden">
	<div
		class="absolute -left-1/4 -top-1/4 h-[600px] w-[600px] rounded-full bg-[var(--color-aurora-cyan)]/5 blur-[120px]"
	></div>
	<div
		class="absolute -bottom-1/4 -right-1/4 h-[600px] w-[600px] rounded-full bg-[var(--color-aurora-purple)]/5 blur-[120px]"
	></div>
</div>
