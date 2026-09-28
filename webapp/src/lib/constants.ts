export type DimensionKey =
	'input_types' | 'output_type' | 'input_output' | 'prompt_level' | 'description_level';

/** "none" → 0, "level N" → N; unknown labels sort last. */
export function compareChartDescriptionLevelKey(a: string, b: string): number {
	const rank = (s: string): number => {
		const t = s.trim().toLowerCase();
		if (t === 'none') return 0;
		const m = /^level\s+(\d+)$/.exec(t);
		if (m) return parseInt(m[1]!, 10);
		return Number.MAX_SAFE_INTEGER;
	};
	const ra = rank(a);
	const rb = rank(b);
	if (ra !== rb) return ra - rb;
	return a.localeCompare(b);
}

export const DIMENSION_LABELS: Record<DimensionKey, string> = {
	input_types: 'Input Types',
	output_type: 'Output Type',
	input_output: 'Input Types + Output Type',
	prompt_level: 'Prompt Level',
	description_level: 'Chart Description Level'
};
