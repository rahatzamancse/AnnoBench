import { API_BASE, datasetApiBase, naturalCompare } from './utils';

// Scoring Rubrics
export interface ScoringQuestion {
	question: string;
	total_score: number;
	keyword: string;
}

export type ScoringRubrics = Record<string, ScoringQuestion[]>;

export const scoringRubricsState = $state<{ rubrics: ScoringRubrics | null }>({
	rubrics: null
});

export async function loadScoringRubrics() {
	if (scoringRubricsState.rubrics) return;
	try {
		const res = await fetch(`${API_BASE}/scoring-rubrics`);
		if (res.ok) {
			scoringRubricsState.rubrics = await res.json();
		}
	} catch {
		// non-critical
	}
}

// Types
export interface DatasetInfo {
	dataset_id: string;
	name: string;
	description: string;
	path: string;
	chart_count: number;
	task_count: number;
}

export interface ChartDescriptionEntry {
	text: string;
	level: string;
}

export interface ChartInfo {
	chart_id: string;
	chart_type: string;
	description: string;
	chart_dir: string;
	available_formats: string[];
	metadata: Record<string, unknown>;
	chart_descriptions: ChartDescriptionEntry[];
}

export interface PromptEntry {
	text: string;
	level: string;
}

export interface TaskInfo {
	task_id: string;
	task_type: string;
	tags: string[];
	description: string;
	prompts: PromptEntry[];
	evaluation_method: string;
	points: number;
	output_format?: string;
	expected_annotations?: string[];
	expected_answers?: string[];
}

export interface LLMConfig {
	provider: 'openai' | 'ollama' | 'claude' | 'google';
	model_name: string;
	api_key?: string;
	base_url?: string;
	supports_vision: boolean;
	supports_image_generation: boolean;
	image_generation_model: string;
	image_generation_quality: 'low' | 'medium' | 'high';
	temperature: number;
	max_tokens: number;
	timeout: number;
}

export interface AnnotationImages {
	original?: string;
	annotated?: string;
	diff?: string;
	input_images?: Record<string, string>;
}

// Manual Evaluation Types
export type ManualQuestionType =
	| 'slider'
	| 'text'
	| 'number'
	| 'regex'
	| 'multiple_choice'
	| 'single_choice';

export interface ChoiceOption {
	value: string;
	label: string;
	description?: string;
}

export interface SliderConfig {
	type: 'slider';
	min_value: number;
	max_value: number;
	step: number;
	default_value?: number;
	labels?: Record<number, string>;
	show_value: boolean;
}

export interface TextConfig {
	type: 'text';
	placeholder: string;
	max_length?: number;
	multiline: boolean;
	required: boolean;
}

export interface NumberConfig {
	type: 'number';
	min_value?: number;
	max_value?: number;
	step?: number;
	decimal_places?: number;
	placeholder: string;
	required: boolean;
}

export interface RegexConfig {
	type: 'regex';
	pattern: string;
	error_message: string;
	placeholder: string;
	required: boolean;
}

export interface MultipleChoiceConfig {
	type: 'multiple_choice';
	options: ChoiceOption[];
	min_selections: number;
	max_selections?: number;
	required: boolean;
}

export interface SingleChoiceConfig {
	type: 'single_choice';
	options: ChoiceOption[];
	default_value?: string;
	required: boolean;
}

export type QuestionConfig =
	| SliderConfig
	| TextConfig
	| NumberConfig
	| RegexConfig
	| MultipleChoiceConfig
	| SingleChoiceConfig;

export interface ManualQuestion {
	id: string;
	label: string;
	config: QuestionConfig;
	weight: number;
	help_text?: string;
}

export interface ManualEvaluationResponse {
	question_id: string;
	value: unknown;
	timestamp?: string;
}

export interface ManualEvaluationResult {
	responses: ManualEvaluationResponse[];
	score: number;
	max_score: number;
	submitted_at: string;
	evaluator_id?: string;
	notes?: string;
}

