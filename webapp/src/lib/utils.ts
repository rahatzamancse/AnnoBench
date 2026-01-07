import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

export const API_BASE = 'http://localhost:8000';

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

