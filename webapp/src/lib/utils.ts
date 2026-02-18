import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { browser } from '$app/environment';

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

// Lazy-loaded BiggerPicture instance (client-side only)
let bpInstance: unknown = null;
let bpLoading: Promise<unknown> | null = null;

async function getBiggerPicture() {
	if (!browser) return null;
	
	// Return existing instance
	if (bpInstance) {
		return bpInstance as { open: (options: unknown) => void };
	}
	
	// Wait for in-progress loading (prevents race condition)
	if (bpLoading) {
		await bpLoading;
		return bpInstance as { open: (options: unknown) => void } | null;
	}
	
	// Start loading - use vanilla JS version for Svelte 5 compatibility
	bpLoading = (async () => {
		const [module] = await Promise.all([
			import('bigger-picture'),
			// @ts-expect-error - CSS module has no types
			import('bigger-picture/css')
		]);
		
		const BiggerPicture = module.default;
		bpInstance = BiggerPicture({
			target: document.body
		});
	})();
	
	await bpLoading;
	return bpInstance as { open: (options: unknown) => void } | null;
}

/**
 * Svelte action to make an image clickable and open in a fullscreen lightbox
 * Usage: <img src="..." use:lightbox />
 * Or with alt text: <img src="..." alt="Description" use:lightbox />
 */
export function lightbox(node: HTMLImageElement) {
	async function handleClick() {
		const bp = await getBiggerPicture();
		if (!bp) return;

		bp.open({
			items: [
				{
					img: node.src,
					thumb: node.src,
					alt: node.alt || '',
					element: node
				}
			],
			maxZoom: 1
		});
	}

	node.style.cursor = 'zoom-in';
	node.addEventListener('click', handleClick);

	return {
		destroy() {
			node.removeEventListener('click', handleClick);
		}
	};
}

// In development, connect directly to backend; in production, use nginx proxy
export const API_BASE = import.meta.env.DEV ? 'http://localhost:8000' : '/api';

/**
 * Build the API base URL for a dataset's charts/tasks endpoints.
 * Returns e.g. "http://localhost:8000/datasets/my-dataset"
 */
export function datasetApiBase(datasetId: string): string {
	return `${API_BASE}/datasets/${encodeURIComponent(datasetId)}`;
}

export async function fetchApi<T>(endpoint: string, options?: RequestInit): Promise<T> {
	const response = await fetch(`${API_BASE}${endpoint}`, {
		...options,
		headers: {
			'Content-Type': 'application/json',
			...options?.headers
		}
	});

	if (!response.ok) {
		throw new Error(`API Error: ${response.status} ${response.statusText}`);
	}

	return response.json();
}

export function formatScore(score: number, maxScore: number): string {
	const percentage = (score / maxScore) * 100;
	return `${score.toFixed(1)}/${maxScore} (${percentage.toFixed(1)}%)`;
}

export function getTaskTypeColor(taskType: string): string {
	switch (taskType) {
		case 'annotation':
			return 'var(--color-aurora-purple)';
		case 'qa':
		default:
			return 'var(--color-aurora-cyan)';
	}
}

/**
 * Natural sort comparator — sorts strings with embedded numbers in human order.
 * e.g. "chart-2" < "chart-10" instead of lexicographic "chart-10" < "chart-2".
 */
export function naturalCompare(a: string, b: string): number {
	return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

export type TagCategory = 'difficulty' | 'annotation-type' | 'data-source' | 'ensemble';

const ANNOTATION_TYPE_TAGS = new Set(['enclosure', 'connector', 'text', 'glyph', 'highlight', 'indicator', 'geometric']);

export function getTagCategory(tag: string): TagCategory {
	if (tag === 'easy' || tag === 'medium' || tag === 'hard') return 'difficulty';
	if (ANNOTATION_TYPE_TAGS.has(tag)) return 'annotation-type';
	if (tag === 'internal-annotation' || tag === 'external-annotation') return 'data-source';
	return 'ensemble';
}

export function getTagColor(tag: string): string {
	switch (tag) {
		case 'easy':
			return 'var(--color-aurora-green)';
		case 'medium':
			return 'var(--color-aurora-amber)';
		case 'hard':
			return 'var(--color-aurora-pink)';
		case 'enclosure':
			return '#818cf8';
		case 'connector':
			return '#a78bfa';
		case 'text':
			return '#22d3ee';
		case 'glyph':
			return '#fbbf24';
		case 'highlight':
			return '#f472b6';
		case 'indicator':
			return '#2dd4bf';
		case 'geometric':
			return '#fb923c';
		case 'internal-annotation':
			return '#4ade80';
		case 'external-annotation':
			return '#f87171';
		default:
			if (tag.endsWith('-ensemble')) return '#c4b5fd';
			return 'var(--color-aurora-cyan)';
	}
}

export function getTagLabel(tag: string): string {
	switch (tag) {
		case 'internal-annotation':
			return 'internal';
		case 'external-annotation':
			return 'external';
		default:
			return tag;
	}
}

export function getCategoryLabel(cat: TagCategory): string {
	switch (cat) {
		case 'difficulty':
			return 'Difficulty';
		case 'annotation-type':
			return 'Annotation Type';
		case 'data-source':
			return 'Data Source';
		case 'ensemble':
			return 'Ensemble';
	}
}

export const FILTERABLE_TAGS: { category: TagCategory; tags: string[] }[] = [
	{ category: 'difficulty', tags: ['easy', 'medium', 'hard'] },
	{ category: 'annotation-type', tags: ['enclosure', 'connector', 'text', 'highlight', 'indicator', 'glyph', 'geometric'] },
	{ category: 'data-source', tags: ['internal-annotation', 'external-annotation'] }
];

/**
 * Group an array of tags by category, in display order:
 * difficulty -> annotation types -> data source -> ensemble
 */
export function groupTags(tags: string[]): { category: TagCategory; tags: string[] }[] {
	const groups: Record<TagCategory, string[]> = {
		'difficulty': [],
		'annotation-type': [],
		'data-source': [],
		'ensemble': []
	};
	for (const tag of tags) {
		groups[getTagCategory(tag)].push(tag);
	}
	const order: TagCategory[] = ['difficulty', 'annotation-type', 'data-source', 'ensemble'];
	return order.filter((cat) => groups[cat].length > 0).map((cat) => ({ category: cat, tags: groups[cat] }));
}

