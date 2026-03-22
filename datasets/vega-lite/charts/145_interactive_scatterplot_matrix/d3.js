const svg = d3.select("body").append("svg");

const padding = 5;
const cellSize = 300;
const cellPadding = 20;
const fields = ["Miles_per_Gallon", "Horsepower", "Acceleration"];
const rows = ["Horsepower", "Acceleration", "Miles_per_Gallon"];
const cols = ["Miles_per_Gallon", "Acceleration", "Horsepower"];
const totalWidth = cellSize * 3 + cellPadding * 2 + 120;
const totalHeight = cellSize * 3 + cellPadding * 2;

svg.attr("width", totalWidth + padding * 2)
  .attr("height", totalHeight + padding * 2)
  .style("background", "white");

const g = svg.append("g").attr("transform", `translate(${padding},${padding})`);

const categoryColors = d3.scaleOrdinal()
  .range(d3.schemeCategory10);

(async () => {
  const rawData = await d3.json("../../data/cars.json");
  const data = rawData.filter(d =>
    d.Miles_per_Gallon != null && isFinite(+d.Miles_per_Gallon) &&
    d.Horsepower != null && isFinite(+d.Horsepower) &&
    d.Acceleration != null && isFinite(+d.Acceleration)
  );

  const origins = [...new Set(data.map(d => d.Origin))].sort();
  categoryColors.domain(origins);

  const xScales = {};
  const yScales = {};
  fields.forEach(f => {
    xScales[f] = d3.scaleLinear()
      .domain(d3.nice(...d3.extent(data, d => +d[f]), 10))
      .range([0, cellSize])
      .nice();
    yScales[f] = d3.scaleLinear()
      .domain(d3.nice(...d3.extent(data, d => +d[f]), 10))
      .range([cellSize, 0])
      .nice();
  });

  rows.forEach((rowField, ri) => {
    cols.forEach((colField, ci) => {
      const cx = ci * (cellSize + cellPadding);
      const cy = ri * (cellSize + cellPadding);
      const cell = g.append("g").attr("transform", `translate(${cx},${cy})`);

      cell.append("rect")
        .attr("width", cellSize)
        .attr("height", cellSize)
        .attr("fill", "none")
        .attr("stroke", "#ddd");

      const xScale = xScales[colField];
      const yScale = yScales[rowField];

      const cellData = data.filter(d =>
        d[colField] != null && isFinite(+d[colField]) &&
        d[rowField] != null && isFinite(+d[rowField])
      );

      cell.selectAll("circle")
        .data(cellData)
        .join("circle")
        .attr("cx", d => xScale(+d[colField]))
        .attr("cy", d => yScale(+d[rowField]))
        .attr("r", 3)
        .attr("fill", "transparent")
        .attr("stroke", d => categoryColors(d.Origin))
        .attr("opacity", 0.7);

      if (ri === 2) {
        cell.append("g")
          .attr("transform", `translate(0,${cellSize})`)
          .call(d3.axisBottom(xScale).ticks(Math.ceil(cellSize / 40)))
          .selectAll("text").style("font-size", "10px");

        cell.append("text")
          .attr("x", cellSize / 2)
          .attr("y", cellSize + 35)
          .attr("text-anchor", "middle")
          .style("font-size", "11px")
          .text(colField);
      }

      if (ci === 0) {
        cell.append("g")
          .call(d3.axisLeft(yScale).ticks(Math.ceil(cellSize / 40)))
          .selectAll("text").style("font-size", "10px");

        cell.append("text")
          .attr("transform", "rotate(-90)")
          .attr("x", -cellSize / 2)
          .attr("y", -35)
          .attr("text-anchor", "middle")
          .style("font-size", "11px")
          .text(rowField);
      }
    });
  });

  const legend = g.append("g")
    .attr("transform", `translate(${3 * (cellSize + cellPadding) + 10}, 0)`);

  legend.append("text")
    .attr("font-weight", "bold")
    .attr("font-size", "11px")
    .text("Origin");

  origins.forEach((origin, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0,${15 + i * 18})`);
    row.append("circle")
      .attr("r", 5)
      .attr("fill", "transparent")
      .attr("stroke", categoryColors(origin))
      .attr("opacity", 0.7);
    row.append("text")
      .attr("x", 10)
      .attr("dy", "0.35em")
      .attr("font-size", "11px")
      .text(origin);
  });
})();
