<script lang="ts">
	import { Eye, EyeOff, Save, RefreshCw, Server, Key, Thermometer, Hash, Zap, Clock, Image } from 'lucide-svelte';
	import { llmConfigState, checkModelAvailability } from '$lib/stores.svelte';

	let showApiKey = $state(false);
	let saved = $state(false);

	const providers = [
		{ value: 'openai', label: 'OpenAI', defaultModel: 'gpt-5.2' },
		{ value: 'claude', label: 'Anthropic Claude', defaultModel: 'claude-sonnet-4-20250514' },
		{ value: 'google', label: 'Google Gemini', defaultModel: 'gemini-2.5-flash' },
		{ value: 'ollama', label: 'Ollama', defaultModel: 'llama3.2-vision' }
	];

	const openaiModels = [
		{ value: 'gpt-5.2', label: 'GPT-5.2', vision: true },
		{ value: 'gpt-5', label: 'GPT-5', vision: true },
		{ value: 'gpt-5-mini', label: 'GPT-5 Mini', vision: true },
		{ value: 'gpt-5-nano', label: 'GPT-5 Nano', vision: true },
		{ value: 'o3', label: 'o3', vision: true },
		{ value: 'o4-mini', label: 'o4-mini', vision: true },
		{ value: 'gpt-4.1', label: 'GPT-4.1', vision: true },
		{ value: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', vision: true },
		{ value: 'gpt-4.1-nano', label: 'GPT-4.1 Nano', vision: true },
		{ value: 'gpt-4o', label: 'GPT-4o', vision: true },
		{ value: 'gpt-4o-mini', label: 'GPT-4o Mini', vision: true }
	];

	const claudeModels = [
		{ value: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', vision: true },
		{ value: 'claude-opus-4-20250514', label: 'Claude Opus 4', vision: true },
		{ value: 'claude-3.7-sonnet-20250219', label: 'Claude 3.7 Sonnet', vision: true },
		{ value: 'claude-3.5-sonnet-20241022', label: 'Claude 3.5 Sonnet', vision: true },
		{ value: 'claude-3-opus-20240229', label: 'Claude 3 Opus', vision: true },
		{ value: 'claude-3-haiku-20240307', label: 'Claude 3 Haiku', vision: true }
	];

	const googleModels = [
		{ value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', vision: true },
		{ value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', vision: true },
		{ value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', vision: true },
		{ value: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro', vision: true },
		{ value: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash', vision: true }
	];

	const ollamaModels = [
		{ value: 'llama3.2-vision', label: 'Llama 3.2 Vision', vision: true },
		{ value: 'llava', label: 'LLaVA', vision: true },
		{ value: 'llama3.2', label: 'Llama 3.2', vision: false },
		{ value: 'mistral', label: 'Mistral', vision: false },
		{ value: 'codellama', label: 'Code Llama', vision: false }
	];

	const modelsByProvider: Record<string, typeof openaiModels> = {
		openai: openaiModels,
		claude: claudeModels,
		google: googleModels,
		ollama: ollamaModels
	};

	const imageGenModelsByProvider: Record<string, { value: string; label: string }[]> = {
		openai: [
			{ value: 'gpt-image-1.5', label: 'GPT Image 1.5 (Recommended)' },
			{ value: 'gpt-image-1', label: 'GPT Image 1' },
			{ value: 'dall-e-3', label: 'DALL-E 3' },
			{ value: 'dall-e-2', label: 'DALL-E 2' }
		],
		google: [
			{ value: 'gemini-2.5-flash-image', label: 'Gemini 2.5 Flash Image (Recommended)' },
			{ value: 'gemini-3.1-flash-image-preview', label: 'Gemini 3.1 Flash Image' },
			{ value: 'gemini-3-pro-image-preview', label: 'Gemini 3 Pro Image' }
		]
	};

	const defaultImageGenModel: Record<string, string> = {
		openai: 'gpt-image-1.5',
		google: 'gemini-2.5-flash-image'
	};

	const currentModels = $derived(modelsByProvider[llmConfigState.provider] ?? openaiModels);
	const currentImageGenModels = $derived(imageGenModelsByProvider[llmConfigState.provider] ?? []);
	const providerHasImageGen = $derived(llmConfigState.provider === 'openai' || llmConfigState.provider === 'google');

	function handleProviderChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		const prov = target.value as 'openai' | 'ollama' | 'claude' | 'google';
		llmConfigState.provider = prov;

		const provider = providers.find((p) => p.value === prov);
		if (provider) {
			llmConfigState.model_name = provider.defaultModel;
		}

		updateVisionSupport();

		const hasImgGen = prov === 'openai' || prov === 'google';
		llmConfigState.supports_image_generation = hasImgGen;
		if (hasImgGen) {
			llmConfigState.image_generation_model = defaultImageGenModel[prov];
		}
	}

	function handleModelChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		llmConfigState.model_name = target.value;
		updateVisionSupport();
	}

	function updateVisionSupport() {
		const model = currentModels.find((m) => m.value === llmConfigState.model_name);
		if (model) {
			llmConfigState.supports_vision = model.vision;
		}
	}

	function saveSettings() {
		// Settings are already reactive, just show feedback
		saved = true;
		setTimeout(() => (saved = false), 2000);
		checkModelAvailability();
	}

	function resetToDefaults() {
		llmConfigState.provider = 'openai';
		llmConfigState.model_name = 'gpt-5.2';
		llmConfigState.api_key = '';
		llmConfigState.base_url = '';
		llmConfigState.supports_vision = true;
		llmConfigState.supports_image_generation = true;  // Enabled for OpenAI
		llmConfigState.image_generation_model = 'gpt-image-1.5';
		llmConfigState.image_generation_quality = 'high';
		llmConfigState.temperature = 0.1;
		llmConfigState.max_tokens = 16384;
		llmConfigState.timeout = 1800;
	}
</script>

<div class="mx-auto max-w-3xl space-y-8">
	<!-- Header -->
	<div>
		<h1 class="text-2xl font-bold text-[var(--text-primary)]">Settings</h1>
		<p class="text-[var(--text-muted)]">Configure your LLM provider and model settings</p>
	</div>

	<!-- Provider Section -->
	<div class="glass rounded-xl p-6">
		<h2 class="mb-6 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
			<Server class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
			LLM Provider
		</h2>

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
					{#each providers as provider}
						<option value={provider.value}>{provider.label}</option>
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
							{model.vision ? '(Vision)' : ''}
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

				{#if providerHasImageGen}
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
						<p class="font-medium">Note: {llmConfigState.provider === 'claude' ? 'Claude' : 'Ollama'} Image Generation</p>
						<p class="text-xs text-amber-300/60 mt-1">
							{llmConfigState.provider === 'claude'
								? 'Claude models do not support image generation natively.'
								: 'Most Ollama models do not support image generation natively.'}
						</p>
					</div>
				{/if}
			</div>
		{/if}
		</div>
	</div>

	<!-- Authentication Section -->
	<div class="glass rounded-xl p-6">
		<h2 class="mb-6 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
			<Key class="h-5 w-5 text-[var(--color-aurora-purple)]" />
			Authentication
		</h2>

		<div class="space-y-6">
			<!-- API Key -->
		{#if llmConfigState.provider !== 'ollama'}
			<div>
				<label for="api_key" class="mb-2 block text-sm font-medium text-[var(--text-muted)]">API Key</label>
				<div class="relative">
					<input
						id="api_key"
						type={showApiKey ? 'text' : 'password'}
						bind:value={llmConfigState.api_key}
						placeholder={llmConfigState.provider === 'claude' ? 'sk-ant-...' : llmConfigState.provider === 'google' ? 'AIza...' : 'sk-...'}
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
				{#if llmConfigState.provider === 'claude'}
					<p class="mt-2 text-xs text-[var(--text-muted)]">
						Get your API key from <a
							href="https://console.anthropic.com/settings/keys"
							target="_blank"
							class="text-[var(--color-aurora-cyan)] hover:underline">Anthropic Console</a
						>. Leave empty to use <code class="rounded bg-[var(--bg-hover)] px-1">ANTHROPIC_API_KEY</code> environment variable.
					</p>
				{:else if llmConfigState.provider === 'google'}
					<p class="mt-2 text-xs text-[var(--text-muted)]">
						Get your API key from <a
							href="https://aistudio.google.com/apikey"
							target="_blank"
							class="text-[var(--color-aurora-cyan)] hover:underline">Google AI Studio</a
						>. Leave empty to use <code class="rounded bg-[var(--bg-hover)] px-1">GEMINI_API_KEY</code> environment variable.
					</p>
				{:else}
					<p class="mt-2 text-xs text-[var(--text-muted)]">
						Get your API key from <a
							href="https://platform.openai.com/api-keys"
							target="_blank"
							class="text-[var(--color-aurora-cyan)] hover:underline">OpenAI Dashboard</a
						>. Leave empty to use <code class="rounded bg-[var(--bg-hover)] px-1">OPENAI_API_KEY</code> environment variable.
					</p>
				{/if}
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
					placeholder={llmConfigState.provider === 'ollama' ? 'http://localhost:11434' : llmConfigState.provider === 'claude' ? 'https://api.anthropic.com' : llmConfigState.provider === 'google' ? 'https://generativelanguage.googleapis.com' : 'https://api.openai.com/v1'}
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

