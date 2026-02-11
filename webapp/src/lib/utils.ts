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

export function getDifficultyColor(difficulty: string): string {
	switch (difficulty) {
		case 'easy':
			return 'var(--color-aurora-green)';
		case 'medium':
			return 'var(--color-aurora-amber)';
		case 'hard':
			return 'var(--color-aurora-pink)';
		default:
			return 'var(--color-aurora-cyan)';
	}
}

