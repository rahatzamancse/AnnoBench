<script lang="ts">
	import { agreementCoefficientClass, agreementMadClass } from '#lib/agreementCharts.js';
	import type { VlmManualMetricRow } from '#lib/vlmHumanComparison.js';

	let {
		rubrics,
		title = 'VLM-Judge vs manual (per rubric)',
		description = 'Compared on overlapping items; manual and VLM-Judge selections and mean vs all-scores mode apply.'
	}: {
		rubrics: { name: string; rows: VlmManualMetricRow[] }[];
		title?: string;
		description?: string;
	} = $props();

	function fmt3(x: number): string {
		return isNaN(x) ? 'N/A' : x.toFixed(3);
	}
</script>

{#if rubrics.length > 0}
	<div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
		<div class="mb-4">
			<h2 class="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
			<p class="text-xs text-[var(--text-muted)]">{description}</p>
		</div>

		<div class="grid grid-cols-1 gap-6 lg:grid-cols-2 2xl:grid-cols-3">
			{#each rubrics as block}
				<div class="min-w-0">
					<h3 class="mb-2 text-sm font-medium text-[var(--text-primary)]">{block.name}</h3>
					<div class="overflow-x-auto">
						<table class="w-full min-w-[18rem] text-sm">
							<thead>
								<tr
									class="border-b border-[var(--border-subtle)] text-left text-xs text-[var(--text-muted)]"
								>
									<th class="pr-3 pb-2 font-medium">Rank</th>
									<th class="pr-3 pb-2 font-medium">VLM-Judge</th>
									<th class="pr-3 pb-2 font-medium">Spearman ρ</th>
									<th class="pr-3 pb-2 font-medium">MAE</th>
									<th class="pr-3 pb-2 font-medium">Bias</th>
									<th class="pb-2 font-medium">N</th>
								</tr>
							</thead>
							<tbody>
								{#each block.rows as row}
									<tr class="border-b border-[var(--border-subtle)]/30">
										<td class="py-2 pr-3 font-mono text-[var(--text-secondary)]">{row.rank}</td>
										<td class="py-2 pr-3 font-medium text-[var(--text-primary)]"
											>{row.judgeModel}</td
										>
										<td class="py-2 pr-3 font-mono {agreementCoefficientClass(row.spearman)}">
											{fmt3(row.spearman)}
										</td>
										<td class="py-2 pr-3 font-mono {agreementMadClass(row.mae)}">{fmt3(row.mae)}</td
										>
										<td class="py-2 pr-3 font-mono {agreementMadClass(Math.abs(row.bias))}">
											{fmt3(row.bias)}
										</td>
										<td class="py-2 font-mono text-[var(--text-secondary)]">{row.n}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			{/each}
		</div>

		<div class="mt-4 flex flex-col gap-2 text-[10px] text-[var(--text-muted)]">
			<div class="flex flex-wrap gap-x-4 gap-y-1">
				<span class="font-medium text-[var(--text-secondary)]"
					>Spearman ρ (same bands as κ / α)</span
				>
				<span>
					<span class="inline-block h-1.5 w-1.5 rounded-full bg-green-400"></span>
					ρ ≥ 0.8 good
				</span>
				<span>
					<span class="inline-block h-1.5 w-1.5 rounded-full bg-yellow-400"></span>
					0.667&ndash;0.8 tentative
				</span>
				<span>
					<span class="inline-block h-1.5 w-1.5 rounded-full bg-red-400"></span>
					&lt; 0.667 poor
				</span>
			</div>
			<div class="flex flex-wrap gap-x-4 gap-y-1">
				<span class="font-medium text-[var(--text-secondary)]"
					>MAE &amp; |bias| (same bands as MAD)</span
				>
				<span>
					<span class="inline-block h-1.5 w-1.5 rounded-full bg-green-400"></span>
					&le; 0.3 good
				</span>
				<span>
					<span class="inline-block h-1.5 w-1.5 rounded-full bg-yellow-400"></span>
					0.3&ndash;0.6 moderate
				</span>
				<span>
					<span class="inline-block h-1.5 w-1.5 rounded-full bg-red-400"></span>
					&gt; 0.6 poor
				</span>
			</div>
		</div>
	</div>
{/if}
