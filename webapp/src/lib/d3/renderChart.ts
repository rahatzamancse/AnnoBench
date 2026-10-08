import * as d3 from 'd3';
import type {
	BoxplotChartSpec,
	ChartSpec,
	ChartTheme,
	EmptyChartSpec,
	GroupedBarChartSpec,
	HeatmapChartSpec,
	ScatterChartSpec,
	ViolinChartSpec
} from './chartTypes';

const BAR_CAT_GAP = 0.3;
const BAR_GAP_RATIO = 0;
const ANIM_MS = 600;
/** When hovering a series, non-matching marks fade to this opacity. */
const SERIES_DIM_OPACITY = 0.12;

function easeCubicOut(t: number): number {
	return 1 - (1 - t) ** 3;
}

function hideTooltip(el: HTMLDivElement) {
	el.style.opacity = '0';
	el.style.visibility = 'hidden';
	el.innerHTML = '';
}

function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#039;');
}

function formatUsdPer1M(value: number): string {
	if (value === 0) return '$0';
	if (value >= 100) return `$${d3.format(',.0f')(value)}`;
	if (value >= 1) return `$${d3.format(',.2f')(value)}`;
	if (value >= 0.01) return `$${d3.format(',.3f')(value)}`;
	return `$${d3.format(',.4f')(value)}`;
}

function showTooltip(
	el: HTMLDivElement,
	html: string,
	pageClientX: number,
	pageClientY: number,
	container: HTMLElement,
	theme: ChartTheme
) {
	const rect = container.getBoundingClientRect();
	el.innerHTML = html;
	el.style.cssText = [
		'position:absolute',
		'pointer-events:none',
		'z-index:20',
		`background:${theme.tooltipBg}`,
		`border:1px solid ${theme.tooltipBorder}`,
		`color:${theme.tooltipText}`,
		'font-size:12px',
		'line-height:1.45',
		'padding:8px 12px',
		'border-radius:6px',
		'max-width:320px',
		'box-shadow:0 4px 12px rgba(0,0,0,0.15)',
		'opacity:1',
		'visibility:visible'
	].join(';');
	const pad = 12;
	let left = pageClientX - rect.left + pad;
	let top = pageClientY - rect.top + pad;
	el.style.left = `${left}px`;
	el.style.top = `${top}px`;
	// keep inside container
	requestAnimationFrame(() => {
		const tw = el.offsetWidth;
		const th = el.offsetHeight;
		if (left + tw > rect.width - 8) left = Math.max(8, rect.width - tw - 8);
		if (top + th > rect.height - 8) top = Math.max(8, rect.height - th - 8);
		el.style.left = `${left}px`;
		el.style.top = `${top}px`;
	});
}

function roundedTopBarPath(x: number, yTop: number, w: number, yBottom: number, r: number): string {
	const h = yBottom - yTop;
	const rr = Math.min(r, w / 2, Math.max(h, 0));
	if (h <= 0 || w <= 0) return '';
	if (rr <= 0.5) {
		return `M${x},${yTop}H${x + w}V${yBottom}H${x}Z`;
	}
	return `M${x},${yTop + rr}Q${x},${yTop} ${x + rr},${yTop}H${x + w - rr}Q${x + w},${yTop} ${x + w},${yTop + rr}V${yBottom}H${x}Z`;
}

function renderEmpty(
	svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
	spec: EmptyChartSpec,
	w: number,
	h: number
) {
	const { message, theme } = spec;
	svg
		.append('text')
		.attr('x', w / 2)
		.attr('y', h / 2)
		.attr('text-anchor', 'middle')
		.attr('dominant-baseline', 'middle')
		.attr('fill', theme.textMuted)
		.attr('font-size', 14)
		.attr('font-weight', '400')
		.text(message);
}