export interface InputCodeEntry {
	type: string;
	content: string;
}

export interface TaskResult {
	chart_id: string;
	task_id: string;
	task_type: string;
	chart_description?: string;
	prompt: string;
	full_prompt?: string;
	model_output: string;
	input_code?: InputCodeEntry[];
	output_type?: string;
	evaluation: Record<string, unknown>;
	inputs_used: string[];
	status: 'pending' | 'running' | 'completed' | 'error';
	error?: string;
	annotation_images?: AnnotationImages;
	output_render_error?: string;
	input_render_errors?: Record<string, string>;
	duration_seconds?: number;
	manual_evaluation?: {
		manual_evaluation_result?: ManualEvaluationResult;
		[key: string]: unknown;
	};
	manual_evaluation_questions?: ManualQuestion[];
	effective_score?: number;
	effective_max_score?: number;
	score_source?: 'manual' | 'automatic' | 'none';
}

export interface ScoreSourceBreakdown {
	manual: number;
	automatic: number;
	vlm_judge: number;
}

export interface BenchmarkSummary {
	total_tasks: number;
	completed: number;
	errors: number;
	correct: number;
	accuracy: number;
	total_score: number;
	max_score: number;
	score_percentage: number;
	qa_tasks: number;
	annotation_tasks: number;
	tasks_with_scores?: number;
	tasks_pending_manual?: number;
	score_source_breakdown?: ScoreSourceBreakdown;
	correct_by_source?: ScoreSourceBreakdown;
}

export interface RunSummary {
	run_id: string;
	timestamp: string;
	duration_seconds: number;
	model_name: string;
	model_type: string;
	total_tasks: number;
	total_correct: number;
	accuracy: number;
	score_percentage: number;
	charts_count: number;
	filename: string;
}

export interface BenchmarkRun {
	run_id: string;
	timestamp: string;
	duration_seconds: number;
	model_info: Record<string, unknown>;
	benchmark_config: Record<string, unknown>;
	summary: BenchmarkSummary;
	results: TaskResult[];
}

// Global state using Svelte 5 runes
export const datasetsState = $state<{
	datasets: DatasetInfo[];
	selectedDatasetId: string | null;
	loading: boolean;
	error: string | null;
}>({
	datasets: [],
	selectedDatasetId: null,
	loading: false,
	error: null
});

export const chartsState = $state<{
	charts: ChartInfo[];
	loading: boolean;
	error: string | null;
	tasksByChart: Record<string, TaskInfo[]>;
	tasksLoading: boolean;
}>({
	charts: [],
	loading: false,
	error: null,
	tasksByChart: {},
	tasksLoading: false
});

export const benchmarkState = $state<{
	status: 'idle' | 'initializing' | 'running' | 'complete' | 'error';
	results: TaskResult[];
	summary: BenchmarkSummary | null;
	error: string | null;
	modelInfo: Record<string, unknown> | null;
	runId: string | null;
	timestamp: string | null;
	durationSeconds: number | null;
	totalTasks: number;
	completedTasks: number;
	failedTasks: number;
}>({
	status: 'idle',
	results: [],
	summary: null,
	error: null,
	modelInfo: null,
	runId: null,
	timestamp: null,
	durationSeconds: null,
	totalTasks: 0,
	completedTasks: 0,
	failedTasks: 0
});

export const runsState = $state<{
	runs: RunSummary[];
	loading: boolean;
	error: string | null;
}>({
	runs: [],
	loading: false,
	error: null
});

export const llmConfigState = $state<LLMConfig>({
	provider: 'openai',
	model_name: 'gpt-5.2',
	api_key: '',
	base_url: '',
	supports_vision: true,
	supports_image_generation: true,
	image_generation_model: 'gpt-image-1.5',
	image_generation_quality: 'high',
	temperature: 0.1,
	max_tokens: 16384,
	timeout: 600
});

const chartFormatsCache = new Map<string, Promise<Record<string, unknown> | null>>();

