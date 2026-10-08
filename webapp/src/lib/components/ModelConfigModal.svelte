<script lang="ts">
	import {
		X,
		Eye,
		EyeOff,
		Server,
		Key,
		Thermometer,
		Hash,
		Zap,
		Clock,
		Image,
		CheckCircle,
		Loader2
	} from '@lucide/svelte';
	import {
		checkModelAvailability,
		providersState,
		loadProviders,
		loadDynamicModels,
		loadRasterPricing,
		catalogKey,
		dynamicModelsState,
		DEFAULT_LLM_CONFIG,
		type LLMConfig,
		type ProviderMeta,
		type ProviderModel,
		type ProviderRasterGenModel
	} from '#lib/stores.svelte.js';
	import DynamicModelPicker from './DynamicModelPicker.svelte';

	interface Props {
		config: LLMConfig | null;
		onSave: (config: LLMConfig) => void;
		onCancel: () => void;
	}

	let { config, onSave, onCancel }: Props = $props();

	function initDraft(): LLMConfig {
		return { ...(config ?? DEFAULT_LLM_CONFIG) };
	}
	let draft = $state<LLMConfig>(initDraft());
	let showApiKey = $state(false);
	let checking = $state(false);
	let checkResult = $state<{ available: boolean; error: string | null } | null>(null);

	$effect(() => {
		if (providersState.providers.length === 0) loadProviders();
	});

	const currentProviderMeta = $derived(
		providersState.providers.find((p) => p.id === draft.provider)
	);
	const currentModels = $derived(currentProviderMeta?.models ?? []);
	const currentRasterGenModels = $derived(currentProviderMeta?.raster_generation_models ?? []);
	const providerHasRasterGen = $derived(
		(currentProviderMeta?.raster_generation_models?.length ?? 0) > 0
	);
	const isDynamic = $derived(!!currentProviderMeta?.dynamic_models);
	const catalog = $derived(dynamicModelsState[catalogKey(draft.provider, draft.base_url)]);

	$effect(() => {
		if (!isDynamic) return;
		const provider = draft.provider;
		const apiKey = draft.api_key;
		const baseUrl = draft.base_url;
		const handle = setTimeout(() => {
			loadDynamicModels(provider, apiKey, baseUrl);
		}, 300);
		return () => clearTimeout(handle);
	});

	$effect(() => {
		if (!isDynamic || !draft.supports_raster_generation || !draft.raster_generation_model) return;
		const provider = draft.provider;
		const model = draft.raster_generation_model;
		const apiKey = draft.api_key;
		const baseUrl = draft.base_url;
		const handle = setTimeout(() => {
			loadRasterPricing(provider, model, apiKey, baseUrl);
		}, 300);
		return () => clearTimeout(handle);
	});

	function handleProviderChange(e: Event) {
		const prov = (e.target as HTMLSelectElement).value;
		const meta = providersState.providers.find((p) => p.id === prov);
		if (meta) {
			draft.provider = meta.id;
			draft.model_name = meta.default_model;
			draft.supports_raster_generation = meta.dynamic_models
				? Boolean(meta.default_raster_generation_model)
				: (meta.raster_generation_models?.length ?? 0) > 0;
			draft.raster_generation_model = meta.default_raster_generation_model ?? '';
			draft.supports_vision = meta.dynamic_models
				? false
				: (meta.models.find((m) => m.value === meta.default_model)?.vision ?? false);
		}
		checkResult = null;
	}

	function handleModelChange(e: Event) {
		draft.model_name = (e.target as HTMLSelectElement).value;
		updateVisionSupport();
		checkResult = null;
	}

	function handleDynamicModel(value: string, model: ProviderModel | ProviderRasterGenModel | null) {
		draft.model_name = value;
		if (model && 'vision' in model) draft.supports_vision = model.vision;
		checkResult = null;
	}

	function handleRasterModel(value: string) {
		draft.raster_generation_model = value;
	}

	function updateVisionSupport() {
		const model = currentModels.find((m) => m.value === draft.model_name);
		if (model) draft.supports_vision = model.vision;
	}

	async function handleCheck() {
		checking = true;
		checkResult = null;
		checkResult = await checkModelAvailability(draft);
		checking = false;
	}

	function handleSave() {
		onSave({ ...draft });
	}

	function apiKeyPlaceholder(meta: ProviderMeta | undefined): string {
		return meta?.api_key_placeholder ?? 'sk-...';
	}

	function apiKeyEnvName(meta: ProviderMeta | undefined): string {
		return meta?.api_key_env ?? 'API_KEY';
	}

	function baseUrlPlaceholder(meta: ProviderMeta | undefined): string {
		return meta?.base_url_placeholder ?? '';
	}
</script>

<div
	class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
	role="dialog"
