const svg = d3.select("body").append("svg")
  .attr("width", 810)
  .attr("height", 510)
  .style("background", "white");

(async () => {
  const raw = await d3.json("../../data/gapminder.json");

  const padding = 5, width = 800, height = 500;
  const margin = { top: 10, right: 120, bottom: 40, left: 50 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
  const g = svg.append("g").attr("transform", `translate(${padding + margin.left},${padding + margin.top})`);

  const defaultYear = 1955;

  const regions = [
    { id: 0, name: "South Asia" },
    { id: 1, name: "Europe & Central Asia" },
    { id: 2, name: "Sub-Saharan Africa" },
    { id: 3, name: "America" },
    { id: 4, name: "East Asia & Pacific" },
    { id: 5, name: "Middle East & North Africa" }
  ];
  const regionMap = new Map(regions.map(r => [r.id, r.name]));

  const allData = raw.map(d => ({ ...d, regionName: regionMap.get(d.cluster) || "Unknown" }));
  const yearData = allData.filter(d => d.year === defaultYear && isFinite(+d.fertility) && isFinite(+d.life_expect));

  const x = d3.scaleLinear().domain([0, 9]).range([0, plotW]);
  const y = d3.scaleLinear().domain([20, 85]).range([plotH, 0]);

  const regionNames = [...new Set(yearData.map(d => d.regionName))].sort();
  const color = d3.scaleOrdinal().domain(regionNames).range(d3.schemeCategory10);

  g.append("text")
    .attr("x", plotW / 2)
    .attr("y", plotH / 2)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "middle")
    .attr("font-size", 100)
    .attr("fill", "black")
    .attr("opacity", 0.06)
    .text(defaultYear);

  g.append("g").attr("transform", `translate(0,${plotH})`).call(d3.axisBottom(x).ticks(5));
  g.append("g").call(d3.axisLeft(y).ticks(5));
  g.append("text").attr("x", plotW / 2).attr("y", plotH + 35).attr("text-anchor", "middle").attr("font-size", 11).text("Fertility");
  g.append("text").attr("transform", "rotate(-90)").attr("x", -plotH / 2).attr("y", -35).attr("text-anchor", "middle").attr("font-size", 11).text("Life Expectancy");

  g.selectAll("circle")
    .data(yearData)
    .join("circle")
    .attr("cx", d => x(+d.fertility))
    .attr("cy", d => y(+d.life_expect))
    .attr("r", Math.sqrt(100 / Math.PI))
    .attr("fill", d => color(d.regionName))
    .attr("opacity", 0.9);

  const legend = g.append("g").attr("transform", `translate(${plotW + 15},0)`);
  legend.append("text").attr("font-size", 11).attr("font-weight", "bold").text("Region");
  regionNames.forEach((r, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${18 + i * 18})`);
    row.append("circle").attr("r", 5).attr("cx", 5).attr("fill", color(r)).attr("opacity", 0.9);
    row.append("text").attr("x", 15).attr("y", 4).attr("font-size", 9).text(r);
  });
})();
