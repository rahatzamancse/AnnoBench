const width = 300;
const height = 300;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${width / 2 + padding},${height / 2 + padding})`);

const values = [12, 23, 47, 6, 52, 19];

const sortedValues = [...values].sort((a, b) => a - b);
const total = d3.sum(sortedValues);

const vegaCategory = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b"];
const color = d3.scaleOrdinal()
  .domain(sortedValues)
  .range(vegaCategory);

const radius = d3.scaleSqrt()
  .domain([0, d3.max(sortedValues)])
  .range([20, Math.min(width, height) / 2]);

let cumulative = 0;
const arcData = sortedValues.map(v => {
  const startAngle = (cumulative / total) * 2 * Math.PI;
  cumulative += v;
  const endAngle = (cumulative / total) * 2 * Math.PI;
  return { value: v, startAngle, endAngle };
});

g.selectAll("path")
  .data(arcData)
  .join("path")
  .attr("d", d => d3.arc()
    .innerRadius(20)
    .outerRadius(radius(d.value))
    .startAngle(d.startAngle)
    .endAngle(d.endAngle)()
  )
  .attr("fill", d => color(d.value))
  .attr("stroke", "#fff");

g.selectAll("text")
  .data(arcData)
  .join("text")
  .attr("transform", d => {
    const midAngle = (d.startAngle + d.endAngle) / 2;
    const r = radius(d.value) + 10;
    const x = Math.sin(midAngle) * r;
    const y = -Math.cos(midAngle) * r;
    return `translate(${x},${y})`;
  })
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "middle")
  .attr("fill", d => color(d.value))
  .style("font-size", "11px")
  .style("font-family", "sans-serif")
  .text(d => d.value);
