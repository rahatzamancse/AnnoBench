import { API_BASE, datasetApiBase, naturalCompare } from './utils';

export type Theme = 'light' | 'dark';

const DEFAULT_THEME: Theme = 'dark';

export const themeState = $state<{ value: Theme }>({
	value: typeof document !== 'undefined' ? ((localStorage.getItem('theme') as Theme) || DEFAULT_THEME) : DEFAULT_THEME
});

export function setTheme(theme: Theme) {
	themeState.value = theme;
	localStorage.setItem('theme', theme);
	document.documentElement.setAttribute('data-theme', theme);
}

export function toggleTheme() {
	const next: Theme = themeState.value === 'dark' ? 'light' : 'dark';
	setTheme(next);
}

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
		// non-critical, frontend will fall back to displaying raw keys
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
	provider: string;
	model_name: string;
	api_key?: string;
	base_url?: string;
	supports_vision: boolean;
	supports_image_generation: boolean;  // Whether model can generate images as output
	image_generation_model: string;  // Model to use for image generation (e.g., "gpt-image-1")
	image_generation_quality: 'low' | 'medium' | 'high';
	temperature: number;
	max_tokens: number;
	timeout: number;
}

// Provider metadata from backend (GET /providers)
export interface ProviderModel {
	value: string;
	label: string;
	vision: boolean;
}

export interface ProviderImageGenModel {
	value: string;
	label: string;
}

export interface ProviderMeta {
	id: string;
	label: string;
	default_model: string;
	api_key_env: string | null;
	api_key_placeholder: string | null;
	base_url_placeholder: string | null;
	api_key_docs_url: string | null;
	models: ProviderModel[];
	image_generation_models: ProviderImageGenModel[] | null;
	default_image_generation_model: string | null;
}

export const providersState = $state<{
	providers: ProviderMeta[];
	loading: boolean;
	error: string | null;
}>({
	providers: [],
	loading: false,
	error: null
});

export async function loadProviders(force = false): Promise<void> {
	if (providersState.providers.length > 0 && !force) return;
	providersState.loading = true;
	providersState.error = null;
	try {
		const res = await fetch(`${API_BASE}/providers`);
		if (!res.ok) throw new Error(`Providers: ${res.status}`);
		const data = await res.json();
		providersState.providers = (data.providers ?? []) as ProviderMeta[];
	} catch (e) {
		providersState.error = e instanceof Error ? e.message : 'Failed to load providers';
		providersState.providers = [];
	} finally {
		providersState.loading = false;
	}
}

export interface AnnotationImages {
	original?: string;
	annotated?: string;
	diff?: string;
	input_images?: Record<string, string>;
}

// Manual Evaluation Types
export type ManualQuestionType = 'slider' | 'text' | 'number' | 'regex' | 'multiple_choice' | 'single_choice';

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

export type QuestionConfig = SliderConfig | TextConfig | NumberConfig | RegexConfig | MultipleChoiceConfig | SingleChoiceConfig;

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
	dataset_id?: string;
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
	reused?: boolean;
	vlm_evaluations?: StoredVLMEvaluation[];
}

export interface StoredVLMEvaluation {
	judge_model: { provider?: string; model_name: string; timestamp?: string };
	scores: Record<string, number>;
	weighted_score: number;
	max_score: number;
	explanation: string;
	issues: string[];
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
	/** Number of tasks contributing to Accuracy/Score from each source (only set after recomputeSummary). */
	score_source_breakdown?: ScoreSourceBreakdown;
	/** Number of tasks counted as correct (score ≥ 60%) per source (only set after recomputeSummary). */
	correct_by_source?: ScoreSourceBreakdown;
}

// Run summary for listing runs (lightweight)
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
	vlm_judges?: { provider?: string | null; model_name?: string | null; average_score?: number | null; filename?: string }[] | null;
	dataset_ids?: string[] | null;
	input_types?: string[] | null;
	output_type?: string | null;
	chart_description_levels?: string[] | null;
	prompt_level?: string | null;
	status?: string;
}

