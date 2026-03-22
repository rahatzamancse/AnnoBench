(async () => {
  const movies = await d3.json("../../data/movies.json");

  const width = 300, height = 300;
  const margin = {top: 10, right: 20, bottom: 35, left: 60};

  const ratings = movies
    .map(d => +d["IMDB Rating"])
    .filter(d => d != null && isFinite(d));

  const grouped = d3.rollup(ratings, v => v.length, d => d);
  const sorted = [...grouped.entries()].sort((a, b) => a[0] - b[0]);

  let cumulative = 0;
  const cumData = sorted.map(([rating, count]) => {
    cumulative += count;
    return {rating, cumCount: cumulative};
  });

  cumData.unshift({rating: cumData[0].rating, cumCount: 0});

  const x = d3.scaleLinear()
    .domain(d3.extent(cumData, d => d.rating)).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(cumData, d => d.cumCount)]).nice()
    .range([height, 0]);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  g.append("g")
    .attr("class", "grid-x")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x)
      .ticks(Math.ceil(width / 40))
      .tickSize(-height)
      .tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .attr("class", "grid-y")
    .call(d3.axisLeft(y)
      .ticks(Math.ceil(height / 40))
      .tickSize(-width)
      .tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const area = d3.area()
    .x(d => x(d.rating))
    .y0(y(0))
    .y1(d => y(d.cumCount))
    .defined(d => d.rating != null && isFinite(d.rating) && d.cumCount != null && isFinite(d.cumCount));

  g.append("path")
    .datum(cumData)
    .attr("d", area)
    .attr("fill", "#4c78a8");

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("IMDB Rating");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -45)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Cumulative Count");
})();
