(async () => {
  const raw = await d3.json("../../data/countries.json");

  const targetCountries = ["China", "India", "United States", "Indonesia", "Brazil"];
  const targetYears = [1955, 2000];

  const filtered = raw.filter(d =>
    targetCountries.includes(d.country) && targetYears.includes(+d.year)
  );
  const data = filtered.filter(d => d.life_expect != null && isFinite(+d.life_expect));

  const width = 300;
  const padding = 5;
  const yStep = 20;
  const countries = [...new Set(data.map(d => d.country))].sort();
  const height = countries.length * yStep;
  const margin = { top: 10, right: 120, bottom: 35, left: 80 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right + padding * 2)
    .attr("height", height + margin.top + margin.bottom + padding * 2)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left + padding},${margin.top + padding})`);

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.life_expect)]).nice()
    .range([0, width]);

  const y = d3.scalePoint()
    .domain(countries)
    .range([0, height])
    .padding(0.5);

  const color = d3.scaleOrdinal()
    .domain([1955, 2000])
    .range(["#e6959c", "#911a24"]);

  const tickCount = Math.ceil(width / 40);

  g.append("g")
    .call(d3.axisBottom(x).ticks(tickCount).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const grouped = d3.group(filtered, d => d.country);
  grouped.forEach((points, country) => {
    const valid = points.filter(d => d.life_expect != null && isFinite(+d.life_expect));
    if (valid.length >= 2) {
      g.append("line")
        .attr("x1", x(+valid[0].life_expect))
        .attr("x2", x(+valid[1].life_expect))
        .attr("y1", y(country))
        .attr("y2", y(country))
        .attr("stroke", "#db646f")
        .attr("stroke-width", 1.5);
    }
  });

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(+d.life_expect))
    .attr("cy", d => y(d.country))
    .attr("r", Math.sqrt(100 / Math.PI))
    .attr("fill", d => color(+d.year))
    .attr("opacity", 1);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(tickCount))
    .append("text")
    .attr("x", width / 2).attr("y", 28)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Life Expectancy (years)");

  g.append("g")
    .call(d3.axisLeft(y).tickSize(0))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll("text").attr("x", -10))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -65)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Country");

  const legend = svg.append("g")
    .attr("transform", `translate(${width + margin.left + padding + 20},${margin.top + padding})`);

  legend.append("text")
    .attr("x", 0).attr("y", 0)
    .style("font-size", "11px").style("font-weight", "bold")
    .text("Year");

  [1955, 2000].forEach((yr, i) => {
    const ly = 18 + i * 18;
    legend.append("circle")
      .attr("cx", 5).attr("cy", ly)
      .attr("r", 5)
      .attr("fill", color(yr));
    legend.append("text")
      .attr("x", 15).attr("y", ly)
      .attr("dominant-baseline", "central")
      .style("font-size", "11px")
      .text(yr);
  });
})();
