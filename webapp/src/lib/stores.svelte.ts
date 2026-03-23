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

// Participant Identity
const BASE62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

function base62Encode(bytes: Uint8Array): string {
	let num = 0n;
	for (const b of bytes) num = (num << 8n) | BigInt(b);
	if (num === 0n) return BASE62[0];
	const base = BigInt(BASE62.length);
	const chars: string[] = [];
	while (num > 0n) {
		chars.push(BASE62[Number(num % base)]);
		num /= base;
	}
	return chars.reverse().join('');
}

async function computeParticipantId(userKey: string): Promise<string> {
	const normalized = userKey.trim().toLowerCase();
	if (!normalized) return '';
	const data = new TextEncoder().encode(normalized);
	const hashBuffer = await crypto.subtle.digest('SHA-256', data);
	const encoded = base62Encode(new Uint8Array(hashBuffer));
	return encoded.slice(0, 8);
}

export const participantState = $state<{ userKey: string; participantId: string }>({
	userKey: typeof document !== 'undefined' ? (localStorage.getItem('participant_user_key') ?? '') : '',
	participantId: ''
});

export async function setUserKey(key: string) {
	participantState.userKey = key;
	if (typeof document !== 'undefined') {
		localStorage.setItem('participant_user_key', key);
	}
	participantState.participantId = await computeParticipantId(key);
}