function renderGroupedBar(
	svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
	spec: GroupedBarChartSpec,
	tooltipEl: HTMLDivElement,
	container: HTMLDivElement,
	w: number,
	h: number
) {
	const M = { top: 60, right: 30, bottom: 80, left: 65 };
	const {
		categories,
		series,
		xAxisName,
		yMax,
		yAxisLabel,
		theme,
		rotateX,
		labelRotate,
		tooltipShowN = true
	} = spec;
	const xRot = labelRotate ?? (rotateX ? 30 : 0);
	const innerW = Math.max(0, w - M.left - M.right);
	const innerH = Math.max(0, h - M.top - M.bottom);
	if (innerW < 20 || innerH < 20) return;

	const g = svg.append('g').attr('transform', `translate(${M.left},${M.top})`);

	const x0 = d3
		.scaleBand()
		.domain(categories)
		.range([0, innerW])
		.paddingInner(BAR_GAP_RATIO)
		.paddingOuter(BAR_CAT_GAP / (1 + BAR_CAT_GAP));

	const y = d3.scaleLinear().domain([0, yMax]).nice().range([innerH, 0]);

	const xAxisG = g.append('g').attr('class', 'x-axis').attr('transform', `translate(0,${innerH})`);
	const xa = d3.axisBottom(x0).tickSizeOuter(0);
	xAxisG.call(xa);
	xAxisG.selectAll('path,line').attr('stroke', theme.axisLine);
	xAxisG
		.selectAll('text')
		.attr('fill', theme.textMuted)
		.attr('font-size', 11)
		.each(function () {
			if (xRot) d3.select(this).attr('transform', `rotate(${xRot})`).style('text-anchor', 'start');
		});
	xAxisG
		.append('text')
		.attr('x', innerW / 2)
		.attr('y', xRot ? 52 : 40)
		.attr('fill', theme.textMuted)
		.attr('font-size', 12)
		.attr('text-anchor', 'middle')
		.text(xAxisName);

	const yAxisG = g.append('g').attr('class', 'y-axis');
	const ya = d3.axisLeft(y).tickSize(-innerW).tickSizeOuter(0).ticks(6);
	yAxisG.call(ya);
	yAxisG.select('.domain').remove();
	yAxisG.selectAll('line').attr('stroke', theme.gridLine).attr('stroke-dasharray', '4,4');
	yAxisG.selectAll('path,line').filter('.tick line').attr('stroke', theme.gridLine);
	yAxisG.selectAll('text').attr('fill', theme.textMuted).attr('font-size', 11);
	yAxisG
		.append('text')
		.attr('transform', 'rotate(-90)')
		.attr('x', -innerH / 2)
		.attr('y', -48)
		.attr('fill', theme.textMuted)
		.attr('font-size', 12)
		.attr('text-anchor', 'middle')
		.text(yAxisLabel);

	const nSer = series.length;
	const legend = svg.append('g').attr('transform', `translate(${M.left},8)`);
	let lx = 0;
	for (let si = 0; si < nSer; si++) {
		const s = series[si]!;
		const lg = legend
			.append('g')
			.attr('transform', `translate(${lx},0)`)
			.attr('class', 'gbar-legend-item')
			.attr('data-si', String(si));
		lg.append('rect')
			.attr('width', 14)
			.attr('height', 10)
			.attr('fill', s.color)
			.attr('opacity', 0.85)
			.attr('rx', 2);
		const t = lg
			.append('text')
			.attr('x', 20)
			.attr('y', 9)
			.attr('fill', theme.textSecondary)
			.attr('font-size', 12)
			.text(s.name);
		lx += 20 + (t.node()?.getBBox().width ?? 80) + 16;
	}

	const bandW = x0.bandwidth();
	const usable = bandW * (1 - BAR_CAT_GAP);
	const barW = nSer > 0 ? usable / nSer : 0;

	const cellsLayer = g.append('g').attr('class', 'gbar-cells');
	const hitsLayer = g.append('g').attr('class', 'gbar-hits');

	function applyGroupedBarSeriesFocus(activeSi: number | null) {
		cellsLayer.selectAll('g.gbar-cell').style('opacity', function () {
			const s = +(d3.select(this).attr('data-si') ?? -1);
			if (activeSi === null) return '1';
			return s === activeSi ? '1' : String(SERIES_DIM_OPACITY);
		});
		legend.selectAll('g.gbar-legend-item').style('opacity', function () {
			const s = +(d3.select(this).attr('data-si') ?? -1);
			if (activeSi === null) return '1';
			return s === activeSi ? '1' : String(SERIES_DIM_OPACITY);
		});
	}

	for (let di = 0; di < categories.length; di++) {
		const xBandStart = x0(categories[di]) ?? 0;
		const cx0 = xBandStart + (bandW - usable) / 2;
		for (let si = 0; si < nSer; si++) {
			const s = series[si]!;
			const v = s.values[di] ?? 0;
			const low = s.errorLow[di] ?? v;
			const high = s.errorHigh[di] ?? v;
			const xBar = cx0 + si * barW;
			const wBar = barW;
			const y0p = y(0);
			const y1p = y(v);
			const cx = xBar + wBar / 2;
			const capW = Math.min(wBar * 0.3, 6);
			const ciColor = s.color;
			const hy = y(high);
			const ly = y(low);

			const cell = cellsLayer
				.append('g')
				.attr('class', 'gbar-cell')
				.attr('data-si', String(si))
				.attr('data-di', String(di));
			cell
				.append('path')
				.attr('fill', s.color)
				.attr('opacity', 0.85)
				.attr('d', roundedTopBarPath(xBar, y1p, wBar, y0p, 3));
			const topY = Math.min(y1p, hy);
			const labelY = Math.max(11, topY - 5);
			cell
				.append('text')
				.attr('x', cx)
				.attr('y', labelY)
				.attr('text-anchor', 'middle')
				.attr('dominant-baseline', 'alphabetic')
				.attr('fill', theme.textPrimary)
				.attr('font-size', 10)
				.attr('font-weight', '600')
				.text(v.toFixed(2));
			cell
				.append('line')
				.attr('x1', cx)
				.attr('x2', cx)
				.attr('y1', hy)
				.attr('y2', ly)
				.attr('stroke', ciColor)
				.attr('stroke-width', 1.5)
				.attr('opacity', 0.7);
			cell
				.append('line')
				.attr('x1', cx - capW)
				.attr('x2', cx + capW)
				.attr('y1', hy)
				.attr('y2', hy)
				.attr('stroke', ciColor)
				.attr('stroke-width', 2)
				.attr('opacity', 0.7);
			cell
				.append('line')
				.attr('x1', cx - capW)
				.attr('x2', cx + capW)
				.attr('y1', ly)
				.attr('y2', ly)
				.attr('stroke', ciColor)
				.attr('stroke-width', 2)
				.attr('opacity', 0.7);

			const catLabel = categories[di]!;
			hitsLayer
				.append('rect')
				.attr('x', xBar)
				.attr('y', 0)
				.attr('width', wBar)
				.attr('height', innerH)
				.attr('fill', 'transparent')
				.style('cursor', 'crosshair')
				.on('pointerenter', (evt: PointerEvent) => {
					applyGroupedBarSeriesFocus(si);
					const val = s.values[di] ?? 0;
					const n = s.counts[di] ?? 0;
					const marker = `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:4px;vertical-align:middle;"></span>`;
					const nSuffix = tooltipShowN
						? ` <span style="color:${theme.textMuted}">(n=${n})</span>`
						: '';
					const html = `<strong style="color:${theme.textPrimary}">${catLabel}</strong><br/>${marker}<span style="color:${theme.textSecondary}">${s.name}:</span> <strong style="color:${theme.textPrimary}">${val.toFixed(2)}</strong>${nSuffix}`;
					showTooltip(tooltipEl, html, evt.clientX, evt.clientY, container, theme);
				})
				.on('pointermove', (evt: PointerEvent) => {
					showTooltip(tooltipEl, tooltipEl.innerHTML, evt.clientX, evt.clientY, container, theme);
				})
				.on('pointerleave', () => {
					applyGroupedBarSeriesFocus(null);
					hideTooltip(tooltipEl);
				});
		}
	}
}

