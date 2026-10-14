import {
	API_BASE,
	batchParentBenchmarkRunId,
	benchmarkTaskRowUiKey,
	buildTaskConfigKey,
	datasetApiBase,
	naturalCompare
} from './utils';

export type Theme = 'light' | 'dark';

const DEFAULT_THEME: Theme = 'dark';

export const themeState = $state<{ value: Theme }>({
	value:
		typeof document !== 'undefined'
			? (localStorage.getItem('theme') as Theme) || DEFAULT_THEME
			: DEFAULT_THEME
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
	userKey:
		typeof document !== 'undefined' ? (localStorage.getItem('participant_user_key') ?? '') : '',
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
	annotation_task_count: number;
	qa_task_count: number;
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
	supports_raster_generation: boolean; // Whether model can generate rasters as output
	raster_generation_model: string; // Provider raster-generation model id (e.g. gpt-image-1.5)
	raster_generation_quality: 'low' | 'medium' | 'high';
	temperature: number;
	max_tokens: number;
	timeout: number;
}

// Provider metadata from backend (GET /providers)
export interface ModelPricing {
	input_per_1m: number;
	output_per_1m: number;
	raster_input_tokens: number;
}

export type RasterGenPricing = Record<string, Record<string, number>>;

export interface ProviderModel {
	value: string;
	label: string;
	vision: boolean;
	pricing?: ModelPricing;
}

export interface ProviderRasterGenModel {
	value: string;
	label: string;
	pricing?: RasterGenPricing;
	edits?: boolean;
}

export interface ProviderMeta {
	id: string;
	label: string;
	default_model: string;
	api_key_env: string | null;
	api_key_placeholder: string | null;
	base_url_placeholder: string | null;
	api_key_docs_url: string | null;
	dynamic_models?: boolean;
	models: ProviderModel[];
	raster_generation_models: ProviderRasterGenModel[] | null;
	default_raster_generation_model: string | null;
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

export interface DynamicCatalog {
	models: ProviderModel[];
	rasterModels: ProviderRasterGenModel[];
	loading: boolean;
	error: string | null;
}

export function catalogKey(providerId: string, baseUrl?: string): string {
	return `${providerId}::${(baseUrl ?? '').trim()}`;
}

export const dynamicModelsState = $state<Record<string, DynamicCatalog>>({});

export async function loadDynamicModels(
	providerId: string,
	apiKey?: string,
	baseUrl?: string,
	force = false
): Promise<void> {
	const key = catalogKey(providerId, baseUrl);
	const existing = dynamicModelsState[key];
	if (existing?.loading) return;
	if (existing && !existing.error && !force) return;
	dynamicModelsState[key] = {
		models: existing?.models ?? [],
		rasterModels: existing?.rasterModels ?? [],
		loading: true,
		error: null
	};
	try {
		const res = await fetch(`${API_BASE}/providers/${encodeURIComponent(providerId)}/models`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ api_key: apiKey || undefined, base_url: baseUrl || undefined })
		});
		const data = await res.json();
		if (!res.ok) throw new Error(data.detail ?? `Models: ${res.status}`);
		const fresh = (data.raster_generation_models ?? []) as ProviderRasterGenModel[];
		const priced = (dynamicModelsState[key]?.rasterModels ?? []).filter((entry) => entry.pricing);
		const pricingByModel = new Map(priced.map((entry) => [entry.value, entry.pricing]));
		dynamicModelsState[key] = {
			models: (data.models ?? []) as ProviderModel[],
			rasterModels: [
				...fresh.map((entry) =>
					pricingByModel.has(entry.value)
						? { ...entry, pricing: pricingByModel.get(entry.value) }
						: entry
				),
				...priced.filter((entry) => !fresh.some((model) => model.value === entry.value))
			],
			loading: false,
			error: null
		};
	} catch (e) {
		dynamicModelsState[key] = {
			models: [],
			rasterModels: [],
			loading: false,
			error: e instanceof Error ? e.message : 'Failed to load models'
		};
	}
}

export async function loadRasterPricing(
	providerId: string,
	model: string,
	apiKey?: string,
	baseUrl?: string
): Promise<void> {
	if (!model) return;
	const key = catalogKey(providerId, baseUrl);
	try {
		const res = await fetch(
			`${API_BASE}/providers/${encodeURIComponent(providerId)}/raster-pricing`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model,
					api_key: apiKey || undefined,
					base_url: baseUrl || undefined
				})
			}
		);
		const data = await res.json();
		if (!res.ok) throw new Error(data.detail ?? `Pricing: ${res.status}`);
		const pricing = (data.pricing ?? undefined) as RasterGenPricing | undefined;
		const catalog = dynamicModelsState[key] ?? {
			models: [],
			rasterModels: [],
			loading: false,
			error: null
		};
		const rasterModels = catalog.rasterModels.map((entry) =>
			entry.value === model ? { ...entry, pricing } : entry
		);
		if (!rasterModels.some((entry) => entry.value === model)) {
			rasterModels.push({ value: model, label: model, pricing });
		}
		dynamicModelsState[key] = { ...catalog, rasterModels };
	} catch {
		// The cost dialog still accepts a hand-entered price.
	}
}

export interface AnnotationRasters {
	original?: string;
	annotated?: string;
	diff?: string;
	input_rasters?: Record<string, string>;
}

