const svg = d3.select("body").append("svg")
  .attr("width", 310)
  .attr("height", 310)
  .style("background", "white");

(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Horsepower != null && d.Miles_per_Gallon != null && isFinite(+d.Horsepower) && isFinite(+d.Miles_per_Gallon));

  const width = 300, height = 300, padding = 5;
  const margin = { top: 10, right: 10, bottom: 35, left: 45 };
  const g = svg.append("g").attr("transform", `translate(${padding + margin.left},${padding + margin.top})`);
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const x = d3.scaleLinear().domain([0, d3.max(data, d => +d.Horsepower)]).nice().range([0, plotW]);
  const y = d3.scaleLinear().domain([0, d3.max(data, d => +d.Miles_per_Gallon)]).nice().range([plotH, 0]);

  g.append("g").attr("transform", `translate(0,${plotH})`).call(d3.axisBottom(x).ticks(plotW / 40));
  g.append("g").call(d3.axisLeft(y).ticks(plotH / 40));
  g.append("text").attr("x", plotW / 2).attr("y", plotH + 30).attr("text-anchor", "middle").attr("font-size", 11).text("Horsepower");
  g.append("text").attr("transform", "rotate(-90)").attr("x", -plotH / 2).attr("y", -35).attr("text-anchor", "middle").attr("font-size", 11).text("Miles_per_Gallon");

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(+d.Horsepower))
    .attr("cy", d => y(+d.Miles_per_Gallon))
    .attr("r", 3)
    .attr("fill", "transparent")
    .attr("stroke", "#4c78a8")
    .attr("opacity", 0.8);
})();