// Active (running) benchmark run info
export interface ActiveRunInfo {
	run_id: string;
	status: string;
	progress: number;
	current_task: { chart_id: string; task_id: string } | null;
	total_tasks: number;
	completed_count: number;
	model_name: string;
	model_info: Record<string, unknown> | null;
	config: Record<string, unknown>;
	start_time: string;
	error: string | null;
}

export interface ActiveRunDetail extends ActiveRunInfo {
	results: TaskResult[];
	summary: BenchmarkSummary | null;
}

// Task key for rerunning (from server)
export interface TaskRerunningKey {
	chart_id: string;
	task_id: string;
}

// Full benchmark run data
export interface BenchmarkRun {
	run_id: string;
	timestamp: string;
	duration_seconds: number;
	model_info: Record<string, unknown>;
	benchmark_config: Record<string, unknown>;
	summary: BenchmarkSummary;
	results: TaskResult[];
	tasks_rerunning?: TaskRerunningKey[];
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
	progress: number;
	currentTask: { chart_id: string; task_id: string } | null;
	results: TaskResult[];
	summary: BenchmarkSummary | null;
	error: string | null;
	modelInfo: Record<string, unknown> | null;
	benchmarkConfig: Record<string, unknown> | null;
	runId: string | null;
	timestamp: string | null;
	durationSeconds: number | null;
	tasksRerunning: TaskRerunningKey[];
}>({
	status: 'idle',
	progress: 0,
	currentTask: null,
	results: [],
	summary: null,
	error: null,
	modelInfo: null,
	benchmarkConfig: null,
	runId: null,
	timestamp: null,
	durationSeconds: null,
	tasksRerunning: []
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

export const activeRunsState = $state<{
	runs: ActiveRunInfo[];
	loading: boolean;
}>({
	runs: [],
	loading: false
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
	timeout: 1800
});

export const modelAvailabilityState = $state<{
	available: boolean | null;
	error: string | null;
	loading: boolean;
}>({
	available: null,
	error: null,
	loading: false
});

export async function checkModelAvailability() {
	modelAvailabilityState.loading = true;
	modelAvailabilityState.error = null;
	modelAvailabilityState.available = null;
	try {
		const response = await fetch(`${API_BASE}/benchmark/check-model`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(llmConfigState)
		});
		const data = await response.json();
		modelAvailabilityState.available = data.available === true;
		modelAvailabilityState.error = data.error ?? null;
	} catch (e) {
		modelAvailabilityState.available = false;
		modelAvailabilityState.error = e instanceof Error ? e.message : 'Check failed';
	} finally {
		modelAvailabilityState.loading = false;
	}
}

const chartFormatsCache = new Map<string, Promise<Record<string, unknown> | null>>();

async function loadChartFormats(datasetId: string, chartId: string): Promise<Record<string, unknown> | null> {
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

export async function hydrateResultsWithInputCode(
	results: TaskResult[]
): Promise<TaskResult[]> {
	return await Promise.all(
		results.map(async (result) => {
			const dsId = result.dataset_id;
			if (!dsId) return result;
			const inputCode = await buildInputCodeEntriesForResult(dsId, result);
			if (!inputCode || result.input_code?.length) return result;
			return { ...result, input_code: inputCode };
		})
	);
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

		// Auto-select first dataset if none selected and load its charts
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
	// Clear charts and benchmark state when switching datasets
	chartsState.charts = [];
	chartsState.tasksByChart = {};
	chartsState.error = null;
	resetBenchmark();
	// Reload charts for the new dataset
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
				const response = await fetch(`${datasetApiBase(datasetId)}/charts/${chartId}/tasks`);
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

export async function startBenchmark(
	datasetIds: string[],
	taskIdsByDataset?: Record<string, [string, string][]>,
	inputTypes: string[] = ['vegalite'],
	outputType: string = 'd3',
	promptLevel: string = 'detailed',
	chartDescriptionLevels: string[] = []
): Promise<string | null> {
	if (datasetIds.length === 0) {
		benchmarkState.status = 'error';
		benchmarkState.error = 'No datasets selected';
		return null;
	}

	benchmarkState.status = 'initializing';
	benchmarkState.progress = 0;
	benchmarkState.results = [];
	benchmarkState.summary = null;
	benchmarkState.error = null;
	benchmarkState.currentTask = null;
	benchmarkState.runId = null;
	benchmarkState.timestamp = null;
	benchmarkState.durationSeconds = null;

	try {
		const response = await fetch(`${API_BASE}/benchmark/start`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				dataset_ids: datasetIds,
				llm_config: llmConfigState,
				task_ids_by_dataset: taskIdsByDataset ?? null,
				input_types: inputTypes,
				output_type: outputType,
				prompt_level: promptLevel,
				chart_description_levels: chartDescriptionLevels.length > 0 ? chartDescriptionLevels : null
			})
		});

		if (!response.ok) {
			const err = await response.json().catch(() => ({ detail: 'Failed to start benchmark' }));
			throw new Error(err.detail || 'Failed to start benchmark');
		}

		const data = await response.json();
		const runId = data.run_id as string;

		benchmarkState.status = 'running';
		benchmarkState.runId = runId;
		benchmarkState.timestamp = new Date().toISOString();
		benchmarkState.benchmarkConfig = {
			dataset_ids: datasetIds,
			input_types: inputTypes,
			output_type: outputType,
			prompt_level: promptLevel,
			chart_description_levels: chartDescriptionLevels.length > 0 ? chartDescriptionLevels : null
		};

		await loadActiveRuns();
		return runId;
	} catch (e) {
		benchmarkState.status = 'error';
		benchmarkState.error = e instanceof Error ? e.message : 'Unknown error';
		return null;
	}
}

