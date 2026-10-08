<script lang="ts">
	import {
		ClipboardCheck,
		Send,
		Loader2,
		AlertCircle,
		HelpCircle,
		X,
		Check,
		Image,
		MessageSquare
	} from '@lucide/svelte';
	import type {
		ManualQuestion,
		ManualEvaluationResponse,
		ManualEvaluationResult,
		QuestionConfig,
		SliderConfig,
		TextConfig,
		NumberConfig,
		RegexConfig,
		MultipleChoiceConfig,
		SingleChoiceConfig,
		TaskResult
	} from '#lib/stores.svelte.js';
	import ChartRenderer from './ChartRenderer.svelte';
	import CodeViewer from './CodeViewer.svelte';
	import { API_BASE, datasetApiBase, lightbox, getCodeLanguage } from '#lib/utils.js';
	import { datasetsState, configState } from '#lib/stores.svelte.js';

	type ParticipantEvaluation = {
		manual_evaluation_results?: ManualEvaluationResult;
		[key: string]: unknown;
	};

	let {
		questions,
		allEvaluations = {},
		currentParticipantId = '',
		onSubmit,
		onCancel,
		disabled = false,
		taskInfo = null,
		taskResult = null
	}: {
		questions: ManualQuestion[];
		allEvaluations?: Record<string, ParticipantEvaluation>;
		currentParticipantId?: string;
		onSubmit: (responses: ManualEvaluationResponse[], notes?: string) => Promise<void>;
		onCancel: () => void;
		disabled?: boolean;
		taskInfo?: { chartId: string; taskId: string; taskType: string } | null;
		taskResult?: TaskResult | null;
	} = $props();

	const currentEval = $derived(
		currentParticipantId ? allEvaluations[currentParticipantId] : undefined
	);
	const existingResponses = $derived(currentEval?.manual_evaluation_results?.responses ?? null);
	const existingNotes = $derived(currentEval?.manual_evaluation_results?.notes ?? '');
	// Input format data fetching
	let inputFormatData = $state<{ format: string; content: string } | null>(null);
	let loadingInput = $state(false);

	// Derived values for visualization
	const chartId = $derived(taskResult?.chart_id ?? taskInfo?.chartId ?? '');
	let chartApiBase = $derived(
		datasetsState.selectedDatasetId ? datasetApiBase(datasetsState.selectedDatasetId) : ''
	);
	const chartRasterUrl = $derived(
		chartId && chartApiBase ? `${chartApiBase}/charts/${chartId}/file/render.png` : ''
	);

	function getAnnotationRasterUrl(key: 'original' | 'annotated'): string | null {
		const path = taskResult?.annotation_rasters?.[key];
		if (!path) return null;
		const dsId = taskResult?.dataset_id ?? datasetsState.selectedDatasetId ?? '';
		const cId = taskResult?.chart_id ?? chartId;
		const tId = taskResult?.task_id ?? '';
		if (!dsId || !cId || !tId) return null;
		return `${API_BASE}/benchmark/results/${encodeURIComponent(dsId)}/${encodeURIComponent(cId)}/${encodeURIComponent(tId)}/rasters/${path}`;
	}

	const outputRasterUrl = $derived(getAnnotationRasterUrl('annotated'));

	// Determine output format for code rendering
	function getOutputFormat(): string {
		if (typeof taskResult?.output_type === 'string' && taskResult.output_type.length > 0) {
			return taskResult.output_type;
		}
		if (!taskResult?.inputs_used || taskResult.inputs_used.length === 0) return 'json';
		const codeFormats = taskResult.inputs_used.filter((f) => f !== 'raster');
		return codeFormats.length > 0 ? codeFormats[0] : 'json';
	}

	const outputFormat = $derived(getOutputFormat());

	// Fetch input format content
	async function loadInputFormat() {
		if (!chartId || !taskResult?.inputs_used || !chartApiBase) return;

		// Get first code format (skip 'raster')
		const codeFormat = taskResult.inputs_used.find((f) => f !== 'raster');
		if (!codeFormat) return;

		loadingInput = true;
		try {
			const response = await fetch(`${chartApiBase}/charts/${chartId}`);
			if (response.ok) {
				const data = await response.json();
				if (data.formats && data.formats[codeFormat]) {
					inputFormatData = {
						format: codeFormat,
						content: data.formats[codeFormat].content || ''
					};
				}
			}
		} catch (e) {
			console.error('Failed to load input format:', e);
		} finally {
			loadingInput = false;
		}
	}

	$effect(() => {
		if (taskResult && chartId) {
			loadInputFormat();
		}
	});

	// State
	let responses = $state<Record<string, unknown>>({});
	let notes = $state('');
	let submitting = $state(false);
	let errors = $state<Record<string, string>>({});

	// Initialize responses and notes with defaults or existing values
	$effect(() => {
		const newResponses: Record<string, unknown> = {};
		for (const question of questions) {
			// Check for existing response
			const existing = existingResponses?.find((r) => r.question_id === question.id);
			if (existing) {
				newResponses[question.id] = existing.value;
			} else {
				// Set default based on question type
				newResponses[question.id] = getDefaultValue(question.config);
			}
		}
		responses = newResponses;
		notes = existingNotes || '';
	});

	function getDefaultValue(config: QuestionConfig): unknown {
		switch (config.type) {
			case 'slider':
				return config.default_value ?? (config.min_value + config.max_value) / 2;
			case 'text':
			case 'regex':
				return '';
			case 'number':
				return null;
			case 'multiple_choice':
				return [];
			case 'single_choice':
				return config.default_value ?? null;
			default:
				return null;
		}
	}

	function validateResponse(question: ManualQuestion, value: unknown): string | null {
		const config = question.config;

		switch (config.type) {
			case 'slider': {
				const sliderConfig = config as SliderConfig;
				const numValue = value as number;
				if (numValue < sliderConfig.min_value || numValue > sliderConfig.max_value) {
					return `Value must be between ${sliderConfig.min_value} and ${sliderConfig.max_value}`;
				}
				break;
			}
			case 'text': {
				const textConfig = config as TextConfig;
				if (textConfig.required && (!value || String(value).trim() === '')) {
					return 'This field is required';
				}
				if (textConfig.max_length && String(value).length > textConfig.max_length) {
					return `Maximum length is ${textConfig.max_length} characters`;
				}
				break;
			}
			case 'number': {
				const numConfig = config as NumberConfig;
				if (numConfig.required && (value === null || value === undefined || value === '')) {
					return 'This field is required';
				}
				if (value !== null && value !== undefined && value !== '') {
					const num = Number(value);
					if (isNaN(num)) return 'Must be a valid number';
					if (numConfig.min_value !== undefined && num < numConfig.min_value) {
						return `Value must be at least ${numConfig.min_value}`;
					}
					if (numConfig.max_value !== undefined && num > numConfig.max_value) {
						return `Value must be at most ${numConfig.max_value}`;
					}
				}
				break;
			}
			case 'regex': {
				const regexConfig = config as RegexConfig;
				if (regexConfig.required && (!value || String(value).trim() === '')) {
					return 'This field is required';
				}
				if (value) {
					try {
						const regex = new RegExp(regexConfig.pattern);
						if (!regex.test(String(value))) {
							return regexConfig.error_message;
						}
					} catch {
						return 'Invalid validation pattern';
					}
				}
				break;
			}
			case 'multiple_choice': {
				const mcConfig = config as MultipleChoiceConfig;
				const selections = (value as string[]) || [];
				if (mcConfig.required && selections.length === 0) {
					return 'Please select at least one option';
				}
				if (selections.length < mcConfig.min_selections) {
					return `Please select at least ${mcConfig.min_selections} options`;
				}
				if (mcConfig.max_selections && selections.length > mcConfig.max_selections) {
					return `Please select at most ${mcConfig.max_selections} options`;
				}
				break;
			}
			case 'single_choice': {
				const scConfig = config as SingleChoiceConfig;
				if (scConfig.required && (!value || String(value).trim() === '')) {
					return 'Please select an option';
				}
				break;
			}
		}
		return null;
	}

	function validateAll(): boolean {
		const newErrors: Record<string, string> = {};
		let valid = true;

		for (const question of questions) {
			const error = validateResponse(question, responses[question.id]);
			if (error) {
				newErrors[question.id] = error;
				valid = false;
			}
		}

		errors = newErrors;
		return valid;
	}

	async function handleSubmit() {
		if (!validateAll()) return;

		submitting = true;
		try {
			const responseList: ManualEvaluationResponse[] = questions.map((q) => ({
				question_id: q.id,
				value: responses[q.id],
				timestamp: new Date().toISOString()
			}));

			await onSubmit(responseList, notes || undefined);
		} finally {
			submitting = false;
		}
	}

	function toggleMultipleChoice(questionId: string, value: string) {
		const current = (responses[questionId] as string[]) || [];
		if (current.includes(value)) {
			responses[questionId] = current.filter((v) => v !== value);
		} else {
			responses[questionId] = [...current, value];
		}
	}

	// Matrix-radio mode: all questions must be single_choice (may differ in option count)
	const matrixMode = $derived(
		questions.length >= 2 && questions.every((q) => q.config.type === 'single_choice')
	);

	// Global max score across all questions (determines number of columns)
	const matrixMaxScore = $derived.by(() => {
		if (!matrixMode) return 0;
		let max = 0;
		for (const q of questions) {
			const opts = (q.config as SingleChoiceConfig).options;
			if (opts.length > max) max = opts.length;
		}
		return max;
	});

	// Column indices: [0, 1, 2, ..., matrixMaxScore - 1]
	const matrixColumns = $derived(Array.from({ length: matrixMaxScore }, (_, i) => i));

	// Quick lookup: for a question, which option values exist?
	function questionHasOption(question: ManualQuestion, colValue: string): boolean {
		const opts = (question.config as SingleChoiceConfig).options;
		return opts.some((o) => o.value === colValue);
	}