function cellProfile(
	spec: ViolinChartSpec,
	xi: number,
	si: number
): ViolinChartSpec['cells'][number] | undefined {
	return spec.cells.find((c) => c.xi === xi && c.si === si);
}

function renderViolin(
	svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
	spec: ViolinChartSpec,
	tooltipEl: HTMLDivElement,
	container: HTMLDivElement,
	w: number,
	h: number
) {
	const M = { top: 60, right: 30, bottom: 80, left: 65 };
	const {
		xCats,
		seriesLabels,
		seriesColors,
		xAxisName,
		yMax,
		yAxisLabel,
		theme,
		rotateX,
		labelRotate
	} = spec;
	const xRot = labelRotate ?? (rotateX ? 30 : 0);
	const innerW = Math.max(0, w - M.left - M.right);
	const innerH = Math.max(0, h - M.top - M.bottom);
	if (innerW < 20 || innerH < 20) return;

	const nSer = seriesLabels.length;
	const g = svg.append('g').attr('transform', `translate(${M.left},${M.top})`);

	const x0 = d3
		.scaleBand()
		.domain(xCats)
		.range([0, innerW])
		.paddingInner(BAR_GAP_RATIO)
		.paddingOuter(BAR_CAT_GAP / (1 + BAR_CAT_GAP));

	const y = d3.scaleLinear().domain([0, yMax]).nice().range([innerH, 0]);

	const xAxisG = g.append('g').attr('transform', `translate(0,${innerH})`);
	xAxisG.call(d3.axisBottom(x0).tickSizeOuter(0));
	xAxisG.selectAll('path,line').attr('stroke', theme.axisLine);
	xAxisG
		.selectAll('text')
		.attr('fill', theme.textMuted)
		.attr('font-size', 11)
		.each(function () {
			if (xRot) d3.select(this).attr('transform', `rotate(${xRot})`).style('text-anchor', 'start');
		});
	xAxisG
		.append('text')
		.attr('x', innerW / 2)
		.attr('y', xRot ? 52 : 40)
		.attr('fill', theme.textMuted)
		.attr('font-size', 12)
		.attr('text-anchor', 'middle')
		.text(xAxisName);

	const yAxisG = g.append('g');
	yAxisG.call(d3.axisLeft(y).tickSize(-innerW).tickSizeOuter(0).ticks(6));
	yAxisG.select('.domain').remove();
	yAxisG.selectAll('line').attr('stroke', theme.gridLine).attr('stroke-dasharray', '4,4');
	yAxisG.selectAll('text').attr('fill', theme.textMuted).attr('font-size', 11);
	yAxisG
		.append('text')
		.attr('transform', 'rotate(-90)')
		.attr('x', -innerH / 2)
		.attr('y', -48)
		.attr('fill', theme.textMuted)
		.attr('font-size', 12)
		.attr('text-anchor', 'middle')
		.text(yAxisLabel);

	const legend = svg.append('g').attr('transform', `translate(${M.left},8)`);
	let lx = 0;
	for (let si = 0; si < nSer; si++) {
		const lg = legend
			.append('g')
			.attr('transform', `translate(${lx},0)`)
			.attr('class', 'vio-legend-item')
			.attr('data-si', String(si));
		lg.append('rect')
			.attr('width', 14)
			.attr('height', 10)
			.attr('fill', seriesColors[si]!)
			.attr('opacity', 0.85)
			.attr('rx', 2);
		const t = lg
			.append('text')
			.attr('x', 20)
			.attr('y', 9)
			.attr('fill', theme.textSecondary)
			.attr('font-size', 12)
			.text(seriesLabels[si]!);
		lx += 20 + (t.node()?.getBBox().width ?? 80) + 16;
	}

	const bandW = x0.bandwidth();
	const usable = bandW * (1 - BAR_CAT_GAP);
	const slotW = nSer > 0 ? usable / nSer : 0;

	const vPlot = g.append('g').attr('class', 'violin-plot');
	const vHits = g.append('g').attr('class', 'violin-hits');

	function applyViolinSeriesFocus(activeSi: number | null) {
		vPlot.selectAll('g.vcell').style('opacity', function () {
			const s = +(d3.select(this).attr('data-si') ?? -1);
			if (activeSi === null) return '1';
			return s === activeSi ? '1' : String(SERIES_DIM_OPACITY);
		});
		legend.selectAll('g.vio-legend-item').style('opacity', function () {
			const s = +(d3.select(this).attr('data-si') ?? -1);
			if (activeSi === null) return '1';
			return s === activeSi ? '1' : String(SERIES_DIM_OPACITY);
		});
	}

	for (let xi = 0; xi < xCats.length; xi++) {
		const xBandStart = x0(xCats[xi]!) ?? 0;
		const cx0 = xBandStart + (bandW - usable) / 2;
		for (let si = 0; si < nSer; si++) {
			const profile = cellProfile(spec, xi, si);
			const color = seriesColors[si]!;
			const cx = cx0 + si * slotW + slotW / 2;
			const halfW = slotW * 0.42;
			if (!profile || profile.n === 0) continue;
			const cell = vPlot
				.append('g')
				.attr('class', 'vcell')
				.attr('data-si', String(si))
				.attr('data-xi', String(xi));
			if (profile.kde.length === 0) {
				if (profile.n === 1) {
					const py = y(profile.avg);
					cell
						.append('circle')
						.attr('cx', cx)
						.attr('cy', py)
						.attr('r', 3)
						.attr('fill', color)
						.attr('opacity', 0.85);
				}
				continue;
			}
			const pts: [number, number][] = [];
			for (let i = profile.kde.length - 1; i >= 0; i--) {
				const py = y(profile.kde[i]!.y);
				pts.push([cx - profile.kde[i]!.d * halfW, py]);
			}
			for (const pt of profile.kde) {
				const py = y(pt.y);
				pts.push([cx + pt.d * halfW, py]);
			}
			const line = d3.line()(pts) ?? '';
			cell.append('path').attr('d', line).attr('fill', color).attr('opacity', 0.3);
			cell
				.append('path')
				.attr('d', line)
				.attr('fill', 'none')
				.attr('stroke', color)
				.attr('stroke-width', 1.5)
				.attr('opacity', 0.8);
			const medY = y(profile.med);
			const avgY = y(profile.avg);
			cell
				.append('line')
				.attr('x1', cx - halfW * 0.5)
				.attr('x2', cx + halfW * 0.5)
				.attr('y1', medY)
				.attr('y2', medY)
				.attr('stroke', color)
				.attr('stroke-width', 2)
				.attr('opacity', 0.9);
			cell
				.append('circle')
				.attr('cx', cx)
				.attr('cy', avgY)
				.attr('r', 2.5)
				.attr('fill', '#fff')
				.attr('stroke', color)
				.attr('stroke-width', 1.5)
				.attr('opacity', 0.9);
		}
	}

	for (let xi = 0; xi < xCats.length; xi++) {
		const xBandStart = x0(xCats[xi]!) ?? 0;
		const cx0 = xBandStart + (bandW - usable) / 2;
		const xLabel = xCats[xi]!;
		for (let si = 0; si < nSer; si++) {
			const profile = cellProfile(spec, xi, si);
			vHits
				.append('rect')
				.attr('x', cx0 + si * slotW)
				.attr('y', 0)
				.attr('width', slotW)
				.attr('height', innerH)
				.attr('fill', 'transparent')
				.style('cursor', 'crosshair')
				.on('pointerenter', (evt: PointerEvent) => {
					applyViolinSeriesFocus(si);
					if (!profile || profile.n === 0) {
						const html = `<strong style="color:${theme.textPrimary}">${xLabel}</strong><br/><span style="color:${theme.textMuted}">${seriesLabels[si]}: no data</span>`;
						showTooltip(tooltipEl, html, evt.clientX, evt.clientY, container, theme);
						return;
					}
					const seriesLabel = seriesLabels[si]!;
					const c = seriesColors[si]!;
					let html = `<strong style="color:${theme.textPrimary}">${xLabel}</strong><br/>`;
					html += `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c};margin-right:4px;"></span>`;
					html += `<span style="color:${theme.textSecondary}">${seriesLabel}:</span> `;
					html += `<span style="color:${theme.textPrimary}">n=${profile.n}, med=${profile.med.toFixed(2)}, \u03BC=${profile.avg.toFixed(2)}, \u03C3=${profile.s.toFixed(2)}</span>`;
					showTooltip(tooltipEl, html, evt.clientX, evt.clientY, container, theme);
				})
				.on('pointermove', (evt: PointerEvent) => {
					showTooltip(tooltipEl, tooltipEl.innerHTML, evt.clientX, evt.clientY, container, theme);
				})
				.on('pointerleave', () => {
					applyViolinSeriesFocus(null);
					hideTooltip(tooltipEl);
				});
		}
	}
}

