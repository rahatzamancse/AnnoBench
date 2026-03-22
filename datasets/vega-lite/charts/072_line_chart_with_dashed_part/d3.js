const sourceData = [
  {a: "A", b: 28, predicted: false},
  {a: "B", b: 55, predicted: false},
  {a: "D", b: 91, predicted: false},
  {a: "E", b: 81, predicted: false},
  {a: "E", b: 81, predicted: true},
  {a: "G", b: 19, predicted: true},
  {a: "H", b: 87, predicted: true}
];

const categories = [...new Set(sourceData.map(d => d.a))].sort();
const xStep = 20;
const height = 300;
const xWidth = (categories.length - 1 + 2 * 0.5) * xStep;
const margin = {top: 10, right: 120, bottom: 50, left: 40};

const dashScale = d3.scaleOrdinal()
  .domain([false, true])
  .range(["1,0", "4,2"]);

const svg = d3.select("body").append("svg")
  .attr("width", xWidth + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scalePoint()
  .domain(categories)
  .range([0, xWidth])
  .padding(0.5);

const y = d3.scaleLinear()
  .domain([0, d3.max(sourceData, d => d.b)]).nice()
  .range([height, 0]);

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-xWidth).tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

const line = d3.line()
  .defined(d => isFinite(d.b))
  .x(d => x(d.a))
  .y(d => y(d.b));

const series = d3.groups(sourceData, d => d.predicted);

series.forEach(([predicted, values]) => {
  g.append("path")
    .datum(values)
    .attr("fill", "none")
    .attr("stroke", "#4c78a8")
    .attr("stroke-width", 2)
    .attr("stroke-dasharray", dashScale(predicted))
    .attr("d", line);
});

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x))
  .call(g => g.selectAll("text")
    .style("font-size", "11px")
    .attr("text-anchor", "end")
    .attr("transform", "rotate(-90)")
    .attr("dx", "-0.5em").attr("dy", "-0.5em"))
  .append("text")
  .attr("x", xWidth / 2).attr("y", 45)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("a");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2).attr("y", -28)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("b");

const legend = svg.append("g")
  .attr("transform", `translate(${margin.left + xWidth + 15},${margin.top + 10})`);

legend.append("text").attr("font-weight", "bold").style("font-size", "11px").text("predicted");

[false, true].forEach((p, i) => {
  const row = legend.append("g").attr("transform", `translate(0,${(i + 1) * 18})`);
  row.append("line").attr("x1", 0).attr("x2", 20).attr("y1", 0).attr("y2", 0)
    .attr("stroke", "#4c78a8").attr("stroke-width", 2)
    .attr("stroke-dasharray", dashScale(p));
  row.append("text").attr("x", 25).attr("y", 4).text(String(p)).style("font-size", "10px");
});
