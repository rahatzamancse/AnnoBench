const width = 300;
const yStep = 20;
const data = [
  {build: 1, result: "PASSED"}, {build: 2, result: "PASSED"},
  {build: 3, result: "FAILED"}, {build: 4, result: "FAILED"},
  {build: 5, result: "SKIPPED"}, {build: 6, result: "PASSED"},
  {build: 7, result: "PASSED"}, {build: 8, result: "FAILED"},
  {build: 9, result: "PASSED"}, {build: 10, result: "PASSED"},
  {build: 11, result: "SKIPPED"}, {build: 12, result: "PASSED"},
  {build: 13, result: "PASSED"}, {build: 14, result: "FAILED"},
  {build: 15, result: "PASSED"}, {build: 16, result: "SKIPPED"}
];

const results = [...new Set(data.map(d => d.result))].sort();
const height = results.length * yStep;
const margin = {top: 10, right: 20, bottom: 35, left: 60};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.build)]).nice()
  .range([0, width]);

const y = d3.scalePoint()
  .domain(results)
  .range([0, height])
  .padding(0.5);

g.append("g")
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
  .attr("transform", `translate(0,${height})`)
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

const sorted = [...data].sort((a, b) => a.build - b.build);

const line = d3.line()
  .defined(d => d.build != null && isFinite(d.build))
  .x(d => x(d.build))
  .y(d => y(d.result));

g.append("path")
  .datum(sorted)
  .attr("fill", "none")
  .attr("stroke", "#4c78a8")
  .attr("stroke-width", 2)
  .attr("d", line);

g.selectAll(".point")
  .data(data.filter(d => d.build != null && isFinite(d.build)))
  .enter().append("circle")
  .attr("cx", d => x(d.build))
  .attr("cy", d => y(d.result))
  .attr("r", 4)
  .attr("fill", "#4c78a8");

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("x", width / 2).attr("y", 30)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("build");

g.append("g")
  .call(d3.axisLeft(y))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2).attr("y", -45)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("result");
