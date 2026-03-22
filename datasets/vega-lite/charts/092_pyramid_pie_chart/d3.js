const width = 300;
const height = 300;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 180)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${width / 2 + padding},${height / 2 + padding})`);

const data = [
  {category: "Sky", value: 75, order: 3},
  {category: "Shady side of a pyramid", value: 10, order: 1},
  {category: "Sunny side of a pyramid", value: 15, order: 2}
];

const color = d3.scaleOrdinal()
  .domain(["Sky", "Shady side of a pyramid", "Sunny side of a pyramid"])
  .range(["#416D9D", "#674028", "#DEAC58"]);

const sorted = [...data].sort((a, b) => a.order - b.order);

const totalValue = d3.sum(sorted, d => d.value);
const thetaStart = 2.35619449;
const thetaEnd = 8.639379797;
const thetaRange = thetaEnd - thetaStart;

let cumValue = 0;
const arcData = sorted.map(d => {
  const startAngle = thetaStart + (cumValue / totalValue) * thetaRange;
  cumValue += d.value;
  const endAngle = thetaStart + (cumValue / totalValue) * thetaRange;
  return { ...d, startAngle, endAngle };
});

const arc = d3.arc()
  .innerRadius(0)
  .outerRadius(80);

g.selectAll("path")
  .data(arcData)
  .join("path")
  .attr("d", d => arc({ startAngle: d.startAngle, endAngle: d.endAngle }))
  .attr("fill", d => color(d.category));

const legendG = svg.append("g")
  .attr("transform", `translate(${200 + padding}, ${80 + padding})`);

const categories = ["Sky", "Shady side of a pyramid", "Sunny side of a pyramid"];
categories.forEach((cat, i) => {
  const row = legendG.append("g")
    .attr("transform", `translate(0, ${i * 18})`);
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