async function loadChartFormats(
	datasetId: string,
	chartId: string
): Promise<Record<string, unknown> | null> {
	const cacheKey = `${datasetId}:${chartId}`;
	if (!chartFormatsCache.has(cacheKey)) {
		chartFormatsCache.set(
			cacheKey,
			(async () => {
				const response = await fetch(`${datasetApiBase(datasetId)}/charts/${chartId}`);
				if (!response.ok) return null;
				const data = await response.json();
				return (data.formats ?? {}) as Record<string, unknown>;
			})()
		);
	}
	return (await chartFormatsCache.get(cacheKey)) ?? null;
}

async function buildInputCodeEntriesForResult(
	datasetId: string,
	result: TaskResult
): Promise<InputCodeEntry[] | undefined> {
	if (result.input_code?.length) return result.input_code;

	const codeTypes = (result.inputs_used ?? []).filter((inputType) => inputType !== 'image');
	if (codeTypes.length === 0) return undefined;

	const formats = await loadChartFormats(datasetId, result.chart_id);
	if (!formats) return undefined;

	const entries: InputCodeEntry[] = [];
	for (const inputType of codeTypes) {
		const format = formats[inputType] as { type?: string; content?: string } | undefined;
		if (format?.type === 'text' && typeof format.content === 'string') {
			entries.push({ type: inputType, content: format.content });
		}
	}

	return entries.length > 0 ? entries : undefined;
}

async function hydrateResultsWithInputCode(
	results: TaskResult[],
	datasetId?: string
): Promise<TaskResult[]> {
	if (!datasetId) return results;

	return await Promise.all(
		results.map(async (result) => {
			const inputCode = await buildInputCodeEntriesForResult(datasetId, result);
			if (!inputCode || result.input_code?.length) return result;
			return { ...result, input_code: inputCode };
		})
	);
}

// Active poll timers
let benchmarkPollTimer: ReturnType<typeof setInterval> | null = null;
let vlmJudgePollTimer: ReturnType<typeof setInterval> | null = null;

function clearBenchmarkPoll() {
	if (benchmarkPollTimer) {
		clearInterval(benchmarkPollTimer);
		benchmarkPollTimer = null;
	}
}

function clearVlmJudgePoll() {
	if (vlmJudgePollTimer) {
		clearInterval(vlmJudgePollTimer);
		vlmJudgePollTimer = null;
	}
}

// Actions

export async function loadDatasets() {
	datasetsState.loading = true;
	datasetsState.error = null;

	try {
		const response = await fetch(`${API_BASE}/datasets`);
		if (!response.ok) throw new Error('Failed to load datasets');
		const data: DatasetInfo[] = await response.json();
		datasetsState.datasets = data.sort((a, b) => a.name.localeCompare(b.name));

		if (!datasetsState.selectedDatasetId && data.length > 0) {
			datasetsState.selectedDatasetId = data[0].dataset_id;
			loadCharts();
		}
	} catch (e) {
		datasetsState.error = e instanceof Error ? e.message : 'Unknown error';
	} finally {
		datasetsState.loading = false;
	}
}

export function selectDataset(datasetId: string) {
	if (datasetsState.selectedDatasetId === datasetId) return;
	datasetsState.selectedDatasetId = datasetId;
	chartsState.charts = [];
	chartsState.tasksByChart = {};
	chartsState.error = null;
	resetBenchmark();
	loadCharts();
}

export async function loadCharts() {
	const datasetId = datasetsState.selectedDatasetId;
	if (!datasetId) return;

	chartsState.loading = true;
	chartsState.error = null;

	try {
		const response = await fetch(`${datasetApiBase(datasetId)}/charts`);
		if (!response.ok) throw new Error('Failed to load charts');
		const charts: ChartInfo[] = await response.json();
		chartsState.charts = charts.sort((a, b) => naturalCompare(a.chart_id, b.chart_id));
	} catch (e) {
		chartsState.error = e instanceof Error ? e.message : 'Unknown error';
	} finally {
		chartsState.loading = false;
	}
}

