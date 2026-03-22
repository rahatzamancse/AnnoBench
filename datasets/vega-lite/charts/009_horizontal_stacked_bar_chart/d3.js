(async () => {
  const raw = await d3.json("../../data/barley.json");

  const agg = d3.rollup(raw,
    v => d3.sum(v, d => d.yield),
    d => d.variety,
    d => d.site
  );

  const varieties = [...new Set(raw.map(d => d.variety))].sort();
  const sites = [...new Set(raw.map(d => d.site))].sort();

  const stackData = varieties.map(variety => {
    const row = {variety};
    const siteMap = agg.get(variety) || new Map();
    sites.forEach(s => { row[s] = siteMap.get(s) || 0; });
    return row;
  });

  const stack = d3.stack()
    .keys(sites)
    .order(d3.stackOrderNone)
    .offset(d3.stackOffsetNone);

  const series = stack(stackData);

  const width = 300;
  const step = 20;
  const paddingInner = 0.1;
  const paddingOuter = 0.05;
  const n = varieties.length;
  const height = step * (n - paddingInner + 2 * paddingOuter);
  const margin = {top: 10, right: 130, bottom: 40, left: 80};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain([0, d3.max(series, s => d3.max(s, d => d[1]))]).nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(varieties)
    .range([0, height])
    .paddingInner(paddingInner)
    .paddingOuter(paddingOuter);

  const color = d3.scaleOrdinal()
    .domain(sites)
    .range(d3.schemeTableau10);

  g.append("g")
    .call(d3.axisBottom(x)
      .ticks(Math.ceil(width / 40))
      .tickSize(-height)
      .tickFormat(() => ""))
    .attr("transform", `translate(0,${height})`)
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line")
      .attr("stroke", "#ddd")
      .attr("transform", `translate(0,${-height})`));

  g.selectAll(".series")
    .data(series)
    .join("g")
    .attr("fill", d => color(d.key))
    .selectAll("rect")
    .data(d => d)
    .join("rect")
    .attr("x", d => x(d[0]))
    .attr("y", d => y(d.data.variety))
    .attr("width", d => x(d[1]) - x(d[0]))
    .attr("height", y.bandwidth());

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Sum of yield");

  g.append("g")
    .call(d3.axisLeft(y))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -65)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("variety");

  const legend = svg.append("g")
    .attr("transform", `translate(${width + margin.left + 10},${margin.top})`);

  legend.append("text")
    .attr("font-weight", "bold")
    .attr("font-size", "11px")
    .text("site");

  sites.forEach((s, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0,${15 + i * 18})`);
    row.append("rect")
      .attr("width", 15).attr("height", 15)
      .attr("fill", color(s));
    row.append("text")
      .attr("x", 20).attr("y", 12)
      .attr("font-size", "11px")
      .text(s);
  });
})();