function boxCell(
	spec: BoxplotChartSpec,
	xi: number,
	si: number
): BoxplotChartSpec['cells'][number] | undefined {
	return spec.cells.find((c) => c.xi === xi && c.si === si);
}

function renderBoxplot(
	svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
	spec: BoxplotChartSpec,
	tooltipEl: HTMLDivElement,
	container: HTMLDivElement,
	w: number,
	h: number
) {
	const M = { top: 60, right: 30, bottom: 80, left: 65 };
	const {
		xCats,
		seriesLabels,
		seriesColors,
		xAxisName,
		yMax,
		yAxisLabel,
		theme,
		rotateX,
		labelRotate
	} = spec;
	const xRot = labelRotate ?? (rotateX ? 30 : 0);
	const innerW = Math.max(0, w - M.left - M.right);
	const innerH = Math.max(0, h - M.top - M.bottom);
	if (innerW < 20 || innerH < 20) return;

	const nSer = seriesLabels.length;
	const g = svg.append('g').attr('transform', `translate(${M.left},${M.top})`);

	const x0 = d3
		.scaleBand()
		.domain(xCats)
		.range([0, innerW])
		.paddingInner(BAR_GAP_RATIO)
		.paddingOuter(BAR_CAT_GAP / (1 + BAR_CAT_GAP));

	const y = d3.scaleLinear().domain([0, yMax]).nice().range([innerH, 0]);

	const xAxisG = g.append('g').attr('transform', `translate(0,${innerH})`);
	xAxisG.call(d3.axisBottom(x0).tickSizeOuter(0));
	xAxisG.selectAll('path,line').attr('stroke', theme.axisLine);
	xAxisG
		.selectAll('text')
		.attr('fill', theme.textMuted)
		.attr('font-size', 11)
		.each(function () {
			if (xRot) d3.select(this).attr('transform', `rotate(${xRot})`).style('text-anchor', 'start');
		});
	xAxisG
		.append('text')
		.attr('x', innerW / 2)
		.attr('y', xRot ? 52 : 40)
		.attr('fill', theme.textMuted)
		.attr('font-size', 12)
		.attr('text-anchor', 'middle')
		.text(xAxisName);

	const yAxisG = g.append('g');
	yAxisG.call(d3.axisLeft(y).tickSize(-innerW).tickSizeOuter(0).ticks(6));
	yAxisG.select('.domain').remove();
	yAxisG.selectAll('line').attr('stroke', theme.gridLine).attr('stroke-dasharray', '4,4');
	yAxisG.selectAll('text').attr('fill', theme.textMuted).attr('font-size', 11);
	yAxisG
		.append('text')
		.attr('transform', 'rotate(-90)')
		.attr('x', -innerH / 2)
		.attr('y', -48)
		.attr('fill', theme.textMuted)
		.attr('font-size', 12)
		.attr('text-anchor', 'middle')
		.text(yAxisLabel);

	const legend = svg.append('g').attr('transform', `translate(${M.left},8)`);
	let lx = 0;
	for (let si = 0; si < nSer; si++) {
		const lg = legend
			.append('g')
			.attr('transform', `translate(${lx},0)`)
			.attr('class', 'box-legend-item')
			.attr('data-si', String(si));
		lg.append('rect')
			.attr('width', 14)
			.attr('height', 10)
			.attr('fill', seriesColors[si]!)
			.attr('opacity', 0.85)
			.attr('rx', 2);
		const t = lg
			.append('text')
			.attr('x', 20)
			.attr('y', 9)
			.attr('fill', theme.textSecondary)
			.attr('font-size', 12)
			.text(seriesLabels[si]!);
		lx += 20 + (t.node()?.getBBox().width ?? 80) + 16;
	}

	const bandW = x0.bandwidth();
	const usable = bandW * (1 - BAR_CAT_GAP);
	const slotW = nSer > 0 ? usable / nSer : 0;

	const bPlot = g.append('g').attr('class', 'box-plot');
	const bHits = g.append('g').attr('class', 'box-hits');

	function applyBoxplotSeriesFocus(activeSi: number | null) {
		bPlot.selectAll('g.bcell').style('opacity', function () {
			const s = +(d3.select(this).attr('data-si') ?? -1);
			if (activeSi === null) return '1';
			return s === activeSi ? '1' : String(SERIES_DIM_OPACITY);
		});
		legend.selectAll('g.box-legend-item').style('opacity', function () {
			const s = +(d3.select(this).attr('data-si') ?? -1);
			if (activeSi === null) return '1';
			return s === activeSi ? '1' : String(SERIES_DIM_OPACITY);
		});
	}

	for (let xi = 0; xi < xCats.length; xi++) {
		const xBandStart = x0(xCats[xi]!) ?? 0;
		const cx0 = xBandStart + (bandW - usable) / 2;
		for (let si = 0; si < nSer; si++) {
			const stat = boxCell(spec, xi, si);
			const color = seriesColors[si]!;
			const cx = cx0 + si * slotW + slotW / 2;
			const halfW = slotW * 0.35;
			if (!stat || stat.n === 0) continue;
			const cell = bPlot
				.append('g')
				.attr('class', 'bcell')
				.attr('data-si', String(si))
				.attr('data-xi', String(xi));
			if (stat.n === 1) {
				const py = y(stat.avg);
				cell
					.append('circle')
					.attr('cx', cx)
					.attr('cy', py)
					.attr('r', 3)
					.attr('fill', color)
					.attr('opacity', 0.85);
				continue;
			}
			const q1Y = y(stat.q1);
			const q2Y = y(stat.q2);
			const q3Y = y(stat.q3);
			const wLoY = y(stat.wLo);
			const wHiY = y(stat.wHi);
			cell
				.append('line')
				.attr('x1', cx)
				.attr('x2', cx)
				.attr('y1', wLoY)
				.attr('y2', q1Y)
				.attr('stroke', color)
				.attr('stroke-width', 1.5)
				.attr('opacity', 0.7);
			cell
				.append('line')
				.attr('x1', cx)
				.attr('x2', cx)
				.attr('y1', q3Y)
				.attr('y2', wHiY)
				.attr('stroke', color)
				.attr('stroke-width', 1.5)
				.attr('opacity', 0.7);
			cell
				.append('line')
				.attr('x1', cx - halfW * 0.5)
				.attr('x2', cx + halfW * 0.5)
				.attr('y1', wLoY)
				.attr('y2', wLoY)
				.attr('stroke', color)
				.attr('stroke-width', 2)
				.attr('opacity', 0.7);
			cell
				.append('line')
				.attr('x1', cx - halfW * 0.5)
				.attr('x2', cx + halfW * 0.5)
				.attr('y1', wHiY)
				.attr('y2', wHiY)
				.attr('stroke', color)
				.attr('stroke-width', 2)
				.attr('opacity', 0.7);
			const boxTop = Math.min(q1Y, q3Y);
			const boxH = Math.abs(q1Y - q3Y);
			cell
				.append('rect')
				.attr('x', cx - halfW)
				.attr('y', boxTop)
				.attr('width', halfW * 2)
				.attr('height', Math.max(boxH, 0.5))
				.attr('fill', color)
				.attr('opacity', 0.3)
				.attr('stroke', color)
				.attr('stroke-width', 1.5);
			cell
				.append('line')
				.attr('x1', cx - halfW)
				.attr('x2', cx + halfW)
				.attr('y1', q2Y)
				.attr('y2', q2Y)
				.attr('stroke', color)
				.attr('stroke-width', 2.5)
				.attr('opacity', 0.95);
			for (const ov of stat.outliers) {
				const oy = y(ov);
				cell
					.append('circle')
					.attr('cx', cx)
					.attr('cy', oy)
					.attr('r', 2)
					.attr('fill', 'none')
					.attr('stroke', color)
					.attr('stroke-width', 1.5)
					.attr('opacity', 0.7);
			}
		}
	}

	for (let xi = 0; xi < xCats.length; xi++) {
		const xBandStart = x0(xCats[xi]!) ?? 0;
		const cx0 = xBandStart + (bandW - usable) / 2;
		const xLabel = xCats[xi]!;
		for (let si = 0; si < nSer; si++) {
			const stat = boxCell(spec, xi, si);
			bHits
				.append('rect')
				.attr('x', cx0 + si * slotW)
				.attr('y', 0)
				.attr('width', slotW)
				.attr('height', innerH)
				.attr('fill', 'transparent')
				.style('cursor', 'crosshair')
				.on('pointerenter', (evt: PointerEvent) => {
					applyBoxplotSeriesFocus(si);
					if (!stat || stat.n === 0) {
						const html = `<strong style="color:${theme.textPrimary}">${xLabel}</strong><br/><span style="color:${theme.textMuted}">${seriesLabels[si]}: no data</span>`;
						showTooltip(tooltipEl, html, evt.clientX, evt.clientY, container, theme);
						return;
					}
					const seriesLabel = seriesLabels[si]!;
					const c = seriesColors[si]!;
					let html = `<strong style="color:${theme.textPrimary}">${xLabel}</strong><br/>`;
					html += `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${c};margin-right:4px;"></span>`;
					html += `<span style="color:${theme.textSecondary}">${seriesLabel}:</span> `;
					html += `<span style="color:${theme.textPrimary}">n=${stat.n}, Q1=${stat.q1.toFixed(2)}, med=${stat.q2.toFixed(2)}, Q3=${stat.q3.toFixed(2)}</span>`;
					showTooltip(tooltipEl, html, evt.clientX, evt.clientY, container, theme);
				})
				.on('pointermove', (evt: PointerEvent) => {
					showTooltip(tooltipEl, tooltipEl.innerHTML, evt.clientX, evt.clientY, container, theme);
				})
				.on('pointerleave', () => {
					applyBoxplotSeriesFocus(null);
					hideTooltip(tooltipEl);
				});
		}
	}
}

