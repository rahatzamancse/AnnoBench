<script lang="ts">
	import { onMount } from 'svelte';
	import { Eye, EyeOff, Save, RefreshCw, Server, Key, Thermometer, Hash, Zap, Clock, Image, User } from 'lucide-svelte';
	import {
		llmConfigState,
		checkModelAvailability,
		providersState,
		loadProviders,
		participantState,
		setUserKey,
		initParticipantId,
		type ProviderMeta
	} from '$lib/stores.svelte';

	let showApiKey = $state(false);
	let saved = $state(false);

	onMount(() => {
		initParticipantId();
		loadProviders().then(() => {
			const list = providersState.providers;
			if (list.length > 0 && !list.find((p) => p.id === llmConfigState.provider)) {
				const first = list[0];
				llmConfigState.provider = first.id;
				llmConfigState.model_name = first.default_model;
				llmConfigState.supports_vision =
					first.models.find((m) => m.value === first.default_model)?.vision ?? false;
				llmConfigState.supports_image_generation =
					(first.image_generation_models?.length ?? 0) > 0;
				llmConfigState.image_generation_model =
					first.default_image_generation_model ?? '';
			}
		});
	});

	const currentProviderMeta = $derived(
		providersState.providers.find((p) => p.id === llmConfigState.provider)
	);
	const currentModels = $derived(currentProviderMeta?.models ?? []);
	const currentImageGenModels = $derived(
		currentProviderMeta?.image_generation_models ?? []
	);
	const providerHasImageGen = $derived(
		(currentProviderMeta?.image_generation_models?.length ?? 0) > 0
	);

	function handleProviderChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		const prov = target.value;
		const meta = providersState.providers.find((p) => p.id === prov);
		if (meta) {
			llmConfigState.provider = meta.id;
			llmConfigState.model_name = meta.default_model;
			llmConfigState.supports_image_generation =
				(meta.image_generation_models?.length ?? 0) > 0;
			llmConfigState.image_generation_model =
				meta.default_image_generation_model ?? '';
		}
		updateVisionSupport();
	}

	function handleModelChange(e: Event) {
		llmConfigState.model_name = (e.target as HTMLSelectElement).value;
		updateVisionSupport();
	}

	function updateVisionSupport() {
		const model = currentModels.find((m) => m.value === llmConfigState.model_name);
		if (model) {
			llmConfigState.supports_vision = model.vision;
		}
	}

	function saveSettings() {
		saved = true;
		setTimeout(() => (saved = false), 2000);
		checkModelAvailability();
	}

	function resetToDefaults() {
		const first = providersState.providers[0];
		if (first) {
			llmConfigState.provider = first.id;
			llmConfigState.model_name = first.default_model;
			llmConfigState.supports_image_generation =
				(first.image_generation_models?.length ?? 0) > 0;
			llmConfigState.image_generation_model =
				first.default_image_generation_model ?? '';
			const model = first.models.find((m) => m.value === first.default_model);
			llmConfigState.supports_vision = model?.vision ?? false;
		}
		llmConfigState.api_key = '';
		llmConfigState.base_url = '';
		llmConfigState.image_generation_quality = 'high';
		llmConfigState.temperature = 0.1;
		llmConfigState.max_tokens = 16384;
		llmConfigState.timeout = 1800;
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

<div class="mx-auto max-w-3xl space-y-8">
	<!-- Header -->
	<div>
		<h1 class="text-2xl font-bold text-[var(--text-primary)]">Settings</h1>
		<p class="text-[var(--text-muted)]">Configure your LLM provider and model settings</p>
	</div>

	<!-- Evaluation Identity Section -->
	<div class="glass rounded-xl p-6">
		<h2 class="mb-6 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
			<User class="h-5 w-5 text-[var(--color-aurora-green)]" />
			Evaluation Identity
		</h2>

		<div class="space-y-4">
			<div>
				<label for="user_key" class="mb-2 block text-sm font-medium text-[var(--text-muted)]">User Key</label>
				<input
					id="user_key"
					type="text"
					value={participantState.userKey}
					oninput={(e) => setUserKey((e.target as HTMLInputElement).value)}
					placeholder="Enter your name or alias"
					class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-3 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--color-aurora-green)] focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-green)]"
				/>
				<p class="mt-2 text-xs text-[var(--text-muted)]">
					Enter a unique name or alias. This generates a deterministic participant ID used to identify your manual evaluations. Different evaluators should use different keys.
				</p>
			</div>

			{#if participantState.participantId}
				<div class="flex items-center gap-3 rounded-lg bg-[var(--bg-input)] px-4 py-3">
					<div class="flex h-8 w-8 items-center justify-center rounded-lg bg-green-500/20">
						<Hash class="h-4 w-4 text-green-400" />
					</div>
					<div>
						<p class="text-sm font-medium text-[var(--text-primary)]">Participant ID</p>
						<p class="font-mono text-sm text-[var(--color-aurora-green)]">{participantState.participantId}</p>
					</div>
				</div>
			{:else}
				<div class="rounded-lg bg-amber-500/10 border border-amber-500/20 p-4 text-sm text-amber-300">
					<p class="font-medium">No User Key Set</p>
					<p class="text-xs text-amber-300/60 mt-1">
						You must set a user key before submitting manual evaluations.
					</p>
				</div>
			{/if}
		</div>
	</div>

	<!-- Provider Section -->
	<div class="glass rounded-xl p-6">
		<h2 class="mb-6 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
			<Server class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
			LLM Provider
		</h2>

		{#if providersState.loading}
			<p class="text-sm text-[var(--text-muted)]">Loading providers…</p>
		{:else if providersState.error}
			<p class="text-sm text-red-400">{providersState.error}</p>
		{:else}
			<div class="space-y-6">
				<!-- Provider Select -->
				<div>
					<label for="provider" class="mb-2 block text-sm font-medium text-[var(--text-muted)]">Provider</label>
					<select
						id="provider"
						value={llmConfigState.provider}
						onchange={handleProviderChange}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-3 text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)] focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-cyan)]"
					>
						{#each providersState.providers as p}
							<option value={p.id}>{p.label}</option>
						{/each}
					</select>
				</div>

				<!-- Model Select -->
				<div>
					<label for="model" class="mb-2 block text-sm font-medium text-[var(--text-muted)]">Model</label>
					<select
						id="model"
						value={llmConfigState.model_name}
						onchange={handleModelChange}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-3 text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)] focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-cyan)]"
					>
						{#each currentModels as model}
							<option value={model.value}>
								{model.label}
								{model.vision ? ' (Vision)' : ''}
							</option>
						{/each}
					</select>
				</div>

				<!-- Vision Support Indicator -->
				<div class="flex items-center gap-3 rounded-lg bg-[var(--bg-input)] px-4 py-3">
					<div
						class="flex h-8 w-8 items-center justify-center rounded-lg {llmConfigState.supports_vision ? 'bg-green-500/20' : 'bg-red-500/20'}"
					>
						<Zap
							class="h-4 w-4 {llmConfigState.supports_vision ? 'text-green-400' : 'text-red-400'}"
						/>
					</div>
					<div>
						<p class="text-sm font-medium text-[var(--text-primary)]">Vision Support</p>
						<p class="text-xs text-[var(--text-muted)]">
							{llmConfigState.supports_vision
								? 'This model supports image inputs'
								: 'This model does not support images'}
						</p>
					</div>
				</div>

				<!-- Image Generation Support Toggle -->
				<div class="flex items-center justify-between rounded-lg bg-[var(--bg-input)] px-4 py-3">
					<div class="flex items-center gap-3">
						<div
							class="flex h-8 w-8 items-center justify-center rounded-lg {llmConfigState.supports_image_generation ? 'bg-purple-500/20' : 'bg-[var(--bg-hover)]'}"
						>
							<Image
								class="h-4 w-4 {llmConfigState.supports_image_generation ? 'text-purple-400' : 'text-[var(--text-muted)]'}"
							/>
						</div>
						<div>
							<p class="text-sm font-medium text-[var(--text-primary)]">Image Generation</p>
							<p class="text-xs text-[var(--text-muted)]">
								Enable if model can generate images as output (rare)
							</p>
						</div>
					</div>
					<label class="relative inline-flex cursor-pointer items-center">
						<input
							type="checkbox"
							bind:checked={llmConfigState.supports_image_generation}
							class="peer sr-only"
						/>
						<div class="peer h-6 w-11 rounded-full bg-[var(--bg-hover)] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white/60 after:transition-all after:content-[''] peer-checked:bg-purple-500/50 peer-checked:after:translate-x-full peer-checked:after:bg-purple-400 peer-focus:outline-none"></div>
					</label>
				</div>

				{#if llmConfigState.supports_image_generation}
					<div class="space-y-4">
						<div class="rounded-lg bg-purple-500/10 border border-purple-500/20 p-4 text-sm text-purple-300">
							<p class="font-medium">Image Generation Enabled</p>
							<p class="text-xs text-purple-300/60 mt-1">
								Visualization tasks with "raster" output type will use the image generation model below to create annotated charts.
							</p>
						</div>

						{#if providerHasImageGen && currentImageGenModels.length > 0}
							<div>
								<label for="image_gen_model" class="mb-2 block text-sm font-medium text-[var(--text-muted)]">
									Image Generation Model
								</label>
								<select
									id="image_gen_model"
									bind:value={llmConfigState.image_generation_model}
									class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-3 text-[var(--text-primary)] focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
								>
									{#each currentImageGenModels as imgModel}
										<option value={imgModel.value}>{imgModel.label}</option>
									{/each}
								</select>
							</div>

							<div>
								<label for="image_gen_quality" class="mb-2 block text-sm font-medium text-[var(--text-muted)]">
									Image Generation Quality
								</label>
								<select
									id="image_gen_quality"
									bind:value={llmConfigState.image_generation_quality}
									class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-3 text-[var(--text-primary)] focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
								>
									<option value="low">Low (Faster)</option>
									<option value="medium">Medium</option>
									<option value="high">High (Best quality)</option>
								</select>
							</div>
						{:else}
							<div class="rounded-lg bg-amber-500/10 border border-amber-500/20 p-4 text-sm text-amber-300">
								<p class="font-medium">Note: {currentProviderMeta?.label ?? llmConfigState.provider} Image Generation</p>
								<p class="text-xs text-amber-300/60 mt-1">
									This provider does not support image generation natively.
								</p>
							</div>
						{/if}
					</div>
				{/if}
			</div>
		{/if}
	</div>

	<!-- Authentication Section -->
	<div class="glass rounded-xl p-6">
		<h2 class="mb-6 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
			<Key class="h-5 w-5 text-[var(--color-aurora-purple)]" />
			Authentication
		</h2>

		<div class="space-y-6">
			<!-- API Key -->
			{#if currentProviderMeta?.api_key_env}
			<div>
				<label for="api_key" class="mb-2 block text-sm font-medium text-[var(--text-muted)]">API Key</label>
				<div class="relative">
					<input
						id="api_key"
						type={showApiKey ? 'text' : 'password'}
						bind:value={llmConfigState.api_key}
						placeholder={apiKeyPlaceholder(currentProviderMeta)}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-3 pr-12 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--color-aurora-cyan)] focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-cyan)]"
					/>
					<button
						type="button"
						onclick={() => (showApiKey = !showApiKey)}
						class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
					>
						{#if showApiKey}
							<EyeOff class="h-5 w-5" />
						{:else}
							<Eye class="h-5 w-5" />
						{/if}
					</button>
				</div>
				<p class="mt-2 text-xs text-[var(--text-muted)]">
					{#if currentProviderMeta?.api_key_docs_url}
						Get your API key from <a
							href={currentProviderMeta.api_key_docs_url}
							target="_blank"
							rel="noopener noreferrer"
							class="text-[var(--color-aurora-cyan)] hover:underline">{currentProviderMeta.label}</a
						>.
					{/if}
					Leave empty to use <code class="rounded bg-[var(--bg-hover)] px-1">{apiKeyEnvName(currentProviderMeta)}</code> environment variable.
				</p>
			</div>
			{/if}

			<!-- Base URL -->
			<div>
				<label for="base_url" class="mb-2 block text-sm font-medium text-[var(--text-muted)]">
					Base URL
					<span class="text-[var(--text-muted)]">(optional)</span>
				</label>
				<input
					id="base_url"
					type="url"
					bind:value={llmConfigState.base_url}
					placeholder={baseUrlPlaceholder(currentProviderMeta)}
					class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-3 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--color-aurora-cyan)] focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-cyan)]"
				/>
			</div>
		</div>
	</div>

	<!-- Model Parameters Section -->
	<div class="glass rounded-xl p-6">
		<h2 class="mb-6 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
			<Thermometer class="h-5 w-5 text-[var(--color-aurora-green)]" />
			Model Parameters
		</h2>

		<div class="space-y-6">
			<!-- Temperature -->
			<div>
				<div class="mb-2 flex items-center justify-between">
					<label for="temperature" class="text-sm font-medium text-[var(--text-muted)]">Temperature</label>
					<span class="text-sm font-mono text-[var(--color-aurora-cyan)]">
						{llmConfigState.temperature.toFixed(2)}
					</span>
				</div>
				<input
					id="temperature"
					type="range"
					min="0"
					max="2"
					step="0.1"
					bind:value={llmConfigState.temperature}
					class="w-full accent-[var(--color-aurora-cyan)]"
				/>
				<div class="mt-1 flex justify-between text-xs text-[var(--text-muted)]">
					<span>Deterministic</span>
					<span>Creative</span>
				</div>
			</div>

			<!-- Max Tokens -->
			<div>
				<label for="max_tokens" class="mb-2 block text-sm font-medium text-[var(--text-muted)]">
					Max Tokens
				</label>
				<div class="relative">
					<Hash class="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--text-muted)]" />
					<input
						id="max_tokens"
						type="number"
						min="100"
						max="128000"
						step="100"
						bind:value={llmConfigState.max_tokens}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] py-3 pl-10 pr-4 text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)] focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-cyan)]"
					/>
				</div>
				<p class="mt-2 text-xs text-[var(--text-muted)]">
					Higher values reduce truncation for long code outputs, but they can increase latency and benchmark cost significantly.
				</p>
			</div>

			<!-- Timeout -->
			<div>
				<label for="timeout" class="mb-2 block text-sm font-medium text-[var(--text-muted)]">
					Request Timeout (seconds)
				</label>
				<div class="relative">
					<Clock class="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--text-muted)]" />
					<input
						id="timeout"
						type="number"
						min="60"
						max="3600"
						step="60"
						bind:value={llmConfigState.timeout}
						class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] py-3 pl-10 pr-4 text-[var(--text-primary)] focus:border-[var(--color-aurora-cyan)] focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-cyan)]"
					/>
				</div>
				<p class="mt-2 text-xs text-[var(--text-muted)]">
					Increase this for slow models (local LLMs). Default: 1800s (30 min)
				</p>
			</div>
		</div>
	</div>

	<!-- Actions -->
	<div class="flex items-center justify-between">
		<button
			onclick={resetToDefaults}
			class="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2.5 text-sm font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
		>
			<RefreshCw class="h-4 w-4" />
			Reset to Defaults
		</button>
		<button
			onclick={saveSettings}
			class="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-6 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-105"
		>
			<Save class="h-4 w-4" />
			{saved ? 'Saved!' : 'Save Settings'}
		</button>
	</div>

	<!-- Current Config Display -->
	<div class="glass rounded-xl p-6">
		<h2 class="mb-4 text-sm font-medium text-[var(--text-muted)]">Current Configuration</h2>
		<pre class="overflow-auto rounded-lg bg-black/20 p-4 text-sm"><code class="text-[var(--text-muted)]">{JSON.stringify(llmConfigState, null, 2)}</code></pre>
	</div>
</div>

