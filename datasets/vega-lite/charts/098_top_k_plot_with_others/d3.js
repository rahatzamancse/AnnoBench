(async () => {
  const raw = await d3.json("../../data/movies.json");

  const byDirector = d3.rollup(raw, v => d3.mean(v, d => d["Worldwide Gross"]), d => d.Director);
  let directors = Array.from(byDirector, ([Director, aggregate_gross]) => ({Director, aggregate_gross}));
  directors.sort((a, b) => d3.descending(a.aggregate_gross, b.aggregate_gross));
  directors.forEach((d, i) => { d.rank = i + 1; });
  directors.forEach(d => {
    d.ranked_director = d.rank < 10 ? d.Director : "All Others";
  });

  const byRanked = d3.rollup(directors, v => d3.mean(v, d => d.aggregate_gross), d => d.ranked_director);
  let plotData = Array.from(byRanked, ([ranked_director, mean_aggregate_gross]) => ({ranked_director, mean_aggregate_gross}));
  plotData = plotData.filter(d => isFinite(d.mean_aggregate_gross));

  const sortOrder = d3.rollup(directors, v => d3.mean(v, d => d.aggregate_gross), d => d.ranked_director);
  plotData.sort((a, b) => d3.descending(sortOrder.get(a.ranked_director), sortOrder.get(b.ranked_director)));

  const yStep = 20;
  const width = 300;
  const n = plotData.length;
  const height = yStep * (n - 0.1 + 2 * 0.05);
  const margin = {top: 25, right: 20, bottom: 35, left: 120};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  svg.append("text")
    .attr("x", margin.left + width / 2)
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .style("font-size", "13px")
    .style("font-weight", "bold")
    .text("Top Directors by Average Worldwide Gross");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain([0, d3.max(plotData, d => d.mean_aggregate_gross)]).nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(plotData.map(d => d.ranked_director))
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
    .attr("y", d => y(d.ranked_director))
    .attr("width", d => x(d.mean_aggregate_gross))
    .attr("height", y.bandwidth());

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"));

  g.append("g")
    .call(d3.axisLeft(y))
    .call(g => g.selectAll("text").style("font-size", "11px"));
})();