function renderScatter(
	svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
	spec: ScatterChartSpec,
	tooltipEl: HTMLDivElement,
	container: HTMLDivElement,
	w: number,
	h: number
) {
	const M = { top: 24, right: 32, bottom: 64, left: 64 };
	const { points, xAxisLabel, yAxisLabel, yMin, yMax, theme } = spec;
	const innerW = Math.max(0, w - M.left - M.right);
	const innerH = Math.max(0, h - M.top - M.bottom);
	if (innerW < 20 || innerH < 20) return;

	const maxPrice = d3.max(points, (point) => point.x) ?? 0;
	const x = d3
		.scaleLinear()
		.domain([0, maxPrice > 0 ? maxPrice * 1.08 : 1])
		.nice()
		.range([0, innerW]);
	const y = d3.scaleLinear().domain([yMin, yMax]).range([innerH, 0]);
	const g = svg.append('g').attr('transform', `translate(${M.left},${M.top})`);

	const xAxisG = g.append('g').attr('transform', `translate(0,${innerH})`);
	xAxisG.call(
		d3
			.axisBottom(x)
			.ticks(Math.max(3, Math.min(6, Math.floor(innerW / 90))))
			.tickFormat((value) => formatUsdPer1M(Number(value)))
			.tickSizeOuter(0)
	);
	xAxisG.selectAll('path,line').attr('stroke', theme.axisLine);
	xAxisG.selectAll('text').attr('fill', theme.textMuted).attr('font-size', 11);
	xAxisG
		.append('text')
		.attr('x', innerW / 2)
		.attr('y', 46)
		.attr('fill', theme.textMuted)
		.attr('font-size', 12)
		.attr('text-anchor', 'middle')
		.text(xAxisLabel);

	const yAxisG = g.append('g');
	yAxisG.call(
		d3
			.axisLeft(y)
			.ticks(yMax - yMin)
			.tickSize(-innerW)
			.tickSizeOuter(0)
	);
	yAxisG.select('.domain').remove();
	yAxisG.selectAll('line').attr('stroke', theme.gridLine).attr('stroke-dasharray', '4,4');
	yAxisG.selectAll('text').attr('fill', theme.textMuted).attr('font-size', 11);
	yAxisG
		.append('text')
		.attr('transform', 'rotate(-90)')
		.attr('x', -innerH / 2)
		.attr('y', -46)
		.attr('fill', theme.textMuted)
		.attr('font-size', 12)
		.attr('text-anchor', 'middle')
		.text(yAxisLabel);

	const pointLayer = g.append('g').attr('class', 'scatter-points');
	const hitLayer = g.append('g').attr('class', 'scatter-hits');

	function applyPointFocus(activeId: string | null) {
		pointLayer.selectAll<SVGGElement, unknown>('g.scatter-point').style('opacity', function () {
			const id = d3.select(this).attr('data-id');
			if (activeId === null) return '1';
			return id === activeId ? '1' : String(SERIES_DIM_OPACITY);
		});
	}

	for (const point of points) {
		const px = x(point.x);
		const py = y(point.y);
		const pointGroup = pointLayer
			.append('g')
			.attr('class', 'scatter-point')
			.attr('data-id', point.id);
		pointGroup
			.append('circle')
			.attr('cx', px)
			.attr('cy', py)
			.attr('r', 5.5)
			.attr('fill', point.color)
			.attr('fill-opacity', 0.9)
			.attr('stroke', theme.textPrimary)
			.attr('stroke-width', 1.25);
		pointGroup
			.append('text')
			.attr('x', px > innerW * 0.68 ? px - 8 : px + 8)
			.attr('y', py + 4)
			.attr('text-anchor', px > innerW * 0.68 ? 'end' : 'start')
			.attr('fill', theme.textSecondary)
			.attr('font-size', 10)
			.attr('font-weight', '500')
			.text(point.label);

		hitLayer
			.append('circle')
			.attr('cx', px)
			.attr('cy', py)
			.attr('r', 13)
			.attr('fill', 'transparent')
			.style('cursor', 'crosshair')
			.on('pointerenter', (evt: PointerEvent) => {
				applyPointFocus(point.id);
				const marker = `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${point.color};margin-right:5px;"></span>`;
				const html = [
					`${marker}<strong style="color:${theme.textPrimary}">${escapeHtml(point.label)}</strong>`,
					`<span style="color:${theme.textSecondary}">Score:</span> <strong style="color:${theme.textPrimary}">${point.y.toFixed(2)}</strong> <span style="color:${theme.textMuted}">(n=${point.sampleCount})</span>`,
					`<span style="color:${theme.textSecondary}">Average price:</span> <strong style="color:${theme.textPrimary}">${formatUsdPer1M(point.x)} / 1M tokens</strong>`,
					`<span style="color:${theme.textMuted}">Input ${formatUsdPer1M(point.inputPricePer1M)} · Output ${formatUsdPer1M(point.outputPricePer1M)}</span>`
				].join('<br/>');
				showTooltip(tooltipEl, html, evt.clientX, evt.clientY, container, theme);
			})
			.on('pointermove', (evt: PointerEvent) => {
				showTooltip(tooltipEl, tooltipEl.innerHTML, evt.clientX, evt.clientY, container, theme);
			})
			.on('pointerleave', () => {
				applyPointFocus(null);
				hideTooltip(tooltipEl);
			});
	}
}