// Manual Evaluation Types
export type ManualQuestionType =
	'slider' | 'text' | 'number' | 'regex' | 'multiple_choice' | 'single_choice';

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
	/** Display name from API formatted rows */
	model_name?: string;
	dataset_id?: string;
	chart_description?: string;
	prompt: string;
	full_prompt?: string;
	model_output: string;
	expected_answers?: string[];
	expected_annotations?: unknown;
	input_code?: InputCodeEntry[];
	output_type?: string;
	evaluation: Record<string, unknown>;
	inputs_used: string[];
	status: 'pending' | 'running' | 'completed' | 'error';
	error?: string;
	annotation_rasters?: AnnotationRasters;
	output_render_error?: string;
	input_render_errors?: Record<string, string>;
	duration_seconds?: number;
	manual_evaluations?: Record<
		string,
		{
			manual_evaluation_results?: ManualEvaluationResult;
			[key: string]: unknown;
		}
	>;
	manual_evaluation_questions?: ManualQuestion[];
	effective_rubric_scores?: Record<string, number>;
	score_source?: 'manual' | 'automatic' | 'vlm_judge' | 'none';
	reused?: boolean;
	vlm_evaluations?: StoredVLMEvaluation[];
	/** Present on /benchmark/runs/by-chart rows when multiple models share a batch run. */
	model_info?: Record<string, unknown>;
	benchmark_config?: Record<string, unknown>;
	/** When known (e.g. /benchmark/results/by-chart); used to sync in-memory benchmark state after manual eval. */
	run_id?: string;
}

export interface StoredVLMEvaluation {
	judge_model: { provider?: string; model_name: string; timestamp?: string };
	scores: Record<string, number>;
	explanation: string;
	issues: string[];
}

/** *evals* with *vlmEval* replacing any earlier evaluation by the same judge model. */
export function withVlmEvaluation(
	evals: StoredVLMEvaluation[] | undefined,
	vlmEval: StoredVLMEvaluation
): StoredVLMEvaluation[] {
	return [
		...(evals ?? []).filter((e) => e.judge_model.model_name !== vlmEval.judge_model.model_name),
		vlmEval
	];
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
	model_names: string[];
	task_keys?: [string, string, string, string][];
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

// Slice inside a multi-model batch (matches GET /benchmark/runs/{batch_id} model_runs[])
export interface BatchModelRunSlice {
	run_id: string;
	model_info: Record<string, unknown>;
	summary: BenchmarkSummary;
	results: TaskResult[];
	tasks_rerunning?: TaskRerunningKey[];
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
	model_runs: BatchModelRunSlice[];
}

// Default LLM config used when creating a new model entry
export const DEFAULT_LLM_CONFIG: LLMConfig = {
	provider: 'openai',
	model_name: 'gpt-5.2',
	api_key: '',
	base_url: '',
	supports_vision: true,
	supports_raster_generation: true,
	raster_generation_model: 'gpt-image-1.5',
	raster_generation_quality: 'high',
	temperature: 0.1,
	max_tokens: 65536,
	timeout: 1800
};

// Per-model run state tracked during and after a benchmark
export interface ModelRunState {
	runId: string;
	modelName: string;
	status: 'pending' | 'initializing' | 'running' | 'complete' | 'error';
	progress: number;
	currentTask: { dataset_id?: string; chart_id: string; task_id: string } | null;
	results: TaskResult[];
	summary: BenchmarkSummary | null;
	error: string | null;
	modelInfo: Record<string, unknown> | null;
	benchmarkConfig: Record<string, unknown> | null;
	timestamp: string | null;
	durationSeconds: number | null;
	tasksRerunning: TaskRerunningKey[];
	/** The parent batch run id (GET uses this id to fetch all slices). */
	parentBatchRunId: string;
}

function createEmptyModelRun(
	runId: string,
	modelName: string,
	parentBatchRunId: string
): ModelRunState {
	return {
		runId,
		modelName,
		status: 'initializing',
		progress: 0,
		currentTask: null,
		results: [],
		summary: null,
		error: null,
		modelInfo: null,
		benchmarkConfig: null,
		timestamp: null,
		durationSeconds: null,
		tasksRerunning: [],
		parentBatchRunId
	};
}

// Global state using Svelte 5 runes
export const datasetsState = $state<{
	datasets: DatasetInfo[];
	loading: boolean;
	error: string | null;
}>({
	datasets: [],
	loading: true,
	error: null
});

const CHARTS_DATASET_KEY = 'charts-dataset';

export const chartsState = $state<{
	datasetId: string | null;
	charts: ChartInfo[];
	loading: boolean;
	error: string | null;
	tasksByChart: Record<string, TaskInfo[]>;
	tasksLoading: boolean;
}>({
	datasetId: null,
	charts: [],
	loading: false,
	error: null,
	tasksByChart: {},
	tasksLoading: false
});

/** Charts link target: last dataset opened on the Charts pages, else the first dataset. */
export function chartsHomeHref(): string {
	const id = chartsState.datasetId ?? datasetsState.datasets[0]?.dataset_id;
	return id ? `/charts/${id}` : '/charts';
}

export const benchmarkState = $state<{
	status: 'idle' | 'initializing' | 'running' | 'complete' | 'error';
	modelRuns: ModelRunState[];
	benchmarkConfig: Record<string, unknown> | null;
	error: string | null;
}>({
	status: 'idle',
	modelRuns: [],
	benchmarkConfig: null,
	error: null
});

// Multi-model configuration
export const benchmarkModelsState = $state<LLMConfig[]>([]);
export const parallelModeState = $state<{ value: boolean }>({ value: false });

export function addBenchmarkModel(config: LLMConfig) {
	benchmarkModelsState.push({ ...config });
}

export function removeBenchmarkModel(index: number) {
	benchmarkModelsState.splice(index, 1);
}

export function updateBenchmarkModel(index: number, config: LLMConfig) {
	benchmarkModelsState[index] = { ...config };
}

// Model configs persisted in the browser (localStorage), including API keys
export interface SavedModel {
	id: string;
	config: LLMConfig;
}

const SAVED_MODELS_KEY = 'saved_models';

export const savedModelsState = $state<{ models: SavedModel[] }>({ models: [] });

function persistSavedModels() {
	localStorage.setItem(SAVED_MODELS_KEY, JSON.stringify(savedModelsState.models));
}

export function loadSavedModels() {
	const raw = localStorage.getItem(SAVED_MODELS_KEY);
	savedModelsState.models = raw ? (JSON.parse(raw) as SavedModel[]) : [];
}

export function addSavedModel(config: LLMConfig) {
	const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
	savedModelsState.models.push({ id, config: { ...config } });
	persistSavedModels();
}

export function updateSavedModel(id: string, config: LLMConfig) {
	const entry = savedModelsState.models.find((m) => m.id === id);
	if (!entry) return;
	entry.config = { ...config };
	persistSavedModels();
}

export function removeSavedModel(id: string) {
	savedModelsState.models = savedModelsState.models.filter((m) => m.id !== id);
	persistSavedModels();
}

export function sameLLMConfig(a: LLMConfig, b: LLMConfig): boolean {
	return (Object.keys(DEFAULT_LLM_CONFIG) as (keyof LLMConfig)[]).every(
		(k) => (a[k] ?? '') === (b[k] ?? '')
	);
}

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

export async function checkModelAvailability(
	config: LLMConfig
): Promise<{ available: boolean; error: string | null }> {
	try {
		const response = await fetch(`${API_BASE}/benchmark/check-model`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(config)
		});
		const data = await response.json();
		return { available: data.available === true, error: data.error ?? null };
	} catch (e) {
		return { available: false, error: e instanceof Error ? e.message : 'Check failed' };
	}
}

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

	const codeTypes = (result.inputs_used ?? []).filter((inputType) => inputType !== 'raster');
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

