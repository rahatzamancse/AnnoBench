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

  const cylinders = [...new Set(data.map(d => d.Cylinders))].sort();
  const colorScale = d3.scaleOrdinal()
    .domain(cylinders)
    .range(d3.schemeTableau10);

  const xScale = d3.scaleLinear()
    .domain(d3.extent(data, d => +d.Horsepower))
    .range([0, width])
    .nice();

  const yScale = d3.scaleLinear()
    .domain(d3.extent(data, d => +d.Miles_per_Gallon))
    .range([height, 0])
    .nice();

  // Initial brush selection: Horsepower [55,160], MPG [13,37]
  const brushX0 = xScale(55);
  const brushX1 = xScale(160);
  const brushY0 = yScale(37);
  const brushY1 = yScale(13);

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

  // Brush background rectangle
  g.append("rect")
    .attr("x", brushX0)
    .attr("y", brushY0)
    .attr("width", brushX1 - brushX0)
    .attr("height", brushY1 - brushY0)
    .attr("fill", "#333")
    .attr("fill-opacity", 0.125);

  // Points - colored if inside brush, grey if outside
  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => xScale(+d.Horsepower))
    .attr("cy", d => yScale(+d.Miles_per_Gallon))
    .attr("r", 3)
    .attr("fill", "transparent")
    .attr("stroke", d => {
      const hp = +d.Horsepower;
      const mpg = +d.Miles_per_Gallon;
      if (hp >= 55 && hp <= 160 && mpg >= 13 && mpg <= 37) {
        return colorScale(d.Cylinders);
      }
      return "grey";
    })
    .attr("opacity", 0.7);

  // Brush border
  g.append("rect")
    .attr("x", brushX0)
    .attr("y", brushY0)
    .attr("width", brushX1 - brushX0)
    .attr("height", brushY1 - brushY0)
    .attr("fill", "transparent")
    .attr("stroke", "white");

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

  cylinders.forEach((cyl, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${15 + i * 18})`);
    row.append("circle")
      .attr("r", 5)
      .attr("fill", "transparent")
      .attr("stroke", colorScale(cyl))
      .attr("opacity", 0.7);
    row.append("text")
      .attr("x", 10)
      .attr("dy", "0.35em")
      .attr("font-size", "11px")
      .text(cyl);
  });
})();
