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
    d.Miles_per_Gallon != null && isFinite(+d.Miles_per_Gallon) &&
    d.Cylinders != null && isFinite(+d.Cylinders)
  );

  // Initial zoomed domain from the spec
  const xScale = d3.scaleLinear().domain([75, 150]).range([0, width]);
  const yScale = d3.scaleLinear().domain([20, 40]).range([height, 0]);

  const sizeScale = d3.scaleLinear()
    .domain(d3.extent(data, d => +d.Cylinders))
    .range([4, 361]);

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

  // Clip path
  g.append("defs").append("clipPath")
    .attr("id", "chart-clip")
    .append("rect")
    .attr("width", width)
    .attr("height", height);

  const plotArea = g.append("g").attr("clip-path", "url(#chart-clip)");

  // Circles sized by Cylinders
  plotArea.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => xScale(+d.Horsepower))
    .attr("cy", d => yScale(+d.Miles_per_Gallon))
    .attr("r", d => Math.sqrt(sizeScale(+d.Cylinders) / Math.PI))
    .attr("fill", "#4c78a8")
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
    .text("Cylinders");

  const legendValues = [3, 4, 5, 6, 8];
  legendValues.forEach((val, i) => {
    const r = Math.sqrt(sizeScale(val) / Math.PI);
    const row = legend.append("g").attr("transform", `translate(0,${20 + i * 25})`);
    row.append("circle")
      .attr("r", r)
      .attr("fill", "#4c78a8")
      .attr("opacity", 0.7)
      .attr("stroke", "transparent");
    row.append("text")
      .attr("x", 15)
      .attr("dy", "0.35em")
      .attr("font-size", "11px")
      .text(val);
  });
})();
