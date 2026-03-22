const width = 200;
const height = 200;
const padding = 30;
const innerRadius = 60;
const outerRadius = 100;
const labelFontSize = 12;
const labelHeight = labelFontSize;

const svg = d3.select("body").append("svg")
  .attr("width", 420)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${110},${padding})`);

const cx = width / 2;
const cy = height / 2;

const data = [
  {id: "United States", value: 1},
  {id: "France", value: 1},
  {id: "Germany", value: 1},
  {id: "Italy", value: 1},
  {id: "UK", value: 1},
  {id: "Canada", value: 10},
  {id: "China", value: 3},
  {id: "India", value: 7},
  {id: "Argentina", value: 8}
];

const category20 = [
  "#1f77b4", "#aec7e8", "#ff7f0e", "#ffbb78", "#2ca02c", "#98df8a",
  "#d62728", "#ff9896", "#9467bd", "#c5b0d5", "#8c564b", "#c49c94",
  "#e377c2", "#f7b6d2", "#7f7f7f", "#c7c7c7", "#bcbd22", "#dbdb8d",
  "#17becf", "#9edae5"
];

const color = d3.scaleOrdinal()
  .domain(data.map(d => d.id))
  .range(category20);

const pie = d3.pie()
  .value(d => d.value)
  .sort(null);

const arc = d3.arc()
  .innerRadius(innerRadius)
  .outerRadius(outerRadius);

const pieData = pie(data);

g.selectAll(".arc")
  .data(pieData)
  .join("path")
  .attr("d", arc)
  .attr("fill", d => color(d.data.id))
  .attr("stroke", "white")
  .attr("transform", `translate(${cx},${cy})`);

const labelData = pieData.map(d => {
  const midAngle = (d.startAngle + d.endAngle) / 2;
  const middleAngle = midAngle - Math.PI / 2;
  const side = midAngle <= Math.PI ? "right" : "left";

  const x1 = outerRadius * Math.cos(middleAngle) + cx;
  const y1 = outerRadius * Math.sin(middleAngle) + cy;
  const x2 = (outerRadius + 10) * Math.cos(middleAngle) + cx;
  const y2 = (outerRadius + 10) * Math.sin(middleAngle) + cy;
  const x3 = side === "right" ? outerRadius + cx + 20 : cx - outerRadius - 20;
  const x4 = side === "right" ? outerRadius + cx + 25 : cx - outerRadius - 25;

  return { ...d, side, x1, y1, x2, y2, x3, x4, y4: y2 };
});

function resolveOverlaps(labels) {
  labels.sort((a, b) => a.y2 - b.y2);
  for (let i = 0; i < labels.length; i++) {
    if (i === 0) {
      labels[i].y4 = labels[i].y2;
    } else {
      labels[i].y4 = Math.max(labels[i].y2, labels[i - 1].y4 + labelHeight);
    }
  }
}

const rightLabels = labelData.filter(d => d.side === "right");
const leftLabels = labelData.filter(d => d.side === "left");
resolveOverlaps(rightLabels);
resolveOverlaps(leftLabels);

const allLabels = [...rightLabels, ...leftLabels];

g.selectAll(".leader")
  .data(allLabels)
  .join("path")
  .attr("d", d => `M ${d.x1} ${d.y1} L ${d.x2} ${d.y2} H ${d.x3} L ${d.x4} ${d.y4}`)
  .attr("stroke", "grey")
  .attr("stroke-width", 1)
  .attr("fill", "none")
  .attr("opacity", 0.7);

g.selectAll(".label")
  .data(allLabels)
  .join("text")
  .attr("x", d => d.x4)
  .attr("y", d => d.y4)
  .attr("dx", d => d.side === "left" ? -3 : 3)
  .attr("text-anchor", d => d.side === "left" ? "end" : "start")
  .attr("dominant-baseline", "middle")
  .attr("fill", "black")
  .attr("opacity", 0.6)
  .attr("font-size", labelFontSize)
  .text(d => d.data.id);