export async function loadTasksForCharts(chartIds: string[]) {
	const datasetId = datasetsState.selectedDatasetId;
	if (!datasetId) return;

	chartsState.tasksLoading = true;

	try {
		const results = await Promise.all(
			chartIds.map(async (chartId) => {
				if (chartsState.tasksByChart[chartId]) {
					return { chartId, tasks: chartsState.tasksByChart[chartId] };
				}
				const response = await fetch(
					`${datasetApiBase(datasetId)}/charts/${chartId}/tasks`
				);
				if (!response.ok) throw new Error(`Failed to load tasks for ${chartId}`);
				const tasks = await response.json();
				return { chartId, tasks };
			})
		);

		const newTasksByChart = { ...chartsState.tasksByChart };
		for (const { chartId, tasks } of results) {
			newTasksByChart[chartId] = tasks;
		}
		chartsState.tasksByChart = newTasksByChart;
	} catch (e) {
		console.error('Failed to load tasks:', e);
	} finally {
		chartsState.tasksLoading = false;
	}
}

export async function runBenchmark(
	chartIds?: string[],
	taskIds?: string[],
	inputTypes: string[] = ['vegalite'],
	outputType: string = 'd3',
	promptLevel: string = 'detailed',
	chartDescriptionLevels: string[] = []
) {
	const datasetId = datasetsState.selectedDatasetId;
	if (!datasetId) {
		benchmarkState.status = 'error';
		benchmarkState.error = 'No dataset selected';
		return;
	}

	benchmarkState.status = 'initializing';
	benchmarkState.results = [];
	benchmarkState.summary = null;
	benchmarkState.error = null;
	benchmarkState.runId = null;
	benchmarkState.timestamp = null;
	benchmarkState.durationSeconds = null;
	benchmarkState.totalTasks = 0;
	benchmarkState.completedTasks = 0;
	benchmarkState.failedTasks = 0;
	clearBenchmarkPoll();

	try {
		const response = await fetch(`${API_BASE}/benchmark/run`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				dataset_id: datasetId,
				llm_config: llmConfigState,
				chart_ids: chartIds,
				task_ids: taskIds,
				input_types: inputTypes,
				output_type: outputType,
				prompt_level: promptLevel,
				chart_description_levels:
					chartDescriptionLevels.length > 0 ? chartDescriptionLevels : null
			})
		});

		if (!response.ok) {
			const err = await response.json().catch(() => ({ detail: 'Unknown error' }));
			throw new Error(err.detail || 'Failed to submit benchmark');
		}

		const data = await response.json();
		benchmarkState.runId = data.run_id;
		benchmarkState.modelInfo = data.model_info;
		benchmarkState.totalTasks = data.total_tasks;
		benchmarkState.status = 'running';

		// Initialize all tasks as pending
		benchmarkState.results = (data.tasks || []).map(
			(t: { chart_id: string; task_id: string; status: string }) => ({
				chart_id: t.chart_id,
				task_id: t.task_id,
				task_type: '',
				prompt: '',
				model_output: '',
				evaluation: {},
				inputs_used: [],
				status: t.status || 'pending'
			})
		);

		// Start polling
		benchmarkPollTimer = setInterval(() => pollBenchmarkStatus(data.run_id, datasetId), 5000);
	} catch (e) {
		benchmarkState.status = 'error';
		benchmarkState.error = e instanceof Error ? e.message : 'Unknown error';
	}
}

