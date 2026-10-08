<script lang="ts">
	import { Loader2, RefreshCw } from '@lucide/svelte';
	import type { ProviderModel, ProviderRasterGenModel } from '#lib/stores.svelte.js';

	type CatalogModel = ProviderModel | ProviderRasterGenModel;

	interface Props {
		id: string;
		models: CatalogModel[];
		value: string;
		loading?: boolean;
		error?: string | null;
		placeholder?: string;
		mode: 'text' | 'raster';
		onChange: (value: string, model: CatalogModel | null) => void;
		onRefresh?: () => void;
	}

	let {
		id,
		models,
		value,
		loading = false,
		error = null,
		placeholder = 'Model id',
		mode,
		onChange,
		onRefresh
	}: Props = $props();

	let open = $state(false);

	const filtered = $derived.by(() => {
		const q = value.trim().toLowerCase();
		const list = q
			? models.filter(
					(model) => model.value.toLowerCase().includes(q) || model.label.toLowerCase().includes(q)
				)
			: models;
		return list.slice(0, 40);
	});

	function matchFor(next: string): CatalogModel | null {
		return models.find((model) => model.value === next) ?? null;
	}

	function commit(next: string) {
		const trimmed = next.trim();
		onChange(trimmed, matchFor(trimmed));
		open = false;
	}

	function textPrice(model: CatalogModel): string | null {
		if (!('vision' in model) || !model.pricing) return null;
		return `$${model.pricing.input_per_1m} / $${model.pricing.output_per_1m} per 1M`;
	}

	function rasterPrice(model: CatalogModel): string | null {
		if (!('edits' in model) || !model.pricing?.high) return null;
		const amount = model.pricing.high['1024x1024'];
		if (amount == null) return null;
		return `$${amount < 0.01 ? amount.toFixed(4) : amount.toFixed(3)} / image`;
	}
</script>

<div class="relative">
	<div class="flex gap-2">
		<input
			{id}
			type="text"
			role="combobox"
			aria-expanded={open}
			aria-controls="{id}-list"
			aria-autocomplete="list"
			{value}
			{placeholder}
			onfocus={() => (open = true)}
			oninput={(event) => {
				open = true;
				const next = event.currentTarget.value;
				onChange(next, matchFor(next));
			}}
			onkeydown={(event) => {
				if (event.key === 'Enter') {
					event.preventDefault();
					commit(event.currentTarget.value);
				} else if (event.key === 'Escape') {
					open = false;
				}
			}}
			onblur={(event) => commit(event.currentTarget.value)}
			class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2.5 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--color-aurora-cyan)] focus:outline-none"
		/>
		{#if onRefresh}
			<button
				type="button"
				onclick={onRefresh}
				disabled={loading}
				title="Reload models"
				class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50"
			>
				{#if loading}
					<Loader2 class="h-4 w-4 animate-spin" />
				{:else}
					<RefreshCw class="h-4 w-4" />
				{/if}
			</button>
		{/if}
	</div>

	{#if open && filtered.length > 0}
		<ul
			id="{id}-list"
			role="listbox"
			class="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-xl"
		>
			{#each filtered as model (model.value)}
				<li>
					<button
						type="button"
						role="option"
						aria-selected={model.value === value}
						onmousedown={(event) => event.preventDefault()}
						onclick={() => commit(model.value)}
						class="flex w-full flex-col items-start gap-0.5 bg-[var(--bg-elevated)] px-3 py-2 text-left hover:bg-[color-mix(in_srgb,var(--text-primary)_12%,var(--bg-elevated))]"
					>
						<span class="text-sm text-[var(--text-primary)]">
							{model.label}
							{#if mode === 'text' && 'vision' in model && model.vision}
								<span class="text-xs text-green-400">Vision</span>
							{/if}
							{#if mode === 'raster' && 'edits' in model && model.edits === false}
								<span class="text-xs text-[var(--color-aurora-amber)]">text-to-image only</span>
							{/if}
						</span>
						<span class="font-mono text-[10px] text-[var(--text-muted)]">
							{model.value}
							{#if mode === 'text' && textPrice(model)}
								· {textPrice(model)}
							{:else if mode === 'raster' && rasterPrice(model)}
								· {rasterPrice(model)}
							{/if}
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}

	{#if error}
		<p class="mt-1 text-xs text-red-400">{error}</p>
	{:else if loading && models.length === 0}
		<p class="mt-1 text-xs text-[var(--text-muted)]">Loading models…</p>
	{/if}
</div>
