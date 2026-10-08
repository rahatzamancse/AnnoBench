<script lang="ts">
	import { onMount } from 'svelte';
	import { X, Play, Eye, EyeOff, Zap, Server, Thermometer, CircleAlert } from '@lucide/svelte';
	import type { LLMConfig, ProviderModel, ProviderRasterGenModel } from '#lib/stores.svelte.js';
	import {
		vlmJudgeState,
		providersState,
		loadProviders,
		loadDynamicModels,
		catalogKey,
		dynamicModelsState
	} from '#lib/stores.svelte.js';
	import DynamicModelPicker from './DynamicModelPicker.svelte';

	interface Props {
		onConfirm: (config: LLMConfig) => void;
		onCancel: () => void;
		hasAnnotationTasks: boolean;
	}

	let { onConfirm, onCancel, hasAnnotationTasks }: Props = $props();

	onMount(() => {
		loadProviders();
	});

	const last = vlmJudgeState.lastConfig;
	const defaultProvider = providersState.providers[0];

	let provider = $state(
		last?.provider && providersState.providers.some((p) => p.id === last.provider)
			? last.provider
			: (defaultProvider?.id ?? '')
	);
	let modelName = $state(last?.model_name ?? defaultProvider?.default_model ?? '');

	$effect(() => {
		const list = providersState.providers;
		if (list.length === 0) return;
		const inList = list.some((p) => p.id === provider);
		if (!provider || !inList) {
			const first = list[0];
			provider = first.id;
			modelName = first.default_model;
		}
	});
	let apiKey = $state(last?.api_key ?? '');
	let baseUrl = $state(last?.base_url ?? '');
	let temperature = $state(last?.temperature ?? 0.1);
	let showApiKey = $state(false);
	let supportsVisionChoice = $state(last?.supports_vision ?? false);

	const currentProviderMeta = $derived(providersState.providers.find((p) => p.id === provider));
	const currentModels = $derived(currentProviderMeta?.models ?? []);
	const isDynamic = $derived(!!currentProviderMeta?.dynamic_models);
	const catalog = $derived(dynamicModelsState[catalogKey(provider, baseUrl)]);
	const supportsVision = $derived(
		isDynamic
			? supportsVisionChoice
			: (currentModels.find((model) => model.value === modelName)?.vision ?? false)
	);
	const showVisionWarning = $derived(hasAnnotationTasks && !supportsVision);
	const needsApiKey = $derived((currentProviderMeta?.api_key_env?.length ?? 0) > 0);

	$effect(() => {
		if (!isDynamic) return;
		const chosen = provider;
		const key = apiKey;
		const url = baseUrl;
		const handle = setTimeout(() => {
			loadDynamicModels(chosen, key, url);
		}, 300);
		return () => clearTimeout(handle);
	});

	function handleProviderChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		const meta = providersState.providers.find((p) => p.id === target.value);
		if (meta) {
			provider = meta.id;
			modelName = meta.default_model;
			if (!meta.dynamic_models) {
				supportsVisionChoice =
					meta.models.find((m) => m.value === meta.default_model)?.vision ?? false;
			}
		}
	}

	function handleModelChange(e: Event) {
		modelName = (e.target as HTMLSelectElement).value;
	}

	function handleDynamicModel(value: string, model: ProviderModel | ProviderRasterGenModel | null) {
		modelName = value;
		if (model && 'vision' in model) supportsVisionChoice = model.vision;
	}

	function handleConfirm() {
		const config: LLMConfig = {
			provider,
			model_name: modelName,
			api_key: apiKey || undefined,
			base_url: baseUrl || undefined,
			supports_vision: supportsVision,
			supports_raster_generation: false,
			raster_generation_model: '',
			raster_generation_quality: 'high',
			temperature,
			max_tokens: 8192,
			timeout: 1800
		};
		onConfirm(config);
	}
</script>

<div
	class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
	role="dialog"
