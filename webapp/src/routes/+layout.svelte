<script lang="ts">
	import './layout.css';
	import { page } from '$app/state';
	import {
		ChartColumn,
		ClipboardList,
		Database,
		FileCode,
		FileUp,
		Moon,
		Package,
		Play,
		Settings,
		Sparkles,
		TrendingUp,
		Sun,
		ChevronRight,
		ChevronsLeft,
		ChevronsRight,
		AlertTriangle,
		Bug
	} from 'lucide-svelte';
	import { SiGithub } from '@icons-pack/svelte-simple-icons';
	import { goto } from '$app/navigation';
	import { datasetsState, loadDatasets, selectDataset, modelAvailabilityState, checkModelAvailability, themeState, setTheme, toggleTheme, type Theme } from '$lib/stores.svelte';
	import { onMount } from 'svelte';

	let { children } = $props();

	let sidebarCollapsed = $state(false);

	const chartsHref = $derived(
		datasetsState.selectedDatasetId
			? `/charts/${datasetsState.selectedDatasetId}`
			: '/charts'
	);

	const navItems = $derived([
		{ href: '/', label: 'Dashboard', icon: Sparkles },
		{ href: chartsHref, label: 'Charts', icon: ChartColumn },
		{ href: '/benchmark', label: 'Benchmark', icon: Play },
		{ href: '/analysis', label: 'Analysis', icon: TrendingUp },
		{ href: '/rubrics', label: 'Rubrics', icon: ClipboardList },
		{ href: '/errors', label: 'Errors', icon: Bug },
		{ href: '/revisit-export', label: 'Revisit Export', icon: Package },
		{ href: '/revisit-import', label: 'Revisit Import', icon: FileUp },
		{ href: '/settings', label: 'Settings', icon: Settings }
	]);

	let currentPath = $derived(page.url.pathname);

	function toggleSidebar() {
		sidebarCollapsed = !sidebarCollapsed;
		localStorage.setItem('sidebar-collapsed', String(sidebarCollapsed));
	}

	onMount(() => {
		loadDatasets();
		checkModelAvailability();
		const stored = localStorage.getItem('theme') as 'light' | 'dark' | null;
		if (stored) setTheme(stored as Theme);
		sidebarCollapsed = localStorage.getItem('sidebar-collapsed') === 'true';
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

<div class="flex min-h-screen bg-[var(--bg-page)]">
	<!-- Sidebar -->
	<aside
		class="fixed left-0 top-0 z-40 flex h-screen flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-300 ease-in-out {sidebarCollapsed ? 'w-16' : 'w-64'}"
	>
		<!-- Logo -->
		<div class="flex h-16 items-center gap-3 border-b border-[var(--border-subtle)] {sidebarCollapsed ? 'justify-center px-0' : 'px-6'}">
			<div
				class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)]"
			>
				<ChartColumn class="h-5 w-5 text-white" />
			</div>
			{#if !sidebarCollapsed}
				<div class="overflow-hidden">
					<h1 class="text-lg font-semibold text-[var(--text-primary)] whitespace-nowrap">AnnoBench</h1>
					<p class="text-xs text-[var(--text-muted)] whitespace-nowrap">Annotation Benchmark</p>
				</div>
			{/if}
		</div>

		<!-- Navigation -->
		<nav class="flex-1 space-y-1 {sidebarCollapsed ? 'p-2' : 'p-4'}">
			{#each navItems as item}
				{@const isActive = item.href.startsWith('/charts')
					? (currentPath === '/charts' || currentPath.startsWith('/charts/'))
					: (currentPath === item.href || (item.href !== '/' && currentPath.startsWith(item.href)))}
				<a
					href={item.href}
					title={sidebarCollapsed ? item.label : undefined}
					class="group flex items-center rounded-lg text-sm font-medium transition-all
						{sidebarCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2.5'}
						{isActive
						? 'bg-gradient-to-r from-[var(--color-aurora-cyan)]/20 to-transparent text-[var(--color-aurora-cyan)] shadow-[inset_0_0_20px_rgba(0,212,255,0.1)]'
						: 'text-[var(--text-muted)] hover:bg-[var(--bg-input)] hover:text-[var(--text-primary)]'}"
				>
					<item.icon
						class="h-5 w-5 shrink-0 transition-transform group-hover:scale-110
							{isActive ? 'text-[var(--color-aurora-cyan)]' : ''}"
					/>
					{#if !sidebarCollapsed}
						<span class="whitespace-nowrap overflow-hidden">{item.label}</span>
						{#if isActive}
							<ChevronRight class="ml-auto h-4 w-4 text-[var(--color-aurora-cyan)]/50" />
						{/if}
					{/if}
				</a>
			{/each}
		</nav>

		<!-- Model availability warning -->
		{#if !sidebarCollapsed}
			{#if modelAvailabilityState.loading}
				<div class="border-t border-[var(--border-subtle)] px-4 py-3">
					<div class="flex items-center gap-2 rounded-lg bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-muted)]">
						<span class="inline-block h-2 w-2 animate-pulse rounded-full bg-[var(--color-aurora-cyan)]"></span>
						Checking model…
					</div>
				</div>
			{:else if modelAvailabilityState.available === false}
				<div class="border-t border-[var(--border-subtle)] px-4 py-3">
					<div class="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
						<AlertTriangle class="h-4 w-4 shrink-0 text-amber-600" />
						<div>
							<p class="font-medium">Model not available</p>
							{#if modelAvailabilityState.error}
								<p class="mt-0.5 opacity-80">{modelAvailabilityState.error}</p>
							{/if}
							<a href="/settings" class="mt-1 inline-block text-[var(--color-aurora-cyan)] hover:underline">Check Settings</a>
						</div>
					</div>
				</div>
			{/if}
		{:else if modelAvailabilityState.available === false}
			<div class="flex justify-center border-t border-[var(--border-subtle)] py-3">
				<a href="/settings" title="Model not available — check settings">
					<AlertTriangle class="h-5 w-5 text-amber-600" />
				</a>
			</div>
		{/if}

		<!-- Footer -->
		<div class="border-t border-[var(--border-subtle)] {sidebarCollapsed ? 'p-2' : 'p-4'}">
			<button
				type="button"
				onclick={toggleTheme}
				class="mb-2 flex w-full items-center rounded-lg text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-input)] hover:text-[var(--text-primary)]
					{sidebarCollapsed ? 'justify-center px-0 py-2' : 'gap-2 px-3 py-2'}"
				title={themeState.value === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
			>
				{#if themeState.value === 'dark'}
					<Sun class="h-5 w-5 shrink-0" />
					{#if !sidebarCollapsed}<span class="whitespace-nowrap overflow-hidden">Light theme</span>{/if}
				{:else}
					<Moon class="h-5 w-5 shrink-0" />
					{#if !sidebarCollapsed}<span class="whitespace-nowrap overflow-hidden">Dark theme</span>{/if}
				{/if}
			</button>
			<a
				href="https://github.com"
				target="_blank"
				rel="noopener noreferrer"
				class="flex items-center rounded-lg text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-input)] hover:text-[var(--text-primary)]
					{sidebarCollapsed ? 'justify-center px-0 py-2' : 'gap-2 px-3 py-2'}"
				title="View on GitHub"
			>
				<SiGithub size={16} color="currentColor" class="shrink-0" />
				{#if !sidebarCollapsed}<span class="whitespace-nowrap overflow-hidden">View on GitHub</span>{/if}
			</a>

			<!-- Collapse toggle -->
			<button
				type="button"
				onclick={toggleSidebar}
				class="mt-2 flex w-full items-center rounded-lg text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-input)] hover:text-[var(--text-primary)]
					{sidebarCollapsed ? 'justify-center px-0 py-2' : 'gap-2 px-3 py-2'}"
				title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
			>
				{#if sidebarCollapsed}
					<ChevronsRight class="h-5 w-5 shrink-0" />
				{:else}
					<ChevronsLeft class="h-5 w-5 shrink-0" />
					<span class="whitespace-nowrap overflow-hidden">Collapse</span>
				{/if}
			</button>
		</div>
	</aside>

	<!-- Main Content -->
	<main class="flex-1 transition-[margin-left] duration-300 ease-in-out {sidebarCollapsed ? 'ml-16' : 'ml-64'}">
		<!-- Top bar -->
		<header
			class="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/80 px-8 backdrop-blur-xl"
		>
			<div class="flex items-center gap-2 text-sm text-[var(--text-muted)]">
				<FileCode class="h-4 w-4" />
				<span>Chart Annotation Benchmark Visualization</span>
			</div>

			<!-- Dataset selector + theme -->
			<div class="flex items-center gap-4">
				<button
					type="button"
					onclick={toggleTheme}
					class="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-input)] hover:text-[var(--text-primary)]"
					title={themeState.value === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
				>
					{#if themeState.value === 'dark'}
						<Sun class="h-5 w-5" />
					{:else}
						<Moon class="h-5 w-5" />
					{/if}
				</button>
				<div class="flex items-center gap-2">
					<Database class="h-4 w-4 text-[var(--text-muted)]" />
					<span class="text-xs text-[var(--text-muted)]">Dataset:</span>
					{#if datasetsState.loading}
						<span class="text-xs text-[var(--text-muted)] opacity-70">Loading...</span>
					{:else if datasetsState.datasets.length === 0}
						<span class="text-xs text-[var(--text-muted)] opacity-70">No datasets found</span>
					{:else}
						<select
							class="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--color-aurora-cyan)]/50"
							value={datasetsState.selectedDatasetId ?? ''}
						onchange={(e) => {
							const target = e.target as HTMLSelectElement;
							if (target.value) {
								selectDataset(target.value);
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
