const width = 300;
const height = 300;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${width / 2 + padding},${height / 2 + padding})`);

const data = [
  {category: "a", value: 4},
  {category: "b", value: 6},
  {category: "c", value: 10},
  {category: "d", value: 3},
  {category: "e", value: 7},
  {category: "f", value: 8}
];

const vegaCategory = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b"];

const color = d3.scaleOrdinal()
  .domain(["a", "b", "c", "d", "e", "f"])
  .range(vegaCategory);

const pie = d3.pie()
  .sort((a, b) => d3.ascending(a.category, b.category))
  .value(d => d.value);

const arcPath = d3.arc()
  .innerRadius(0)
  .outerRadius(80);

const arcs = pie(data);

g.selectAll("path")
  .data(arcs)
  .join("path")
  .attr("d", arcPath)
  .attr("fill", d => color(d.data.category));

g.selectAll("text")
  .data(arcs)
  .join("text")
  .attr("transform", d => {
    const midAngle = (d.startAngle + d.endAngle) / 2;
    const x = Math.sin(midAngle) * 90;
    const y = -Math.cos(midAngle) * 90;
    return `translate(${x},${y})`;
  })
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "middle")
  .attr("fill", d => color(d.data.category))
  .style("font-size", "11px")
  .style("font-family", "sans-serif")
  .text(d => d.data.category);