async function pollBenchmarkStatus(runId: string, datasetId: string) {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/status`
		);
		if (!response.ok) return;

		const data = await response.json();

		benchmarkState.completedTasks = data.completed_tasks || 0;
		benchmarkState.failedTasks = data.failed_tasks || 0;
		benchmarkState.totalTasks = data.total_tasks || benchmarkState.totalTasks;

		// Merge completed task results into results array
		const completedResults = data.tasks || [];
		if (completedResults.length > 0) {
			const completedMap = new Map<string, TaskResult>();
			for (const result of completedResults) {
				const key = `${result.chart_id}/${result.task_id}`;
				completedMap.set(key, result as TaskResult);
			}

			benchmarkState.results = benchmarkState.results.map((existing) => {
				const key = `${existing.chart_id}/${existing.task_id}`;
				const completed = completedMap.get(key);
				if (completed && existing.status === 'pending') {
					return completed;
				}
				return existing;
			});
		}

		if (data.status === 'completed') {
			clearBenchmarkPoll();
			benchmarkState.status = 'complete';
			benchmarkState.summary = data.summary;
			benchmarkState.durationSeconds = data.duration_seconds;

			// Hydrate results with input code
			const hydratedResults = await hydrateResultsWithInputCode(
				benchmarkState.results,
				datasetId
			);
			benchmarkState.results = hydratedResults;

			recomputeSummary();
			loadRunsList();
		} else if (data.status === 'failed') {
			clearBenchmarkPoll();
			benchmarkState.status = 'error';
			benchmarkState.error = data.error || 'Batch processing failed';
		} else {
			// Still processing -- update pending tasks to "running" status
			benchmarkState.results = benchmarkState.results.map((r) =>
				r.status === 'pending' ? { ...r, status: 'running' as const } : r
			);
		}
	} catch (e) {
		console.error('Error polling benchmark status:', e);
	}
}

export function resetBenchmark() {
	clearBenchmarkPoll();
	benchmarkState.status = 'idle';
	benchmarkState.results = [];
	benchmarkState.summary = null;
	benchmarkState.error = null;
	benchmarkState.modelInfo = null;
	benchmarkState.runId = null;
	benchmarkState.timestamp = null;
	benchmarkState.durationSeconds = null;
	benchmarkState.totalTasks = 0;
	benchmarkState.completedTasks = 0;
	benchmarkState.failedTasks = 0;
}

// Runs management
export async function loadRunsList() {
	runsState.loading = true;
	runsState.error = null;

	try {
		const response = await fetch(`${API_BASE}/benchmark/runs`);
		if (!response.ok) throw new Error('Failed to load runs');
		const data = await response.json();
		runsState.runs = data.runs || [];
	} catch (e) {
		runsState.error = e instanceof Error ? e.message : 'Unknown error';
	} finally {
		runsState.loading = false;
	}
}

export async function loadRun(runId: string) {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}`
		);
		if (!response.ok) throw new Error(`Failed to load run: ${runId}`);

		const data: BenchmarkRun = await response.json();
		const datasetId =
			typeof data.benchmark_config?.dataset_id === 'string'
				? (data.benchmark_config.dataset_id as string)
				: (datasetsState.selectedDatasetId ?? undefined);
		const hydratedResults = await hydrateResultsWithInputCode(data.results, datasetId);

		benchmarkState.status = 'complete';
		benchmarkState.results = hydratedResults;
		benchmarkState.summary = data.summary;
		benchmarkState.modelInfo = data.model_info;
		benchmarkState.runId = data.run_id;
		benchmarkState.timestamp = data.timestamp;
		benchmarkState.durationSeconds = data.duration_seconds;
		benchmarkState.totalTasks = data.summary?.total_tasks ?? hydratedResults.length;
		benchmarkState.completedTasks = data.summary?.completed ?? 0;
		benchmarkState.failedTasks = data.summary?.errors ?? 0;
		benchmarkState.error = null;

		recomputeSummary();

		return data;
	} catch (e) {
		console.error('Failed to load run:', e);
		throw e;
	}
}

