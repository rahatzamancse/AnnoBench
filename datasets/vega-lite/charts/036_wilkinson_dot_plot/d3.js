const rawData = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 4, 4, 4];

const groupCounts = {};
const data = rawData.map(d => {
  groupCounts[d] = (groupCounts[d] || 0) + 1;
  return { data: d, id: groupCounts[d] };
});

const padding = 5;
const height = 100;
const xStep = 20;
const xDomain = [...new Set(data.map(d => d.data))].sort((a, b) => a - b);
const width = xDomain.length * xStep;
const yDomain = [...new Set(data.map(d => d.id))].sort((a, b) => b - a);

const margin = { top: 5, right: 5, bottom: 40, left: 5 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right + padding * 2)
  .attr("height", height + margin.top + margin.bottom + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left + padding},${margin.top + padding})`);

const x = d3.scalePoint()
  .domain(xDomain)
  .range([0, width])
  .padding(0.5);

const y = d3.scalePoint()
  .domain(yDomain)
  .range([0, height])
  .padding(0.5);

g.selectAll("circle")
  .data(data)
  .join("circle")
  .attr("cx", d => x(d.data))
  .attr("cy", d => y(d.id))
  .attr("r", Math.sqrt(20 / Math.PI))
  .attr("fill", "#4c78a8")
  .attr("opacity", 1);

const xAxis = d3.axisBottom(x);
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(xAxis)
  .call(g => g.selectAll(".tick text")
    .attr("text-anchor", "end")
    .attr("dominant-baseline", "central")
    .attr("transform", "rotate(-90)"))
  .append("text")
  .attr("x", width / 2).attr("y", 35)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("data");
