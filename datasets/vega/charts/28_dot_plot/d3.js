const plotWidth = 300;
const padding = 5;
const step = 0.65;

const values = [
  6.3, 2.1, 9.1, 15.8, 5.2, 10.9, 8.3, 11.0, 3.2, 7.6, 6.3, 8.6, 6.6,
  9.5, 4.8, 12.0, 3.3, 11.0, 4.7, 10.4, 7.4, 2.1, 7.7, 17.9, 6.1, 8.2,
  8.4, 11.9, 10.8, 13.8, 14.3, 15.2, 10.0, 11.9, 6.5, 7.5, 10.6, 7.4,
  8.4, 5.7, 4.9, 3.2, 8.1, 11.0, 4.9, 13.2, 9.7, 12.8
];

const x = d3.scaleLinear().domain([0, 20]).range([0, plotWidth]);
const dotSize = x(step) - x(0);

function computeDotBins(vals, step) {
  const sorted = [...vals].sort(d3.ascending);
  const bins = [];
  sorted.forEach(v => {
    let placed = false;
    for (const b of bins) {
      if (Math.abs(v - b.bin) <= step / 2) {
        b.items.push(v);
        placed = true;
        break;
      }
    }
    if (!placed) {
      bins.push({ bin: v, items: [v] });
    }
  });

  const result = [];
  bins.forEach(b => {
    b.items.forEach((v, i) => {
      result.push({ value: v, bin: b.bin, stackIdx: i });
    });
  });
  return result;
}

function computeHistBins(vals, step) {
  const ext = d3.extent(vals);
  const binStart = Math.floor(ext[0] / step) * step;
  const binEnd = Math.ceil(ext[1] / step) * step;
  const bins = new Map();
  vals.forEach(v => {
    const b0 = Math.floor(v / step) * step;
    const b1 = b0 + step;
    const key = `${b0}`;
    if (!bins.has(key)) bins.set(key, { b0, b1, items: [] });
    bins.get(key).items.push(v);
  });

  const result = [];
  bins.forEach(b => {
    b.items.forEach((v, i) => {
      result.push({ value: v, binCenter: (b.b0 + b.b1) / 2, stackIdx: i });
    });
  });
  return result;
}

const dotBins = computeDotBins(values, step);
const histBins = computeHistBins(values, step);

const maxDotStack = d3.max(dotBins, d => d.stackIdx) + 1;
const maxHistStack = d3.max(histBins, d => d.stackIdx) + 1;
const maxStack = Math.max(maxDotStack, maxHistStack);
const plotHeight = (maxStack + 1) * dotSize;

const svg = d3.select("body").append("svg")
  .attr("width", plotWidth * 2 + 20 + padding * 2 + 10)
  .attr("height", plotHeight + padding * 2 + 40);

const g1 = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

g1.append("g")
  .attr("transform", `translate(0,${plotHeight})`)
  .call(d3.axisBottom(x).ticks(5));

g1.append("text")
  .attr("x", plotWidth / 2)
  .attr("y", plotHeight + 35)
  .attr("text-anchor", "middle")
  .attr("font-size", "11px")
  .text("Density Dot Plot");

dotBins.forEach(d => {
  g1.append("circle")
    .attr("cx", x(d.bin))
    .attr("cy", plotHeight - (d.stackIdx + 0.5) * dotSize)
    .attr("r", dotSize / 2 - 0.5)
    .attr("fill", "steelblue");
});

const g2 = svg.append("g")
  .attr("transform", `translate(${plotWidth + 20 + padding},${padding})`);

g2.append("g")
  .attr("transform", `translate(0,${plotHeight})`)
  .call(d3.axisBottom(x).ticks(5));

g2.append("text")
  .attr("x", plotWidth / 2)
  .attr("y", plotHeight + 35)
  .attr("text-anchor", "middle")
  .attr("font-size", "11px")
  .text("Histogram Dot Plot");

histBins.forEach(d => {
  g2.append("circle")
    .attr("cx", x(d.binCenter))
    .attr("cy", plotHeight - (d.stackIdx + 0.5) * dotSize)
    .attr("r", dotSize / 2 - 0.5)
    .attr("fill", "steelblue");
});