export async function deleteRun(runId: string) {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}`,
			{
				method: 'DELETE'
			}
		);
		if (!response.ok) throw new Error(`Failed to delete run: ${runId}`);

		await loadRunsList();

		if (benchmarkState.runId === runId) {
			resetBenchmark();
		}

		return true;
	} catch (e) {
		console.error('Failed to delete run:', e);
		throw e;
	}
}

export async function loadLatestRun() {
	try {
		const response = await fetch(`${API_BASE}/benchmark/runs/latest`);
		if (!response.ok) return null;

		const data = await response.json();

		if (data.run_id) {
			const datasetId =
				typeof data.benchmark_config?.dataset_id === 'string'
					? (data.benchmark_config.dataset_id as string)
					: (datasetsState.selectedDatasetId ?? undefined);
			benchmarkState.results = await hydrateResultsWithInputCode(
				data.results || [],
				datasetId
			);
			benchmarkState.summary = data.summary;
			benchmarkState.modelInfo = data.model_info;
			benchmarkState.runId = data.run_id;
			benchmarkState.timestamp = data.timestamp;
			benchmarkState.durationSeconds = data.duration_seconds;
			benchmarkState.status = 'complete';
			benchmarkState.totalTasks = data.summary?.total_tasks ?? 0;
			benchmarkState.completedTasks = data.summary?.completed ?? 0;
			benchmarkState.failedTasks = data.summary?.errors ?? 0;
			return data;
		}

		return null;
	} catch (e) {
		console.error('Failed to load latest run:', e);
		return null;
	}
}

// Manual Evaluation Functions
export async function submitManualEvaluation(
	runId: string,
	chartId: string,
	taskId: string,
	responses: ManualEvaluationResponse[],
	evaluatorId?: string,
	notes?: string
): Promise<{ success: boolean; error?: string; result?: Record<string, unknown> }> {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/tasks/${encodeURIComponent(chartId)}/${encodeURIComponent(taskId)}/manual-evaluation`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					responses,
					evaluator_id: evaluatorId,
					notes
				})
			}
		);

		if (!response.ok) {
			const error = await response
				.json()
				.catch(() => ({ message: 'Failed to submit evaluation' }));
			return {
				success: false,
				error: error.detail?.message || error.message || 'Failed to submit evaluation'
			};
		}

		const data = await response.json();

		if (benchmarkState.runId === runId) {
			benchmarkState.results = benchmarkState.results.map((result) => {
				if (result.chart_id === chartId && result.task_id === taskId) {
					return {
						...result,
						manual_evaluation: data.manual_evaluation,
						effective_score:
							data.manual_evaluation?.manual_evaluation_result?.score ??
							result.effective_score,
						effective_max_score:
							data.manual_evaluation?.manual_evaluation_result?.max_score ??
							result.effective_max_score,
						score_source: 'manual' as const
					};
				}
				return result;
			});

			recomputeSummary();
		}

		return { success: true, result: data };
	} catch (e) {
		console.error('Failed to submit manual evaluation:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
	}
}

