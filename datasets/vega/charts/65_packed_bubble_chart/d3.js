const width = 800;
const height = 500;
const paddingLeft = 5, paddingRight = 5, paddingTop = 20, paddingBottom = 0;
const cx = width / 2;
const cy = height / 2;

const svg = d3.select("body").append("svg")
  .attr("width", width + paddingLeft + paddingRight)
  .attr("height", height + paddingTop + paddingBottom)
  .style("background", "white")
  .append("g")
  .attr("transform", `translate(${paddingLeft},${paddingTop})`);

const data = [
  {category: "A", amount: 0.28},
  {category: "B", amount: 0.55},
  {category: "C", amount: 0.43},
  {category: "D", amount: 0.91},
  {category: "E", amount: 0.81},
  {category: "F", amount: 0.53},
  {category: "G", amount: 0.19},
  {category: "H", amount: 0.87},
  {category: "I", amount: 0.28},
  {category: "J", amount: 0.55},
  {category: "K", amount: 0.43},
  {category: "L", amount: 0.91},
  {category: "M", amount: 0.81},
  {category: "N", amount: 0.53},
  {category: "O", amount: 0.19},
  {category: "P", amount: 0.87}
];

const sizeScale = d3.scaleLinear()
  .domain(d3.extent(data, d => d.amount))
  .range([0, 10000]);

data.forEach(d => {
  d.size = sizeScale(d.amount);
  d.r = Math.sqrt(d.size / Math.PI);
});

const color = d3.scaleOrdinal()
  .domain(data.map(d => d.category))
  .range(d3.quantize(d3.interpolateBlues, data.length + 2).slice(1));

const simulation = d3.forceSimulation(data)
  .force("collide", d3.forceCollide().radius(d => Math.sqrt(d.size) / 2).iterations(2))
  .force("center", d3.forceCenter(cx, cy))
  .force("x", d3.forceX(cx).strength(0.2))
  .force("y", d3.forceY(cy).strength(0.1))
  .stop();

for (let i = 0; i < 100; i++) simulation.tick();

svg.selectAll("circle")
  .data(data)
  .join("circle")
  .attr("cx", d => d.x)
  .attr("cy", d => d.y)
  .attr("r", d => d.r)
  .attr("fill", d => color(d.category))
  .attr("stroke", "white")
  .attr("stroke-width", 1);

svg.selectAll("text")
  .data(data)
  .join("text")
  .attr("x", d => d.x)
  .attr("y", d => d.y)
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "middle")
  .attr("font-size", 15)
  .attr("font-weight", "bold")
  .attr("fill", "white")
  .text(d => d.category);
