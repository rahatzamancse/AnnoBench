<script lang="ts">
	import './layout.css';
	import { page } from '$app/state';
	import {
		ChartColumn,
		ClipboardList,
		Database,
		FileCode,
		FileUp,
		FlaskConical,
		Moon,
		Package,
		Play,
		Settings,
		Sparkles,
		TrendingUp,
		Sun,
		ChevronRight,
		ChevronsLeft,
		Bug
	} from '@lucide/svelte';
	import { SiGithub } from '@icons-pack/svelte-simple-icons';
	import { goto } from '$app/navigation';
	import {
		datasetsState,
		loadDatasets,
		selectDataset,
		themeState,
		setTheme,
		toggleTheme,
		type Theme
	} from '$lib/stores.svelte';
	import { onMount } from 'svelte';

	let { children } = $props();

	let sidebarCollapsed = $state(false);

	const chartsHref = $derived(
		datasetsState.selectedDatasetId ? `/charts/${datasetsState.selectedDatasetId}` : '/charts'
	);

	const navItems = $derived([
		{ href: '/', label: 'Dashboard', icon: Sparkles },
		{ href: chartsHref, label: 'Charts', icon: ChartColumn },
		{ href: '/benchmark', label: 'Benchmark', icon: Play },
		{ href: '/playground', label: 'Playground', icon: FlaskConical },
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
		class="layout-sidebar fixed top-0 left-0 z-40 flex h-screen flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] {sidebarCollapsed
			? 'w-16'
			: 'w-50'}"
		data-collapsed={sidebarCollapsed ? 'true' : 'false'}
	>
		<!-- Logo -->
		<div
			class="sidebar-logo-header flex h-16 items-center border-b border-[var(--border-subtle)] {sidebarCollapsed
				? 'justify-center gap-0 px-0'
				: 'justify-start gap-3 px-5'}"
		>
			<div
				class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)]"
			>
				<ChartColumn class="h-5 w-5 text-white" />
			</div>
			<div
				class="sidebar-label-rail min-w-0 overflow-hidden {sidebarCollapsed
					? 'pointer-events-none max-w-0 flex-none -translate-x-2 opacity-0'
					: 'max-w-[13rem] flex-1 translate-x-0 opacity-100'}"
			>
				<div class="overflow-hidden whitespace-nowrap">
					<h1 class="text-lg font-semibold text-[var(--text-primary)]">AnnoBench</h1>
					<p class="text-xs text-[var(--text-muted)]">Annotation Benchmark</p>
				</div>
			</div>
		</div>

		<!-- Navigation -->
		<nav class="layout-sidebar-nav flex-1 space-y-1 {sidebarCollapsed ? 'p-2' : 'p-4'}">
			{#each navItems as item, i}
				{@const isActive = item.href.startsWith('/charts')
					? currentPath === '/charts' || currentPath.startsWith('/charts/')
					: currentPath === item.href || (item.href !== '/' && currentPath.startsWith(item.href))}
				<a
					href={item.href}
					title={sidebarCollapsed ? item.label : undefined}
					class="group flex items-center rounded-lg text-sm font-medium transition-colors duration-200
						{sidebarCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2.5'}
						{isActive
						? 'bg-gradient-to-r from-[var(--color-aurora-cyan)]/20 to-transparent text-[var(--color-aurora-cyan)] shadow-[inset_0_0_20px_rgba(0,212,255,0.1)]'
						: 'text-[var(--text-muted)] hover:bg-[var(--bg-input)] hover:text-[var(--text-primary)]'}"
				>
					<item.icon
						class="h-5 w-5 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110
							{sidebarCollapsed ? 'scale-[1.02]' : 'scale-100'}
							{isActive ? 'text-[var(--color-aurora-cyan)]' : ''}"
					/>
					<div
						class="sidebar-label-rail sidebar-nav-label-rail flex min-w-0 items-center gap-2 overflow-hidden {sidebarCollapsed
							? 'pointer-events-none max-w-0 flex-none -translate-x-2 opacity-0'
							: 'max-w-[12rem] min-w-0 flex-1 translate-x-0 opacity-100'}"
						style="--nav-i: {i}"
					>
						<span class="truncate">{item.label}</span>
						{#if isActive}
							<ChevronRight class="ml-auto h-4 w-4 shrink-0 text-[var(--color-aurora-cyan)]/50" />
						{/if}
					</div>
				</a>
			{/each}
		</nav>

		<!-- Footer -->
		<div
			class="layout-sidebar-footer border-t border-[var(--border-subtle)] {sidebarCollapsed
				? 'p-2'
				: 'p-4'}"
		>
			<button
				type="button"
				onclick={toggleTheme}
				class="mb-2 flex w-full items-center rounded-lg text-sm font-medium text-[var(--text-muted)] transition-colors duration-200 hover:bg-[var(--bg-input)] hover:text-[var(--text-primary)]
					{sidebarCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2.5'}"
				title={themeState.value === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
			>
				{#if themeState.value === 'dark'}
					<Sun class="h-5 w-5 shrink-0" />
				{:else}
					<Moon class="h-5 w-5 shrink-0" />
				{/if}
				<div
					class="sidebar-label-rail flex min-w-0 items-center overflow-hidden {sidebarCollapsed
						? 'pointer-events-none max-w-0 flex-none -translate-x-2 opacity-0'
						: 'max-w-[12rem] min-w-0 flex-1 translate-x-0 opacity-100'}"
				>
					<span class="truncate">
						{themeState.value === 'dark' ? 'Light theme' : 'Dark theme'}
					</span>
				</div>
			</button>
			<a
				href="https://github.com"
				target="_blank"
				rel="noopener noreferrer"
				class="flex w-full items-center rounded-lg text-sm font-medium text-[var(--text-muted)] transition-colors duration-200 hover:bg-[var(--bg-input)] hover:text-[var(--text-primary)]
					{sidebarCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2.5'}"
				title="View on GitHub"
			>
				<SiGithub size={20} color="currentColor" class="h-5 w-5 shrink-0" />
				<div
					class="sidebar-label-rail flex min-w-0 items-center overflow-hidden {sidebarCollapsed
						? 'pointer-events-none max-w-0 flex-none -translate-x-2 opacity-0'
						: 'max-w-[12rem] min-w-0 flex-1 translate-x-0 opacity-100'}"
				>
					<span class="truncate">View on GitHub</span>
				</div>
			</a>

			<!-- Collapse toggle -->
			<button
				type="button"
				onclick={toggleSidebar}
				class="mt-2 flex w-full items-center rounded-lg text-sm font-medium text-[var(--text-muted)] transition-colors duration-200 hover:bg-[var(--bg-input)] hover:text-[var(--text-primary)]
					{sidebarCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2.5'}"
				title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
			>
				<ChevronsLeft class="sidebar-collapse-icon h-5 w-5 shrink-0" />
				<div
					class="sidebar-label-rail flex min-w-0 items-center overflow-hidden {sidebarCollapsed
						? 'pointer-events-none max-w-0 flex-none -translate-x-2 opacity-0'
						: 'max-w-[12rem] min-w-0 flex-1 translate-x-0 opacity-100'}"
				>
					<span class="truncate">Collapse</span>
				</div>
			</button>
		</div>
	</aside>

	<!-- Main Content -->
	<main class="layout-main flex-1 {sidebarCollapsed ? 'ml-16' : 'ml-50'}">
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
							class="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm text-[var(--text-primary)] transition-colors outline-none focus:border-[var(--color-aurora-cyan)]/50"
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
		class="absolute -top-1/4 -left-1/4 h-[600px] w-[600px] rounded-full bg-[var(--color-aurora-cyan)]/5 blur-[120px]"
	></div>
	<div
		class="absolute -right-1/4 -bottom-1/4 h-[600px] w-[600px] rounded-full bg-[var(--color-aurora-purple)]/5 blur-[120px]"
	></div>
</div>