export async function initParticipantId() {
	if (participantState.userKey) {
		participantState.participantId = await computeParticipantId(participantState.userKey);
	}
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

// App Config (dynamically discovered from backend)
export interface FormatMetadata {
	label: string;
	code_language: string | null;
}

export interface DescriptionLevel {
	level: string;
	order: number;
}

export interface AppConfig {
	input_types: string[];
	format_metadata: Record<string, FormatMetadata>;
	prompt_levels: string[];
	description_levels: DescriptionLevel[];
}

export const configState = $state<{ config: AppConfig | null }>({
	config: null
});

export async function loadConfig() {
	if (configState.config) return;
	try {
		const res = await fetch(`${API_BASE}/config`);
		if (res.ok) {
			configState.config = await res.json();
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
export interface ModelPricing {
	input_per_1m: number;
	output_per_1m: number;
	image_input_tokens: number;
}

export type ImageGenPricing = Record<string, Record<string, number>>;

export interface ProviderModel {
	value: string;
	label: string;
	vision: boolean;
	pricing?: ModelPricing;
}

export interface ProviderImageGenModel {
	value: string;
	label: string;
	pricing?: ImageGenPricing;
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
	help_text?: string;
}

export interface ManualEvaluationResponse {
	question_id: string;
	value: unknown;
	timestamp?: string;
}

export interface ManualEvaluationResult {
	responses: ManualEvaluationResponse[];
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
	manual_evaluations?: Record<string, {
		manual_evaluation_results?: ManualEvaluationResult;
		[key: string]: unknown;
	}>;
	manual_evaluation_questions?: ManualQuestion[];
	effective_rubric_scores?: Record<string, number>;
	score_source?: 'manual' | 'automatic' | 'vlm_judge' | 'none';
	reused?: boolean;
	vlm_evaluations?: StoredVLMEvaluation[];
}

export interface StoredVLMEvaluation {
	judge_model: { provider?: string; model_name: string; timestamp?: string };
	scores: Record<string, number>;
	explanation: string;
	issues: string[];
}

export interface BenchmarkSummary {
	total_tasks: number;
	completed: number;
	errors: number;
	qa_tasks: number;
	annotation_tasks: number;
	rubric_averages: Record<string, number>;
	rubric_counts: Record<string, number>;
	tasks_pending_manual?: number;
}

// Run summary for listing runs (lightweight)
export interface RunSummary {
	run_id: string;
	timestamp: string;
	duration_seconds: number;
	model_name: string;
	model_type: string;
	total_tasks: number;
	charts_count: number;
	filename: string;
	rubric_averages: Record<string, number>;
	rubric_counts: Record<string, number>;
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

export async function startBenchmark(
	datasetIds: string[],
	taskIdsByDataset?: Record<string, [string, string][]>,
	inputTypes: string[] = ['vegalite'],
	outputType: string = 'd3',
	promptLevel: string = 'Execution',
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

// Manual Evaluation Functions
export async function submitManualEvaluation(
	datasetId: string,
	chartId: string,
	taskId: string,
	modelInfo: Record<string, unknown>,
	benchmarkConfig: Record<string, unknown>,
	participantId: string,
	responses: ManualEvaluationResponse[],
	evaluatorId?: string,
	notes?: string
): Promise<{ success: boolean; error?: string; result?: Record<string, unknown> }> {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/tasks/${encodeURIComponent(datasetId)}/${encodeURIComponent(chartId)}/${encodeURIComponent(taskId)}/manual-evaluation`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model_info: modelInfo,
					benchmark_config: benchmarkConfig,
					participant_id: participantId,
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

		benchmarkState.results = benchmarkState.results.map((result) => {
			if (result.chart_id === chartId && result.task_id === taskId) {
				const rubricScores = data.effective_rubric_scores ?? result.effective_rubric_scores;
				return {
					...result,
					manual_evaluations: data.manual_evaluations,
					effective_rubric_scores: rubricScores,
					score_source: 'manual' as const
				};
			}
			return result;
		});
		recomputeSummary();

		return { success: true, result: data };
	} catch (e) {
		console.error('Failed to submit manual evaluation:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
	}
}

export async function deleteManualEvaluation(
	datasetId: string,
	chartId: string,
	taskId: string,
	modelInfo: Record<string, unknown>,
	benchmarkConfig: Record<string, unknown>,
	participantId: string
): Promise<{ success: boolean; error?: string }> {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/tasks/${encodeURIComponent(datasetId)}/${encodeURIComponent(chartId)}/${encodeURIComponent(taskId)}/manual-evaluation/delete`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model_info: modelInfo,
					benchmark_config: benchmarkConfig,
					participant_id: participantId
				})
			}
		);

		if (!response.ok) {
			const error = await response.json().catch(() => ({ detail: 'Failed to delete evaluation' }));
			return { success: false, error: typeof error.detail === 'string' ? error.detail : 'Failed to delete evaluation' };
		}

		const data = await response.json();

		benchmarkState.results = benchmarkState.results.map((result) => {
			if (result.chart_id === chartId && result.task_id === taskId) {
				return {
					...result,
					manual_evaluations: data.manual_evaluations,
					effective_rubric_scores: data.effective_rubric_scores ?? result.effective_rubric_scores,
					score_source: data.score_source ?? result.score_source
				};
			}
			return result;
		});
		recomputeSummary();

		return { success: true };
	} catch (e) {
		console.error('Failed to delete manual evaluation:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
	}
}

export async function rerunTask(
	datasetId: string,
	chartId: string,
	taskId: string,
	modelInfo: Record<string, unknown>,
	benchmarkConfig: Record<string, unknown>,
	apiKey?: string
): Promise<{ success: boolean; error?: string; needsApiKey?: boolean; accepted?: boolean; alreadyRerunning?: boolean }> {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/tasks/${encodeURIComponent(datasetId)}/${encodeURIComponent(chartId)}/${encodeURIComponent(taskId)}/rerun`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model_info: modelInfo,
					benchmark_config: benchmarkConfig,
					...(apiKey != null && apiKey !== '' ? { api_key: apiKey } : {})
				})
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

		return { success: true, accepted: response.status === 202 };
	} catch (e) {
		console.error('Failed to rerun task:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
	}
}

export async function rerunTaskWithErrorFeed(
	datasetId: string,
	chartId: string,
	taskId: string,
	modelInfo: Record<string, unknown>,
	benchmarkConfig: Record<string, unknown>,
	apiKey?: string
): Promise<{ success: boolean; error?: string; needsApiKey?: boolean; accepted?: boolean; alreadyRerunning?: boolean }> {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/tasks/${encodeURIComponent(datasetId)}/${encodeURIComponent(chartId)}/${encodeURIComponent(taskId)}/rerun-with-error-feed`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model_info: modelInfo,
					benchmark_config: benchmarkConfig,
					...(apiKey != null && apiKey !== '' ? { api_key: apiKey } : {})
				})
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

		return { success: true, accepted: response.status === 202 };
	} catch (e) {
		console.error('Failed to rerun task with error feed:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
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
	promptLevel: string = 'Execution',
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
	promptLevel: string = 'Execution',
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

export const globalVlmJudgeState = $state<{ model: string | null }>({ model: null });

export function setGlobalVlmJudgeModel(modelName: string | null) {
	globalVlmJudgeState.model = modelName;
	for (const key of Object.keys(vlmJudgeSelectionsState)) {
		delete vlmJudgeSelectionsState[key];
	}
	recomputeSummary();
}

export function getSelectedVlmEval(result: TaskResult): StoredVLMEvaluation | undefined {
	const evals = result.vlm_evaluations;
	if (!evals?.length) return undefined;
	const key = `${result.chart_id}:${result.task_id}`;
	const selectedModel = vlmJudgeSelectionsState[key];
	if (selectedModel) {
		const found = evals.find((e) => e.judge_model.model_name === selectedModel);
		if (found) return found;
	}
	if (globalVlmJudgeState.model) {
		const found = evals.find((e) => e.judge_model.model_name === globalVlmJudgeState.model);
		if (found) return found;
	}
	return evals[evals.length - 1];
}

export function setVlmJudgeSelection(chartId: string, taskId: string, modelName: string) {
	vlmJudgeSelectionsState[`${chartId}:${taskId}`] = modelName;
	recomputeSummary();
}

export async function runVlmJudge(
	tasks: { dataset_id: string; chart_id: string; task_id: string }[],
	modelInfo: Record<string, unknown>,
	benchmarkConfig: Record<string, unknown>,
	config: LLMConfig
) {
	vlmJudgeState.status = 'running';
	vlmJudgeState.progress = 0;
	vlmJudgeState.error = null;
	vlmJudgeState.currentTask = null;
	vlmJudgeState.lastConfig = config;

	try {
		const response = await fetch(
			`${API_BASE}/benchmark/vlm-judge/batch`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model_info: modelInfo,
					benchmark_config: benchmarkConfig,
					vlm_config: config,
					tasks
				})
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
	datasetId: string,
	chartId: string,
	taskId: string,
	modelInfo: Record<string, unknown>,
	benchmarkConfig: Record<string, unknown>,
	config: LLMConfig
): Promise<StoredVLMEvaluation | null> {
	const key = `${chartId}:${taskId}`;
	vlmJudgeTaskRunningState[key] = true;
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/tasks/${encodeURIComponent(datasetId)}/${encodeURIComponent(chartId)}/${encodeURIComponent(taskId)}/vlm-judge`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model_info: modelInfo,
					benchmark_config: benchmarkConfig,
					vlm_config: config
				})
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
	globalVlmJudgeState.model = null;
	for (const key of Object.keys(vlmJudgeSelectionsState)) {
		delete vlmJudgeSelectionsState[key];
	}
}

// =========================================================================
// Analysis
// =========================================================================

export interface AnalysisResult {
	model_name: string;
	model_type: string;
	model_info: Record<string, unknown>;
	benchmark_config: Record<string, unknown>;
	dataset_id: string;
	chart_id: string;
	task_id: string;
	task_type: string;
	inputs_used: string[];
	output_type: string;
	prompt_level: string | null;
	chart_description_levels: string[] | null;
	effective_rubric_scores: Record<string, number>;
	score_source: 'manual' | 'automatic' | 'vlm_judge' | 'none';
	evaluation: Record<string, unknown>;
	manual_evaluations: Record<string, {
		manual_evaluation_results?: {
			responses: ManualEvaluationResponse[];
			submitted_at?: string;
			evaluator_id?: string;
			notes?: string;
		};
		[key: string]: unknown;
	}>;
	vlm_evaluations: StoredVLMEvaluation[];
	status: string;
	timestamp: string;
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

export function normalizeVlmScores(result: TaskResult, vlmEval: StoredVLMEvaluation): Record<string, number> {
	const scores: Record<string, number> = {};
	const taskType = result.task_type ?? 'qa';
	const rubric = scoringRubricsState.rubrics?.[taskType];
	const maxByKw: Record<string, number> = {};
	if (rubric) {
		for (const q of rubric) maxByKw[q.keyword] = q.total_score;
	}
	for (const [kw, rawVal] of Object.entries(vlmEval.scores)) {
		const perKwMax = maxByKw[kw] ?? 1;
		scores[kw] = perKwMax > 0 ? rawVal / perKwMax : 0;
	}
	return scores;
}

function recomputeSummary() {
	if (!benchmarkState.results.length) return;

	const rubricSums: Record<string, number> = {};
	const rubricCounts: Record<string, number> = {};
	let tasksPendingManual = 0;
	const vlmOverride = !!globalVlmJudgeState.model;

	for (const result of benchmarkState.results) {
		let scores: Record<string, number> | undefined = undefined;

		if (vlmOverride) {
			const vlmEval = getSelectedVlmEval(result);
			if (vlmEval && Object.keys(vlmEval.scores).length > 0) {
				scores = normalizeVlmScores(result, vlmEval);
			}
		}

		if (!scores || Object.keys(scores).length === 0) {
			scores = result.effective_rubric_scores;
			const scoreSource = result.score_source || 'none';

			if ((!scores || Object.keys(scores).length === 0) && scoreSource === 'none') {
				const fallbackEval = getSelectedVlmEval(result);
				if (fallbackEval && Object.keys(fallbackEval.scores).length > 0) {
					scores = normalizeVlmScores(result, fallbackEval);
				} else {
					tasksPendingManual++;
					continue;
				}
			}
		}

		if (scores) {
			for (const [kw, val] of Object.entries(scores)) {
				rubricSums[kw] = (rubricSums[kw] ?? 0) + val;
				rubricCounts[kw] = (rubricCounts[kw] ?? 0) + 1;
			}
		}
	}

	const rubricAverages: Record<string, number> = {};
	for (const kw of Object.keys(rubricSums)) {
		rubricAverages[kw] = rubricSums[kw] / rubricCounts[kw];
	}

	if (benchmarkState.summary) {
		benchmarkState.summary = {
			...benchmarkState.summary,
			rubric_averages: rubricAverages,
			rubric_counts: rubricCounts,
			tasks_pending_manual: tasksPendingManual
		};
	}
}
