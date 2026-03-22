const data = [
  {startTime: "0", endTime: "8.33", residency: 0},
  {startTime: "8.33", endTime: "12.50", residency: 0},
  {startTime: "12.50", endTime: "16.67", residency: 31.17},
  {startTime: "16.67", endTime: "33.33", residency: 38.96},
  {startTime: "33.33", endTime: "50.00", residency: 6.49},
  {startTime: "50.00", endTime: "66.67", residency: 2.9},
  {startTime: "66.67", endTime: "83.33", residency: 2.6},
  {startTime: "83.33", endTime: "\u221e", residency: 16.88}
];

const filteredData = data.filter(d => d.residency > 0 && isFinite(d.residency));

const allTicks = [];
filteredData.forEach(d => {
  if (!allTicks.includes(d.startTime)) allTicks.push(d.startTime);
  if (!allTicks.includes(d.endTime)) allTicks.push(d.endTime);
});

const xStep = 40;
const height = 100;
const margin = {top: 30, right: 20, bottom: 30, left: 50};
const width = allTicks.length * xStep;

const x = d3.scalePoint()
  .domain(allTicks)
  .range([0, width])
  .padding(0);

const y = d3.scaleLinear()
  .domain([0, 100])
  .range([height, 0]);

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

svg.append("text")
  .attr("x", margin.left + width / 2)
  .attr("y", 18)
  .attr("text-anchor", "middle")
  .style("font-size", "13px")
  .style("font-family", "sans-serif")
  .text("Distribution of Frame Render Time (fps)");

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
  .data(filteredData)
  .join("rect")
  .attr("x", d => x(d.startTime))
  .attr("y", d => y(d.residency))
  .attr("width", d => x(d.endTime) - x(d.startTime))
  .attr("height", d => height - y(d.residency))
  .attr("fill", "#4c78a8");

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x)
    .tickFormat(v => {
      if (v === "\u221e") return "0";
      return d3.format("d")(1000 / +v);
    }))
  .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"));

g.append("g")
  .call(d3.axisLeft(y)
    .ticks(Math.ceil(height / 40))
    .tickFormat(d => d + "%"))
  .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"));
