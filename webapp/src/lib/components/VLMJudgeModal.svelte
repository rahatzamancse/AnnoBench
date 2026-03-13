<script lang="ts">
	import {
		X,
		Play,
		Eye,
		EyeOff,
		Zap,
		Server,
		Thermometer,
		CircleAlert
	} from 'lucide-svelte';
	import type { LLMConfig } from '$lib/stores.svelte';
	import { vlmJudgeState } from '$lib/stores.svelte';

	interface Props {
		onConfirm: (config: LLMConfig) => void;
		onCancel: () => void;
		hasAnnotationTasks: boolean;
	}

	let { onConfirm, onCancel, hasAnnotationTasks }: Props = $props();

	const providers = [
		{ value: 'openai', label: 'OpenAI', defaultModel: 'gpt-5.2' },
		{ value: 'claude', label: 'Anthropic Claude', defaultModel: 'claude-sonnet-4-20250514' },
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
		ollama: ollamaModels
	};

	const last = vlmJudgeState.lastConfig;

	let provider = $state<'openai' | 'ollama' | 'claude'>((last?.provider as 'openai' | 'ollama' | 'claude') ?? 'openai');
	let modelName = $state(last?.model_name ?? 'gpt-5.2');
	let apiKey = $state(last?.api_key ?? '');
	let baseUrl = $state(last?.base_url ?? '');
	let temperature = $state(last?.temperature ?? 0.1);
	let showApiKey = $state(false);

	const currentModels = $derived(modelsByProvider[provider] ?? openaiModels);
	const selectedModel = $derived(currentModels.find((m) => m.value === modelName));
	const supportsVision = $derived(selectedModel?.vision ?? false);
	const showVisionWarning = $derived(hasAnnotationTasks && !supportsVision);

	function handleProviderChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		provider = target.value as 'openai' | 'ollama' | 'claude';
		const p = providers.find((pr) => pr.value === target.value);
		if (p) modelName = p.defaultModel;
	}

	function handleModelChange(e: Event) {
		modelName = (e.target as HTMLSelectElement).value;
	}

	function handleConfirm() {
		const config: LLMConfig = {
			provider,
			model_name: modelName,
			api_key: apiKey || undefined,
			base_url: baseUrl || undefined,
			supports_vision: supportsVision,
			supports_image_generation: false,
			image_generation_model: '',
			image_generation_quality: 'high',
			temperature,
			max_tokens: 2048,
			timeout: 1800
		};
		onConfirm(config);
	}
</script>

<div
	class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
	role="dialog"
