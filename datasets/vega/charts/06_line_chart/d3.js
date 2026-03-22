const width = 500;
const height = 200;
const padding = 5;
const margin = { top: 20, right: 20, bottom: 30, left: 40 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const data = [
  {x: 0, y: 28, c: 0}, {x: 0, y: 20, c: 1},
  {x: 1, y: 43, c: 0}, {x: 1, y: 35, c: 1},
  {x: 2, y: 81, c: 0}, {x: 2, y: 10, c: 1},
  {x: 3, y: 19, c: 0}, {x: 3, y: 15, c: 1},
  {x: 4, y: 52, c: 0}, {x: 4, y: 48, c: 1},
  {x: 5, y: 24, c: 0}, {x: 5, y: 28, c: 1},
  {x: 6, y: 87, c: 0}, {x: 6, y: 66, c: 1},
  {x: 7, y: 17, c: 0}, {x: 7, y: 27, c: 1},
  {x: 8, y: 68, c: 0}, {x: 8, y: 16, c: 1},
  {x: 9, y: 49, c: 0}, {x: 9, y: 25, c: 1}
];

const xDomain = [...new Set(data.map(d => d.x))].sort((a, b) => a - b);
const colorDomain = [...new Set(data.map(d => d.c))];

const x = d3.scalePoint()
  .domain(xDomain)
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.y)]).nice()
  .range([height, 0]);

const color = d3.scaleOrdinal()
  .domain(colorDomain)
  .range(d3.schemeCategory10);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x));

g.append("g")
  .call(d3.axisLeft(y));

const series = d3.groups(data, d => d.c);

const line = d3.line()
  .x(d => x(d.x))
  .y(d => y(d.y));

series.forEach(([key, values]) => {
  g.append("path")
    .datum(values)
    .attr("fill", "none")
    .attr("stroke", color(key))
    .attr("stroke-width", 2)
    .attr("d", line);
});
