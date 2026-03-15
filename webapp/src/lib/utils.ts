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

/** Tag is either a single word or "prefix-name". At most one tag per prefix per task. */
export function getTagGroup(tag: string): string {
	const i = tag.indexOf('-');
	return i > 0 ? tag.slice(0, i) : 'other';
}

/** Display label: for "prefix-name" returns "name", else the tag as-is. */
export function getTagLabel(tag: string): string {
	const i = tag.indexOf('-');
	return i > 0 ? tag.slice(i + 1) : tag;
}

/** Qualitative color palette for tag distributions (distinct, categorical). */
const TAG_COLOR_PALETTE = [
	'#4e79a7', // blue
	'#f28e2b', // orange
	'#e15759', // red
	'#76b7b2', // teal
	'#59a14f', // green
	'#edc948', // yellow
	'#b07aa1', // purple
	'#ff9da7', // pink
	'#9c755f', // brown
	'#bab0ac', // gray
	'#79706e', // dark gray
	'#d4a574', // tan
];

/** Deterministic color from tag string using the shared qualitative palette. */
export function getTagColor(tag: string): string {
	let h = 0;
	for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
	return TAG_COLOR_PALETTE[Math.abs(h) % TAG_COLOR_PALETTE.length];
}

export type TagGroupEntry = { group: string; groupLabel: string; tags: string[] };

/** Group tags by prefix. Single-word tags go under "other". Sorted by group then tag. */
export function groupTagsByPrefix(tags: string[]): TagGroupEntry[] {
	const byGroup = new Map<string, string[]>();
	for (const tag of tags) {
		const g = getTagGroup(tag);
		if (!byGroup.has(g)) byGroup.set(g, []);
		byGroup.get(g)!.push(tag);
	}
	const order = [...byGroup.keys()].sort((a, b) => (a === 'other' ? 1 : b === 'other' ? -1 : a.localeCompare(b)));
	return order.map((group) => ({
		group,
		groupLabel: group === 'other' ? 'Other' : group.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
		tags: (byGroup.get(group) ?? []).sort()
	}));
}

/** Alias for grouping a list of tags for display (e.g. on a task card). */
export function groupTags(tags: string[]): TagGroupEntry[] {
	return groupTagsByPrefix(tags ?? []);
}

export type TagDistributionSingle = { tag: string; count: number };
export type TagDistributionPrefixGroup = { prefix: string; groupLabel: string; entries: TagDistributionSingle[] };

/**
 * Split tag_counts into: (1) single-word tags (no "-") for one bar per tag; (2) prefix groups for one stacked bar per group.
 * Denominator for all bars is totalTasks.
 */
export function getTagDistributionGroups(
	tagCounts: Record<string, number>,
	totalTasks: number
): { singleWord: TagDistributionSingle[]; prefixGroups: TagDistributionPrefixGroup[] } {
	const singleWord: TagDistributionSingle[] = [];
	const byPrefix = new Map<string, TagDistributionSingle[]>();
	for (const [tag, count] of Object.entries(tagCounts)) {
		const i = tag.indexOf('-');
		if (i <= 0) {
			singleWord.push({ tag, count });
		} else {
			const prefix = tag.slice(0, i);
			if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
			byPrefix.get(prefix)!.push({ tag, count });
		}
	}
	singleWord.sort((a, b) => b.count - a.count);
	const prefixGroups: TagDistributionPrefixGroup[] = [...byPrefix.keys()]
		.sort()
		.map((prefix) => ({
			prefix,
			groupLabel: prefix.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
			entries: (byPrefix.get(prefix) ?? []).sort((a, b) => b.count - a.count)
		}));
	return { singleWord, prefixGroups };
}

