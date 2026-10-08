<script lang="ts">
	import { onMount } from 'svelte';
	import { User, Hash, Bookmark, Plus, Pencil, Trash2, Zap, Key } from '@lucide/svelte';
	import {
		participantState,
		setUserKey,
		initParticipantId,
		savedModelsState,
		loadSavedModels,
		addSavedModel,
		updateSavedModel,
		removeSavedModel,
		type LLMConfig,
		type SavedModel
	} from '#lib/stores.svelte.js';
	import ModelConfigModal from '#lib/components/ModelConfigModal.svelte';

	let showModelConfigModal = $state(false);
	let editingModel = $state<SavedModel | null>(null);

	onMount(() => {
		initParticipantId();
		loadSavedModels();
	});

	function openAddModel() {
		editingModel = null;
		showModelConfigModal = true;
	}

	function openEditModel(model: SavedModel) {
		editingModel = model;
		showModelConfigModal = true;
	}

	function handleModelSave(config: LLMConfig) {
		if (editingModel) updateSavedModel(editingModel.id, config);
		else addSavedModel(config);
		closeModelConfigModal();
	}

	function closeModelConfigModal() {
		showModelConfigModal = false;
		editingModel = null;
	}
</script>

<div class="mx-auto max-w-3xl space-y-8">
	<div>
		<h1 class="text-2xl font-bold text-[var(--text-primary)]">Settings</h1>
		<p class="text-[var(--text-muted)]">
			Configure evaluation identity and models saved in this browser.
		</p>
	</div>

	<div class="glass rounded-xl p-6">
		<h2 class="mb-6 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
			<User class="h-5 w-5 text-[var(--color-aurora-green)]" />
			Evaluation Identity
		</h2>

		<div class="space-y-4">
			<div>
				<label for="user_key" class="mb-2 block text-sm font-medium text-[var(--text-muted)]"
					>User Key</label
				>
				<input
					id="user_key"
					type="text"
					value={participantState.userKey}
					oninput={(e) => setUserKey((e.target as HTMLInputElement).value)}
					placeholder="Enter your name or alias"
					class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-3 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--color-aurora-green)] focus:ring-1 focus:ring-[var(--color-aurora-green)] focus:outline-none"
				/>
				<p class="mt-2 text-xs text-[var(--text-muted)]">
					Enter a unique name or alias. This generates a deterministic participant ID used to
					identify your manual evaluations. Different evaluators should use different keys.
				</p>
			</div>

			{#if participantState.participantId}
				<div class="flex items-center gap-3 rounded-lg bg-[var(--bg-input)] px-4 py-3">
					<div class="flex h-8 w-8 items-center justify-center rounded-lg bg-green-500/20">
						<Hash class="h-4 w-4 text-green-400" />
					</div>
					<div>
						<p class="text-sm font-medium text-[var(--text-primary)]">Participant ID</p>
						<p class="font-mono text-sm text-[var(--color-aurora-green)]">
							{participantState.participantId}
						</p>
					</div>
				</div>
			{:else}
				<div
					class="rounded-lg border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-300"
				>
					<p class="font-medium">No User Key Set</p>
					<p class="mt-1 text-xs text-amber-300/60">
						You must set a user key before submitting manual evaluations.
					</p>
				</div>
			{/if}
		</div>
	</div>

	<div class="glass rounded-xl p-6">
		<div class="mb-2 flex items-center justify-between">
			<h2 class="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
				<Bookmark class="h-5 w-5 text-[var(--color-aurora-purple)]" />
				Saved Models
			</h2>
			<button
				onclick={openAddModel}
				class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-aurora-cyan)]/30 bg-[var(--color-aurora-cyan)]/10 px-3 py-1.5 text-xs font-medium text-[var(--color-aurora-cyan)] transition-colors hover:bg-[var(--color-aurora-cyan)]/20"
			>
				<Plus class="h-3.5 w-3.5" />
				Add Model
			</button>
		</div>
		<p class="mb-4 text-xs text-[var(--text-muted)]">
			Model configurations (including API keys) are stored in this browser's local storage and can
			be added to a run from the Benchmark page. Anyone with access to this browser profile can read
			them.
		</p>

		{#if savedModelsState.models.length === 0}
			<div
				class="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-input)] p-6 text-center"
			>
				<Zap class="mx-auto mb-2 h-8 w-8 text-[var(--text-muted)] opacity-50" />
				<p class="text-sm text-[var(--text-muted)]">No saved models</p>
			</div>
		{:else}
			<div class="space-y-2">
				{#each savedModelsState.models as saved (saved.id)}
					<div class="flex items-center gap-3 rounded-lg bg-[var(--bg-input)] p-3">
						<div
							class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/20"
						>
							<Zap class="h-4 w-4 text-[var(--color-aurora-cyan)]" />
						</div>
						<div class="min-w-0 flex-1">
							<p class="truncate text-sm font-medium text-[var(--text-primary)]">
								{saved.config.model_name}
							</p>
							<p class="truncate text-xs text-[var(--text-muted)]">
								{saved.config.provider} &middot; {saved.config.supports_vision
									? 'Vision'
									: 'Text only'}
								{#if saved.config.supports_raster_generation}&middot; Raster Gen ({saved.config
										.raster_generation_model}){/if}
								&middot; temp {saved.config.temperature} &middot; {saved.config.max_tokens} tokens
								{#if saved.config.base_url}&middot; {saved.config.base_url}{/if}
							</p>
						</div>
						{#if saved.config.api_key}
							<span title="API key stored" class="text-[var(--color-aurora-amber)]">
								<Key class="h-3.5 w-3.5" />
							</span>
						{/if}
						<button
							onclick={() => openEditModel(saved)}
							title="Edit"
							class="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
						>
							<Pencil class="h-3.5 w-3.5" />
						</button>
						<button
							onclick={() => removeSavedModel(saved.id)}
							title="Delete"
							class="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-400"
						>
							<Trash2 class="h-3.5 w-3.5" />
						</button>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>

{#if showModelConfigModal}
	<ModelConfigModal
		config={editingModel?.config ?? null}
		onSave={handleModelSave}
		onCancel={closeModelConfigModal}
	/>
{/if}
