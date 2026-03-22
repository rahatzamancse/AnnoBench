(async () => {
  const raw = await d3.json("../../data/movies.json");

  const grouped = d3.rollup(
    raw.filter(d => d["Major Genre"] != null && d["IMDB Rating"] != null),
    v => d3.mean(v, d => d["IMDB Rating"]),
    d => d["Major Genre"]
  );

  const data = [...grouped]
    .map(([genre, mean]) => ({ genre, mean }))
    .filter(d => d.mean != null && isFinite(d.mean));

  const sortedGenres = [...grouped]
    .filter(([, v]) => v != null && isFinite(v))
    .sort((a, b) => a[1] - b[1])
    .map(d => d[0]);

  const width = 300;
  const padding = 5;
  const yStep = 20;
  const yDomainLength = sortedGenres.length;
  const height = yDomainLength * yStep;
  const margin = { top: 5, right: 5, bottom: 35, left: 130 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right + padding * 2)
    .attr("height", height + margin.top + margin.bottom + padding * 2)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left + padding},${margin.top + padding})`);

  const x = d3.scaleLinear()
    .domain([0, 10])
    .range([0, width]);

  const y = d3.scalePoint()
    .domain(sortedGenres)
    .range([height, 0])
    .padding(0.5);

  g.append("g")
    .call(d3.axisBottom(x).tickValues([0, 5, 10]).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.mean))
    .attr("cy", d => y(d.genre))
    .attr("r", Math.sqrt(80 / Math.PI))
    .attr("fill", "#4c78a8");

  const customLabels = { 0: "Poor", 5: "Neutral", 10: "Great" };
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickValues([0, 5, 10]).tickFormat(d => customLabels[d] || d));

  g.append("g")
    .call(d3.axisLeft(y));
})();
