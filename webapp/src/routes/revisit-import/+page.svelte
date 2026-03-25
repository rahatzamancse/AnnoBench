<script lang="ts">
	import {
		Upload,
		FileUp,
		Loader2,
		X,
		CheckCircle,
		AlertTriangle,
		ChevronDown,
		ChevronRight,
		User,
		SkipForward,
		BarChart3
	} from 'lucide-svelte';
	import { onMount } from 'svelte';
	import type { EChartsOption } from 'echarts';
	import { API_BASE } from '$lib/utils';
	import { scoringRubricsState, loadScoringRubrics } from '$lib/stores.svelte';
	import { computeAgreementStats, type AgreementResult } from '$lib/agreement';
	import { AGREEMENT_PAIRWISE_MAD_HEATMAP_COLORS } from '$lib/agreementCharts';
	import EChart from '$lib/components/EChart.svelte';

	interface TrialEntry {
		identifier: string;
		componentName: string;
		answer: Record<string, unknown>;
		parameters?: {
			taskType?: string;
			chartId?: string;
			taskId?: string;
			configGroup?: string;
			meta?: {
				datasetId?: string;
				chartId?: string;
				taskId?: string;
				modelInfo?: Record<string, unknown>;
				benchmarkConfig?: Record<string, unknown>;
			};
		};
		endTime?: number;
	}

	interface Participant {
		participantId: string;
		answers: Record<string, TrialEntry>;
	}

	interface ParsedTrial {
		identifier: string;
		componentName: string;
		chartId: string;
		taskId: string;
		configGroup: string;
		datasetId: string;
		ratings: Record<string, string>;
		feedback?: string;
	}

	interface SkippedEntry {
		identifier: string;
		reason: string;
	}

	interface ParticipantPreview {
		participantId: string;
		trials: ParsedTrial[];
		skipped: SkippedEntry[];
	}

	interface PreviewData {
		participants: ParticipantPreview[];
		totalTrials: number;
		totalSkipped: number;
		uniqueCharts: Set<string>;
		uniqueTasks: Set<string>;
		configGroups: Set<string>;
		datasets: Set<string>;
	}

	interface ImportResult {
		status: string;
		imported: number;
		updated: number;
		skipped: number;
		errors: string[];
	}

	let fileInput = $state<HTMLInputElement | null>(null);
	let rawData = $state<Participant[] | null>(null);
	let fileName = $state<string | null>(null);
	let parseError = $state<string | null>(null);
	let importing = $state(false);
	let importResult = $state<ImportResult | null>(null);
	let importError = $state<string | null>(null);
	let dragOver = $state(false);
	let expandedParticipants = $state<Set<string>>(new Set());
	let showSkipped = $state(false);

	const preview = $derived.by((): PreviewData | null => {
		if (!rawData) return null;

		const data: PreviewData = {
			participants: [],
			totalTrials: 0,
			totalSkipped: 0,
			uniqueCharts: new Set(),
			uniqueTasks: new Set(),
			configGroups: new Set(),
			datasets: new Set()
		};

		for (const participant of rawData) {
			const pp: ParticipantPreview = {
				participantId: participant.participantId,
				trials: [],
				skipped: []
			};

			for (const [id, entry] of Object.entries(participant.answers ?? {})) {
				const meta = entry.parameters?.meta;
				const answer = entry.answer;

				if (!entry.parameters || !meta) {
					continue;
				}
				if (!answer || typeof answer !== 'object' || Object.keys(answer).length === 0) {
					pp.skipped.push({ identifier: id, reason: 'Empty answer' });
					continue;
				}
				if (!('ratings' in answer)) {
					pp.skipped.push({ identifier: id, reason: 'No ratings in answer' });
					continue;
				}

				const chartId = meta.chartId ?? entry.parameters.chartId ?? '';
				const taskId = meta.taskId ?? entry.parameters.taskId ?? '';
				const configGroup = entry.parameters.configGroup ?? '';
				const datasetId = meta.datasetId ?? '';

				pp.trials.push({
					identifier: id,
					componentName: entry.componentName ?? id,
					chartId,
					taskId,
					configGroup,
					datasetId,
					ratings: answer.ratings as Record<string, string>,
					feedback: (answer as Record<string, unknown>).feedback as string | undefined
				});

				if (chartId) data.uniqueCharts.add(chartId);
				if (taskId) data.uniqueTasks.add(taskId);
				if (configGroup) data.configGroups.add(configGroup);
				if (datasetId) data.datasets.add(datasetId);
			}

			data.totalTrials += pp.trials.length;
			data.totalSkipped += pp.skipped.length;
			data.participants.push(pp);
		}

		return data;
	});

	onMount(() => {
		loadScoringRubrics();
	});

	function questionToKeyword(questionText: string): string {
		const rubrics = scoringRubricsState.rubrics;
		if (rubrics) {
			for (const questions of Object.values(rubrics)) {
				for (const q of questions) {
					if (q.question === questionText) return q.keyword;
				}
			}
		}
		return questionText.length > 20 ? questionText.slice(0, 20) + '...' : questionText;
	}

	const agreementStats = $derived.by((): AgreementResult | null => {
		if (!preview || preview.participants.length < 2) return null;

		const ratings: Record<string, Record<string, Record<string, number>>> = {};
		for (const pp of preview.participants) {
			const pid = pp.participantId;
			ratings[pid] = {};
			for (const trial of pp.trials) {
				// Match trials by semantic identity, not raw Revisit key
				// (Revisit appends a per-participant sequence suffix that differs across participants)
				const trialKey = `${trial.configGroup}/${trial.chartId}/${trial.taskId}`;
				const dimScores: Record<string, number> = {};
				for (const [questionText, scoreStr] of Object.entries(trial.ratings)) {
					const dim = questionToKeyword(questionText);
					const val = parseInt(scoreStr, 10);
					if (!isNaN(val)) dimScores[dim] = val;
				}
				if (Object.keys(dimScores).length > 0) {
					ratings[pid][trialKey] = dimScores;
				}
			}
		}

		return computeAgreementStats(ratings);
	});

	let selectedHeatmapDim = $state<string | null>(null);

	const activeHeatmapDim = $derived(
		selectedHeatmapDim && agreementStats?.dimensions.includes(selectedHeatmapDim)
			? selectedHeatmapDim
			: agreementStats?.dimensions[0] ?? null
	);

	const heatmapOption = $derived.by((): EChartsOption | null => {
		if (!agreementStats || agreementStats.numRaters <= 2 || !activeHeatmapDim) return null;
		const dimData = agreementStats.perDimension[activeHeatmapDim];
		if (!dimData?.pairwiseMad) return null;

		const pIds = agreementStats.participantIds;
		const labels = pIds.map((id) => (id.length > 10 ? id.slice(0, 10) + '..' : id));

		const data: [number, number, number | string][] = [];
		let maxVal = 0;
		for (let i = 0; i < pIds.length; i++) {
			for (let j = 0; j < pIds.length; j++) {
				if (i === j) {
					data.push([i, j, '-']);
				} else {
					const v = dimData.pairwiseMad[i][j];
					data.push([i, j, Math.round(v * 1000) / 1000]);
					if (v > maxVal) maxVal = v;
				}
			}
		}

		return {
			tooltip: {
				formatter(params: unknown) {
					const p = params as { data: [number, number, number | string] };
					if (p.data[2] === '-') return `${pIds[p.data[0]]}<br/>Self`;
					return `${pIds[p.data[0]]} vs ${pIds[p.data[1]]}<br/>MAD: <b>${p.data[2]}</b>`;
				}
			},
			grid: { left: 100, right: 40, top: 10, bottom: 80 },
			xAxis: {
				type: 'category',
				data: labels,
				axisLabel: { rotate: 45, fontSize: 10, color: 'rgba(255,255,255,0.6)' },
				splitArea: { show: false }
			},
			yAxis: {
				type: 'category',
				data: labels,
				axisLabel: { fontSize: 10, color: 'rgba(255,255,255,0.6)' },
				splitArea: { show: false }
			},
			visualMap: {
				min: 0,
				max: Math.max(maxVal, 0.5),
				calculable: true,
				orient: 'horizontal',
				left: 'center',
				bottom: 0,
				inRange: { color: [...AGREEMENT_PAIRWISE_MAD_HEATMAP_COLORS] },
				textStyle: { color: 'rgba(255,255,255,0.5)', fontSize: 10 }
			},
			series: [
				{
					type: 'heatmap',
					data: data.filter((d) => d[2] !== '-'),
					label: {
						show: true,
						fontSize: 11,
						color: '#fff',
						formatter(params: unknown) {
							const p = params as { data: [number, number, number] };
							return p.data[2].toFixed(2);
						}
					},
					emphasis: { itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0, 0, 0, 0.5)' } }
				}
			]
		} satisfies EChartsOption;
	});

	function coefficientColor(val: number): string {
		if (isNaN(val)) return 'text-[var(--text-primary)]/30';
		if (val >= 0.8) return 'text-green-400';
		if (val >= 0.667) return 'text-yellow-400';
		return 'text-red-400';
	}

	function madColor(val: number): string {
		if (isNaN(val)) return 'text-[var(--text-primary)]/30';
		if (val <= 0.3) return 'text-green-400';
		if (val <= 0.6) return 'text-yellow-400';
		return 'text-red-400';
	}

	function handleFile(file: File) {
		parseError = null;
		importResult = null;
		importError = null;
		rawData = null;
		expandedParticipants = new Set();
		showSkipped = false;
		fileName = file.name;

		const reader = new FileReader();
		reader.onload = (e) => {
			try {
				const parsed = JSON.parse(e.target?.result as string);
				if (!Array.isArray(parsed)) {
					parseError = 'Expected a JSON array of participant objects';
					return;
				}
				rawData = parsed;
			} catch (err) {
				parseError = `Failed to parse JSON: ${err instanceof Error ? err.message : String(err)}`;
			}
		};
		reader.readAsText(file);
	}

	function onFileSelect(e: Event) {
		const input = e.target as HTMLInputElement;
		const file = input.files?.[0];
		if (file) handleFile(file);
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		dragOver = false;
		const file = e.dataTransfer?.files?.[0];
		if (file) handleFile(file);
	}

	function clearFile() {
		rawData = null;
		fileName = null;
		parseError = null;
		importResult = null;
		importError = null;
		expandedParticipants = new Set();
		showSkipped = false;
		if (fileInput) fileInput.value = '';
	}

	function toggleParticipant(id: string) {
		const next = new Set(expandedParticipants);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		expandedParticipants = next;
	}

	async function handleImport() {
		if (!rawData || importing) return;
		importing = true;
		importError = null;
		importResult = null;

		try {
			const blob = new Blob([JSON.stringify(rawData)], { type: 'application/json' });
			const formData = new FormData();
			formData.append('file', blob, fileName ?? 'revisit-results.json');

			const response = await fetch(`${API_BASE}/benchmark/revisit-import`, {
				method: 'POST',
				body: formData
			});

			if (!response.ok) {
				const err = await response.json().catch(() => ({ detail: 'Import failed' }));
				importError = typeof err.detail === 'string' ? err.detail : 'Import failed';
				return;
			}

			importResult = await response.json();
		} catch (e) {
			importError = e instanceof Error ? e.message : 'Import failed';
		} finally {
			importing = false;
		}
	}

	function truncateId(id: string, len = 12): string {
		return id.length > len ? id.slice(0, len) + '...' : id;
	}