>
	<div
		class="glass mx-4 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border-strong)] p-6 shadow-2xl"
	>
		<div class="mb-6 flex items-center justify-between">
			<div class="flex items-center gap-3">
				<div
					class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/20"
				>
					<Server class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
				</div>
				<div>
					<h3 class="text-lg font-semibold text-[var(--text-primary)]">
						{config ? 'Edit Model' : 'Add Model'}
					</h3>
					<p class="text-xs text-[var(--text-muted)]">Configure LLM provider and parameters</p>
				</div>
			</div>
			<button
				onclick={onCancel}
				class="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
			>
				<X class="h-5 w-5" />
			</button>
		</div>

		{#if providersState.loading}
			<p class="text-sm text-[var(--text-muted)]">Loading providers...</p>
		{:else if providersState.error}
			<p class="text-sm text-red-400">{providersState.error}</p>
		{:else}
			<div class="space-y-5">
				<!-- Provider -->
				<div>
					<label for="mcm-provider" class="mb-1 block text-sm font-medium text-[var(--text-muted)]"
						>Provider</label
					>
					<select
						id="mcm-provider"
						value={draft.provider}
						onchange={handleProviderChange}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2.5 text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)] focus:ring-1 focus:ring-[var(--color-aurora-cyan)] focus:outline-none"
					>
						{#each providersState.providers as p}
							<option value={p.id}>{p.label}</option>
						{/each}
					</select>
				</div>

				<!-- Model -->
				<div>
					<label for="mcm-model" class="mb-1 block text-sm font-medium text-[var(--text-muted)]"
						>Model</label
					>
					{#if isDynamic}
						<DynamicModelPicker
							id="mcm-model"
							models={catalog?.models ?? []}
							value={draft.model_name}
							loading={catalog?.loading ?? false}
							error={catalog?.error}
							placeholder="provider/model"
							mode="text"
							onChange={handleDynamicModel}
							onRefresh={() =>
								loadDynamicModels(draft.provider, draft.api_key, draft.base_url, true)}
						/>
					{:else}
						<select
							id="mcm-model"
							value={draft.model_name}
							onchange={handleModelChange}
							class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2.5 text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)] focus:ring-1 focus:ring-[var(--color-aurora-cyan)] focus:outline-none"
						>
							{#each currentModels as model}
								<option value={model.value}>
									{model.label}{model.vision ? ' (Vision)' : ''}
								</option>
							{/each}
						</select>
					{/if}
				</div>

				<div class="flex items-center justify-between rounded-lg bg-[var(--bg-input)] px-4 py-2.5">
					<div class="flex items-center gap-3">
						<div
							class="flex h-7 w-7 items-center justify-center rounded-lg {draft.supports_vision
								? 'bg-green-500/20'
								: 'bg-red-500/20'}"
						>
							<Zap
								class="h-3.5 w-3.5 {draft.supports_vision ? 'text-green-400' : 'text-red-400'}"
							/>
						</div>
						<p class="text-sm text-[var(--text-primary)]">
							{draft.supports_vision ? 'Vision supported' : 'No vision support'}
						</p>
					</div>
					{#if isDynamic}
						<label class="relative inline-flex cursor-pointer items-center">
							<input type="checkbox" bind:checked={draft.supports_vision} class="peer sr-only" />
							<div
								class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] peer-checked:bg-green-500/50 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:bg-green-400"
							></div>
						</label>
					{/if}
				</div>

				<!-- Image generation toggle -->
				<div class="flex items-center justify-between rounded-lg bg-[var(--bg-input)] px-4 py-2.5">
					<div class="flex items-center gap-3">
						<div
							class="flex h-7 w-7 items-center justify-center rounded-lg {draft.supports_raster_generation
								? 'bg-purple-500/20'
								: 'bg-[var(--bg-hover)]'}"
						>
							<Image
								class="h-3.5 w-3.5 {draft.supports_raster_generation
									? 'text-purple-400'
									: 'text-[var(--text-muted)]'}"
							/>
						</div>
						<p class="text-sm text-[var(--text-primary)]">Image generation</p>
					</div>
					<label class="relative inline-flex cursor-pointer items-center">
						<input
							type="checkbox"
							bind:checked={draft.supports_raster_generation}
							class="peer sr-only"
						/>
						<div
							class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] peer-checked:bg-purple-500/50 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:bg-purple-400"
						></div>
					</label>
				</div>

				{#if draft.supports_raster_generation && (isDynamic || (providerHasRasterGen && currentRasterGenModels.length > 0))}
					<div class="grid grid-cols-2 gap-3">
						<div class={isDynamic ? 'col-span-2' : ''}>
							<label for="mcm-raster-model" class="mb-1 block text-xs text-[var(--text-muted)]"
								>Image gen model</label
							>
							{#if isDynamic}
								<DynamicModelPicker
									id="mcm-raster-model"
									models={catalog?.rasterModels ?? []}
									value={draft.raster_generation_model}
									loading={catalog?.loading ?? false}
									error={null}
									placeholder="image model id"
									mode="raster"
									onChange={(value) => handleRasterModel(value)}
									onRefresh={() =>
										loadDynamicModels(draft.provider, draft.api_key, draft.base_url, true)}
								/>
							{:else}
								<select
									id="mcm-raster-model"
									bind:value={draft.raster_generation_model}
									class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-purple-500 focus:outline-none"
								>
									{#each currentRasterGenModels as rasterModel}
										<option value={rasterModel.value}>{rasterModel.label}</option>
									{/each}
								</select>
							{/if}
						</div>
						<div>
							<label for="mcm-raster-quality" class="mb-1 block text-xs text-[var(--text-muted)]"
								>Quality</label
							>
							<select
								id="mcm-raster-quality"
								bind:value={draft.raster_generation_quality}
								class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-purple-500 focus:outline-none"
							>
								<option value="low">Low</option>
								<option value="medium">Medium</option>
								<option value="high">High</option>
							</select>
						</div>
					</div>
				{/if}

				<!-- Authentication -->
				{#if currentProviderMeta?.api_key_env}
					<div>
						<label
							for="mcm-api-key"
							class="mb-1 block text-sm font-medium text-[var(--text-muted)]"
						>
							<Key class="mr-1 inline h-3.5 w-3.5" />API Key
						</label>
						<div class="relative">
							<input
								id="mcm-api-key"
								type={showApiKey ? 'text' : 'password'}
								bind:value={draft.api_key}
								placeholder={apiKeyPlaceholder(currentProviderMeta)}
								class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2.5 pr-12 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--color-aurora-cyan)] focus:outline-none"
							/>
							<button
								type="button"
								onclick={() => (showApiKey = !showApiKey)}
								class="absolute top-1/2 right-3 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
							>
								{#if showApiKey}<EyeOff class="h-4 w-4" />{:else}<Eye class="h-4 w-4" />{/if}
							</button>
						</div>
						<p class="mt-1 text-xs text-[var(--text-muted)]">
							Leave empty to use <code class="rounded bg-[var(--bg-hover)] px-1"
								>{apiKeyEnvName(currentProviderMeta)}</code
							> env variable.
						</p>
					</div>
				{/if}

				<div>
					<label for="mcm-base-url" class="mb-1 block text-sm font-medium text-[var(--text-muted)]"
						>Base URL <span class="text-[var(--text-muted)]">(optional)</span></label
					>
					<input
						id="mcm-base-url"
						type="url"
						bind:value={draft.base_url}
						placeholder={baseUrlPlaceholder(currentProviderMeta)}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2.5 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--color-aurora-cyan)] focus:outline-none"
					/>
				</div>

				<!-- Parameters -->
				<div class="grid grid-cols-3 gap-3">
					<div>
						<label
							for="mcm-temp"
							class="mb-1 flex items-center justify-between text-xs text-[var(--text-muted)]"
						>
							<span><Thermometer class="mr-0.5 inline h-3 w-3" />Temperature</span>
							<span class="font-mono text-[var(--color-aurora-cyan)]"
								>{draft.temperature.toFixed(1)}</span
							>
						</label>
						<input
							id="mcm-temp"
							type="range"
							min="0"
							max="2"
							step="0.1"
							bind:value={draft.temperature}
							class="w-full accent-[var(--color-aurora-cyan)]"
						/>
					</div>
					<div>
						<label for="mcm-tokens" class="mb-1 block text-xs text-[var(--text-muted)]">
							<Hash class="mr-0.5 inline h-3 w-3" />Max Tokens
						</label>
						<input
							id="mcm-tokens"
							type="number"
							min="100"
							max="128000"
							step="100"
							bind:value={draft.max_tokens}
							class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)] focus:outline-none"
						/>
					</div>
					<div>
						<label for="mcm-timeout" class="mb-1 block text-xs text-[var(--text-muted)]">
							<Clock class="mr-0.5 inline h-3 w-3" />Timeout (s)
						</label>
						<input
							id="mcm-timeout"
							type="number"
							min="60"
							max="3600"
							step="60"
							bind:value={draft.timeout}
							class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)] focus:outline-none"
						/>
					</div>
				</div>

				<!-- Check Availability -->
				{#if checkResult}
					<div
						class="rounded-lg px-4 py-2.5 text-sm {checkResult.available
							? 'bg-green-500/10 text-green-400'
							: 'bg-red-500/10 text-red-400'}"
					>
						{#if checkResult.available}
							<CheckCircle class="mr-1 inline h-4 w-4" />Model available
						{:else}
							{checkResult.error ?? 'Model not reachable'}
						{/if}
					</div>
				{/if}
			</div>
		{/if}

		<!-- Footer -->
		<div class="mt-6 flex items-center justify-between">
			<button
				onclick={handleCheck}
				disabled={checking}
				class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
			>
				{#if checking}
					<Loader2 class="h-4 w-4 animate-spin" />
				{:else}
					<Zap class="h-4 w-4" />
				{/if}
				Check Availability
			</button>
			<div class="flex items-center gap-3">
				<button
					onclick={onCancel}
					class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
				>
					Cancel
				</button>
				<button
					onclick={handleSave}
					class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-5 py-2 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-105"
				>
					{config ? 'Save Changes' : 'Add Model'}
				</button>
			</div>
		</div>
	</div>
</div>
