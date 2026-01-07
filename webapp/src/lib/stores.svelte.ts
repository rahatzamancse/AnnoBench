import { API_BASE } from './utils';

// Types
export interface ChartInfo {
	chart_id: string;
	chart_type: string;
	description: string;
	chart_dir: string;
	available_formats: string[];
	metadata: Record<string, unknown>;
}

export interface TaskInfo {
	task_id: string;
	task_type: string;
	difficulty: string;
	description: string;
	prompt: string;
	evaluation_method: string;
	points: number;
	output_format?: string;
	expected_annotations?: {
		types: string[];
		[key: string]: unknown;
	};
	expected_answers?: string[];
}

export interface LLMConfig {
	provider: 'openai' | 'ollama';
	model_name: string;
	api_key?: string;
	base_url?: string;
	supports_vision: boolean;
	temperature: number;
	max_tokens: number;
	timeout: number;
}

export interface ProcessingStep {
	name: string;
	description: string;
	status: 'success' | 'warning' | 'error';
	data: Record<string, unknown>;
	images: Record<string, string>; // Base64 encoded images
	duration_ms?: number;
}

export interface TaskResult {
	chart_id: string;
	task_id: string;
	task_type: string;
	prompt: string;
	model_output: string;
	evaluation: Record<string, unknown>;
	inputs_used: string[];
	status: 'pending' | 'running' | 'completed' | 'error';
	error?: string;
	processing_steps?: ProcessingStep[];
	duration_seconds?: number;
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
}

// Full benchmark run data
export interface BenchmarkRun {
	run_id: string;
	timestamp: string;
	duration_seconds: number;
	model_info: Record<string, unknown>;
	benchmark_config: Record<string, unknown>;
	charts_selected: string[];
	tasks_selected: string[] | null;
	summary: BenchmarkSummary;
	results: TaskResult[];
}

// Global state using Svelte 5 runes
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
	runId: string | null;
	timestamp: string | null;
	durationSeconds: number | null;
}>({
	status: 'idle',
	progress: 0,
	currentTask: null,
	results: [],
	summary: null,
	error: null,
	modelInfo: null,
	runId: null,
	timestamp: null,
	durationSeconds: null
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
	model_name: 'gpt-4o',
	api_key: '',
	base_url: '',
	supports_vision: true,
	temperature: 0.1,
	max_tokens: 2048,
	timeout: 600
});

// Actions
export async function loadCharts() {
	chartsState.loading = true;
	chartsState.error = null;

	try {
		const response = await fetch(`${API_BASE}/charts`);
		if (!response.ok) throw new Error('Failed to load charts');
		chartsState.charts = await response.json();
	} catch (e) {
		chartsState.error = e instanceof Error ? e.message : 'Unknown error';
	} finally {
		chartsState.loading = false;
	}
}

export async function loadTasksForCharts(chartIds: string[]) {
	chartsState.tasksLoading = true;

	try {
		const results = await Promise.all(
			chartIds.map(async (chartId) => {
				if (chartsState.tasksByChart[chartId]) {
					return { chartId, tasks: chartsState.tasksByChart[chartId] };
				}
				const response = await fetch(`${API_BASE}/charts/${chartId}/tasks`);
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

export async function runBenchmark(chartIds?: string[], taskIds?: string[], inputTypes: string[] = ['vegalite']) {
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
		const response = await fetch(`${API_BASE}/benchmark/run`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				llm_config: llmConfigState,
				chart_ids: chartIds,
				task_ids: taskIds,
				input_types: inputTypes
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
						handleBenchmarkEvent(data);
					} catch {
						// Ignore parse errors
					}
				} else if (line.startsWith('event: ')) {
					// Event type is in separate line
				}
			}
		}
	} catch (e) {
		benchmarkState.status = 'error';
		benchmarkState.error = e instanceof Error ? e.message : 'Unknown error';
	}
}

function handleBenchmarkEvent(data: Record<string, unknown>) {
	const status = data.status as string;

	switch (status) {
		case 'initializing':
			benchmarkState.status = 'initializing';
			break;
		case 'ready':
			benchmarkState.modelInfo = data.model_info as Record<string, unknown>;
			break;
		case 'discovered':
			benchmarkState.status = 'running';
			break;
		case 'running':
			benchmarkState.currentTask = {
				chart_id: data.chart_id as string,
				task_id: data.task_id as string
			};
			benchmarkState.progress = (data.progress as number) || 0;
			break;
		case 'completed':
			if (data.result) {
				benchmarkState.results = [...benchmarkState.results, data.result as TaskResult];
			}
			benchmarkState.progress = (data.progress as number) || 0;
			break;
		case 'error':
			if (data.chart_id) {
				// Task error
				benchmarkState.results = [
					...benchmarkState.results,
					{
						chart_id: data.chart_id as string,
						task_id: data.task_id as string,
						task_type: 'unknown',
						prompt: '',
						model_output: '',
						evaluation: {},
						inputs_used: [],
						status: 'error',
						error: data.error as string
					}
				];
			} else {
				// Global error
				benchmarkState.status = 'error';
				benchmarkState.error = data.message as string;
			}
			break;
		case 'complete':
			benchmarkState.status = 'complete';
			benchmarkState.summary = data.summary as BenchmarkSummary;
			benchmarkState.runId = data.run_id as string;
			benchmarkState.durationSeconds = data.duration_seconds as number;
			benchmarkState.progress = 1;
			// Refresh runs list
			loadRunsList();
			break;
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
	benchmarkState.runId = null;
	benchmarkState.timestamp = null;
	benchmarkState.durationSeconds = null;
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
		
		// Update benchmark state with loaded run
		benchmarkState.status = 'complete';
		benchmarkState.results = data.results;
		benchmarkState.summary = data.summary;
		benchmarkState.modelInfo = data.model_info;
		benchmarkState.runId = data.run_id;
		benchmarkState.timestamp = data.timestamp;
		benchmarkState.durationSeconds = data.duration_seconds;
		benchmarkState.progress = 1;
		benchmarkState.error = null;
		
		return data;
	} catch (e) {
		console.error('Failed to load run:', e);
		throw e;
	}
}

export async function deleteRun(runId: string) {
	try {
		const response = await fetch(`${API_BASE}/benchmark/runs/${encodeURIComponent(runId)}`, {
			method: 'DELETE'
		});
		if (!response.ok) throw new Error(`Failed to delete run: ${runId}`);
		
		// Refresh runs list
		await loadRunsList();
		
		// Clear current results if we deleted the loaded run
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
			benchmarkState.results = data.results || [];
			benchmarkState.summary = data.summary;
			benchmarkState.modelInfo = data.model_info;
			benchmarkState.runId = data.run_id;
			benchmarkState.timestamp = data.timestamp;
			benchmarkState.durationSeconds = data.duration_seconds;
			benchmarkState.status = 'complete';
			benchmarkState.progress = 1;
			return data;
		}
		
		return null;
	} catch (e) {
		console.error('Failed to load latest run:', e);
		return null;
	}
}