function heatmapColorScale(colors: readonly string[], t: d3.ScaleLinear<number, number>) {
	const domain = colors.map((_, i) => i / (colors.length - 1));
	return (v: number) => {
		const x = t(v);
		let i = 0;
		while (i < domain.length - 1 && x > domain[i + 1]!) i++;
		const t2 = (x - domain[i]!) / (domain[i + 1]! - domain[i]! + 1e-9);
		return d3.interpolateRgb(
			colors[i]!,
			colors[Math.min(i + 1, colors.length - 1)]!
		)(Math.min(1, Math.max(0, t2)));
	};
}

function renderHeatmap(
	svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
	spec: HeatmapChartSpec,
	tooltipEl: HTMLDivElement,
	container: HTMLDivElement,
	w: number,
	h: number
) {
	const {
		rowLabels,
		colLabels,
		matrix,
		valueMax,
		colors,
		theme,
		margins,
		axisLabelFontSize,
		cellLabelFontSize,
		visualMapFontSize,
		rowIds,
		colIds
	} = spec;
	const innerW = Math.max(0, w - margins.left - margins.right);
	const innerH = Math.max(0, h - margins.top - margins.bottom);
	if (innerW < 10 || innerH < 10) return;

	const nR = rowLabels.length;
	const nC = colLabels.length;
	const vmH = 24;
	const plotBottom = innerH - vmH - 8;

	const xBand = d3
		.scaleBand()
		.domain(d3.range(nC).map(String))
		.range([0, innerW])
		.paddingInner(0.02)
		.paddingOuter(0);
	const yBand = d3
		.scaleBand()
		.domain(d3.range(nR).map(String))
		.range([0, plotBottom])
		.paddingInner(0.02)
		.paddingOuter(0);

	const t = d3
		.scaleLinear()
		.domain([0, Math.max(valueMax, 0.5)])
		.range([0, 1]);
	const colorAt = heatmapColorScale(colors, t);

	const g = svg.append('g').attr('transform', `translate(${margins.left},${margins.top})`);

	const xAxis = g.append('g').attr('transform', `translate(0,${plotBottom})`);
	xAxis
		.selectAll('text')
		.data(colLabels)
		.join('text')
		.attr('x', (_d, i) => (xBand(String(i)) ?? 0) + xBand.bandwidth() / 2)
		.attr('y', 0)
		.attr('transform', (_d, i) => {
			const x = (xBand(String(i)) ?? 0) + xBand.bandwidth() / 2;
			return `translate(${x},0) rotate(45)`;
		})
		.attr('text-anchor', 'start')
		.attr('fill', theme.textMuted)
		.attr('font-size', axisLabelFontSize)
		.text((d) => d);

	const yAxis = g.append('g');
	yAxis
		.selectAll('text')
		.data(rowLabels)
		.join('text')
		.attr('x', -6)
		.attr('y', (_d, i) => (yBand(String(i)) ?? 0) + yBand.bandwidth() / 2)
		.attr('text-anchor', 'end')
		.attr('dominant-baseline', 'middle')
		.attr('fill', theme.textMuted)
		.attr('font-size', axisLabelFontSize)
		.text((d) => d);

	for (let i = 0; i < nR; i++) {
		for (let j = 0; j < nC; j++) {
			const v = matrix[i]![j];
			if (v == null) continue;
			const gx = xBand(String(j)) ?? 0;
			const gy = yBand(String(i)) ?? 0;
			const rw = xBand.bandwidth();
			const rh = yBand.bandwidth();
			const fill = colorAt(v);
			const cell = g
				.append('rect')
				.attr('x', gx)
				.attr('y', gy)
				.attr('width', rw)
				.attr('height', rh)
				.attr('fill', fill)
				.attr('stroke', 'rgba(0,0,0,0.06)')
				.style('cursor', 'pointer');

			g.append('text')
				.attr('x', gx + rw / 2)
				.attr('y', gy + rh / 2)
				.attr('text-anchor', 'middle')
				.attr('dominant-baseline', 'middle')
				.attr('fill', theme.textPrimary)
				.attr('font-size', cellLabelFontSize)
				.text(v.toFixed(2));

			cell
				.on('mouseenter', (evt) => {
					const ri = rowIds[i]!;
					const cj = colIds[j]!;
					const html =
						ri === cj ? `${ri}<br/>Self` : `${ri} vs ${cj}<br/>MAD: <b>${v.toFixed(3)}</b>`;
					showTooltip(tooltipEl, html, evt.clientX, evt.clientY, container, theme);
					cell.attr('filter', 'drop-shadow(0 0 6px rgba(0,0,0,0.45))');
				})
				.on('mousemove', (evt) =>
					showTooltip(tooltipEl, tooltipEl.innerHTML, evt.clientX, evt.clientY, container, theme)
				)
				.on('mouseleave', () => {
					hideTooltip(tooltipEl);
					cell.attr('filter', null);
				});
		}
	}

	const gradW = Math.min(innerW * 0.65, 220);
	const gradX = (innerW - gradW) / 2;
	const gradY = plotBottom + 18;
	const gradId = `hmgrad-${Math.random().toString(36).slice(2)}`;
	const defs = svg.append('defs');
	const lg = defs.append('linearGradient').attr('id', gradId).attr('x1', '0%').attr('x2', '100%');
	colors.forEach((c, i) => {
		lg.append('stop')
			.attr('offset', `${(100 * i) / (colors.length - 1)}%`)
			.attr('stop-color', c);
	});
	g.append('rect')
		.attr('x', gradX)
		.attr('y', gradY)
		.attr('width', gradW)
		.attr('height', 10)
		.attr('fill', `url(#${gradId})`)
		.attr('rx', 2);
	g.append('text')
		.attr('x', gradX)
		.attr('y', gradY + 24)
		.attr('fill', theme.textMuted)
		.attr('font-size', visualMapFontSize)
		.text('0');
	g.append('text')
		.attr('x', gradX + gradW)
		.attr('y', gradY + 24)
		.attr('text-anchor', 'end')
		.attr('fill', theme.textMuted)
		.attr('font-size', visualMapFontSize)
		.text(Math.max(valueMax, 0.5).toFixed(2));
}