export function resetBenchmark() {
	benchmarkState.status = 'idle';
	benchmarkState.progress = 0;
	benchmarkState.currentTask = null;
	benchmarkState.results = [];
	benchmarkState.summary = null;
	benchmarkState.error = null;
	benchmarkState.modelInfo = null;
	benchmarkState.benchmarkConfig = null;
	benchmarkState.runId = null;
	benchmarkState.timestamp = null;
	benchmarkState.durationSeconds = null;
	benchmarkState.tasksRerunning = [];
}

// Active runs management
export async function loadActiveRuns() {
	activeRunsState.loading = true;
	try {
		const response = await fetch(`${API_BASE}/benchmark/active-runs`);
		if (!response.ok) throw new Error('Failed to load active runs');
		const data = await response.json();
		activeRunsState.runs = data.runs || [];
	} catch {
		activeRunsState.runs = [];
	} finally {
		activeRunsState.loading = false;
	}
}

export async function loadActiveRunDetail(runId: string) {
	try {
		const response = await fetch(`${API_BASE}/benchmark/active-runs/${encodeURIComponent(runId)}`);
		if (!response.ok) return null;
		const data: ActiveRunDetail = await response.json();

		if (benchmarkState.runId === runId) {
			if (data.status === 'completed' || data.status === 'stopped') {
				try {
					await loadRun(runId);
				} catch {
					benchmarkState.status = 'complete';
					benchmarkState.results = data.results || [];
					benchmarkState.summary = data.summary;
					benchmarkState.progress = 1;
				}
				benchmarkState.currentTask = null;
				loadRunsList();
			} else if (data.status === 'error') {
				benchmarkState.status = 'error';
				benchmarkState.error = data.error;
				benchmarkState.currentTask = null;
			} else {
				benchmarkState.status = 'running';
				benchmarkState.progress = data.progress;
				benchmarkState.currentTask = data.current_task;
				benchmarkState.modelInfo = data.model_info;
				benchmarkState.benchmarkConfig = data.config ?? null;
				benchmarkState.results = data.results || [];
			}
		}

		return data;
	} catch (e) {
		console.error('Failed to load active run detail:', e);
		return null;
	}
}

