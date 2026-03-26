const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

function sanitizeFilename(base: string): string {
	const s = base.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
	return s || 'chart';
}

/**
 * Clone the live chart SVG, normalize namespaces, and trigger a file download.
 */
export function downloadChartSvg(svgEl: SVGElement, filename: string): void {
	const clone = svgEl.cloneNode(true) as SVGElement;
	clone.setAttribute('xmlns', SVG_NS);
	clone.setAttribute('xmlns:xlink', XLINK_NS);
	clone.style.opacity = '1';

	const xml = new XMLSerializer().serializeToString(clone);
	const out = `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`;
	const blob = new Blob([out], { type: 'image/svg+xml;charset=utf-8' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	const name = sanitizeFilename(filename);
	a.download = name.endsWith('.svg') ? name : `${name}.svg`;
	a.rel = 'noopener';
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
}