export async function getManualEvaluationQuestions(
	runId: string,
	chartId: string,
	taskId: string
): Promise<{
	questions: ManualQuestion[];
	hasExisting: boolean;
	existingEvaluation?: Record<string, unknown>;
} | null> {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/tasks/${encodeURIComponent(chartId)}/${encodeURIComponent(taskId)}/manual-evaluation/questions`
		);

		if (!response.ok) return null;

		const data = await response.json();
		return {
			questions: data.questions,
			hasExisting: data.has_existing_evaluation,
			existingEvaluation: data.existing_evaluation
		};
	} catch (e) {
		console.error('Failed to get manual evaluation questions:', e);
		return null;
	}
}

// Cost Estimation
export interface CostEstimate {
	total_charts: number;
	total_tasks: number;
	tasks_with_image_input: number;
	tasks_with_image_output: number;
	estimated_prompt_tokens: number;
	estimated_completion_tokens: number;
	image_output_size_counts: Record<string, number>;
	task_type_counts: Record<string, number>;
	input_type_counts: Record<string, number>;
}

export async function estimateBenchmarkCost(
	chartIds?: string[],
	taskIds?: string[],
	inputTypes: string[] = ['vegalite'],
	outputType: string = 'd3',
	promptLevel: string = 'detailed',
	chartDescriptionLevels: string[] = []
): Promise<CostEstimate | null> {
	const datasetId = datasetsState.selectedDatasetId;
	if (!datasetId) return null;

	try {
		const response = await fetch(`${API_BASE}/benchmark/estimate-cost`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				dataset_id: datasetId,
				llm_config: llmConfigState,
				chart_ids: chartIds,
				task_ids: taskIds,
				input_types: inputTypes,
				output_type: outputType,
				prompt_level: promptLevel,
				chart_description_levels:
					chartDescriptionLevels.length > 0 ? chartDescriptionLevels : null
			})
		});

		if (!response.ok) {
			const err = await response.json().catch(() => ({ detail: 'Estimation failed' }));
			console.error('Cost estimation failed:', err);
			return null;
		}

		return (await response.json()) as CostEstimate;
	} catch (e) {
		console.error('Cost estimation error:', e);
		return null;
	}
}

// =========================================================================
// VLM Judge
// =========================================================================

export interface VLMJudgeTaskResult {
	task_id: string;
	chart_id: string;
	task_type: string;
	scores: Record<string, number>;
	weighted_score: number;
	max_score: number;
	explanation: string;
	issues: string[];
}

export interface VLMJudgeSummary {
	total_tasks: number;
	average_score: number;
	scores_by_type: Record<string, number>;
}

export interface VLMJudgeResults {
	judge_model: {
		provider: string;
		model_name: string;
		timestamp: string;
	};
	run_id: string;
	tasks: VLMJudgeTaskResult[];
	summary: VLMJudgeSummary;
}

export interface VLMJudgeResultEntry {
	filename: string;
	judge_model: { provider: string; model_name: string; timestamp: string };
	summary: VLMJudgeSummary;
}

export const vlmJudgeState = $state<{
	status: 'idle' | 'running' | 'complete' | 'error';
	totalTasks: number;
	completedTasks: number;
	results: VLMJudgeResults | null;
	error: string | null;
	lastConfig: LLMConfig | null;
	savedResults: VLMJudgeResultEntry[];
}>({
	status: 'idle',
	totalTasks: 0,
	completedTasks: 0,
	results: null,
	error: null,
	lastConfig: null,
	savedResults: []
});

export async function runVlmJudge(runId: string, config: LLMConfig) {
	vlmJudgeState.status = 'running';
	vlmJudgeState.totalTasks = 0;
	vlmJudgeState.completedTasks = 0;
	vlmJudgeState.results = null;
	vlmJudgeState.error = null;
	vlmJudgeState.lastConfig = config;
	clearVlmJudgePoll();

	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/vlm-judge`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ vlm_config: config })
			}
		);

		if (!response.ok) {
			const err = await response.json().catch(() => ({ detail: 'Unknown error' }));
			throw new Error(err.detail || 'Failed to submit VLM judge batch');
		}

		const data = await response.json();
		vlmJudgeState.totalTasks = data.total_tasks;

		vlmJudgePollTimer = setInterval(() => pollVlmJudgeStatus(runId), 5000);
	} catch (e) {
		vlmJudgeState.status = 'error';
		vlmJudgeState.error = e instanceof Error ? e.message : 'Unknown error';
	}
}

async function pollVlmJudgeStatus(runId: string) {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/vlm-judge/status`
		);
		if (!response.ok) return;

		const data = await response.json();
		vlmJudgeState.completedTasks = data.completed_tasks || 0;

		if (data.status === 'completed') {
			clearVlmJudgePoll();
			vlmJudgeState.status = 'complete';
			vlmJudgeState.completedTasks = data.completed_tasks || vlmJudgeState.totalTasks;

			if (data.results && data.judge_model) {
				vlmJudgeState.results = {
					judge_model: data.judge_model,
					run_id: runId,
					tasks: data.results,
					summary: data.summary
				};
			}

			recomputeSummary();
			await loadVlmJudgeResults(runId, false);
		} else if (data.status === 'failed') {
			clearVlmJudgePoll();
			vlmJudgeState.status = 'error';
			vlmJudgeState.error = data.error || 'VLM judge batch failed';
		}
	} catch (e) {
		console.error('Error polling VLM judge status:', e);
	}
}

export async function loadVlmJudgeResults(runId: string, autoLoadLatest = true) {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/vlm-judge`
		);
		if (!response.ok) return;
		const data = await response.json();
		vlmJudgeState.savedResults = data.results || [];

		if (
			autoLoadLatest &&
			vlmJudgeState.savedResults.length > 0 &&
			!vlmJudgeState.results
		) {
			await loadVlmJudgeResultFile(runId, vlmJudgeState.savedResults[0].filename);
		}
	} catch (e) {
		console.error('Failed to load VLM judge results:', e);
	}
}