export async function stopActiveRun(runId: string) {
	try {
		const response = await fetch(`${API_BASE}/benchmark/active-runs/${encodeURIComponent(runId)}/stop`, {
			method: 'POST'
		});
		if (!response.ok) throw new Error('Failed to stop run');
		await loadActiveRuns();
	} catch (e) {
		console.error('Failed to stop run:', e);
	}
}

let _pollingInterval: ReturnType<typeof setInterval> | null = null;

export function startActiveRunsPolling(intervalMs = 2000) {
	stopActiveRunsPolling();
	_pollingInterval = setInterval(async () => {
		await loadActiveRuns();

		if (benchmarkState.runId && benchmarkState.status === 'running') {
			const isActive = activeRunsState.runs.some(r => r.run_id === benchmarkState.runId);
			if (isActive) {
				await loadActiveRunDetail(benchmarkState.runId);
			} else {
				try {
					await loadRun(benchmarkState.runId);
				} catch {
					benchmarkState.status = 'complete';
					benchmarkState.progress = 1;
				}
				benchmarkState.currentTask = null;
				loadRunsList();
			}
		}

		if (activeRunsState.runs.length === 0 && benchmarkState.status !== 'running') {
			stopActiveRunsPolling();
		}
	}, intervalMs);
}

export function stopActiveRunsPolling() {
	if (_pollingInterval) {
		clearInterval(_pollingInterval);
		_pollingInterval = null;
	}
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
		const response = await fetch(`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}`);
		if (!response.ok) throw new Error(`Failed to load run: ${runId}`);
		
		const data: BenchmarkRun = await response.json();
		const hydratedResults = await hydrateResultsWithInputCode(data.results);
		
		benchmarkState.status = 'complete';
		benchmarkState.results = hydratedResults;
		benchmarkState.summary = data.summary;
		benchmarkState.modelInfo = data.model_info;
		benchmarkState.benchmarkConfig = data.benchmark_config ?? null;
		benchmarkState.runId = data.run_id;
		benchmarkState.timestamp = data.timestamp;
		benchmarkState.durationSeconds = data.duration_seconds;
		benchmarkState.progress = 1;
		benchmarkState.error = null;
		benchmarkState.tasksRerunning = (data.tasks_rerunning ?? []) as TaskRerunningKey[];

		recomputeSummary();

		return data;
	} catch (e) {
		console.error('Failed to load run:', e);
		throw e;
	}
}

