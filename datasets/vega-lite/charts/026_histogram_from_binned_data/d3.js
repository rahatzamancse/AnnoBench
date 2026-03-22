const data = [
  {bin_start: 8, bin_end: 10, count: 7},
  {bin_start: 10, bin_end: 12, count: 29},
  {bin_start: 12, bin_end: 14, count: 71},
  {bin_start: 14, bin_end: 16, count: 127},
  {bin_start: 16, bin_end: 18, count: 94},
  {bin_start: 18, bin_end: 20, count: 54},
  {bin_start: 20, bin_end: 22, count: 17},
  {bin_start: 22, bin_end: 24, count: 5}
];

const width = 300, height = 300;
const margin = {top: 10, right: 20, bottom: 35, left: 50};

const x = d3.scaleLinear()
  .domain([d3.min(data, d => d.bin_start), d3.max(data, d => d.bin_end)])
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.count)]).nice()
  .range([height, 0]);

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

g.append("g")
  .attr("class", "grid")
  .call(d3.axisLeft(y)
    .ticks(Math.ceil(height / 40))
    .tickSize(-width)
    .tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.selectAll(".bar")
  .data(data)
  .join("rect")
  .attr("x", d => x(d.bin_start) + 0.5)
  .attr("y", d => y(d.count))
  .attr("width", d => Math.max(0, x(d.bin_end) - x(d.bin_start) - 1))
  .attr("height", d => height - y(d.count))
  .attr("fill", "#4c78a8");

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
  .append("text")
  .attr("x", width / 2)
  .attr("y", 30)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("bin_start, bin_end");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2)
  .attr("y", -35)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("count");
