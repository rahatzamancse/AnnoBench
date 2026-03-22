export type DimensionKey = 'input_types' | 'output_type' | 'input_output' | 'prompt_level' | 'description_level';

export const DIMENSION_LABELS: Record<DimensionKey, string> = {
	input_types: 'Input Types',
	output_type: 'Output Type',
	input_output: 'Input Types + Output Type',
	prompt_level: 'Prompt Level',
	description_level: 'Chart Description Level'
};