export async function loadLatestRun() {
	try {
		const response = await fetch(`${API_BASE}/benchmark/runs/latest`);
		if (!response.ok) return null;
		
		const data = await response.json();
		
		if (data.run_id) {
			benchmarkState.results = await hydrateResultsWithInputCode(data.results || []);
			benchmarkState.summary = data.summary;
			benchmarkState.modelInfo = data.model_info;
			benchmarkState.benchmarkConfig = data.benchmark_config ?? null;
			benchmarkState.runId = data.run_id;
			benchmarkState.timestamp = data.timestamp;
			benchmarkState.durationSeconds = data.duration_seconds;
			benchmarkState.status = 'complete';
			benchmarkState.progress = 1;
			benchmarkState.tasksRerunning = (data.tasks_rerunning ?? []) as TaskRerunningKey[];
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
			const error = await response.json().catch(() => ({ message: 'Failed to submit evaluation' }));
			return { success: false, error: error.detail?.message || error.message || 'Failed to submit evaluation' };
		}

		const data = await response.json();

		// Update local state with the new manual evaluation
		if (benchmarkState.runId === runId) {
			benchmarkState.results = benchmarkState.results.map((result) => {
				if (result.chart_id === chartId && result.task_id === taskId) {
					return {
						...result,
						manual_evaluation: data.manual_evaluation,
						effective_score: data.manual_evaluation?.manual_evaluation_result?.score ?? result.effective_score,
						effective_max_score: data.manual_evaluation?.manual_evaluation_result?.max_score ?? result.effective_max_score,
						score_source: 'manual' as const
					};
				}
				return result;
			});

			// Recompute summary
			recomputeSummary();
		}

		return { success: true, result: data };
	} catch (e) {
		console.error('Failed to submit manual evaluation:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
	}
}

export async function rerunTask(
	runId: string,
	chartId: string,
	taskId: string,
	apiKey?: string
): Promise<{ success: boolean; error?: string; needsApiKey?: boolean; accepted?: boolean; alreadyRerunning?: boolean }> {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/tasks/${encodeURIComponent(chartId)}/${encodeURIComponent(taskId)}/rerun`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(apiKey != null && apiKey !== '' ? { api_key: apiKey } : {})
			}
		);

		if (response.status === 401) {
			const data = await response.json().catch(() => ({}));
			return {
				success: false,
				error: typeof data.detail === 'string' ? data.detail : 'API key required for this model.',
				needsApiKey: true
			};
		}

		if (response.status === 409) {
			return { success: true, alreadyRerunning: true };
		}

		if (!response.ok) {
			const data = await response.json().catch(() => ({ detail: 'Rerun failed' }));
			return {
				success: false,
				error: typeof data.detail === 'string' ? data.detail : data.detail?.message ?? 'Rerun failed'
			};
		}

		const data = await response.json();
		// 202 = accepted, rerun runs in background; no run body. 200 = sync completion with full run (legacy).
		if (response.status === 200 && data.results && benchmarkState.runId === runId) {
			benchmarkState.results = await hydrateResultsWithInputCode(data.results ?? []);
			benchmarkState.summary = data.summary ?? benchmarkState.summary;
			benchmarkState.tasksRerunning = (data.tasks_rerunning ?? []) as TaskRerunningKey[];
			recomputeSummary();
		}
		return { success: true, accepted: response.status === 202 };
	} catch (e) {
		console.error('Failed to rerun task:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
	}
}

export async function getManualEvaluationQuestions(
	runId: string,
	chartId: string,
	taskId: string
): Promise<{ questions: ManualQuestion[]; hasExisting: boolean; existingEvaluation?: Record<string, unknown> } | null> {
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
	datasetIds: string[],
	taskIdsByDataset?: Record<string, [string, string][]>,
	inputTypes: string[] = ['vegalite'],
	outputType: string = 'd3',
	promptLevel: string = 'detailed',
	chartDescriptionLevels: string[] = []
): Promise<CostEstimate | null> {
	if (datasetIds.length === 0) return null;

	try {
		const response = await fetch(`${API_BASE}/benchmark/estimate-cost`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				dataset_ids: datasetIds,
				llm_config: llmConfigState,
				task_ids_by_dataset: taskIdsByDataset ?? null,
				input_types: inputTypes,
				output_type: outputType,
				prompt_level: promptLevel,
				chart_description_levels: chartDescriptionLevels.length > 0 ? chartDescriptionLevels : null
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
// Task Preview (multi-dataset)
// =========================================================================

export interface PreviewTaskItem {
	dataset_id: string;
	chart_id: string;
	task_id: string;
	task_type: string;
	description: string;
	chart_type: string;
	tags: string[];
}

export async function loadTasksPreview(
	datasetIds: string[],
	inputTypes: string[] = ['vegalite'],
	promptLevel: string = 'detailed',
	chartDescriptionLevels: string[] = []
): Promise<PreviewTaskItem[]> {
	if (datasetIds.length === 0) return [];

	try {
		const response = await fetch(`${API_BASE}/benchmark/preview-tasks`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				dataset_ids: datasetIds,
				input_types: inputTypes,
				prompt_level: promptLevel,
				chart_description_levels: chartDescriptionLevels.length > 0 ? chartDescriptionLevels : null
			})
		});

		if (!response.ok) return [];
		return (await response.json()) as PreviewTaskItem[];
	} catch {
		return [];
	}
}

// =========================================================================
// VLM Judge
// =========================================================================

export const vlmJudgeState = $state<{
	status: 'idle' | 'running' | 'complete' | 'error';
	progress: number;
	currentTask: { chart_id: string; task_id: string } | null;
	error: string | null;
	lastConfig: LLMConfig | null;
}>({
	status: 'idle',
	progress: 0,
	currentTask: null,
	error: null,
	lastConfig: null
});

export const vlmJudgeSelectionsState = $state<Record<string, string>>({});

export const vlmJudgeTaskRunningState = $state<Record<string, boolean>>({});

export function getSelectedVlmEval(result: TaskResult): StoredVLMEvaluation | undefined {
	const evals = result.vlm_evaluations;
	if (!evals?.length) return undefined;
	const key = `${result.chart_id}:${result.task_id}`;
	const selectedModel = vlmJudgeSelectionsState[key];
	if (selectedModel) {
		const found = evals.find((e) => e.judge_model.model_name === selectedModel);
		if (found) return found;
	}
	return evals[evals.length - 1];
}

export function setVlmJudgeSelection(chartId: string, taskId: string, modelName: string) {
	vlmJudgeSelectionsState[`${chartId}:${taskId}`] = modelName;
	recomputeSummary();
}

export async function runVlmJudge(runId: string, config: LLMConfig) {
	vlmJudgeState.status = 'running';
	vlmJudgeState.progress = 0;
	vlmJudgeState.error = null;
	vlmJudgeState.currentTask = null;
	vlmJudgeState.lastConfig = config;

	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/vlm-judge`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ vlm_config: config })
			}
		);

		const reader = response.body?.getReader();
		if (!reader) throw new Error('No response body');

		const decoder = new TextDecoder();
		let buffer = '';

		while (true) {
			const { done, value } = await reader.read();
			if (done) break;

			buffer += decoder.decode(value, { stream: true });
			const lines = buffer.split('\n');
			buffer = lines.pop() || '';

			for (const line of lines) {
				if (line.startsWith('data: ')) {
					try {
						const data = JSON.parse(line.slice(6));
						handleVlmJudgeEvent(data);
					} catch {
						// ignore parse errors
					}
				}
			}
		}
	} catch (e) {
		vlmJudgeState.status = 'error';
		vlmJudgeState.error = e instanceof Error ? e.message : 'Unknown error';
	}
}

