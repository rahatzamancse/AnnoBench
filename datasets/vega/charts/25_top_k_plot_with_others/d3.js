(async () => {
  const movies = await d3.json("../../data/movies.json");

  const k = 20;

  const filtered = movies.filter(d => d.Director != null && d["Worldwide Gross"] != null);

  const ranks = d3.rollups(filtered, v => d3.mean(v, d => d["Worldwide Gross"]), d => d.Director)
    .map(([Director, Gross]) => ({ Director, Gross }))
    .sort((a, b) => d3.descending(a.Gross, b.Gross))
    .map((d, i) => ({ ...d, rank: i + 1 }));

  const rankMap = new Map(ranks.map(d => [d.Director, d.rank]));

  const withCategory = filtered.map(d => ({
    ...d,
    Category: (rankMap.get(d.Director) || Infinity) < k ? d.Director : "All Others"
  }));

  const directors = d3.rollups(withCategory, v => d3.mean(v, d => d["Worldwide Gross"]), d => d.Category)
    .map(([Category, Gross]) => ({ Category, Gross }))
    .sort((a, b) => d3.descending(a.Gross, b.Gross));

  const width = 500;
  const height = 410;
  const margin = { top: 30, right: 10, bottom: 30, left: 150 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  svg.append("text")
    .attr("x", margin.left)
    .attr("y", 20)
    .attr("font-size", "13px")
    .attr("font-weight", "bold")
    .text("Top Directors by Average Worldwide Gross");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain([0, d3.max(directors, d => d.Gross)])
    .nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(directors.map(d => d.Category))
    .range([0, height])
    .padding(0.1);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickFormat(d3.format("$,d")).ticks(5));

  g.append("g")
    .call(d3.axisLeft(y));

  g.selectAll("rect")
    .data(directors)
    .join("rect")
    .attr("x", 0)
    .attr("y", d => y(d.Category))
    .attr("width", d => x(d.Gross))
    .attr("height", y.bandwidth())
    .attr("fill", "#4c78a8");
})();
