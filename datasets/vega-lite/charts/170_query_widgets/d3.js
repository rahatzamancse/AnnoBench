const svg = d3.select("body").append("svg");

const padding = 5;
const width = 300;
const height = 300;

svg.attr("width", width + padding * 2 + 100)
  .attr("height", height + padding * 2 + 50)
  .style("background", "white");

const g = svg.append("g").attr("transform", `translate(${padding + 45},${padding + 5})`);

(async () => {
  const rawData = await d3.json("../../data/cars.json");
  const data = rawData.filter(d =>
    d.Horsepower != null && isFinite(+d.Horsepower) &&
    d.Miles_per_Gallon != null && isFinite(+d.Miles_per_Gallon)
  );

  const origins = [...new Set(data.map(d => d.Origin))].sort();
  const colorScale = d3.scaleOrdinal().domain(origins).range(d3.schemeCategory10);

  const xScale = d3.scaleLinear()
    .domain(d3.extent(data, d => +d.Horsepower))
    .range([0, width])
    .nice();

  const yScale = d3.scaleLinear()
    .domain(d3.extent(data, d => +d.Miles_per_Gallon))
    .range([height, 0])
    .nice();

  // Grid
  g.append("g")
    .call(d3.axisLeft(yScale).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .selectAll("line").attr("stroke", "#ddd");
  g.selectAll(".domain").remove();
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xScale).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
    .selectAll("line").attr("stroke", "#ddd");
  g.selectAll(".domain").remove();

  // All points as colored circles (default/unselected state shows all)
  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => xScale(+d.Horsepower))
    .attr("cy", d => yScale(+d.Miles_per_Gallon))
    .attr("r", Math.sqrt(64 / Math.PI))
    .attr("fill", d => colorScale(d.Origin))
    .attr("opacity", 0.7);

  // X axis
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xScale).ticks(Math.ceil(width / 40)));

  g.append("text")
    .attr("x", width / 2)
    .attr("y", height + 35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Horsepower");

  // Y axis
  g.append("g")
    .call(d3.axisLeft(yScale).ticks(Math.ceil(height / 40)));

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Miles_per_Gallon");

  // Legend
  const legend = g.append("g").attr("transform", `translate(${width + 15}, 0)`);
  legend.append("text")
    .attr("font-weight", "bold")
    .attr("font-size", "11px")
    .text("Origin");

  origins.forEach((origin, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${15 + i * 18})`);
    row.append("circle")
      .attr("r", 5)
      .attr("fill", colorScale(origin))
      .attr("opacity", 0.7);
    row.append("text")
      .attr("x", 10)
      .attr("dy", "0.35em")
      .attr("font-size", "11px")
      .text(origin);
  });
})();
