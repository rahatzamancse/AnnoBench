(async () => {
  const raw = await d3.json("../../data/movies.json");

  const agg = d3.rollup(raw,
    v => ({
      "Worldwide Gross": d3.sum(v, d => d["Worldwide Gross"] || 0),
      "US Gross": d3.sum(v, d => d["US Gross"] || 0)
    }),
    d => d["Major Genre"]
  );
  const data = Array.from(agg, ([genre, vals]) => ({
    genre,
    "Worldwide Gross": vals["Worldwide Gross"],
    "US Gross": vals["US Gross"]
  })).filter(d => d.genre != null);

  const genres = data.map(d => d.genre).sort();
  const measures = ["Worldwide Gross", "US Gross"];

  const groupStep = 20;
  const paddingInner = 0.2;
  const paddingOuter = 0.2;
  const catStep = groupStep * measures.length / (1 - paddingInner);
  const width = catStep * (genres.length - paddingInner + 2 * paddingOuter);
  const height = 300;
  const margin = {top: 10, right: 140, bottom: 90, left: 70};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x0 = d3.scaleBand()
    .domain(genres)
    .range([0, width])
    .paddingInner(paddingInner)
    .paddingOuter(paddingOuter);

  const x1 = d3.scaleBand()
    .domain(measures)
    .range([0, x0.bandwidth()])
    .padding(0);

  const maxVal = d3.max(data, d => Math.max(d["Worldwide Gross"], d["US Gross"]));
  const y = d3.scaleLinear()
    .domain([0, maxVal]).nice()
    .range([height, 0]);

  const color = d3.scaleOrdinal()
    .domain(measures)
    .range(d3.schemeTableau10);

  g.append("g")
    .call(d3.axisLeft(y)
      .ticks(Math.ceil(height / 40))
      .tickSize(-width)
      .tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const flat = data.flatMap(d =>
    measures.map(m => ({genre: d.genre, measure: m, value: d[m]}))
  );

  g.selectAll(".bar")
    .data(flat)
    .join("rect")
    .attr("x", d => x0(d.genre) + x1(d.measure))
    .attr("y", d => d.value != null && isFinite(d.value) ? y(d.value) : y(0))
    .attr("width", x1.bandwidth())
    .attr("height", d => d.value != null && isFinite(d.value) ? height - y(d.value) : 0)
    .attr("fill", d => color(d.measure));

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x0).tickSizeOuter(0))
    .call(g => g.selectAll("text")
      .attr("text-anchor", "end")
      .attr("transform", "rotate(-90)")
      .attr("dx", "-0.6em")
      .attr("dy", "-0.5em")
      .style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 85)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Major Genre");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -55)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Total Gross");

  const legend = svg.append("g")
    .attr("transform", `translate(${width + margin.left + 10},${margin.top})`);

  legend.append("text")
    .attr("font-weight", "bold")
    .attr("font-size", "11px")
    .text("Gross");

  measures.forEach((m, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0,${15 + i * 18})`);
    row.append("rect")
      .attr("width", 15).attr("height", 15)
      .attr("fill", color(m));
    row.append("text")
      .attr("x", 20).attr("y", 12)
      .attr("font-size", "11px")
      .text(m);
  });
})();