>
	<div class="glass mx-4 w-full max-w-lg rounded-2xl border border-[var(--border-strong)] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
		<!-- Header -->
		<div class="mb-6 flex items-center justify-between">
			<div class="flex items-center gap-3">
				<div class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-amber)]/20">
					<Zap class="h-5 w-5 text-[var(--color-aurora-amber)]" />
				</div>
				<div>
					<h3 class="text-lg font-semibold text-white">Run VLM Judge</h3>
					<p class="text-xs text-white/40">Configure the VLM that will score the results</p>
				</div>
			</div>
			<button
				onclick={onCancel}
				class="rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-white"
			>
				<X class="h-5 w-5" />
			</button>
		</div>

		<div class="space-y-5">
			<!-- Provider -->
			<div>
				<label for="vlm-provider" class="mb-1.5 flex items-center gap-2 text-sm font-medium text-white/60">
					<Server class="h-3.5 w-3.5" />
					Provider
				</label>
				<select
					id="vlm-provider"
					value={provider}
					onchange={handleProviderChange}
					class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-white focus:border-[var(--color-aurora-amber)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-amber)]/50"
				>
					{#each providers as p}
						<option value={p.value}>{p.label}</option>
					{/each}
				</select>
			</div>

			<!-- Model -->
			<div>
				<label for="vlm-model" class="mb-1.5 block text-sm font-medium text-white/60">Model</label>
				<select
					id="vlm-model"
					value={modelName}
					onchange={handleModelChange}
					class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-white focus:border-[var(--color-aurora-amber)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-amber)]/50"
				>
					{#each currentModels as m}
						<option value={m.value}>{m.label}{m.vision ? ' (Vision)' : ''}</option>
					{/each}
				</select>
			</div>

			<!-- Vision indicator -->
			<div class="flex items-center gap-3 rounded-lg bg-[var(--bg-input)] px-3 py-2.5">
				<div class="flex h-7 w-7 items-center justify-center rounded-lg {supportsVision ? 'bg-green-500/20' : 'bg-red-500/20'}">
					<Zap class="h-3.5 w-3.5 {supportsVision ? 'text-green-400' : 'text-red-400'}" />
				</div>
				<div>
					<p class="text-xs font-medium text-white">Vision Support</p>
					<p class="text-[10px] text-white/40">
						{supportsVision ? 'Can analyze images' : 'Text only — cannot analyze images'}
					</p>
				</div>
			</div>

			<!-- Vision warning for annotation tasks -->
			{#if showVisionWarning}
				<div class="flex items-start gap-2.5 rounded-lg border border-[var(--color-aurora-amber)]/30 bg-[var(--color-aurora-amber)]/10 p-3">
					<CircleAlert class="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--color-aurora-amber)]" />
					<div>
						<p class="text-xs font-medium text-[var(--color-aurora-amber)]">Vision required for annotation tasks</p>
						<p class="mt-0.5 text-[10px] text-[var(--color-aurora-amber)]/70">
							This benchmark contains annotation tasks with images. A vision model is recommended for accurate scoring. Text-only tasks will still be judged correctly.
						</p>
					</div>
				</div>
			{/if}

			<!-- API Key (OpenAI / Claude) -->
			{#if provider === 'openai' || provider === 'claude'}
				<div>
					<label for="vlm-api-key" class="mb-1.5 block text-sm font-medium text-white/60">API Key</label>
					<div class="relative">
						<input
							id="vlm-api-key"
							type={showApiKey ? 'text' : 'password'}
							bind:value={apiKey}
							placeholder={provider === 'claude' ? 'sk-ant-...' : 'sk-...'}
							class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 pr-10 text-sm text-white placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-amber)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-amber)]/50"
						/>
						<button
							type="button"
							onclick={() => (showApiKey = !showApiKey)}
							class="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
						>
							{#if showApiKey}
								<EyeOff class="h-4 w-4" />
							{:else}
								<Eye class="h-4 w-4" />
							{/if}
						</button>
					</div>
					<p class="mt-1 text-[10px] text-white/30">
						Leave empty to use <code class="rounded bg-white/10 px-1">{provider === 'claude' ? 'ANTHROPIC_API_KEY' : 'OPENAI_API_KEY'}</code> from environment
					</p>
				</div>
			{/if}

			<!-- Base URL -->
			<div>
				<label for="vlm-base-url" class="mb-1.5 block text-sm font-medium text-white/60">
					Base URL <span class="text-white/30">(optional)</span>
				</label>
				<input
					id="vlm-base-url"
					type="url"
					bind:value={baseUrl}
					placeholder={provider === 'ollama' ? 'http://localhost:11434' : provider === 'claude' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1'}
					class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-white placeholder-[var(--placeholder)] focus:border-[var(--color-aurora-amber)]/50 focus:outline-none focus:ring-1 focus:ring-[var(--color-aurora-amber)]/50"
				/>
			</div>

			<!-- Temperature -->
			<div>
				<div class="mb-1.5 flex items-center justify-between">
					<label for="vlm-temp" class="flex items-center gap-2 text-sm font-medium text-white/60">
						<Thermometer class="h-3.5 w-3.5" />
						Temperature
					</label>
					<span class="font-mono text-xs text-[var(--color-aurora-amber)]">{temperature.toFixed(2)}</span>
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
				<div class="mt-0.5 flex justify-between text-[10px] text-white/30">
					<span>Deterministic</span>
					<span>Creative</span>
				</div>
			</div>

		</div>

		<!-- Footer -->
		<div class="mt-6 flex items-center justify-end gap-3">
			<button
				onclick={onCancel}
				class="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-2 text-sm text-white/60 hover:bg-white/10 hover:text-white"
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
