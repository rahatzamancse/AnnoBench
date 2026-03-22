(async () => {
  const raw = await d3.json("../../data/movies.json");

  const byGenre = d3.rollup(raw, v => {
    let best = null;
    v.forEach(d => {
      if (d["US Gross"] != null && (best === null || d["US Gross"] > best["US Gross"])) {
        best = d;
      }
    });
    return best;
  }, d => d["Major Genre"]);

  let plotData = Array.from(byGenre, ([genre, movie]) => ({
    genre,
    productionBudget: movie ? movie["Production Budget"] : null
  })).filter(d => d.genre != null && d.productionBudget != null && isFinite(d.productionBudget));
  plotData.sort((a, b) => d3.ascending(a.genre, b.genre));

  const yStep = 20;
  const width = 300;
  const n = plotData.length;
  const height = yStep * (n - 0.1 + 2 * 0.05);
  const margin = {top: 10, right: 20, bottom: 40, left: 120};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain([0, d3.max(plotData, d => d.productionBudget)]).nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(plotData.map(d => d.genre))
    .range([0, height])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll(".bar")
    .data(plotData)
    .join("rect")
    .attr("fill", "#4c78a8")
    .attr("x", 0)
    .attr("y", d => y(d.genre))
    .attr("width", d => x(d.productionBudget))
    .attr("height", y.bandwidth());

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Production Budget for max US Gross");

  g.append("g")
    .call(d3.axisLeft(y))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -110)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Major Genre");
})();