export async function hydrateResultsWithInputCode(results: TaskResult[]): Promise<TaskResult[]> {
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

export async function fetchTaskResultsByTask(
	datasetId: string,
	chartId: string,
	taskId: string
): Promise<TaskResult[]> {
	const u = new URL(`${API_BASE}/benchmark/results/by-task`);
	u.searchParams.set('dataset_id', datasetId);
	u.searchParams.set('chart_id', chartId);
	u.searchParams.set('task_id', taskId);
	const response = await fetch(u.toString());
	if (!response.ok) throw new Error('Failed to load task results');
	const data = (await response.json()) as { results?: TaskResult[] };
	return data.results ?? [];
}

export async function fetchAndHydrateTaskResultsByTask(
	datasetId: string,
	chartId: string,
	taskId: string
): Promise<TaskResult[]> {
	const raw = await fetchTaskResultsByTask(datasetId, chartId, taskId);
	return hydrateResultsWithInputCode(raw);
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

		if (!chartsState.datasetId && typeof localStorage !== 'undefined') {
			const stored = localStorage.getItem(CHARTS_DATASET_KEY);
			if (stored && data.some((d) => d.dataset_id === stored)) {
				chartsState.datasetId = stored;
			}
		}
	} catch (e) {
		datasetsState.error = e instanceof Error ? e.message : 'Unknown error';
	} finally {
		datasetsState.loading = false;
	}
}

let chartsLoadSeq = 0;

export async function loadCharts(datasetId: string) {
	if (!datasetId) return;
	if (chartsState.loading && chartsState.datasetId === datasetId) return;

	const seq = ++chartsLoadSeq;
	const changed = chartsState.datasetId !== datasetId;
	chartsState.datasetId = datasetId;
	if (typeof localStorage !== 'undefined') {
		localStorage.setItem(CHARTS_DATASET_KEY, datasetId);
	}
	if (changed) {
		chartsState.charts = [];
		chartsState.tasksByChart = {};
		chartsState.error = null;
	}

	chartsState.loading = true;
	chartsState.error = null;

	try {
		const response = await fetch(`${datasetApiBase(datasetId)}/charts`);
		if (seq !== chartsLoadSeq) return;
		if (!response.ok) throw new Error('Failed to load charts');
		const charts: ChartInfo[] = await response.json();
		chartsState.charts = charts.sort((a, b) => naturalCompare(a.chart_id, b.chart_id));
	} catch (e) {
		if (seq !== chartsLoadSeq) return;
		chartsState.error = e instanceof Error ? e.message : 'Unknown error';
	} finally {
		if (seq === chartsLoadSeq) chartsState.loading = false;
	}
}