function handleVlmJudgeEvent(data: Record<string, unknown>) {
	const status = data.status as string;

	switch (status) {
		case 'running':
			vlmJudgeState.status = 'running';
			break;
		case 'judging':
			vlmJudgeState.currentTask = {
				chart_id: data.chart_id as string,
				task_id: data.task_id as string
			};
			vlmJudgeState.progress = (data.progress as number) || 0;
			break;
		case 'judged': {
			vlmJudgeState.progress = (data.progress as number) || 0;
			const chartId = data.chart_id as string;
			const taskId = data.task_id as string;
			const result = data.result as Record<string, unknown> | undefined;
			const reused = (result?.reused ?? data.reused) as boolean | undefined;
			const config = vlmJudgeState.lastConfig;

			if (result && config && !reused) {
				const vlmEval: StoredVLMEvaluation = {
					judge_model: {
						provider: config.provider,
						model_name: config.model_name,
						timestamp: new Date().toISOString()
					},
					scores: (result.scores as Record<string, number>) ?? {},
					weighted_score: (result.weighted_score as number) ?? 0,
					max_score: (result.max_score as number) ?? 0,
					explanation: (result.explanation as string) ?? '',
					issues: (result.issues as string[]) ?? []
				};
				benchmarkState.results = benchmarkState.results.map((r) => {
					if (r.chart_id === chartId && r.task_id === taskId) {
						return { ...r, vlm_evaluations: [...(r.vlm_evaluations ?? []), vlmEval] };
					}
					return r;
				});
			}

			if (config) {
				vlmJudgeSelectionsState[`${chartId}:${taskId}`] = config.model_name;
			}
			break;
		}
		case 'complete':
			vlmJudgeState.status = 'complete';
			vlmJudgeState.progress = 1;
			recomputeSummary();
			break;
		case 'error':
			vlmJudgeState.status = 'error';
			vlmJudgeState.error = data.message as string;
			break;
	}
}

