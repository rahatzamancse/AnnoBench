<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { EditorView, lineNumbers, keymap } from '@codemirror/view';
	import { EditorState } from '@codemirror/state';
	import type { Extension } from '@codemirror/state';
	import { javascript } from '@codemirror/lang-javascript';
	import { json } from '@codemirror/lang-json';
	import { xml } from '@codemirror/lang-xml';
	import { StreamLanguage } from '@codemirror/language';
	import { r } from '@codemirror/legacy-modes/mode/r';
	import { oneDark } from '@codemirror/theme-one-dark';
	import { foldGutter, foldKeymap, bracketMatching, indentOnInput } from '@codemirror/language';
	import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
	import { Copy, Check, WrapText, AlignLeft } from 'lucide-svelte';

	interface Props {
		content: string;
		language: 'javascript' | 'json' | 'r' | 'xml' | 'text';
		class?: string;
	}

	let { content, language, class: className = '' }: Props = $props();

	let editorContainer: HTMLDivElement;
	let editorView: EditorView | null = null;
	let isFormatted = $state(false);
	let copied = $state(false);

	const formattedContent = $derived(formatCode(content, language));
	const displayContent = $derived(isFormatted ? formattedContent : content);

	function formatCode(code: string, lang: string): string {
		if (lang === 'json') {
			try {
				return JSON.stringify(JSON.parse(code), null, 2);
			} catch {
				return code;
			}
		}
		if (lang === 'xml') {
			// XML/SVG formatting
			try {
				let formatted = '';
				let indent = 0;
				const lines = code
					.replace(/>\s*</g, '>\n<')
					.replace(/(<[^/][^>]*[^/]>)(?=\S)/g, '$1\n')
					.split('\n');
				
				for (const line of lines) {
					const trimmed = line.trim();
					if (!trimmed) continue;
					
					// Decrease indent for closing tags
					if (trimmed.startsWith('</')) {
						indent = Math.max(0, indent - 1);
					}
					
					formatted += '  '.repeat(indent) + trimmed + '\n';
					
					// Increase indent for opening tags (not self-closing)
					if (trimmed.startsWith('<') && !trimmed.startsWith('</') && !trimmed.startsWith('<?') && !trimmed.startsWith('<!') && !trimmed.endsWith('/>')) {
						indent++;
					}
				}
				return formatted.trim();
			} catch {
				return code;
			}
		}
		if (lang === 'javascript') {
			// Basic JS formatting - add newlines after braces and semicolons
			return code
				.replace(/;(?!\n)/g, ';\n')
				.replace(/\{(?!\n)/g, '{\n')
				.replace(/\}(?!\n)/g, '}\n')
				.replace(/\n\s*\n/g, '\n');
		}
		return code;
	}

	function getLanguageExtension(lang: string): Extension {
		switch (lang) {
			case 'javascript':
				return javascript();
			case 'json':
				return json();
			case 'xml':
				return xml();
			case 'r':
				return StreamLanguage.define(r);
			default:
				return [];
		}
	}

	function createEditor(container: HTMLDivElement, code: string, lang: string) {
		const langExt = getLanguageExtension(lang);
		
		// Build extensions array - order matters!
		const extensions: Extension[] = [
			// Basic editor features
			lineNumbers(),
			history(),
			bracketMatching(),
			indentOnInput(),
			
			// Code folding
			foldGutter({
				openText: '▼',
				closedText: '▶'
			}),
			
			// Keybindings
			keymap.of([
				...defaultKeymap,
				...historyKeymap,
				...foldKeymap
			]),
			
			// Language support - must come before theme for proper highlighting
			langExt,
			
			// Theme (includes syntax highlighting)
			oneDark,
			
			// Read-only mode
			EditorState.readOnly.of(true),
			EditorView.editable.of(false),
			
			// Line wrapping - prevent long lines from stretching the page
			EditorView.lineWrapping,
			
			// Custom theme overrides (applied last)
			EditorView.theme({
				'&': {
					height: '100%',
					maxHeight: '500px',
					fontSize: '13px'
				},
				'.cm-scroller': {
					overflow: 'auto',
					fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace'
				},
				'.cm-gutters': {
					backgroundColor: 'rgba(255, 255, 255, 0.03)',
					borderRight: '1px solid rgba(255, 255, 255, 0.1)'
				},
				'.cm-lineNumbers .cm-gutterElement': {
					color: 'rgba(255, 255, 255, 0.3)',
					paddingLeft: '12px',
					paddingRight: '12px'
				},
				'.cm-foldGutter .cm-gutterElement': {
					color: 'rgba(255, 255, 255, 0.4)',
					cursor: 'pointer',
					paddingLeft: '4px',
					paddingRight: '4px'
				},
				'.cm-foldGutter .cm-gutterElement:hover': {
					color: 'rgba(255, 255, 255, 0.8)'
				},
				'.cm-content': {
					padding: '12px 0'
				},
				'.cm-line': {
					padding: '0 12px'
				}
			})
		];

		return new EditorView({
			state: EditorState.create({
				doc: code,
				extensions
			}),
			parent: container
		});
	}

	async function copyToClipboard() {
		await navigator.clipboard.writeText(displayContent);
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}

	function toggleFormat() {
		isFormatted = !isFormatted;
	}

	onMount(() => {
		if (editorContainer) {
			editorView = createEditor(editorContainer, displayContent, language);
		}
	});

	onDestroy(() => {
		editorView?.destroy();
	});

	// Handle format toggle - update editor content when isFormatted changes
	$effect(() => {
		const newContent = displayContent;
		if (editorView && editorContainer) {
			// Recreate the editor with new content
			editorView.destroy();
			editorView = createEditor(editorContainer, newContent, language);
		}
	});
</script>

<div class="code-viewer relative rounded-lg overflow-hidden bg-[var(--bg-elevated)] {className}">
	<!-- Toolbar -->
	<div class="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-strong)] bg-[var(--bg-input)]">
		<div class="flex items-center gap-2">
			<span class="text-xs font-medium text-white/50 uppercase tracking-wider">
				{language}
			</span>
		</div>
		<div class="flex items-center gap-1">
			<!-- Format Toggle -->
			<button
				onclick={toggleFormat}
				class="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors
					{isFormatted 
						? 'bg-[var(--color-aurora-cyan)]/20 text-[var(--color-aurora-cyan)]' 
						: 'bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}"
				title={isFormatted ? 'Show Original' : 'Format Code'}
			>
				{#if isFormatted}
					<AlignLeft class="h-3.5 w-3.5" />
					<span>Original</span>
				{:else}
					<WrapText class="h-3.5 w-3.5" />
					<span>Format</span>
				{/if}
			</button>

			<!-- Copy Button -->
			<button
				onclick={copyToClipboard}
				class="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors bg-[var(--bg-input)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
				title="Copy to Clipboard"
			>
				{#if copied}
					<Check class="h-3.5 w-3.5 text-green-400" />
					<span class="text-green-400">Copied!</span>
				{:else}
					<Copy class="h-3.5 w-3.5" />
					<span>Copy</span>
				{/if}
			</button>
		</div>
	</div>

	<!-- Editor Container -->
	<div bind:this={editorContainer} class="editor-container"></div>
</div>

<style>
	.editor-container {
		max-height: 500px;
		overflow: auto;
	}

	.editor-container :global(.cm-editor) {
		height: 100%;
	}

	.editor-container :global(.cm-focused) {
		outline: none;
	}
</style>
