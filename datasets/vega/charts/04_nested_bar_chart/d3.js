const rawData = [
  { a: 0, b: "a", c: 6.3 },
  { a: 0, b: "a", c: 4.2 },
  { a: 0, b: "b", c: 6.8 },
  { a: 0, b: "c", c: 5.1 },
  { a: 1, b: "b", c: 4.4 },
  { a: 2, b: "b", c: 3.5 },
  { a: 2, b: "c", c: 6.2 }
];

const vegaCategory = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b",
  "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

const rangeStep = 20;
const innerPadding = 0.1;
const outerPadding = 0.2;

const aggregated = d3.rollups(rawData, v => d3.mean(v, d => d.c), d => d.a, d => d.b)
  .flatMap(([a, bGroups]) => bGroups.map(([b, c]) => ({ a, b, c })));

const aGroups = d3.groups(aggregated, d => d.a);
const trellisData = [];
let yOffset = 0;

for (const [a, items] of aGroups) {
  const count = items.length;
  const space = count ? Math.max(count - innerPadding + outerPadding * 2, 1) : 0;
  const span = rangeStep * space;
  trellisData.push({ a, items, y0: yOffset, y1: yOffset + span, span });
  yOffset += span;
}

const totalHeight = yOffset;
const width = 300;
const margin = { top: 10, right: 10, bottom: 25, left: 30 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", totalHeight + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear()
  .domain([0, d3.max(aggregated, d => d.c)])
  .nice()
  .range([0, width]);

const color = d3.scaleOrdinal()
  .domain(aGroups.map(([a]) => a))
  .range(vegaCategory);

g.append("g")
  .attr("transform", `translate(0,${totalHeight})`)
  .call(d3.axisBottom(x));

for (const { a, items, y0, span } of trellisData) {
  const groupG = g.append("g")
    .attr("transform", `translate(0,${y0})`);

  const yScale = d3.scaleBand()
    .domain(items.map(d => d.b))
    .range([0, span])
    .paddingInner(innerPadding)
    .paddingOuter(outerPadding)

  groupG.append("g")
    .call(d3.axisLeft(yScale).tickSize(0).tickPadding(4))
    .call(g => g.select(".domain").remove());

  groupG.selectAll("rect")
    .data(items)
    .join("rect")
    .attr("x", 0)
    .attr("y", d => yScale(d.b))
    .attr("width", d => x(d.c))
    .attr("height", yScale.bandwidth())
    .attr("fill", color(a));
}
