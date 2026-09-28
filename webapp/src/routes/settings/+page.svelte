<script lang="ts">
	import { onMount } from 'svelte';
	import { User, Hash } from '@lucide/svelte';
	import { participantState, setUserKey, initParticipantId } from '$lib/stores.svelte';

	onMount(() => {
		initParticipantId();
	});
</script>

<div class="mx-auto max-w-3xl space-y-8">
	<div>
		<h1 class="text-2xl font-bold text-[var(--text-primary)]">Settings</h1>
		<p class="text-[var(--text-muted)]">
			Configure evaluation identity. LLM model settings are configured per-run on the Benchmark
			page.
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
</div>
