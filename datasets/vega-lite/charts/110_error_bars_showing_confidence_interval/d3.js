(async () => {
  const raw = await d3.json("../../data/barley.json");

  const byVariety = d3.rollup(raw, v => {
    const vals = v.map(d => d.yield);
    const n = vals.length;
    const mean = d3.mean(vals);
    const stdev = d3.deviation(vals);
    const stderr = stdev / Math.sqrt(n);
    return {
      mean_yield: mean,
      lower_yield: mean - 1.96 * stderr,
      upper_yield: mean + 1.96 * stderr
    };
  }, d => d.variety);

  let plotData = Array.from(byVariety, ([variety, stats]) => ({variety, ...stats}))
    .filter(d => isFinite(d.lower_yield));
  plotData.sort((a, b) => d3.ascending(a.variety, b.variety));

  const yStep = 20;
  const width = 300;
  const n = plotData.length;
  const height = yStep * n;
  const margin = {top: 10, right: 20, bottom: 35, left: 100};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const allVals = [...plotData.map(d => d.lower_yield), ...plotData.map(d => d.upper_yield), ...plotData.map(d => d.mean_yield)];

  const x = d3.scaleLinear()
    .domain(d3.extent(allVals)).nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(plotData.map(d => d.variety))
    .range([0, height])
    .paddingInner(0)
    .paddingOuter(0);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll(".error-rule")
    .data(plotData)
    .join("line")
    .attr("stroke", "black")
    .attr("x1", d => x(d.lower_yield))
    .attr("x2", d => x(d.upper_yield))
    .attr("y1", d => y(d.variety) + y.bandwidth() / 2)
    .attr("y2", d => y(d.variety) + y.bandwidth() / 2);

  g.selectAll(".mean-point")
    .data(plotData)
    .join("circle")
    .attr("fill", "black")
    .attr("cx", d => x(d.mean_yield))
    .attr("cy", d => y(d.variety) + y.bandwidth() / 2)
    .attr("r", Math.sqrt(20 / Math.PI));

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Barley Yield");

  g.append("g")
    .call(d3.axisLeft(y))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -90)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("variety");
})();
