const width = 500;
const height = 200;
const padding = 5;
const margin = { top: padding, right: padding, bottom: 30, left: 40 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom);

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const data = [
  {u: 1, v: 28}, {u: 2, v: 55}, {u: 3, v: 43}, {u: 4, v: 91},
  {u: 5, v: 81}, {u: 6, v: 53}, {u: 7, v: 19}, {u: 8, v: 87},
  {u: 9, v: 52}, {u: 10, v: 48}, {u: 11, v: 24}, {u: 12, v: 49},
  {u: 13, v: 87}, {u: 14, v: 66}, {u: 15, v: 17}, {u: 16, v: 27},
  {u: 17, v: 68}, {u: 18, v: 16}, {u: 19, v: 49}, {u: 20, v: 15}
];

const x = d3.scaleLinear()
  .domain(d3.extent(data, d => d.u))
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.v)]).nice()
  .range([height, 0]);

const area = d3.area()
  .curve(d3.curveMonotoneX)
  .x(d => x(d.u))
  .y0(y(0))
  .y1(d => y(d.v));

g.append("path")
  .datum(data)
  .attr("d", area)
  .attr("fill", "steelblue");

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(20));

g.append("g")
  .call(d3.axisLeft(y));