</script>

<div class="space-y-8">
	<!-- Header -->
	<div>
		<h1 class="flex items-center gap-3 text-2xl font-bold text-[var(--text-primary)]">
			<FileUp class="h-7 w-7 text-[var(--color-aurora-cyan)]" />
			Revisit Import
		</h1>
		<p class="mt-1 text-[var(--text-primary)]/40">
			Import manual evaluation results from a completed Revisit study
		</p>
	</div>

	<div class="grid grid-cols-1 gap-8 lg:grid-cols-5">
		<!-- Left: Upload & Preview -->
		<div class="space-y-4 lg:col-span-3">
			<!-- Upload area -->
			<div class="glass rounded-xl p-6">
				<h2 class="mb-4 text-lg font-semibold text-[var(--text-primary)]">Study Results File</h2>

				{#if !rawData && !parseError}
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div
						class="relative flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 transition-colors {dragOver
							? 'border-[var(--color-aurora-cyan)] bg-[var(--color-aurora-cyan)]/5'
							: 'border-white/10 hover:border-white/20 hover:bg-white/[0.02]'}"
						onclick={() => fileInput?.click()}
						ondragover={(e) => {
							e.preventDefault();
							dragOver = true;
						}}
						ondragleave={() => (dragOver = false)}
						ondrop={onDrop}
						onkeydown={(e) => {
							if (e.key === 'Enter' || e.key === ' ') fileInput?.click();
						}}
						role="button"
						tabindex="0"
					>
						<Upload class="mb-3 h-10 w-10 text-[var(--text-primary)]/20" />
						<p class="text-sm text-[var(--text-primary)]/60">
							Drop your Revisit results JSON here, or
							<span class="text-[var(--color-aurora-cyan)] underline">browse</span>
						</p>
						<p class="mt-1 text-xs text-[var(--text-primary)]/30">
							JSON file exported from a completed Revisit study
						</p>
						<input
							bind:this={fileInput}
							type="file"
							accept=".json,application/json"
							class="hidden"
							onchange={onFileSelect}
						/>
					</div>
				{:else}
					<div class="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-4 py-3">
						<FileUp class="h-5 w-5 flex-shrink-0 text-[var(--color-aurora-cyan)]" />
						<div class="min-w-0 flex-1">
							<p class="truncate text-sm font-medium text-[var(--text-primary)]">{fileName}</p>
							{#if parseError}
								<p class="text-xs text-red-400">{parseError}</p>
							{:else if rawData}
								<p class="text-xs text-[var(--text-primary)]/40">
									{rawData.length} participant{rawData.length !== 1 ? 's' : ''} loaded
								</p>
							{/if}
						</div>
						<button
							type="button"
							onclick={clearFile}
							class="rounded p-1 text-[var(--text-primary)]/40 transition-colors hover:bg-white/10 hover:text-[var(--text-primary)]"
						>
							<X class="h-4 w-4" />
						</button>
					</div>
				{/if}
			</div>

			<!-- Preview Stats -->
			{#if preview}
				<div class="glass rounded-xl p-6">
					<h2 class="mb-4 text-lg font-semibold text-[var(--text-primary)]">Preview</h2>

					<!-- Summary cards -->
					<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
						<div class="rounded-lg bg-white/[0.03] p-3">
							<div class="text-2xl font-bold text-[var(--color-aurora-cyan)]">
								{preview.participants.length}
							</div>
							<div class="text-xs text-[var(--text-primary)]/40">Participants</div>
						</div>
						<div class="rounded-lg bg-white/[0.03] p-3">
							<div class="text-2xl font-bold text-[var(--color-aurora-purple)]">
								{preview.totalTrials}
							</div>
							<div class="text-xs text-[var(--text-primary)]/40">Task Trials</div>
						</div>
						<div class="rounded-lg bg-white/[0.03] p-3">
							<div class="text-2xl font-bold text-[var(--text-primary)]/60">
								{preview.totalSkipped}
							</div>
							<div class="text-xs text-[var(--text-primary)]/40">Skipped Entries</div>
						</div>
						<div class="rounded-lg bg-white/[0.03] p-3">
							<div class="text-2xl font-bold text-[var(--text-primary)]">
								{preview.uniqueCharts.size}
							</div>
							<div class="text-xs text-[var(--text-primary)]/40">Unique Charts</div>
						</div>
						<div class="rounded-lg bg-white/[0.03] p-3">
							<div class="text-2xl font-bold text-[var(--text-primary)]">
								{preview.uniqueTasks.size}
							</div>
							<div class="text-xs text-[var(--text-primary)]/40">Unique Tasks</div>
						</div>
						<div class="rounded-lg bg-white/[0.03] p-3">
							<div class="text-2xl font-bold text-[var(--text-primary)]">
								{preview.datasets.size}
							</div>
							<div class="text-xs text-[var(--text-primary)]/40">Datasets</div>
						</div>
					</div>

					<!-- Config groups & datasets tags -->
					{#if preview.configGroups.size > 0}
						<div class="mt-4">
							<h3 class="mb-2 text-xs font-medium text-[var(--text-primary)]/50">
								Model Configurations
							</h3>
							<div class="flex flex-wrap gap-1.5">
								{#each [...preview.configGroups].sort() as group}
									<span
										class="rounded bg-[var(--color-aurora-purple)]/10 px-2 py-1 text-xs text-[var(--color-aurora-purple)]"
									>
										{group}
									</span>
								{/each}
							</div>
						</div>
					{/if}
					{#if preview.datasets.size > 0}
						<div class="mt-3">
							<h3 class="mb-2 text-xs font-medium text-[var(--text-primary)]/50">Datasets</h3>
							<div class="flex flex-wrap gap-1.5">
								{#each [...preview.datasets].sort() as ds}
									<span
										class="rounded bg-[var(--color-aurora-cyan)]/10 px-2 py-1 text-xs text-[var(--color-aurora-cyan)]"
									>
										{ds}
									</span>
								{/each}
							</div>
						</div>
					{/if}
				</div>

			<!-- Inter-Rater Agreement -->
			{#if agreementStats}
				<div class="glass rounded-xl p-6">
					<h2 class="mb-1 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
						<BarChart3 class="h-5 w-5 text-[var(--color-aurora-purple)]" />
						Inter-Rater Agreement
					</h2>
					<p class="mb-4 text-xs text-[var(--text-primary)]/40">
						{agreementStats.numRaters} raters &middot; {agreementStats.commonItems} common items &middot;
						{agreementStats.perDimension[agreementStats.dimensions[0]]?.coefficientName ?? ''}
					</p>

					<!-- Stats Table -->
					<div class="overflow-x-auto">
						<table class="w-full text-sm">
							<thead>
								<tr class="border-b border-white/10 text-left text-xs text-[var(--text-primary)]/50">
									<th class="pb-2 pr-4 font-medium">Dimension</th>
									<th class="pb-2 pr-4 font-medium">
										{agreementStats.numRaters === 2 ? "Cohen's \u03BA" : "Krippendorff's \u03B1"}
									</th>
									<th class="pb-2 font-medium">MAD</th>
								</tr>
							</thead>
							<tbody>
								{#each agreementStats.dimensions as dim}
									{@const d = agreementStats.perDimension[dim]}
									<tr class="border-b border-white/5">
										<td class="py-2 pr-4 font-medium text-[var(--text-primary)]">{dim}</td>
										<td class="py-2 pr-4 font-mono {coefficientColor(d.coefficient)}">
											{isNaN(d.coefficient) ? 'N/A' : d.coefficient.toFixed(3)}
										</td>
										<td class="py-2 font-mono {madColor(d.mad)}">
											{isNaN(d.mad) ? 'N/A' : d.mad.toFixed(3)}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>

					<!-- Interpretation legend -->
					<div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-[var(--text-primary)]/40">
						<span>
							<span class="inline-block h-1.5 w-1.5 rounded-full bg-green-400"></span>
							{agreementStats.numRaters === 2 ? '\u03BA' : '\u03B1'} &ge; 0.8 good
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

					<!-- Pairwise MAD Heatmap (>2 raters) -->
					{#if agreementStats.numRaters > 2 && heatmapOption}
						<div class="mt-6 border-t border-white/5 pt-4">
							<h3 class="mb-3 text-sm font-medium text-[var(--text-primary)]">
								Pairwise MAD Heatmap
							</h3>
							<div class="mb-3 flex flex-wrap gap-1.5">
								{#each agreementStats.dimensions as dim}
									<button
										type="button"
										class="rounded px-2 py-1 text-xs transition-colors {activeHeatmapDim === dim
											? 'bg-[var(--color-aurora-purple)]/20 text-[var(--color-aurora-purple)]'
											: 'bg-white/[0.03] text-[var(--text-primary)]/50 hover:bg-white/[0.06]'}"
										onclick={() => (selectedHeatmapDim = dim)}
									>
										{dim}
									</button>
								{/each}
							</div>
							<div style="aspect-ratio:1;max-width:500px;">
								<EChart option={heatmapOption} height="100%" />
							</div>
						</div>
					{/if}
				</div>
			{/if}

			<!-- Participants detail -->
			<div class="glass rounded-xl p-6">
				<h2 class="mb-4 text-lg font-semibold text-[var(--text-primary)]">Participants</h2>
					<div class="space-y-2">
						{#each preview.participants as pp (pp.participantId)}
							{@const isExpanded = expandedParticipants.has(pp.participantId)}
							<div
								class="rounded-lg border transition-colors {isExpanded
									? 'border-[var(--color-aurora-cyan)]/30 bg-[var(--color-aurora-cyan)]/5'
									: 'border-white/5 bg-white/[0.02]'}"
							>
								<button
									type="button"
									class="flex w-full items-center gap-3 px-4 py-3 text-left"
									onclick={() => toggleParticipant(pp.participantId)}
								>
									{#if isExpanded}
										<ChevronDown class="h-4 w-4 flex-shrink-0 text-[var(--text-primary)]/40" />
									{:else}
										<ChevronRight class="h-4 w-4 flex-shrink-0 text-[var(--text-primary)]/40" />
									{/if}
									<User class="h-4 w-4 flex-shrink-0 text-[var(--color-aurora-cyan)]" />
									<span class="min-w-0 flex-1 truncate font-mono text-sm text-[var(--text-primary)]">
										{pp.participantId}
									</span>
									<div class="flex items-center gap-3 text-xs text-[var(--text-primary)]/40">
										<span>
											<span class="text-[var(--color-aurora-purple)]">{pp.trials.length}</span> trial{pp.trials.length !== 1 ? 's' : ''}
										</span>
										{#if pp.skipped.length > 0}
											<span>
												<span class="text-[var(--text-primary)]/50">{pp.skipped.length}</span> skipped
											</span>
										{/if}
									</div>
								</button>

								{#if isExpanded}
									<div class="border-t border-white/5 px-4 py-3">
										<!-- Trials -->
										{#if pp.trials.length > 0}
											<h4 class="mb-2 text-xs font-medium text-[var(--text-primary)]/50">
												Task Trials ({pp.trials.length})
											</h4>
											<div class="max-h-60 space-y-1 overflow-y-auto rounded-lg bg-black/20 p-2">
												{#each pp.trials as trial}
													<div
														class="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-[var(--bg-input)]"
													>
														<span
															class="font-mono text-xs text-[var(--text-primary)]/70"
														>
															{trial.chartId}
														</span>
														<span class="text-xs text-[var(--text-primary)]/30">/</span>
														<span class="text-xs text-[var(--text-primary)]/60">
															{trial.taskId}
														</span>
														<span
															class="ml-auto rounded bg-[var(--color-aurora-purple)]/10 px-1.5 py-0.5 text-[10px] text-[var(--color-aurora-purple)]"
														>
															{trial.configGroup}
														</span>
														<span
															class="rounded bg-[var(--color-aurora-cyan)]/10 px-1.5 py-0.5 text-[10px] text-[var(--color-aurora-cyan)]"
														>
															{trial.datasetId}
														</span>
													</div>
												{/each}
											</div>
										{/if}

										<!-- Skipped -->
										{#if pp.skipped.length > 0}
											<h4
												class="mb-2 mt-3 text-xs font-medium text-[var(--text-primary)]/50"
											>
												Skipped Entries ({pp.skipped.length})
											</h4>
											<div class="max-h-40 space-y-1 overflow-y-auto rounded-lg bg-black/20 p-2">
												{#each pp.skipped as entry}
													<div
														class="flex items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-[var(--bg-input)]"
													>
														<SkipForward
															class="h-3 w-3 flex-shrink-0 text-[var(--text-primary)]/30"
														/>
														<span
															class="min-w-0 flex-1 truncate font-mono text-[var(--text-primary)]/50"
														>
															{entry.identifier}
														</span>
														<span
															class="flex-shrink-0 rounded bg-yellow-500/10 px-1.5 py-0.5 text-[10px] text-yellow-400"
														>
															{entry.reason}
														</span>
													</div>
												{/each}
											</div>
										{/if}
									</div>
								{/if}
							</div>
						{/each}
					</div>
				</div>

				<!-- All skipped entries (global view) -->
				{#if preview.totalSkipped > 0}
					<div class="glass rounded-xl p-6">
						<button
							type="button"
							class="flex w-full items-center gap-2 text-left"
							onclick={() => (showSkipped = !showSkipped)}
						>
							{#if showSkipped}
								<ChevronDown class="h-4 w-4 text-[var(--text-primary)]/40" />
							{:else}
								<ChevronRight class="h-4 w-4 text-[var(--text-primary)]/40" />
							{/if}
							<AlertTriangle class="h-4 w-4 text-yellow-400" />
							<h2 class="text-lg font-semibold text-[var(--text-primary)]">
								All Skipped Entries ({preview.totalSkipped})
							</h2>
						</button>

						{#if showSkipped}
							<div
								class="mt-4 max-h-80 space-y-1 overflow-y-auto rounded-lg bg-black/20 p-2"
							>
								{#each preview.participants as pp}
									{#each pp.skipped as entry}
										<div
											class="flex items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-[var(--bg-input)]"
										>
											<span
												class="w-24 flex-shrink-0 truncate font-mono text-[var(--color-aurora-cyan)]/60"
												title={pp.participantId}
											>
												{truncateId(pp.participantId, 10)}
											</span>
											<span
												class="min-w-0 flex-1 truncate font-mono text-[var(--text-primary)]/50"
											>
												{entry.identifier}
											</span>
											<span
												class="flex-shrink-0 rounded bg-yellow-500/10 px-1.5 py-0.5 text-[10px] text-yellow-400"
											>
												{entry.reason}
											</span>
										</div>
									{/each}
								{/each}
							</div>
						{/if}
					</div>
				{/if}
			{/if}
		</div>

		<!-- Right: Import action & results -->
		<div class="space-y-4 lg:col-span-2">
			{#if preview}
				<!-- Summary before import -->
				<div
					class="rounded-xl border border-[var(--color-aurora-cyan)]/20 bg-[var(--color-aurora-cyan)]/5 p-4"
				>
					<div class="mb-3 text-sm font-medium text-[var(--text-primary)]">Import Summary</div>
					<div class="space-y-1 text-xs text-[var(--text-primary)]/60">
						<p>
							<span class="text-[var(--text-primary)]">{preview.participants.length}</span>
							participant{preview.participants.length !== 1 ? 's' : ''}
						</p>
						<p>
							<span class="text-[var(--text-primary)]">{preview.totalTrials}</span>
							evaluation{preview.totalTrials !== 1 ? 's' : ''} to import
						</p>
						{#if preview.totalSkipped > 0}
							<p>
								<span class="text-[var(--text-primary)]/40">{preview.totalSkipped}</span>
								non-task entries will be skipped
							</p>
						{/if}
					</div>
				</div>
			{/if}

			<!-- Errors -->
			{#if importError}
				<div
					class="flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300"
				>
					<X class="mt-0.5 h-4 w-4 flex-shrink-0" />
					<span>{importError}</span>
				</div>
			{/if}

			<!-- Import result -->
			{#if importResult}
				<div class="glass rounded-xl p-6">
					<div class="mb-4 flex items-center gap-2">
						<CheckCircle class="h-5 w-5 text-green-400" />
						<h2 class="text-lg font-semibold text-[var(--text-primary)]">Import Complete</h2>
					</div>

					<div class="space-y-2 text-sm">
						{#if importResult.imported > 0}
							<div class="flex items-center gap-2">
								<span class="inline-block h-2 w-2 rounded-full bg-green-400"></span>
								<span class="text-[var(--text-primary)]">{importResult.imported}</span>
								<span class="text-[var(--text-primary)]/50"
									>new evaluation{importResult.imported !== 1 ? 's' : ''} imported</span
								>
							</div>
						{/if}
						{#if importResult.updated > 0}
							<div class="flex items-center gap-2">
								<span class="inline-block h-2 w-2 rounded-full bg-yellow-400"></span>
								<span class="text-[var(--text-primary)]">{importResult.updated}</span>
								<span class="text-[var(--text-primary)]/50"
									>existing evaluation{importResult.updated !== 1 ? 's' : ''} updated</span
								>
							</div>
						{/if}
						{#if importResult.skipped > 0}
							<div class="flex items-center gap-2">
								<span class="inline-block h-2 w-2 rounded-full bg-[var(--text-primary)]/30"
								></span>
								<span class="text-[var(--text-primary)]">{importResult.skipped}</span>
								<span class="text-[var(--text-primary)]/50">entries skipped</span>
							</div>
						{/if}
						{#if importResult.errors.length > 0}
							<div class="mt-3 rounded-lg border border-red-500/20 bg-red-500/5 p-3">
								<div class="mb-2 flex items-center gap-1 text-xs font-medium text-red-400">
									<AlertTriangle class="h-3.5 w-3.5" />
									{importResult.errors.length} error{importResult.errors.length !== 1
										? 's'
										: ''}
								</div>
								<div class="max-h-40 space-y-1 overflow-y-auto text-xs text-red-300/70">
									{#each importResult.errors as err}
										<p class="font-mono">{err}</p>
									{/each}
								</div>
							</div>
						{/if}
					</div>
				</div>
			{/if}

			<!-- Import button -->
			{#if preview && !importResult}
				<button
					type="button"
					disabled={!preview || preview.totalTrials === 0 || importing}
					onclick={handleImport}
					class="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[var(--color-aurora-cyan)] to-[var(--color-aurora-purple)] px-6 py-3 text-sm font-medium text-[var(--text-primary)] transition-all hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100"
				>
					{#if importing}
						<Loader2 class="h-4 w-4 animate-spin" />
						Importing...
					{:else}
						<FileUp class="h-5 w-5" />
						Import {preview.totalTrials} Evaluation{preview.totalTrials !== 1 ? 's' : ''}
					{/if}
				</button>
			{/if}
		</div>
	</div>
</div>