export async function runVlmJudgeForTask(
	runId: string,
	chartId: string,
	taskId: string,
	config: LLMConfig
): Promise<StoredVLMEvaluation | null> {
	const key = `${chartId}:${taskId}`;
	vlmJudgeTaskRunningState[key] = true;
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/tasks/${encodeURIComponent(chartId)}/${encodeURIComponent(taskId)}/vlm-judge`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ vlm_config: config })
			}
		);
		if (!response.ok) {
			const err = await response.json().catch(() => ({ detail: 'VLM judge failed' }));
			throw new Error(typeof err.detail === 'string' ? err.detail : 'VLM judge failed');
		}
		const vlmEval: StoredVLMEvaluation = await response.json();

		benchmarkState.results = benchmarkState.results.map((r) => {
			if (r.chart_id === chartId && r.task_id === taskId) {
				return { ...r, vlm_evaluations: [...(r.vlm_evaluations ?? []), vlmEval] };
			}
			return r;
		});
		vlmJudgeSelectionsState[key] = vlmEval.judge_model.model_name;
		recomputeSummary();
		return vlmEval;
	} catch (e) {
		console.error('Failed to run VLM judge for task:', e);
		return null;
	} finally {
		delete vlmJudgeTaskRunningState[key];
	}
}

export function resetVlmJudge() {
	vlmJudgeState.status = 'idle';
	vlmJudgeState.progress = 0;
	vlmJudgeState.currentTask = null;
	vlmJudgeState.error = null;
}

// =========================================================================
// Analysis
// =========================================================================

export interface AnalysisResult {
	run_id: string;
	model_name: string;
	model_type: string;
	timestamp: string;
	dataset_id: string;
	chart_id: string;
	task_id: string;
	task_type: string;
	inputs_used: string[];
	output_type: string;
	prompt_level: string | null;
	chart_description_levels: string[] | null;
	effective_score: number;
	effective_max_score: number;
	score_source: 'manual' | 'automatic' | 'none';
	evaluation: Record<string, unknown>;
	manual_evaluation: {
		manual_evaluation_result?: Record<string, { score: number; explanation?: string }>;
		[key: string]: unknown;
	} | null;
	vlm_evaluations: StoredVLMEvaluation[];
	status: string;
}

export const analysisState = $state<{
	results: AnalysisResult[];
	loading: boolean;
	error: string | null;
}>({
	results: [],
	loading: false,
	error: null
});

export interface AnalysisTaskTransfer {
	datasetIds: string[];
	taskKeys: Set<string>;
}

export const analysisTaskTransfer = $state<{ pending: AnalysisTaskTransfer | null }>({
	pending: null
});

export function setAnalysisTaskTransfer(transfer: AnalysisTaskTransfer) {
	analysisTaskTransfer.pending = transfer;
}

export function consumeAnalysisTaskTransfer(): AnalysisTaskTransfer | null {
	const t = analysisTaskTransfer.pending;
	analysisTaskTransfer.pending = null;
	return t;
}

export async function loadAnalysisResults(): Promise<void> {
	analysisState.loading = true;
	analysisState.error = null;
	try {
		const res = await fetch(`${API_BASE}/analysis/results`);
		if (!res.ok) throw new Error(`Analysis results: ${res.status}`);
		const data = await res.json();
		analysisState.results = (data.results ?? []) as AnalysisResult[];
	} catch (e) {
		analysisState.error = e instanceof Error ? e.message : 'Failed to load analysis results';
		analysisState.results = [];
	} finally {
		analysisState.loading = false;
	}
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
			const fallbackEval = getSelectedVlmEval(result);

			if (!fallbackEval) {
				tasksPendingManual++;
				continue;
			}

			const fallbackScore = fallbackEval.weighted_score * fallbackEval.max_score;

			tasksCounted++;
			breakdown.vlm_judge++;
			totalScore += fallbackScore;
			maxScore += fallbackEval.max_score;

			if (fallbackEval.max_score > 0 && fallbackScore / fallbackEval.max_score >= 0.6) {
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
