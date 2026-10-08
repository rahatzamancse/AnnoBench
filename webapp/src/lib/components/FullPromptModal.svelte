<script lang="ts">
	import { X, ScrollText } from '@lucide/svelte';
	import { marked } from 'marked';
	import { themeState, type TaskResult } from '#lib/stores.svelte.js';

	interface Props {
		task: TaskResult;
		onClose: () => void;
	}

	let { task, onClose }: Props = $props();

	const renderedPrompt = $derived(
		marked.parse(task.full_prompt || task.prompt || '', { gfm: true, breaks: true })
	);
</script>

<div
	class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
	role="dialog"
	aria-modal="true"
>
	<div
		class="glass mx-4 flex max-h-[85vh] w-full max-w-4xl flex-col rounded-2xl border border-[var(--border-strong)] shadow-2xl"
	>
		<div class="flex items-center justify-between border-b border-[var(--border-strong)] p-6">
			<div class="flex items-center gap-3">
				<div
					class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-aurora-cyan)]/20"
				>
					<ScrollText class="h-5 w-5 text-[var(--color-aurora-cyan)]" />
				</div>
				<div>
					<h3 class="text-lg font-semibold text-[var(--text-primary)]">Full Input Prompt</h3>
					<p class="text-xs text-[var(--text-muted)]">{task.chart_id} / {task.task_id}</p>
				</div>
			</div>
			<button
				type="button"
				onclick={onClose}
				class="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
				aria-label="Close full prompt modal"
			>
				<X class="h-5 w-5" />
			</button>
		</div>

		<div class="overflow-y-auto p-6">
			<div
				class="prose max-w-none prose-headings:text-[var(--text-primary)] prose-p:text-[var(--text-secondary)] prose-strong:text-[var(--text-primary)] prose-code:text-[var(--text-secondary)] prose-pre:max-h-none prose-pre:overflow-x-auto prose-li:text-[var(--text-secondary)] {themeState.value ===
				'dark'
					? 'prose-invert'
					: ''}"
			>
				{@html renderedPrompt}
			</div>
		</div>
	</div>
</div>
