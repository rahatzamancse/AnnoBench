const height = 300;
const margin = {top: 10, right: 120, bottom: 50, left: 60};
const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

(async () => {
  const raw = await d3.json("../../data/barley.json");

  const agg = d3.rollups(raw, v => d3.median(v, d => d.yield), d => d.site, d => d.year)
    .flatMap(([site, years]) =>
      years.map(([year, median_yield]) => ({site, year, median_yield}))
    );

  const sites = [...new Set(agg.map(d => d.site))].sort();
  const years = [...new Set(agg.map(d => d.year))].sort();

  const xStep = 50;
  const width = (years.length - 1 + 2 * 0.5) * xStep;

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scalePoint()
    .domain(years)
    .range([0, width])
    .padding(0.5);

  const y = d3.scaleLinear()
    .domain([0, d3.max(agg, d => d.median_yield)]).nice()
    .range([height, 0]);

  const color = d3.scaleOrdinal().domain(sites).range(categoryColors);

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const line = d3.line()
    .defined(d => d.median_yield != null && isFinite(d.median_yield))
    .x(d => x(d.year))
    .y(d => y(d.median_yield));

  const series = d3.groups(agg, d => d.site);

  series.forEach(([site, values]) => {
    g.append("path")
      .datum(values.sort((a, b) => String(a.year).localeCompare(String(b.year))))
      .attr("fill", "none")
      .attr("stroke", color(site))
      .attr("stroke-width", 2)
      .attr("d", line);
  });

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x))
    .call(g => g.selectAll("text")
      .style("font-size", "11px")
      .attr("text-anchor", "end")
      .attr("transform", "rotate(-90)")
      .attr("dx", "-0.5em").attr("dy", "-0.5em"))
    .append("text")
    .attr("x", width / 2).attr("y", 45)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("year");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Median of yield");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top + 10})`);

  sites.forEach((s, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${i * 20})`);
    row.append("line").attr("x1", 0).attr("x2", 15).attr("y1", 0).attr("y2", 0)
      .attr("stroke", color(s)).attr("stroke-width", 2);
    row.append("text").attr("x", 20).attr("y", 4).text(s).style("font-size", "11px");
  });

  legend.append("text").attr("y", -8).attr("font-weight", "bold").style("font-size", "11px").text("site");
})();
