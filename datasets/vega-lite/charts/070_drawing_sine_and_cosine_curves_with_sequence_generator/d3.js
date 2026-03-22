const width = 300;
const height = 150;
const margin = {top: 10, right: 100, bottom: 35, left: 40};
const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const data = [];
for (let xVal = 0; xVal < 12.7; xVal += 0.1) {
  data.push({x: xVal, key: "cos(x)", value: Math.cos(xVal)});
  data.push({x: xVal, key: "sin(x)", value: Math.sin(xVal)});
}

const keys = ["cos(x)", "sin(x)"];
const color = d3.scaleOrdinal().domain(keys).range(categoryColors);

const x = d3.scaleLinear()
  .domain(d3.extent(data, d => d.x)).nice()
  .range([0, width]);

const y = d3.scaleLinear()
  .domain(d3.extent(data, d => d.value)).nice()
  .range([height, 0]);

g.append("g")
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
  .attr("transform", `translate(0,${height})`)
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

const line = d3.line()
  .defined(d => d.x != null && d.value != null)
  .x(d => x(d.x))
  .y(d => y(d.value));

const series = d3.groups(data, d => d.key);
series.forEach(([key, values]) => {
  g.append("path")
    .datum(values.sort((a, b) => a.x - b.x))
    .attr("fill", "none")
    .attr("stroke", color(key))
    .attr("stroke-width", 2)
    .attr("d", line);
});

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("x", width / 2).attr("y", 30)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("x");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2).attr("y", -28)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("value");

const legend = svg.append("g")
  .attr("transform", `translate(${margin.left + width + 15},${margin.top + 10})`);

keys.forEach((k, i) => {
  const row = legend.append("g").attr("transform", `translate(0,${i * 20})`);
  row.append("line").attr("x1", 0).attr("x2", 15).attr("y1", 0).attr("y2", 0)
    .attr("stroke", color(k)).attr("stroke-width", 2);
  row.append("text").attr("x", 20).attr("y", 4).text(k).style("font-size", "11px");
});
