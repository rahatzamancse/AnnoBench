const sourceData = [
  {Species: "Adelie", lower: 2850, q1: 3350, median: 3700, q3: 4000, upper: 4775, outliers: []},
  {Species: "Chinstrap", lower: 2700, q1: 3487.5, median: 3700, q3: 3950, upper: 4800, outliers: [2700, 4800]},
  {Species: "Gentoo", lower: 3950, q1: 4700, median: 5000, q3: 5500, upper: 6300, outliers: []}
];

const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

const outlierData = [];
sourceData.forEach(d => {
  d.outliers.forEach(v => { outlierData.push({Species: d.Species, value: v}); });
});

const species = sourceData.map(d => d.Species).sort();
const colorScale = d3.scaleOrdinal().domain(species).range(categoryColors);

const yStep = 20;
const width = 300;
const n = species.length;
const height = yStep * n;
const margin = {top: 25, right: 20, bottom: 35, left: 80};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

svg.append("text")
  .attr("x", margin.left + width / 2)
  .attr("y", 16)
  .attr("text-anchor", "middle")
  .style("font-size", "13px")
  .style("font-weight", "bold")
  .text("Body Mass of Penguin Species (g)");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const allVals = [
  ...sourceData.flatMap(d => [d.lower, d.upper, d.q1, d.q3, d.median]),
  ...outlierData.map(d => d.value)
];

const x = d3.scaleLinear()
  .domain(d3.extent(allVals)).nice()
  .range([0, width]);

const y = d3.scaleBand()
  .domain(species)
  .range([0, height])
  .paddingInner(0)
  .paddingOuter(0);

g.append("g")
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

const boxHeight = 14;
const cy = d => y(d.Species) + y.bandwidth() / 2;

g.selectAll(".whisker")
  .data(sourceData)
  .join("line")
  .attr("stroke", "black")
  .attr("x1", d => x(d.lower))
  .attr("x2", d => x(d.upper))
  .attr("y1", d => cy(d))
  .attr("y2", d => cy(d));

g.selectAll(".box")
  .data(sourceData)
  .join("rect")
  .attr("fill", d => colorScale(d.Species))
  .attr("x", d => x(d.q1))
  .attr("y", d => cy(d) - boxHeight / 2)
  .attr("width", d => x(d.q3) - x(d.q1))
  .attr("height", boxHeight);

g.selectAll(".median-line")
  .data(sourceData)
  .join("rect")
  .attr("fill", "white")
  .attr("opacity", 0.7)
  .attr("x", d => x(d.median) - 0.5)
  .attr("y", d => cy(d) - boxHeight / 2)
  .attr("width", 1)
  .attr("height", boxHeight);

g.selectAll(".outlier")
  .data(outlierData)
  .join("circle")
  .attr("fill", "transparent")
  .attr("stroke", "#4c78a8")
  .attr("opacity", 0.7)
  .attr("cx", d => x(d.value))
  .attr("cy", d => {
    const sp = sourceData.find(s => s.Species === d.Species);
    return y(d.Species) + y.bandwidth() / 2;
  })
  .attr("r", Math.sqrt(20 / Math.PI));

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px"));

g.append("g")
  .call(d3.axisLeft(y))
  .call(g => g.selectAll("text").style("font-size", "11px"));
