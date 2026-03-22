const svg = d3.select("body").append("svg")
  .attr("width", 410)
  .attr("height", 410)
  .style("background", "white");

const g = svg.append("g").attr("transform", "translate(5,5)");
const width = 400, height = 400;

const data = d3.range(1, 101).map(id => {
  const col = Math.ceil(id / 10);
  const row = id - col * 10;
  return { id, col, row };
});

const x = d3.scalePoint()
  .domain([...new Set(data.map(d => d.col))].sort((a, b) => a - b))
  .range([0, width])
  .padding(0.5);

const y = d3.scalePoint()
  .domain([...new Set(data.map(d => d.row))].sort((a, b) => a - b))
  .range([0, height])
  .padding(0.5);

const personPath = "M1.7 -1.7h-0.8c0.3 -0.2 0.6 -0.5 0.6 -0.9c0 -0.6 -0.4 -1 -1 -1c-0.6 0 -1 0.4 -1 1c0 0.4 0.2 0.7 0.6 0.9h-0.8c-0.4 0 -0.7 0.3 -0.7 0.6v1.9c0 0.3 0.3 0.6 0.6 0.6h0.2c0 0 0 0.1 0 0.1v1.9c0 0.3 0.2 0.6 0.3 0.6h1.3c0.2 0 0.3 -0.3 0.3 -0.6v-1.8c0 0 0 -0.1 0 -0.1h0.2c0.3 0 0.6 -0.3 0.6 -0.6v-2c0.2 -0.3 -0.1 -0.6 -0.4 -0.6z";

const symbolSize = 90;
const scaleFactor = Math.sqrt(symbolSize) / 2;

g.selectAll("path")
  .data(data)
  .join("path")
  .attr("d", personPath)
  .attr("transform", d => `translate(${x(d.col)},${y(d.row)}) scale(${scaleFactor})`)
  .attr("fill", "rgb(194,81,64)")
  .attr("opacity", 0.7);