export async function startBatchBenchmark(
	llmConfigs: LLMConfig[],
	parallel: boolean,
	datasetIds: string[],
	taskIdsByDataset?: Record<string, [string, string][]>,
	inputTypes: string[] = ['vegalite'],
	outputType: string = 'd3',
	promptLevel: string = 'Execution',
	chartDescriptionLevels: string[] = []
): Promise<{ batchRunId: string; runIds: string[] } | null> {
	if (datasetIds.length === 0) {
		benchmarkState.status = 'error';
		benchmarkState.error = 'No datasets selected';
		return null;
	}
	if (llmConfigs.length === 0) {
		benchmarkState.status = 'error';
		benchmarkState.error = 'No models configured';
		return null;
	}

	benchmarkState.status = 'initializing';
	benchmarkState.modelRuns = [];
	benchmarkState.error = null;
	benchmarkState.benchmarkConfig = {
		dataset_ids: datasetIds,
		input_types: inputTypes,
		output_type: outputType,
		prompt_level: promptLevel,
		chart_description_levels: chartDescriptionLevels.length > 0 ? chartDescriptionLevels : null
	};

	try {
		const response = await fetch(`${API_BASE}/benchmark/start-batch`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				dataset_ids: datasetIds,
				llm_configs: llmConfigs,
				parallel,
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
		const runIds = (data.run_ids as string[]) ?? [];
		const batchRunId = (data.batch_run_id as string) ?? '';

		benchmarkState.status = 'running';
		benchmarkState.modelRuns = runIds.map((id, i) =>
			createEmptyModelRun(id, llmConfigs[i].model_name, batchRunId)
		);

		await loadActiveRuns();
		return { batchRunId, runIds };
	} catch (e) {
		benchmarkState.status = 'error';
		benchmarkState.error = e instanceof Error ? e.message : 'Unknown error';
		return null;
	}
}

export function resetBenchmark() {
	benchmarkState.status = 'idle';
	benchmarkState.modelRuns = [];
	benchmarkState.benchmarkConfig = null;
	benchmarkState.error = null;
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

		const modelRun = benchmarkState.modelRuns.find((mr) => mr.runId === runId);
		if (modelRun) {
			if (data.status === 'completed' || data.status === 'stopped') {
				try {
					await loadRunIntoModelRun(runId);
				} catch {
					modelRun.status = 'complete';
					modelRun.results = data.results || [];
					modelRun.summary = data.summary;
					modelRun.progress = 1;
				}
				modelRun.currentTask = null;
			} else if (data.status === 'error') {
				modelRun.status = 'error';
				modelRun.error = data.error;
				modelRun.currentTask = null;
			} else {
				modelRun.status = data.status === 'pending' ? 'pending' : 'running';
				modelRun.progress = data.progress;
				modelRun.currentTask = data.current_task;
				modelRun.modelInfo = data.model_info;
				modelRun.benchmarkConfig = data.config ?? null;
				modelRun.results = data.results || [];
			}
			if (modelRun.results.length > 0) {
				recomputeModelRunSummary(modelRun);
			}
			updateOverallStatus();
		}

		return data;
	} catch (e) {
		console.error('Failed to load active run detail:', e);
		return null;
	}
}

function updateOverallStatus() {
	const runs = benchmarkState.modelRuns;
	if (runs.length === 0) return;

	const allComplete = runs.every((r) => r.status === 'complete');
	const allError = runs.every((r) => r.status === 'error');
	const anyRunning = runs.some(
		(r) => r.status === 'running' || r.status === 'initializing' || r.status === 'pending'
	);

	if (allComplete) {
		benchmarkState.status = 'complete';
	} else if (allError) {
		benchmarkState.status = 'error';
		benchmarkState.error = runs
			.map((r) => r.error)
			.filter(Boolean)
			.join('; ');
	} else if (anyRunning) {
		benchmarkState.status = 'running';
	}
}

function resolveBenchmarkRunFetchId(runId: string): string {
	const mr = benchmarkState.modelRuns.find((m) => m.runId === runId);
	if (mr?.parentBatchRunId) return mr.parentBatchRunId;
	return batchParentBenchmarkRunId(runId);
}

async function loadRunIntoModelRun(runId: string) {
	const fetchId = resolveBenchmarkRunFetchId(runId);
	const response = await fetch(`${API_BASE}/benchmark/runs/${encodeURIComponent(fetchId)}`);
	if (!response.ok) throw new Error(`Failed to load run: ${fetchId}`);

	const data: BenchmarkRun = await response.json();
	const modelRun = benchmarkState.modelRuns.find((mr) => mr.runId === runId);

	const slice = data.model_runs.find((m) => m.run_id === runId);
	if (!slice) throw new Error(`Batch slice not found: ${runId}`);
	const hydratedResults = await hydrateResultsWithInputCode(slice.results);
	if (modelRun) {
		modelRun.status = 'complete';
		modelRun.results = hydratedResults;
		modelRun.summary = slice.summary;
		modelRun.modelInfo = slice.model_info;
		modelRun.benchmarkConfig = data.benchmark_config ?? null;
		modelRun.timestamp = data.timestamp;
		modelRun.durationSeconds = data.duration_seconds;
		modelRun.progress = 1;
		modelRun.error = null;
		modelRun.tasksRerunning = (slice.tasks_rerunning ?? []) as TaskRerunningKey[];
		modelRun.parentBatchRunId = data.run_id;
		recomputeModelRunSummary(modelRun);
	}
	updateOverallStatus();
}