export async function loadVlmJudgeResultFile(runId: string, filename: string) {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/vlm-judge/${encodeURIComponent(filename)}`
		);
		if (!response.ok) return;
		const data: VLMJudgeResults = await response.json();
		vlmJudgeState.results = data;
		vlmJudgeState.status = 'complete';
		vlmJudgeState.completedTasks = data.tasks?.length ?? 0;
		vlmJudgeState.totalTasks = data.summary?.total_tasks ?? vlmJudgeState.completedTasks;
		recomputeSummary();
	} catch (e) {
		console.error('Failed to load VLM judge result file:', e);
	}
}

export function resetVlmJudge() {
	clearVlmJudgePoll();
	vlmJudgeState.status = 'idle';
	vlmJudgeState.totalTasks = 0;
	vlmJudgeState.completedTasks = 0;
	vlmJudgeState.results = null;
	vlmJudgeState.error = null;
}

function recomputeSummary() {
	if (!benchmarkState.results.length) return;

	let totalScore = 0;
	let maxScore = 0;
	let correct = 0;
	let tasksCounted = 0;
	let tasksPendingManual = 0;
	const breakdown: ScoreSourceBreakdown = { manual: 0, automatic: 0, vlm_judge: 0 };
	const correctBySource: ScoreSourceBreakdown = { manual: 0, automatic: 0, vlm_judge: 0 };

	for (const result of benchmarkState.results) {
		const scoreSource = result.score_source || 'none';

		if (scoreSource === 'none') {
			const vlmJudgeResult = vlmJudgeState.results?.tasks.find(
				(task) => task.task_id === result.task_id && task.chart_id === result.chart_id
			);

			if (!vlmJudgeResult) {
				tasksPendingManual++;
				continue;
			}

			const fallbackScore = vlmJudgeResult.weighted_score * vlmJudgeResult.max_score;

			tasksCounted++;
			breakdown.vlm_judge++;
			totalScore += fallbackScore;
			maxScore += vlmJudgeResult.max_score;

			if (
				vlmJudgeResult.max_score > 0 &&
				fallbackScore / vlmJudgeResult.max_score >= 0.6
			) {
				correct++;
				correctBySource.vlm_judge++;
			}

			continue;
		}

		tasksCounted++;
		if (scoreSource === 'manual') breakdown.manual++;
		else breakdown.automatic++;

		const effectiveScore = result.effective_score ?? 0;
		const effectiveMax = result.effective_max_score ?? 100;

		totalScore += effectiveScore;
		maxScore += effectiveMax;

		if (effectiveMax > 0 && effectiveScore / effectiveMax >= 0.6) {
			correct++;
			if (scoreSource === 'manual') correctBySource.manual++;
			else correctBySource.automatic++;
		}
	}

	if (benchmarkState.summary) {
		benchmarkState.summary = {
			...benchmarkState.summary,
			correct,
			accuracy: tasksCounted > 0 ? correct / tasksCounted : 0,
			total_score: totalScore,
			max_score: maxScore,
			score_percentage: maxScore > 0 ? (totalScore / maxScore) * 100 : 0,
			tasks_with_scores: tasksCounted,
			tasks_pending_manual: tasksPendingManual,
			score_source_breakdown: breakdown,
			correct_by_source: correctBySource
		};
	}
}
