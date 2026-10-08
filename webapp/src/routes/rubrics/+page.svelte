<script lang="ts">
	import { onMount } from 'svelte';
	import { ClipboardList, Info, Loader2, AlertCircle } from '@lucide/svelte';
	import { API_BASE } from '#lib/utils.js';

	type RubricEntry = {
		keyword: string;
		question: string;
		total_score: number;
		scoring_instructions?: string;
	};

	type Rubrics = Record<string, RubricEntry[]>;

	let rubrics = $state<Rubrics | null>(null);
	let loading = $state(true);
	let error = $state<string | null>(null);

	onMount(async () => {
		try {
			const res = await fetch(`${API_BASE}/scoring-rubrics`);
			if (!res.ok) throw new Error(`Failed to load rubrics: ${res.status}`);
			rubrics = await res.json();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Unknown error';
		} finally {
			loading = false;
		}
	});
</script>

<div class="rubrics-page">
	<div class="page-header">
		<div class="header-icon">
			<ClipboardList class="h-6 w-6" />
		</div>
		<div>
			<h1 class="page-title">Scoring Rubrics</h1>
			<p class="page-subtitle">
				Detailed marksheet used by both human evaluators and VLM judges to score benchmark results.
			</p>
		</div>
	</div>

	{#if loading}
		<div class="loading-state">
			<Loader2 class="h-6 w-6 animate-spin" />
			<span>Loading rubrics...</span>
		</div>
	{:else if error}
		<div class="error-state">
			<AlertCircle class="h-5 w-5" />
			<span>{error}</span>
		</div>
	{:else if rubrics}
		{#each Object.entries(rubrics) as [taskType, entries]}
			<section class="rubric-section">
				<div class="section-header">
					<h2 class="section-title">
						{taskType === 'annotation' ? 'Annotation Tasks' : 'Q&A Tasks'}
					</h2>
					<div class="section-meta">
						<span class="meta-badge"
							>{entries.length} dimension{entries.length !== 1 ? 's' : ''}</span
						>
					</div>
				</div>

				{#if taskType === 'annotation'}
					<div class="info-banner">
						<Info class="h-4 w-4 shrink-0" />
						<p>
							Each annotation is scored on {entries.length} independent dimensions. Every dimension uses
							a <strong>0–{entries[0].total_score}</strong> integer scale where each level has a
							precise meaning. A score of <strong>0</strong> always means not applicable, missing, or
							syntax error.
						</p>
					</div>
				{/if}

				<div class="dimensions-grid">
					{#each entries as entry, i}
						<div class="dimension-card">
							<div class="dimension-header">
								<span class="dimension-number">{i + 1}</span>
								<div class="dimension-title-block">
									<h3 class="dimension-keyword">{entry.keyword}</h3>
									<p class="dimension-question">{entry.question}</p>
								</div>
							</div>

							{#if entry.scoring_instructions}
								<div class="scoring-instructions">
									<pre class="instructions-text">{entry.scoring_instructions}</pre>
								</div>
							{:else}
								<div class="no-instructions">
									<span>Score from 0 to {entry.total_score}.</span>
								</div>
							{/if}
						</div>
					{/each}
				</div>
			</section>
		{/each}
	{/if}
</div>

<style>
	.rubrics-page {
		max-width: 960px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 2rem;
	}

	.page-header {
		display: flex;
		align-items: flex-start;
		gap: 1rem;
	}

	.header-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 3rem;
		height: 3rem;
		border-radius: 0.75rem;
		background: linear-gradient(135deg, var(--color-aurora-cyan), var(--color-aurora-purple));
		color: white;
		flex-shrink: 0;
	}

	.page-title {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0;
	}

	.page-subtitle {
		font-size: 0.875rem;
		color: var(--text-muted);
		margin: 0.25rem 0 0;
	}

	.loading-state,
	.error-state {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 2rem;
		color: var(--text-muted);
		justify-content: center;
	}

	.error-state {
		color: var(--color-aurora-pink, #ec4899);
	}

	/* Section */
	.rubric-section {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.section-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.75rem;
	}

	.section-title {
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--text-primary);
		margin: 0;
	}

	.section-meta {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.meta-badge {
		font-size: 0.75rem;
		font-weight: 500;
		padding: 0.25rem 0.625rem;
		border-radius: 999px;
		background: var(--bg-elevated, rgba(255, 255, 255, 0.05));
		color: var(--text-muted);
		border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.1));
	}

	.info-banner {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 0.875rem 1rem;
		border-radius: 0.5rem;
		background: rgba(var(--color-aurora-cyan-rgb, 34, 211, 238), 0.06);
		border: 1px solid rgba(var(--color-aurora-cyan-rgb, 34, 211, 238), 0.15);
		color: var(--text-secondary, rgba(255, 255, 255, 0.7));
		font-size: 0.8125rem;
		line-height: 1.5;
	}

	.info-banner :global(svg) {
		color: var(--color-aurora-cyan, #22d3ee);
		margin-top: 0.125rem;
	}

	.info-banner p {
		margin: 0;
	}

	.info-banner strong {
		color: var(--text-primary);
	}

	/* Dimension cards */
	.dimensions-grid {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.dimension-card {
		border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.1));
		border-radius: 0.75rem;
		background: var(--bg-surface, rgba(255, 255, 255, 0.03));
		overflow: hidden;
		transition: border-color 0.15s ease;
	}

	.dimension-card:hover {
		border-color: var(--border-strong, rgba(255, 255, 255, 0.2));
	}

	.dimension-header {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 1rem 1.25rem;
	}

	.dimension-number {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 0.5rem;
		font-size: 0.8125rem;
		font-weight: 700;
		flex-shrink: 0;
		background: rgba(var(--color-aurora-purple-rgb, 168, 85, 247), 0.15);
		color: var(--color-aurora-purple, #a855f7);
	}

	.dimension-title-block {
		flex: 1;
		min-width: 0;
	}

	.dimension-keyword {
		font-size: 1rem;
		font-weight: 600;
		color: var(--text-primary);
		margin: 0;
	}

	.dimension-question {
		font-size: 0.8125rem;
		color: var(--text-muted);
		margin: 0.125rem 0 0;
		line-height: 1.4;
	}

	/* Scoring instructions */
	.scoring-instructions {
		border-top: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
		padding: 0.75rem 1.25rem;
	}

	.instructions-text {
		margin: 0;
		font-size: 0.8125rem;
		color: var(--text-secondary, rgba(255, 255, 255, 0.7));
		line-height: 1.6;
		white-space: pre-wrap;
		word-break: break-word;
		font-family: inherit;
	}

	.no-instructions {
		padding: 0.75rem 1.25rem;
		border-top: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
		font-size: 0.8125rem;
		color: var(--text-muted);
	}
</style>