>
	<div
		class="glass mx-4 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-strong)] p-6 shadow-2xl"
	>
		<!-- Header -->
		<div class="mb-6 flex items-center justify-between">
			<div class="flex items-center gap-3">
				<div
					class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-amber)]/20"
				>
					<Zap class="h-5 w-5 text-[var(--color-aurora-amber)]" />
				</div>
				<div>
					<h3 class="text-lg font-semibold text-[var(--text-primary)]">Run VLM Judge</h3>
					<p class="text-xs text-[var(--text-muted)]">
						Configure the VLM that will score the results
					</p>
				</div>
			</div>
			<button
				onclick={onCancel}
				class="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
			>
				<X class="h-5 w-5" />
			</button>
		</div>

		<div class="space-y-5">
			{#if providersState.loading}
				<p class="text-sm text-[var(--text-secondary)]">Loading providers…</p>
			{:else if providersState.error}
				<p class="text-sm text-red-400">{providersState.error}</p>
			{:else}
				<!-- Provider -->
				<div>
					<label
						for="vlm-provider"
						class="mb-1.5 flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]"
					>
						<Server class="h-3.5 w-3.5" />
						Provider
					</label>
					<select
						id="vlm-provider"
						value={provider}
						onchange={handleProviderChange}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--color-aurora-amber)]/50 focus:ring-1 focus:ring-[var(--color-aurora-amber)]/50 focus:outline-none"
					>
						{#each providersState.providers as p}
							<option value={p.id}>{p.label}</option>
						{/each}
					</select>
				</div>

				<!-- Model -->
				<div>
					<label
						for="vlm-model"
						class="mb-1.5 block text-sm font-medium text-[var(--text-secondary)]">Model</label
					>
					{#if isDynamic}
						<DynamicModelPicker
							id="vlm-model"
							models={catalog?.models ?? []}
							value={modelName}
							loading={catalog?.loading ?? false}
							error={catalog?.error}
							placeholder="provider/model"
							mode="text"
							onChange={handleDynamicModel}
							onRefresh={() => loadDynamicModels(provider, apiKey, baseUrl, true)}
						/>
					{:else}
						<select
							id="vlm-model"
							value={modelName}
							onchange={handleModelChange}
							class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--color-aurora-amber)]/50 focus:ring-1 focus:ring-[var(--color-aurora-amber)]/50 focus:outline-none"
						>
							{#each currentModels as m}
								<option value={m.value}>{m.label}{m.vision ? ' (Vision)' : ''}</option>
							{/each}
						</select>
					{/if}
				</div>

				<div
					class="flex items-center justify-between gap-3 rounded-lg bg-[var(--bg-input)] px-3 py-2.5"
				>
					<div class="flex items-center gap-3">
						<div
							class="flex h-7 w-7 items-center justify-center rounded-lg {supportsVision
								? 'bg-green-500/20'
								: 'bg-red-500/20'}"
						>
							<Zap class="h-3.5 w-3.5 {supportsVision ? 'text-green-400' : 'text-red-400'}" />
						</div>
						<div>
							<p class="text-xs font-medium text-[var(--text-primary)]">Vision Support</p>
							<p class="text-[10px] text-[var(--text-muted)]">
								{supportsVision ? 'Can analyze images' : 'Text only — cannot analyze images'}
							</p>
						</div>
					</div>
					{#if isDynamic}
						<label class="relative inline-flex cursor-pointer items-center">
							<input type="checkbox" bind:checked={supportsVisionChoice} class="peer sr-only" />
							<div
								class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] peer-checked:bg-green-500/50 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:bg-green-400"
							></div>
						</label>
					{/if}
				</div>

				<!-- Vision warning for annotation tasks -->
				{#if showVisionWarning}
					<div
						class="flex items-start gap-2.5 rounded-lg border border-[var(--color-aurora-amber)]/30 bg-[var(--color-aurora-amber)]/10 p-3"
					>
						<CircleAlert class="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--color-aurora-amber)]" />
						<div>
							<p class="text-xs font-medium text-[var(--color-aurora-amber)]">
								Vision required for annotation tasks
							</p>
							<p class="mt-0.5 text-[10px] text-[var(--color-aurora-amber)]/70">
								This benchmark contains annotation tasks with images. A vision model is recommended
								for accurate scoring. Text-only tasks will still be judged correctly.
							</p>
						</div>
					</div>
				{/if}

				<!-- API Key -->
				{#if needsApiKey}
					<div>
						<label
							for="vlm-api-key"
							class="mb-1.5 block text-sm font-medium text-[var(--text-secondary)]">API Key</label
						>
						<div class="relative">
							<input
								id="vlm-api-key"
								type={showApiKey ? 'text' : 'password'}
								bind:value={apiKey}
								placeholder={currentProviderMeta?.api_key_placeholder ?? 'sk-...'}
								class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 pr-10 text-sm text-[var(--text-primary)] placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-amber)]/50 focus:ring-1 focus:ring-[var(--color-aurora-amber)]/50 focus:outline-none"
							/>
							<button
								type="button"
								onclick={() => (showApiKey = !showApiKey)}
								class="absolute top-1/2 right-2.5 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
							>
								{#if showApiKey}
									<EyeOff class="h-4 w-4" />
								{:else}
									<Eye class="h-4 w-4" />
								{/if}
							</button>
						</div>
						<p class="mt-1 text-[10px] text-[var(--text-muted)]">
							Leave empty to use <code
								class="rounded bg-[var(--bg-input)] px-1 text-[var(--text-secondary)]"
								>{currentProviderMeta?.api_key_env ?? 'API_KEY'}</code
							> from environment
						</p>
					</div>
				{/if}

				<!-- Base URL -->
				<div>
					<label
						for="vlm-base-url"
						class="mb-1.5 block text-sm font-medium text-[var(--text-secondary)]"
					>
						Base URL <span class="text-[var(--text-muted)]">(optional)</span>
					</label>
					<input
						id="vlm-base-url"
						type="url"
						bind:value={baseUrl}
						placeholder={currentProviderMeta?.base_url_placeholder ?? ''}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-amber)]/50 focus:ring-1 focus:ring-[var(--color-aurora-amber)]/50 focus:outline-none"
					/>
				</div>

				<!-- Temperature -->
				<div>
					<div class="mb-1.5 flex items-center justify-between">
						<label
							for="vlm-temp"
							class="flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]"
						>
							<Thermometer class="h-3.5 w-3.5" />
							Temperature
						</label>
						<span class="font-mono text-xs text-[var(--color-aurora-amber)]"
							>{temperature.toFixed(2)}</span
						>
					</div>
					<input
						id="vlm-temp"
						type="range"
						min="0"
						max="2"
						step="0.1"
						bind:value={temperature}
						class="w-full accent-[var(--color-aurora-amber)]"
					/>
					<div class="mt-0.5 flex justify-between text-[10px] text-[var(--text-muted)]">
						<span>Deterministic</span>
						<span>Creative</span>
					</div>
				</div>
			{/if}
		</div>

		<!-- Footer -->
		<div class="mt-6 flex items-center justify-end gap-3">
			<button
				onclick={onCancel}
				class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
			>
				Cancel
			</button>
			<button
				onclick={handleConfirm}
				class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-amber)] to-[var(--color-aurora-pink)] px-5 py-2 text-sm font-medium text-white transition-all hover:scale-105"
			>
				<Play class="h-4 w-4" />
				Run VLM Judge
			</button>
		</div>
	</div>
</div>