</script>

<!-- Modal Backdrop -->
<div
	class="modal-backdrop"
	onclick={onCancel}
	onkeydown={(e) => e.key === 'Escape' && onCancel()}
	role="button"
	tabindex="-1"
>
	<!-- Modal Content -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div
		class="modal-content"
		onclick={(e) => e.stopPropagation()}
		onkeydown={(e) => e.stopPropagation()}
		role="dialog"
		aria-modal="true"
		aria-labelledby="manual-eval-title"
		tabindex="-1"
	>
		<!-- Modal Header -->
		<div class="modal-header">
			<div class="header-left">
				<div class="header-icon">
					<ClipboardCheck class="h-5 w-5" />
				</div>
				<div>
					<h2 class="modal-title" id="manual-eval-title">Manual Evaluation</h2>
					{#if taskInfo}
						<p class="modal-subtitle">
							{taskInfo.chartId} / {taskInfo.taskId}
							<span class="task-type-badge {taskInfo.taskType}">{taskInfo.taskType}</span>
						</p>
					{/if}
				</div>
			</div>
			<button type="button" class="close-btn" onclick={onCancel} aria-label="Close">
				<X class="h-5 w-5" />
			</button>
		</div>

		<!-- Modal Body -->
		<div class="modal-body">
			<!-- Visualization Section -->
			{#if taskResult}
				<div class="visualization-section">
					<!-- Input / Output / Diff Side by Side -->
					<div class="viz-grid">
						<!-- Input Visualization -->
						<div class="viz-panel">
							<div class="viz-header">
								<Image class="h-4 w-4" />
								<span>Input</span>
							</div>
							<div class="viz-content">
								{#if taskResult.inputs_used?.includes('raster') || chartRasterUrl}
									<div class="viz-raster-container">
										<img src={chartRasterUrl} alt="Input chart" class="viz-raster" use:lightbox />
									</div>
								{/if}
								{#if inputFormatData}
									<div class="viz-code-container">
										{#if ['vegalite', 'vega', 'd3', 'ggplot2', 'svg'].includes(inputFormatData.format)}
											<div class="viz-render-container">
												<ChartRenderer
													format={inputFormatData.format as
														'vegalite' | 'vega' | 'd3' | 'ggplot2' | 'svg'}
													{chartId}
													class="viz-render"
												/>
											</div>
										{/if}
										<CodeViewer
											content={inputFormatData.content}
											language={getCodeLanguage(
												inputFormatData.format,
												configState.config?.format_metadata
											)}
											class="viz-code"
										/>
									</div>
								{:else if loadingInput}
									<div class="viz-loading">
										<Loader2 class="h-5 w-5 animate-spin" />
									</div>
								{/if}
							</div>
						</div>

						<!-- Output Visualization -->
						<div class="viz-panel">
							<div class="viz-header viz-header-output">
								<Image class="h-4 w-4" />
								<span>Output</span>
							</div>
							<div class="viz-content">
								{#if outputRasterUrl}
									<div class="viz-raster-container">
										<img
											src={outputRasterUrl}
											alt="Output annotated chart"
											class="viz-raster"
											use:lightbox
										/>
									</div>
								{:else if taskResult.model_output && taskResult.model_output !== '[RASTER_OUTPUT]'}
									<div class="viz-code-container">
										<CodeViewer
											content={taskResult.model_output}
											language={getCodeLanguage(outputFormat, configState.config?.format_metadata)}
											class="viz-code"
										/>
									</div>
								{:else if taskResult.model_output === '[RASTER_OUTPUT]'}
									<div class="viz-empty">Raster output - loading failed</div>
								{:else}
									<div class="viz-empty">No output available</div>
								{/if}
							</div>
						</div>
					</div>

					<!-- Prompt -->
					<div class="prompt-section">
						<div class="prompt-header">
							<MessageSquare class="h-4 w-4" />
							<span>Prompt</span>
						</div>
						<div class="prompt-content">
							<pre>{taskResult.prompt}</pre>
						</div>
					</div>
				</div>
			{/if}

			<!-- Questions Section -->
			<div class="questions-section">
				<div class="questions-header">
					<ClipboardCheck class="h-4 w-4" />
					<span>Evaluation Questions</span>
				</div>

				{#if matrixMode}
					<!-- Matrix-radio (likert) layout -->
					<div class="likert-matrix-wrapper">
						<table class="likert-matrix">
							<thead>
								<tr>
									<th class="likert-question-header"></th>
									{#each matrixColumns as col}
										<th class="likert-col-header">{col}</th>
									{/each}
								</tr>
							</thead>
							<tbody>
								{#each questions as question (question.id)}
									{@const error = errors[question.id]}
									<tr class="likert-row {error ? 'has-error' : ''}">
										<td class="likert-question-cell">
											<span class="likert-question-text">{question.label}</span>
											{#if question.help_text}
												<span class="help-icon" title={question.help_text}>
													<HelpCircle class="h-3.5 w-3.5" />
												</span>
											{/if}
											{#if error}
												<div class="error-message">
													<AlertCircle class="h-3.5 w-3.5" />
													{error}
												</div>
											{/if}
										</td>
										{#each matrixColumns as col}
											{@const colValue = String(col)}
											{@const hasOption = questionHasOption(question, colValue)}
											{@const isSelected = responses[question.id] === colValue}
											<td class="likert-radio-cell">
												{#if hasOption}
													<button
														type="button"
														class="likert-radio {isSelected ? 'checked' : ''}"
														onclick={() => (responses[question.id] = colValue)}
														{disabled}
														aria-label="{question.label}: {col}"
													>
														{#if isSelected}
															<span class="likert-radio-dot"></span>
														{/if}
													</button>
												{/if}
											</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{:else}
					<!-- Individual question layout -->
					<div class="questions">
						{#each questions as question (question.id)}
							{@const config = question.config}
							{@const error = errors[question.id]}
							{@const value = responses[question.id]}

							<div class="question {error ? 'has-error' : ''}">
								<label class="question-label" for={question.id}>
									{question.label}
									{#if question.help_text}
										<span class="help-icon" title={question.help_text}>
											<HelpCircle class="h-3.5 w-3.5" />
										</span>
									{/if}
								</label>

								{#if config.type === 'slider'}
									{@const sliderConfig = config as SliderConfig}
									<div class="slider-container">
										<input
											type="range"
											id={question.id}
											min={sliderConfig.min_value}
											max={sliderConfig.max_value}
											step={sliderConfig.step}
											bind:value={responses[question.id]}
											{disabled}
											class="slider"
										/>
										<div class="slider-labels">
											{#if sliderConfig.labels}
												{#each Object.entries(sliderConfig.labels) as [labelValue, labelText]}
													<span
														class="slider-label"
														style="left: {((Number(labelValue) - sliderConfig.min_value) /
															(sliderConfig.max_value - sliderConfig.min_value)) *
															100}%"
													>
														{labelText}
													</span>
												{/each}
											{:else}
												<span class="slider-label" style="left: 0%">{sliderConfig.min_value}</span>
												<span class="slider-label" style="left: 100%">{sliderConfig.max_value}</span
												>
											{/if}
										</div>
										{#if sliderConfig.show_value}
											<div class="slider-value">{value}</div>
										{/if}
									</div>
								{:else if config.type === 'text'}
									{@const textConfig = config as TextConfig}
									{#if textConfig.multiline}
										<textarea
											id={question.id}
											placeholder={textConfig.placeholder}
											maxlength={textConfig.max_length}
											bind:value={responses[question.id]}
											{disabled}
											class="text-input multiline"></textarea>
									{:else}
										<input
											type="text"
											id={question.id}
											placeholder={textConfig.placeholder}
											maxlength={textConfig.max_length}
											bind:value={responses[question.id]}
											{disabled}
											class="text-input"
										/>
									{/if}
									{#if textConfig.max_length}
										<span class="char-count">
											{String(value || '').length}/{textConfig.max_length}
										</span>
									{/if}
								{:else if config.type === 'number'}
									{@const numConfig = config as NumberConfig}
									<input
										type="number"
										id={question.id}
										placeholder={numConfig.placeholder}
										min={numConfig.min_value}
										max={numConfig.max_value}
										step={numConfig.step}
										bind:value={responses[question.id]}
										{disabled}
										class="text-input number-input"
									/>
								{:else if config.type === 'regex'}
									{@const regexConfig = config as RegexConfig}
									<input
										type="text"
										id={question.id}
										placeholder={regexConfig.placeholder}
										bind:value={responses[question.id]}
										{disabled}
										class="text-input"
									/>
								{:else if config.type === 'multiple_choice'}
									{@const mcConfig = config as MultipleChoiceConfig}
									<div class="choices multiple">
										{#each mcConfig.options as option}
											{@const isSelected = ((value as string[]) || []).includes(option.value)}
											<button
												type="button"
												class="choice-option {isSelected ? 'selected' : ''}"
												onclick={() => toggleMultipleChoice(question.id, option.value)}
												{disabled}
											>
												<span class="checkbox {isSelected ? 'checked' : ''}">
													{#if isSelected}
														<Check class="h-4 w-4" />
													{/if}
												</span>
												<span class="choice-content">
													<span class="choice-label">{option.label}</span>
													{#if option.description}
														<span class="choice-description">{option.description}</span>
													{/if}
												</span>
											</button>
										{/each}
									</div>
								{:else if config.type === 'single_choice'}
									{@const scConfig = config as SingleChoiceConfig}
									<div class="choices single">
										{#each scConfig.options as option}
											{@const isSelected = value === option.value}
											<button
												type="button"
												class="choice-option {isSelected ? 'selected' : ''}"
												onclick={() => (responses[question.id] = option.value)}
												{disabled}
											>
												<span class="radio {isSelected ? 'checked' : ''}">
													{#if isSelected}
														<span class="radio-dot"></span>
													{/if}
												</span>
												<span class="choice-content">
													<span class="choice-label">{option.label}</span>
													{#if option.description}
														<span class="choice-description">{option.description}</span>
													{/if}
												</span>
											</button>
										{/each}
									</div>
								{/if}

								{#if error}
									<div class="error-message">
										<AlertCircle class="h-3.5 w-3.5" />
										{error}
									</div>
								{/if}
							</div>
						{/each}
					</div>
				{/if}

				<!-- Notes field -->
				<div class="questions" style="margin-top: 0.75rem;">
					<div class="question notes">
						<label class="question-label" for="evaluator-notes">
							Notes (optional)
							<span class="help-icon" title="Add any additional comments or observations">
								<HelpCircle class="h-3.5 w-3.5" />
							</span>
						</label>
						<textarea
							id="evaluator-notes"
							placeholder="Add any additional notes..."
							bind:value={notes}
							{disabled}
							class="text-input multiline"></textarea>
					</div>
				</div>
			</div>
		</div>

		<!-- Modal Footer -->
		<div class="modal-footer">
			{#if !currentParticipantId}
				<div class="no-participant-warning">
					<AlertCircle class="h-4 w-4" />
					<span>Set a User Key in Settings to submit evaluations</span>
				</div>
			{/if}
			<button type="button" class="btn btn-secondary" onclick={onCancel} disabled={submitting}>
				Cancel
			</button>
			<button
				type="button"
				class="btn btn-primary"
				onclick={handleSubmit}
				disabled={disabled || submitting || !currentParticipantId}
			>
				{#if submitting}
					<Loader2 class="h-4 w-4 animate-spin" />
					Submitting...
				{:else}
					<Send class="h-4 w-4" />
					{currentEval ? 'Update' : 'Submit'}
				{/if}
			</button>
		</div>
	</div>
</div>

<style>
	.modal-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.8);
		backdrop-filter: blur(4px);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
		padding: 1rem;
	}

	.modal-content {
		background: var(--bg-surface);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 1rem;
		width: 95vw;
		max-width: 1400px;
		height: 90vh;
		display: flex;
		flex-direction: column;
		box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
		overflow: hidden;
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.5rem;
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
		flex-shrink: 0;
	}

	.header-left {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.header-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		background: rgba(var(--color-aurora-purple-rgb, 168, 85, 247), 0.2);
		color: var(--color-aurora-purple, #a855f7);
		border-radius: 0.5rem;
	}

	.modal-title {
		font-size: 1.125rem;
		font-weight: 600;
		color: white;
		margin: 0;
	}

	.modal-subtitle {
		font-size: 0.75rem;
		color: rgba(255, 255, 255, 0.5);
		margin: 0;
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.task-type-badge {
		font-size: 0.625rem;
		font-weight: 500;
		text-transform: uppercase;
		padding: 0.125rem 0.375rem;
		border-radius: 0.25rem;
	}

	.task-type-badge.annotation {
		background: rgba(var(--color-aurora-purple-rgb, 168, 85, 247), 0.2);
		color: var(--color-aurora-purple, #a855f7);
	}

	.task-type-badge.qa {
		background: rgba(var(--color-aurora-cyan-rgb, 34, 211, 238), 0.2);
		color: var(--color-aurora-cyan, #22d3ee);
	}

	.close-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 2rem;
		border-radius: 0.5rem;
		background: transparent;
		border: none;
		color: rgba(255, 255, 255, 0.4);
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.close-btn:hover {
		background: rgba(255, 255, 255, 0.1);
		color: white;
	}

	.modal-body {
		flex: 1;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		overflow-x: hidden;
		min-height: 0;
	}

	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		padding: 1rem 1.5rem;
		border-top: 1px solid rgba(255, 255, 255, 0.1);
		background: rgba(255, 255, 255, 0.02);
		flex-shrink: 0;
	}

	/* Visualization Section */
	.visualization-section {
		flex-shrink: 0;
		padding: 1rem 1.5rem;
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.viz-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 1rem;
		align-items: stretch;
	}

	.viz-panel {
		display: flex;
		flex-direction: column;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 0.5rem;
		overflow: hidden;
		background: rgba(255, 255, 255, 0.02);
		max-height: 320px;
	}

	.viz-header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 0.75rem;
		background: rgba(255, 255, 255, 0.05);
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
		font-size: 0.75rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.6);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		flex-shrink: 0;
	}

	.viz-header-output {
		color: var(--color-aurora-purple, #a855f7);
		background: rgba(var(--color-aurora-purple-rgb, 168, 85, 247), 0.1);
	}

	.viz-header-diff {
		color: var(--color-aurora-cyan, #22d3ee);
		background: rgba(var(--color-aurora-cyan-rgb, 34, 211, 238), 0.1);
	}

	.viz-content {
		flex: 1;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		overflow-x: hidden;
	}

	.viz-raster-container {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.5rem;
		background: rgba(0, 0, 0, 0.2);
		flex-shrink: 0;
	}

	.viz-raster {
		max-width: 100%;
		max-height: 180px;
		object-fit: contain;
		border-radius: 0.25rem;
		cursor: pointer;
	}

	.viz-code-container {
		flex-shrink: 0;
	}

	.viz-code-container :global(.code-viewer) {
		border-radius: 0;
	}

	.viz-code-container :global(.editor-container) {
		max-height: 120px;
	}

	.viz-render-container {
		max-height: 120px;
		overflow: hidden;
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
		flex-shrink: 0;
	}

	.viz-render-container :global(.chart-renderer) {
		min-height: 80px;
		max-height: 120px;
	}

	.viz-loading {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 2rem;
		color: rgba(255, 255, 255, 0.4);
	}

	.viz-empty {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 2rem;
		color: rgba(255, 255, 255, 0.3);
		font-size: 0.875rem;
	}

	.prompt-section {
		flex-shrink: 0;
	}

	.prompt-header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.75rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.6);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		margin-bottom: 0.5rem;
	}

	.prompt-content {
		background: rgba(0, 0, 0, 0.2);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 0.5rem;
		padding: 0.75rem;
		max-height: 80px;
		overflow: auto;
	}

	.prompt-content pre {
		margin: 0;
		font-size: 0.8125rem;
		color: rgba(255, 255, 255, 0.8);
		white-space: pre-wrap;
		word-break: break-word;
		font-family: inherit;
	}

	/* Questions Section */
	.questions-section {
		flex-shrink: 0;
		padding: 1rem 1.5rem;
		overflow-x: hidden;
	}

	.questions-header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.75rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.6);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		margin-bottom: 0.75rem;
	}

	.questions {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.question {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.question.has-error .text-input,
	.question.has-error .slider {
		border-color: var(--color-aurora-pink, #ec4899);
	}

	.question-label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.875rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.8);
	}

	.help-icon {
		display: inline-flex;
		color: rgba(255, 255, 255, 0.4);
		cursor: help;
	}

	.slider-container {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 0.5rem 0;
		overflow: hidden;
	}

	.slider {
		width: 100%;
		height: 0.5rem;
		appearance: none;
		background: rgba(255, 255, 255, 0.1);
		border-radius: 0.25rem;
		cursor: pointer;
	}

	.slider::-webkit-slider-thumb {
		appearance: none;
		width: 1.25rem;
		height: 1.25rem;
		background: linear-gradient(
			135deg,
			var(--color-aurora-cyan, #22d3ee),
			var(--color-aurora-purple, #a855f7)
		);
		border-radius: 50%;
		cursor: pointer;
		transition: transform 0.15s ease;
	}

	.slider::-webkit-slider-thumb:hover {
		transform: scale(1.1);
	}

	.slider:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.slider-labels {
		position: relative;
		height: 1.25rem;
		font-size: 0.75rem;
		color: rgba(255, 255, 255, 0.4);
		overflow: hidden;
	}

	.slider-label {
		position: absolute;
		transform: translateX(-50%);
		white-space: nowrap;
	}

	.slider-value {
		text-align: center;
		font-size: 1.5rem;
		font-weight: 600;
		color: var(--color-aurora-cyan, #22d3ee);
	}

	.text-input {
		padding: 0.75rem;
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 0.5rem;
		color: white;
		font-size: 0.875rem;
		transition: border-color 0.15s ease;
	}

	.text-input:focus {
		outline: none;
		border-color: var(--color-aurora-cyan, #22d3ee);
	}

	.text-input::placeholder {
		color: rgba(255, 255, 255, 0.3);
	}

	.text-input:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.text-input.multiline {
		min-height: 5rem;
		resize: vertical;
	}

	.number-input {
		max-width: 12rem;
	}

	.char-count {
		font-size: 0.75rem;
		color: rgba(255, 255, 255, 0.4);
		text-align: right;
	}

	.choices {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.choice-option {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 0.75rem;
		background: rgba(255, 255, 255, 0.03);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 0.5rem;
		cursor: pointer;
		transition: all 0.15s ease;
		text-align: left;
	}

	.choice-option:hover:not(:disabled) {
		background: rgba(255, 255, 255, 0.05);
		border-color: rgba(255, 255, 255, 0.2);
	}

	.choice-option.selected {
		background: rgba(var(--color-aurora-purple-rgb, 168, 85, 247), 0.1);
		border-color: rgba(var(--color-aurora-purple-rgb, 168, 85, 247), 0.3);
	}

	.choice-option:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.checkbox,
	.radio {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 1.25rem;
		height: 1.25rem;
		background: rgba(255, 255, 255, 0.1);
		border: 1px solid rgba(255, 255, 255, 0.2);
		color: var(--color-aurora-purple, #a855f7);
	}

	.checkbox {
		border-radius: 0.25rem;
	}

	.radio {
		border-radius: 50%;
	}

	.checkbox.checked,
	.radio.checked {
		background: rgba(var(--color-aurora-purple-rgb, 168, 85, 247), 0.2);
		border-color: var(--color-aurora-purple, #a855f7);
	}

	.radio-dot {
		width: 0.5rem;
		height: 0.5rem;
		background: var(--color-aurora-purple, #a855f7);
		border-radius: 50%;
	}

	.choice-content {
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
	}

	.choice-label {
		font-size: 0.875rem;
		color: white;
	}

	.choice-description {
		font-size: 0.75rem;
		color: rgba(255, 255, 255, 0.5);
	}

	.error-message {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 0.75rem;
		color: var(--color-aurora-pink, #ec4899);
	}

	.notes {
		margin-top: 0.5rem;
		padding-top: 1rem;
		border-top: 1px solid rgba(255, 255, 255, 0.1);
	}

	.btn {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.625rem 1.25rem;
		font-size: 0.875rem;
		font-weight: 500;
		border-radius: 0.5rem;
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.btn-primary {
		background: linear-gradient(
			135deg,
			var(--color-aurora-cyan, #22d3ee),
			var(--color-aurora-purple, #a855f7)
		);
		color: white;
		border: none;
	}

	.btn-primary:hover:not(:disabled) {
		transform: scale(1.02);
	}

	.btn-secondary {
		background: rgba(255, 255, 255, 0.05);
		color: rgba(255, 255, 255, 0.6);
		border: 1px solid rgba(255, 255, 255, 0.1);
	}

	.btn-secondary:hover:not(:disabled) {
		background: rgba(255, 255, 255, 0.1);
		color: white;
	}

	/* Likert matrix-radio layout */
	.likert-matrix-wrapper {
		overflow-x: auto;
	}

	.likert-matrix {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 0.5rem;
		overflow: hidden;
	}

	.likert-matrix thead {
		background: rgba(255, 255, 255, 0.05);
	}

	.likert-question-header {
		text-align: left;
		padding: 0.75rem 1rem;
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
	}

	.likert-col-header {
		text-align: center;
		padding: 0.75rem 0.5rem;
		font-size: 0.875rem;
		font-weight: 600;
		color: rgba(255, 255, 255, 0.7);
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
		min-width: 3rem;
	}

	.likert-row {
		border-bottom: 1px solid rgba(255, 255, 255, 0.06);
		transition: background 0.1s ease;
	}

	.likert-row:hover {
		background: rgba(255, 255, 255, 0.03);
	}

	.likert-row:last-child {
		border-bottom: none;
	}

	.likert-row.has-error {
		background: rgba(var(--color-aurora-pink-rgb, 236, 72, 153), 0.05);
	}

	.likert-question-cell {
		padding: 0.875rem 1rem;
		font-size: 0.875rem;
		color: rgba(255, 255, 255, 0.8);
		font-weight: 500;
		line-height: 1.4;
		vertical-align: middle;
		border-right: 1px solid rgba(255, 255, 255, 0.06);
	}

	.likert-question-text {
		display: inline;
	}

	.likert-radio-cell {
		text-align: center;
		padding: 0.875rem 0.5rem;
		vertical-align: middle;
	}

	.likert-radio {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 50%;
		border: 2px solid rgba(255, 255, 255, 0.2);
		background: transparent;
		cursor: pointer;
		transition: all 0.15s ease;
		padding: 0;
	}

	.likert-radio:hover:not(:disabled) {
		border-color: rgba(255, 255, 255, 0.4);
		background: rgba(255, 255, 255, 0.05);
	}

	.likert-radio.checked {
		border-color: var(--color-aurora-purple, #a855f7);
		background: rgba(var(--color-aurora-purple-rgb, 168, 85, 247), 0.15);
	}

	.likert-radio:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.likert-radio-dot {
		width: 0.625rem;
		height: 0.625rem;
		border-radius: 50%;
		background: var(--color-aurora-purple, #a855f7);
	}

	.no-participant-warning {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 0.8125rem;
		color: var(--color-aurora-amber, #fbbf24);
		margin-right: auto;
	}
</style>
