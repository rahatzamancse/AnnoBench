const width = 300;
const height = 300;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 110)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${width / 2 + padding},${height / 2 + padding})`);

const data = [
  {category: 1, value: 4},
  {category: 2, value: 6},
  {category: 3, value: 10},
  {category: 4, value: 3},
  {category: 5, value: 7},
  {category: 6, value: 8}
];

const vegaCategory = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b"];

const color = d3.scaleOrdinal()
  .domain([1, 2, 3, 4, 5, 6])
  .range(vegaCategory);

const pie = d3.pie()
  .sort((a, b) => d3.ascending(a.category, b.category))
  .value(d => d.value);

const arc = d3.arc()
  .innerRadius(50)
  .outerRadius(Math.min(width, height) / 2);

g.selectAll("path")
  .data(pie(data))
  .join("path")
  .attr("d", arc)
  .attr("fill", d => color(d.data.category));

const legendG = svg.append("g")
  .attr("transform", `translate(${width + padding + 15}, ${height / 2 + padding - 60})`);

legendG.append("text")
  .attr("font-weight", "bold")
  .style("font-size", "12px")
  .style("font-family", "sans-serif")
  .text("category");

[1, 2, 3, 4, 5, 6].forEach((cat, i) => {
  const row = legendG.append("g")
    .attr("transform", `translate(0, ${18 + i * 18})`);
  row.append("circle")
    .attr("r", 5)
    .attr("cx", 5)
    .attr("fill", color(cat));
  row.append("text")
    .attr("x", 15)
    .attr("y", 4)
    .style("font-size", "11px")
    .style("font-family", "sans-serif")
    .text(cat);
});
