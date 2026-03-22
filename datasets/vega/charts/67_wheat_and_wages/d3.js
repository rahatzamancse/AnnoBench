const width = 900;
const height = 465;
const padding = 5;
const margin = { top: 20, right: 50, bottom: 30, left: 20 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const [wheat, monarchs] = await Promise.all([
    d3.json("../../data/wheat.json"),
    d3.json("../../data/monarchs.json")
  ]);

  wheat.forEach(d => d.year = +d.year);
  const wheatFiltered = wheat.filter(d => d.wages != null);

  monarchs.forEach(d => {
    d.offset = ((!d.commonwealth && d.index % 2) ? -1 : 1) * 2 + 95;
  });

  const x = d3.scaleLinear()
    .domain([1565, 1825])
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(wheat, d => d.wheat)])
    .range([height, 0]);

  const colorScale = d3.scaleOrdinal()
    .domain([false, undefined, true])
    .range(["black", "black", "white"]);

  // Bottom axis
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(d3.format("04d")));

  // Right axis with grid
  g.append("g")
    .attr("transform", `translate(${width + 5},0)`)
    .call(d3.axisRight(y)
      .ticks(5)
      .tickSize(0))
    .call(g => g.select(".domain").remove())
    .selectAll("text")
    .attr("font-style", "italic");

  // Grid lines
  const yTicks = y.ticks(5);
  yTicks.forEach(v => {
    g.append("line")
      .attr("x1", 0).attr("x2", width)
      .attr("y1", y(v)).attr("y2", y(v))
      .attr("stroke", "#fff")
      .attr("stroke-width", 1)
      .attr("stroke-opacity", 0.25);
  });

  // Wheat bars
  const barWidth = 17;
  g.selectAll(".wheat-bar")
    .data(wheat)
    .join("rect")
    .attr("class", "wheat-bar")
    .attr("x", d => x(d.year))
    .attr("width", barWidth)
    .attr("y", d => y(d.wheat))
    .attr("height", d => height - y(d.wheat))
    .attr("fill", "#aaa")
    .attr("stroke", "#5d5d5d")
    .attr("stroke-width", 0.25);

  // Wages area
  g.append("path")
    .datum(wheatFiltered)
    .attr("fill", "#B3D9E6")
    .attr("fill-opacity", 0.8)
    .attr("d", d3.area()
      .x(d => x(d.year))
      .y0(height)
      .y1(d => y(d.wages)));

  // Wages line (red thick)
  g.append("path")
    .datum(wheatFiltered)
    .attr("fill", "none")
    .attr("stroke", "#ff7e79")
    .attr("stroke-width", 3)
    .attr("d", d3.line()
      .x(d => x(d.year))
      .y(d => y(d.wages)));

  // Wages line (black thin overlay)
  g.append("path")
    .datum(wheatFiltered)
    .attr("fill", "none")
    .attr("stroke", "#000")
    .attr("stroke-width", 1)
    .attr("d", d3.line()
      .x(d => x(d.year))
      .y(d => y(d.wages)));

  // Monarch rects
  const monarchRects = g.selectAll(".monarch-rect")
    .data(monarchs)
    .join("rect")
    .attr("class", "monarch-rect")
    .attr("x", d => x(d.start))
    .attr("width", d => x(d.end) - x(d.start))
    .attr("y", d => y(d.offset))
    .attr("height", d => Math.abs(y(95) - y(d.offset)))
    .attr("fill", d => d.commonwealth ? "white" : "black")
    .attr("stroke", "#000")
    .attr("stroke-width", 2);

  // Monarch name labels
  monarchs.forEach(d => {
    const rectX = x(d.start);
    const rectW = x(d.end) - x(d.start);
    const rectY2 = y(d.offset);

    g.append("text")
      .attr("x", rectX + rectW / 2)
      .attr("y", rectY2 + 14)
      .attr("text-anchor", "middle")
      .attr("fill", "black")
      .attr("font-family", "Helvetica Neue, Arial")
      .attr("font-size", 10)
      .attr("font-style", "italic")
      .text(d.name);
  });
})();
