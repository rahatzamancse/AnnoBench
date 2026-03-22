const rawData = [
  { x: 0, y: 28, c: 0 }, { x: 0, y: 55, c: 1 },
  { x: 1, y: 43, c: 0 }, { x: 1, y: 91, c: 1 },
  { x: 2, y: 81, c: 0 }, { x: 2, y: 53, c: 1 },
  { x: 3, y: 19, c: 0 }, { x: 3, y: 87, c: 1 },
  { x: 4, y: 52, c: 0 }, { x: 4, y: 48, c: 1 },
  { x: 5, y: 24, c: 0 }, { x: 5, y: 49, c: 1 },
  { x: 6, y: 87, c: 0 }, { x: 6, y: 66, c: 1 },
  { x: 7, y: 17, c: 0 }, { x: 7, y: 27, c: 1 },
  { x: 8, y: 68, c: 0 }, { x: 8, y: 16, c: 1 },
  { x: 9, y: 49, c: 0 }, { x: 9, y: 15, c: 1 }
];

const vegaCategory = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b",
  "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

const groups = d3.group(rawData, d => d.x);
const data = [];
for (const [, items] of groups) {
  items.sort((a, b) => a.c - b.c);
  let y0 = 0;
  for (const item of items) {
    data.push({ ...item, y0, y1: y0 + item.y });
    y0 += item.y;
  }
}

const width = 500;
const height = 200;
const margin = { top: 10, right: 10, bottom: 25, left: 40 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleBand()
  .domain(d3.range(10))
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.y1)])
  .nice()
  .range([height, 0]);

const color = d3.scaleOrdinal()
  .domain([0, 1])
  .range(vegaCategory);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x));

g.append("g")
  .call(d3.axisLeft(y));

g.selectAll("rect")
  .data(data)
  .join("rect")
  .attr("x", d => x(d.x))
  .attr("y", d => y(d.y1))
  .attr("width", x.bandwidth() - 1)
  .attr("height", d => y(d.y0) - y(d.y1))
  .attr("fill", d => color(d.c));
