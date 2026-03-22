const chartSize = 380;
const layoutPadding = 70;
const padding = 5;
const numPoints = 1000;

const totalWidth = chartSize * 2 + layoutPadding + 80;
const totalHeight = chartSize + 80;

const svg = d3.select("body").append("svg")
  .attr("width", totalWidth)
  .attr("height", totalHeight)
  .style("background", "white");

const rng = d3.randomUniform(0, 1);
const points = [];
for (let i = 1; i <= numPoints; i++) {
  const x = rng();
  const y = rng();
  const inside = Math.hypot(x, y) <= 1;
  points.push({ i, x, y, inside });
}

let runningInside = 0;
const estimates = points.map(p => {
  if (p.inside) runningInside++;
  return { i: p.i, estimate: 4 * runningInside / p.i };
});

const piValue = Math.PI;
const lastEstimate = estimates[estimates.length - 1].estimate;

const leftG = svg.append("g")
  .attr("transform", `translate(50,40)`);

leftG.append("text")
  .attr("x", chartSize / 2).attr("y", -10)
  .attr("text-anchor", "middle").attr("font-size", 13).attr("font-weight", "bold")
  .text("In Points and Out Points");

const xScale1 = d3.scaleLinear().domain([0, 1]).range([0, chartSize]);
const yScale1 = d3.scaleLinear().domain([0, 1]).range([chartSize, 0]);

leftG.append("g").attr("transform", `translate(0,${chartSize})`).call(d3.axisBottom(xScale1).ticks(5));
leftG.append("g").call(d3.axisLeft(yScale1).ticks(5));

leftG.append("text")
  .attr("x", chartSize / 2).attr("y", chartSize + 35)
  .attr("text-anchor", "middle").attr("font-size", 11).text("x");
leftG.append("text")
  .attr("transform", `rotate(-90)`).attr("x", -chartSize / 2).attr("y", -35)
  .attr("text-anchor", "middle").attr("font-size", 11).text("y");

leftG.append("g")
  .selectAll("line.gridx")
  .data(xScale1.ticks(5))
  .join("line")
  .attr("x1", d => xScale1(d)).attr("x2", d => xScale1(d))
  .attr("y1", 0).attr("y2", chartSize)
  .attr("stroke", "#eee");

leftG.append("g")
  .selectAll("line.gridy")
  .data(yScale1.ticks(5))
  .join("line")
  .attr("x1", 0).attr("x2", chartSize)
  .attr("y1", d => yScale1(d)).attr("y2", d => yScale1(d))
  .attr("stroke", "#eee");

const arc = d3.arc()
  .innerRadius(chartSize)
  .outerRadius(chartSize)
  .startAngle(-Math.PI / 2)
  .endAngle(0);

leftG.append("path")
  .attr("d", arc())
  .attr("transform", `translate(0.5,${chartSize + 0.5})`)
  .attr("fill", "none")
  .attr("stroke", "#888")
  .attr("stroke-width", 1);

leftG.selectAll("circle.point")
  .data(points)
  .join("circle")
  .attr("cx", d => xScale1(d.x))
  .attr("cy", d => yScale1(d.y))
  .attr("r", 2)
  .attr("fill", d => d.inside ? "#003f5c" : "#ffa600")
  .attr("opacity", 0.6);

const rightG = svg.append("g")
  .attr("transform", `translate(${chartSize + layoutPadding + 50},40)`);

rightG.append("text")
  .attr("x", chartSize / 2).attr("y", -10)
  .attr("text-anchor", "middle").attr("font-size", 13).attr("font-weight", "bold")
  .text("π Estimate");

const xScale2 = d3.scaleLinear().domain([0, numPoints]).range([0, chartSize]);
const piExtent = d3.extent(estimates, d => d.estimate);
const yDomain = [Math.min(2, piExtent[0]), Math.max(4, piExtent[1])];
const yScale2 = d3.scaleLinear().domain(yDomain).nice().range([chartSize, 0]);

rightG.append("g").attr("transform", `translate(0,${chartSize})`).call(d3.axisBottom(xScale2).ticks(5));
rightG.append("g").call(d3.axisLeft(yScale2).ticks(5));

rightG.append("text")
  .attr("x", chartSize / 2).attr("y", chartSize + 35)
  .attr("text-anchor", "middle").attr("font-size", 11).text("Number of Points");
rightG.append("text")
  .attr("transform", `rotate(-90)`).attr("x", -chartSize / 2).attr("y", -35)
  .attr("text-anchor", "middle").attr("font-size", 11).text("Estimated π Value");

rightG.append("g")
  .selectAll("line.gridx")
  .data(xScale2.ticks(5))
  .join("line")
  .attr("x1", d => xScale2(d)).attr("x2", d => xScale2(d))
  .attr("y1", 0).attr("y2", chartSize)
  .attr("stroke", "#eee");

rightG.append("g")
  .selectAll("line.gridy")
  .data(yScale2.ticks(5))
  .join("line")
  .attr("x1", 0).attr("x2", chartSize)
  .attr("y1", d => yScale2(d)).attr("y2", d => yScale2(d))
  .attr("stroke", "#eee");

rightG.selectAll("circle.est")
  .data(estimates)
  .join("circle")
  .attr("cx", d => xScale2(d.i))
  .attr("cy", d => yScale2(d.estimate))
  .attr("r", 1.5)
  .attr("fill", "#4c78a8")
  .attr("opacity", 0.7);

rightG.append("line")
  .attr("x1", 0).attr("x2", chartSize)
  .attr("y1", yScale2(piValue)).attr("y2", yScale2(piValue))
  .attr("stroke", "darkgrey");

rightG.append("text")
  .attr("x", 10).attr("y", yScale2(piValue) - 5)
  .attr("font-size", 11).attr("fill", "black")
  .text("Real PI: 3.1415...");

rightG.append("text")
  .attr("x", chartSize - 5).attr("y", yScale2(lastEstimate) - 5)
  .attr("text-anchor", "end")
  .attr("font-size", 11).attr("fill", "black")
  .text(`Estimate: ${lastEstimate.toFixed(3)}`);
