(async () => {
  const raw = await d3.csv("../../data/seattle-weather.csv");
  const data = raw.filter(d => d.precipitation != null && isFinite(+d.precipitation))
    .map(d => ({ precipitation: +d.precipitation }));

  const width = 300;
  const height = 20;
  const padding = 5;
  const margin = { top: 5, right: 5, bottom: 35, left: 5 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right + padding * 2)
    .attr("height", height + margin.top + margin.bottom + padding * 2)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left + padding},${margin.top + padding})`);

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.precipitation)]).nice()
    .range([0, width]);

  const tickCount = Math.ceil(width / 40);

  g.append("g")
    .call(d3.axisBottom(x).ticks(tickCount).tickSize(height).tickFormat(() => ""))
    .attr("transform", "translate(0,0)")
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("line.tick-mark")
    .data(data)
    .join("line")
    .attr("x1", d => x(d.precipitation))
    .attr("x2", d => x(d.precipitation))
    .attr("y1", height * 0.5 - height * 0.75 / 2)
    .attr("y2", height * 0.5 + height * 0.75 / 2)
    .attr("stroke", "#4c78a8")
    .attr("stroke-width", 1)
    .attr("opacity", 0.7);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(tickCount))
    .append("text")
    .attr("x", width / 2).attr("y", 28)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("precipitation");
})();
