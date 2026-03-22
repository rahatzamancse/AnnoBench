const width = 800;
const height = 500;
const padding = 5;
const margin = { top: 30, right: 30, bottom: 40, left: 50 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const alignMap = { left: "end", right: "start", top: "middle", bottom: "middle" };
const baseMap = { left: "middle", right: "middle", top: "auto", bottom: "hanging" };
const dxMap = { left: -7, right: 6, top: 0, bottom: 0 };
const dyMap = { left: 1, right: 1, top: -5, bottom: 6 };

(async () => {
  const data = await d3.json("../../data/driving.json");

  const x = d3.scaleLinear()
    .domain(d3.extent(data, d => d.miles)).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(data, d => d.gas)).nice()
    .range([height, 0]);

  // Top axis with grid
  g.append("g")
    .call(d3.axisTop(x).ticks(5))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line")
      .clone()
      .attr("y2", height)
      .attr("stroke", "#ddd")
      .attr("stroke-opacity", 0.7))
    .call(g => g.selectAll(".tick line:first-of-type").remove())
    .selectAll("text")
    .attr("font-size", 12)
    .attr("font-weight", "bold");

  // Bottom axis (title only)
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(0).tickSize(0))
    .call(g => g.select(".domain").remove())
    .append("text")
    .attr("x", width / 2)
    .attr("y", 35)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .attr("font-size", 12)
    .text("Miles driven per capita each year");

  // Left axis with grid
  g.append("g")
    .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format("$.2f")))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line")
      .clone()
      .attr("x2", width)
      .attr("stroke", "#ddd")
      .attr("stroke-opacity", 0.7))
    .call(g => g.selectAll(".tick line:first-of-type").remove())
    .selectAll("text")
    .attr("font-size", 12)
    .attr("font-weight", "bold");

  // Right axis (title only)
  g.append("g")
    .attr("transform", `translate(${width},0)`)
    .call(d3.axisRight(y).ticks(0).tickSize(0))
    .call(g => g.select(".domain").remove())
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .attr("font-size", 12)
    .text("Price of a gallon of gasoline (adjusted for inflation)");

  // Connected line (cardinal interpolation)
  g.append("path")
    .datum(data)
    .attr("fill", "none")
    .attr("stroke", "#000")
    .attr("stroke-width", 3)
    .attr("d", d3.line()
      .curve(d3.curveCardinal)
      .x(d => x(d.miles))
      .y(d => y(d.gas)));

  // Circles
  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.miles))
    .attr("cy", d => y(d.gas))
    .attr("r", 3.5)
    .attr("fill", "#fff")
    .attr("stroke", "#000")
    .attr("stroke-width", 1);

  // Year labels
  g.selectAll(".year-label")
    .data(data)
    .join("text")
    .attr("class", "year-label")
    .attr("x", d => x(d.miles) + (dxMap[d.side] || 0))
    .attr("y", d => y(d.gas) + (dyMap[d.side] || 0))
    .attr("text-anchor", d => alignMap[d.side] || "middle")
    .attr("dominant-baseline", d => baseMap[d.side] || "auto")
    .attr("font-size", 10)
    .attr("fill", "#000")
    .text(d => d.year);
})();