export async function stopActiveRun(runId: string) {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/active-runs/${encodeURIComponent(runId)}/stop`,
			{
				method: 'POST'
			}
		);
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

		if (benchmarkState.status === 'running' && benchmarkState.modelRuns.length > 0) {
			const activeRunIds = new Set(activeRunsState.runs.map((r) => r.run_id));
			let anyUpdated = false;

			for (const modelRun of benchmarkState.modelRuns) {
				if (modelRun.status === 'complete' || modelRun.status === 'error') continue;

				if (activeRunIds.has(modelRun.runId)) {
					await loadActiveRunDetail(modelRun.runId);
					anyUpdated = true;
				} else if (modelRun.status === 'running' || modelRun.status === 'initializing') {
					try {
						await loadRunIntoModelRun(modelRun.runId);
					} catch {
						modelRun.status = 'complete';
						modelRun.progress = 1;
					}
					anyUpdated = true;
				}
			}

			if (anyUpdated) {
				updateOverallStatus();
				const currentStatus: string = benchmarkState.status;
				if (currentStatus === 'complete') {
					loadRunsList();
				}
			}
		}

		const anyRunning = benchmarkState.modelRuns.some(
			(mr) => mr.status === 'running' || mr.status === 'initializing' || mr.status === 'pending'
		);
		if (activeRunsState.runs.length === 0 && !anyRunning) {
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
		const fetchId = resolveBenchmarkRunFetchId(runId);
		const response = await fetch(`${API_BASE}/benchmark/runs/${encodeURIComponent(fetchId)}`);
		if (!response.ok) throw new Error(`Failed to load run: ${fetchId}`);

		const data: BenchmarkRun = await response.json();

		const modelRuns: ModelRunState[] = [];
		for (const slice of data.model_runs) {
			const hydratedResults = await hydrateResultsWithInputCode(slice.results);
			const mr: ModelRunState = {
				runId: slice.run_id,
				modelName: (slice.model_info?.model_name as string) ?? 'unknown',
				status: 'complete',
				progress: 1,
				currentTask: null,
				results: hydratedResults,
				summary: slice.summary,
				error: null,
				modelInfo: slice.model_info,
				benchmarkConfig: data.benchmark_config ?? null,
				timestamp: data.timestamp,
				durationSeconds: data.duration_seconds,
				tasksRerunning: (slice.tasks_rerunning ?? []) as TaskRerunningKey[],
				parentBatchRunId: data.run_id
			};
			modelRuns.push(mr);
			recomputeModelRunSummary(mr);
		}

		benchmarkState.status = 'complete';
		benchmarkState.modelRuns = modelRuns;
		benchmarkState.benchmarkConfig = data.benchmark_config ?? null;
		benchmarkState.error = null;

		return data;
	} catch (e) {
		console.error('Failed to load run:', e);
		throw e;
	}
}

// Helper to update a result within a specific model run (or matching config when runId is empty)
function updateModelRunResult(
	runId: string,
	chartId: string,
	taskId: string,
	updater: (r: TaskResult) => TaskResult,
	match?: { modelInfo: Record<string, unknown>; benchmarkConfig: Record<string, unknown> }
) {
	const wantKey =
		runId === '' && match ? buildTaskConfigKey(match.modelInfo, match.benchmarkConfig) : null;

	const modelRuns = benchmarkState.modelRuns.filter((mr) => {
		if (runId !== '') return mr.runId === runId;
		if (wantKey !== null) {
			return mr.results.some(
				(r) =>
					r.chart_id === chartId &&
					r.task_id === taskId &&
					buildTaskConfigKey(r.model_info, r.benchmark_config) === wantKey
			);
		}
		return mr.results.some((r) => r.chart_id === chartId && r.task_id === taskId);
	});

	for (const modelRun of modelRuns) {
		modelRun.results = modelRun.results.map((r) => {
			if (r.chart_id !== chartId || r.task_id !== taskId) return r;
			if (wantKey !== null && buildTaskConfigKey(r.model_info, r.benchmark_config) !== wantKey)
				return r;
			return updater(r);
		});
		recomputeModelRunSummary(modelRun);
	}
}

// Manual Evaluation Functions
export async function submitManualEvaluation(
	runId: string,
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
			return {
				success: false,
				error: error.detail?.message || error.message || 'Failed to submit evaluation'
			};
		}

		const data = await response.json();

		updateModelRunResult(
			runId,
			chartId,
			taskId,
			(result) => ({
				...result,
				manual_evaluations: data.manual_evaluations,
				effective_rubric_scores: data.effective_rubric_scores ?? result.effective_rubric_scores,
				score_source: 'manual' as const
			}),
			{ modelInfo, benchmarkConfig }
		);

		return { success: true, result: data };
	} catch (e) {
		console.error('Failed to submit manual evaluation:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
	}
}

export async function deleteManualEvaluation(
	runId: string,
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
			return {
				success: false,
				error: typeof error.detail === 'string' ? error.detail : 'Failed to delete evaluation'
			};
		}

		const data = await response.json();

		updateModelRunResult(
			runId,
			chartId,
			taskId,
			(result) => ({
				...result,
				manual_evaluations: data.manual_evaluations,
				effective_rubric_scores: data.effective_rubric_scores ?? result.effective_rubric_scores,
				score_source: data.score_source ?? result.score_source
			}),
			{ modelInfo, benchmarkConfig }
		);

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
): Promise<{
	success: boolean;
	error?: string;
	needsApiKey?: boolean;
	accepted?: boolean;
	alreadyRerunning?: boolean;
}> {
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
				error:
					typeof data.detail === 'string' ? data.detail : (data.detail?.message ?? 'Rerun failed')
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
): Promise<{
	success: boolean;
	error?: string;
	needsApiKey?: boolean;
	accepted?: boolean;
	alreadyRerunning?: boolean;
}> {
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
				error:
					typeof data.detail === 'string' ? data.detail : (data.detail?.message ?? 'Rerun failed')
			};
		}

		return { success: true, accepted: response.status === 202 };
	} catch (e) {
		console.error('Failed to rerun task with error feed:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
	}
}

function playgroundErrorFeedText(result: TaskResult): string {
	const evalErr =
		(typeof result.evaluation?.error === 'string' && result.evaluation.error) ||
		(typeof result.error === 'string' && result.error) ||
		'';
	const renderErr = result.output_render_error?.trim() ?? '';
	if (renderErr && !evalErr) return renderErr;
	if (renderErr && evalErr) return `${evalErr}\nRender error: ${renderErr}`;
	return evalErr;
}

export async function rerunPlaygroundTask(
	userPrompt: string,
	result: TaskResult,
	apiKey?: string
): Promise<{
	success: boolean;
	error?: string;
	needsApiKey?: boolean;
	updated?: TaskResult;
}> {
	const mi = result.model_info;
	const bc = result.benchmark_config;
	const ds = result.dataset_id;
	if (!mi || !bc || !ds) {
		return { success: false, error: 'Missing model or benchmark data for this row' };
	}
	try {
		const response = await fetch(`${API_BASE}/benchmark/playground/rerun`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				dataset_id: ds,
				chart_id: result.chart_id,
				user_prompt: userPrompt,
				model_info: mi,
				benchmark_config: bc,
				feed_previous_error: false,
				...(apiKey != null && apiKey !== '' ? { api_key: apiKey } : {})
			})
		});
		if (response.status === 401) {
			const data = await response.json().catch(() => ({}));
			return {
				success: false,
				error: typeof data.detail === 'string' ? data.detail : 'API key required for this model.',
				needsApiKey: true
			};
		}
		if (!response.ok) {
			const data = await response.json().catch(() => ({ detail: 'Playground rerun failed' }));
			return {
				success: false,
				error: typeof data.detail === 'string' ? data.detail : 'Playground rerun failed'
			};
		}
		const data = (await response.json()) as { result?: TaskResult };
		const row = data.result;
		if (!row) return { success: false, error: 'Empty response from playground rerun' };
		const hydrated = await hydrateResultsWithInputCode([row]);
		return { success: true, updated: hydrated[0] };
	} catch (e) {
		console.error('Playground rerun failed:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
	}
}

export async function rerunPlaygroundTaskWithErrorFeed(
	userPrompt: string,
	result: TaskResult,
	apiKey?: string
): Promise<{
	success: boolean;
	error?: string;
	needsApiKey?: boolean;
	updated?: TaskResult;
}> {
	const mi = result.model_info;
	const bc = result.benchmark_config;
	const ds = result.dataset_id;
	if (!mi || !bc || !ds) {
		return { success: false, error: 'Missing model or benchmark data for this row' };
	}
	const out = result.model_output?.trim() ?? '';
	const errText = playgroundErrorFeedText(result);
	if (!out || !errText) {
		return { success: false, error: 'Need model output and an error message to use error feed' };
	}
	try {
		const response = await fetch(`${API_BASE}/benchmark/playground/rerun`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				dataset_id: ds,
				chart_id: result.chart_id,
				user_prompt: userPrompt,
				model_info: mi,
				benchmark_config: bc,
				feed_previous_error: true,
				previous_model_output: result.model_output,
				previous_error_text: errText,
				...(apiKey != null && apiKey !== '' ? { api_key: apiKey } : {})
			})
		});
		if (response.status === 401) {
			const data = await response.json().catch(() => ({}));
			return {
				success: false,
				error: typeof data.detail === 'string' ? data.detail : 'API key required for this model.',
				needsApiKey: true
			};
		}
		if (!response.ok) {
			const data = await response.json().catch(() => ({ detail: 'Playground rerun failed' }));
			return {
				success: false,
				error: typeof data.detail === 'string' ? data.detail : 'Playground rerun failed'
			};
		}
		const data = (await response.json()) as { result?: TaskResult };
		const row = data.result;
		if (!row) return { success: false, error: 'Empty response from playground rerun' };
		const hydrated = await hydrateResultsWithInputCode([row]);
		return { success: true, updated: hydrated[0] };
	} catch (e) {
		console.error('Playground rerun with error feed failed:', e);
		return { success: false, error: e instanceof Error ? e.message : 'Unknown error' };
	}
}

export async function runPlaygroundVlmJudgeApi(
	result: TaskResult,
	config: LLMConfig
): Promise<StoredVLMEvaluation> {
	const mi = result.model_info;
	const bc = result.benchmark_config;
	const ds = result.dataset_id;
	if (!mi || !bc || !ds) {
		throw new Error('Missing model or benchmark data for VLM judge');
	}
	const response = await fetch(`${API_BASE}/benchmark/playground/vlm-judge`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			dataset_id: ds,
			chart_id: result.chart_id,
			task_id: result.task_id,
			model_info: mi,
			benchmark_config: bc,
			vlm_config: config,
			task_type: result.task_type,
			prompt: result.prompt,
			model_output: result.model_output,
			expected_answers: result.expected_answers ?? null,
			expected_annotations: result.expected_annotations ?? null,
			annotation_rasters: result.annotation_rasters ?? null
		})
	});
	if (!response.ok) {
		const err = await response.json().catch(() => ({ detail: 'VLM judge failed' }));
		throw new Error(typeof err.detail === 'string' ? err.detail : 'VLM judge failed');
	}
	return (await response.json()) as StoredVLMEvaluation;
}

// Cost Estimation
export interface CostEstimate {
	total_charts: number;
	total_tasks: number;
	tasks_with_raster_input: number;
	tasks_with_raster_output: number;
	estimated_prompt_tokens: number;
	estimated_completion_tokens: number;
	raster_output_size_counts: Record<string, number>;
	task_type_counts: Record<string, number>;
	input_type_counts: Record<string, number>;
}

export async function estimateBenchmarkCost(
	llmConfigs: LLMConfig[],
	datasetIds: string[],
	taskIdsByDataset?: Record<string, [string, string][]>,
	inputTypes: string[] = ['vegalite'],
	outputType: string = 'd3',
	promptLevel: string = 'Execution',
	chartDescriptionLevels: string[] = []
): Promise<CostEstimate[] | null> {
	if (datasetIds.length === 0 || llmConfigs.length === 0) return null;

	try {
		const response = await fetch(`${API_BASE}/benchmark/estimate-cost`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				dataset_ids: datasetIds,
				llm_configs: llmConfigs,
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

		const data = await response.json();
		return (data.estimates ?? []) as CostEstimate[];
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
	missing_reasons: string[];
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

export interface RunTaskSelection {
	run_id: string;
	dataset_ids: string[];
	tasks: { dataset_id: string; chart_id: string; task_id: string }[];
}

/** Full planned task list of a (running or finished) run, not just the tasks completed so far. */
export async function loadRunTaskSelection(runId: string): Promise<RunTaskSelection | null> {
	try {
		const response = await fetch(
			`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}/task-selection`
		);
		if (!response.ok) return null;
		return (await response.json()) as RunTaskSelection;
	} catch {
		return null;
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
	batchModelInfo: Record<string, unknown> | null;
	batchBenchmarkConfig: Record<string, unknown> | null;
}>({
	status: 'idle',
	progress: 0,
	currentTask: null,
	error: null,
	lastConfig: null,
	batchModelInfo: null,
	batchBenchmarkConfig: null
});

export const vlmJudgeSelectionsState = $state<Record<string, string>>({});

export const vlmJudgeTaskRunningState = $state<Record<string, boolean>>({});

export const globalVlmJudgeState = $state<{ model: string | null }>({ model: null });

export function setGlobalVlmJudgeModel(modelName: string | null) {
	globalVlmJudgeState.model = modelName;
	for (const key of Object.keys(vlmJudgeSelectionsState)) {
		delete vlmJudgeSelectionsState[key];
	}
	for (const mr of benchmarkState.modelRuns) recomputeModelRunSummary(mr);
}

export function getSelectedVlmEval(result: TaskResult): StoredVLMEvaluation | undefined {
	const evals = result.vlm_evaluations;
	if (!evals?.length) return undefined;
	const key = benchmarkTaskRowUiKey(
		result.model_info,
		result.benchmark_config,
		result.chart_id,
		result.task_id
	);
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

export function setVlmJudgeSelection(
	modelInfo: Record<string, unknown>,
	benchmarkConfig: Record<string, unknown>,
	chartId: string,
	taskId: string,
	modelName: string
) {
	vlmJudgeSelectionsState[benchmarkTaskRowUiKey(modelInfo, benchmarkConfig, chartId, taskId)] =
		modelName;
	for (const mr of benchmarkState.modelRuns) recomputeModelRunSummary(mr);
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
	vlmJudgeState.batchModelInfo = modelInfo;
	vlmJudgeState.batchBenchmarkConfig = benchmarkConfig;

	try {
		const response = await fetch(`${API_BASE}/benchmark/vlm-judge/batch`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				model_info: modelInfo,
				benchmark_config: benchmarkConfig,
				vlm_config: config,
				tasks
			})
		});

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
	} finally {
		vlmJudgeState.batchModelInfo = null;
		vlmJudgeState.batchBenchmarkConfig = null;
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
			const batchMi = vlmJudgeState.batchModelInfo;
			const batchBc = vlmJudgeState.batchBenchmarkConfig;

			if (result && config && !reused && batchMi && batchBc) {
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
				updateModelRunResult(
					'',
					chartId,
					taskId,
					(r) => ({ ...r, vlm_evaluations: withVlmEvaluation(r.vlm_evaluations, vlmEval) }),
					{ modelInfo: batchMi, benchmarkConfig: batchBc }
				);
			}

			if (config && batchMi && batchBc) {
				vlmJudgeSelectionsState[benchmarkTaskRowUiKey(batchMi, batchBc, chartId, taskId)] =
					config.model_name;
			}
			break;
		}
		case 'complete':
			vlmJudgeState.status = 'complete';
			vlmJudgeState.progress = 1;
			vlmJudgeState.batchModelInfo = null;
			vlmJudgeState.batchBenchmarkConfig = null;
			for (const mr of benchmarkState.modelRuns) recomputeModelRunSummary(mr);
			break;
		case 'error':
			vlmJudgeState.status = 'error';
			vlmJudgeState.error = data.message as string;
			vlmJudgeState.batchModelInfo = null;
			vlmJudgeState.batchBenchmarkConfig = null;
			break;
	}
}

export async function runVlmJudgeApi(
	datasetId: string,
	chartId: string,
	taskId: string,
	modelInfo: Record<string, unknown>,
	benchmarkConfig: Record<string, unknown>,
	config: LLMConfig
): Promise<StoredVLMEvaluation> {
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
	return (await response.json()) as StoredVLMEvaluation;
}

export async function runVlmJudgeForTask(
	runId: string,
	datasetId: string,
	chartId: string,
	taskId: string,
	modelInfo: Record<string, unknown>,
	benchmarkConfig: Record<string, unknown>,
	config: LLMConfig
): Promise<StoredVLMEvaluation | null> {
	const key = benchmarkTaskRowUiKey(modelInfo, benchmarkConfig, chartId, taskId);
	vlmJudgeTaskRunningState[key] = true;
	try {
		const vlmEval = await runVlmJudgeApi(
			datasetId,
			chartId,
			taskId,
			modelInfo,
			benchmarkConfig,
			config
		);

		updateModelRunResult(
			runId,
			chartId,
			taskId,
			(r) => ({
				...r,
				vlm_evaluations: withVlmEvaluation(r.vlm_evaluations, vlmEval)
			}),
			{ modelInfo, benchmarkConfig }
		);
		vlmJudgeSelectionsState[key] = vlmEval.judge_model.model_name;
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
	vlmJudgeState.batchModelInfo = null;
	vlmJudgeState.batchBenchmarkConfig = null;
	globalVlmJudgeState.model = null;
	for (const key of Object.keys(vlmJudgeSelectionsState)) {
		delete vlmJudgeSelectionsState[key];
	}
}

// =========================================================================
// Analysis
// =========================================================================

export interface AnalysisResult {
	/** Unique per task-file entry; config keys can repeat when a task file holds duplicate entries. */
	result_id: string;
	model_name: string;
	model_type: string;
	model_info: Record<string, unknown>;
	benchmark_config: Record<string, unknown>;
	/** Present when the row was produced as part of a tracked benchmark run */
	run_id?: string | null;
	dataset_id: string;
	chart_id: string;
	task_id: string;
	task_type: string;
	inputs_used: string[];
	output_type: string;
	output_render_error?: string | null;
	input_render_errors?: Record<string, string>;
	prompt_level: string | null;
	chart_description_levels: string[] | null;
	effective_rubric_scores: Record<string, number>;
	score_source: 'manual' | 'automatic' | 'vlm_judge' | 'none';
	evaluation: Record<string, unknown>;
	manual_evaluations: Record<
		string,
		{
			manual_evaluation_results?: {
				responses: ManualEvaluationResponse[];
				submitted_at?: string;
				evaluator_id?: string;
				notes?: string;
			};
			[key: string]: unknown;
		}
	>;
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

export function normalizeVlmScores(
	result: TaskResult,
	vlmEval: StoredVLMEvaluation
): Record<string, number> {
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

function recomputeModelRunSummary(modelRun: ModelRunState) {
	if (!modelRun.results.length) return;

	const rubricSums: Record<string, number> = {};
	const rubricCounts: Record<string, number> = {};
	let tasksPendingManual = 0;
	const vlmOverride = !!globalVlmJudgeState.model;

	for (const result of modelRun.results) {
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
			const missingScores = !scores || Object.keys(scores).length === 0;
			// Batch API rows can mark vlm_judge while effective_rubric_scores is empty; still fold in VLM.
			if (missingScores && (scoreSource === 'none' || scoreSource === 'vlm_judge')) {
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

	const total = modelRun.results.length;
	const completed = modelRun.results.filter((r) => r.status === 'completed').length;
	const errors = modelRun.results.filter((r) => r.status === 'error').length;
	const qaTasks = modelRun.results.filter((r) => r.task_type === 'qa').length;
	const annotationTasks = modelRun.results.filter((r) => r.task_type === 'annotation').length;

	modelRun.summary = {
		total_tasks: total,
		completed,
		errors,
		qa_tasks: qaTasks,
		annotation_tasks: annotationTasks,
		rubric_averages: rubricAverages,
		rubric_counts: rubricCounts,
		tasks_pending_manual: tasksPendingManual
	};
}