export function mountChart(
	container: HTMLDivElement,
	tooltipEl: HTMLDivElement,
	spec: ChartSpec,
	animate: boolean
): void {
	container.innerHTML = '';
	hideTooltip(tooltipEl);
	const w = container.clientWidth || 400;
	const h = container.clientHeight || 450;
	const svg = d3
		.select(container)
		.append('svg')
		.attr('width', w)
		.attr('height', h)
		.attr('viewBox', `0 0 ${w} ${h}`)
		.style('display', 'block');

	if (spec.kind === 'empty') {
		renderEmpty(svg, spec, w, h);
		return;
	}

	const shouldFade = animate && spec.kind !== 'heatmap';
	if (shouldFade) svg.style('opacity', '0');

	if (spec.kind === 'groupedBar') renderGroupedBar(svg, spec, tooltipEl, container, w, h);
	else if (spec.kind === 'violin') renderViolin(svg, spec, tooltipEl, container, w, h);
	else if (spec.kind === 'boxplot') renderBoxplot(svg, spec, tooltipEl, container, w, h);
	else if (spec.kind === 'scatter') renderScatter(svg, spec, tooltipEl, container, w, h);
	else if (spec.kind === 'heatmap') renderHeatmap(svg, spec, tooltipEl, container, w, h);

	if (shouldFade) {
		const start = performance.now();
		const tick = (now: number) => {
			const u = easeCubicOut(Math.min(1, (now - start) / ANIM_MS));
			svg.style('opacity', String(u));
			if (u < 1) requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}
}
