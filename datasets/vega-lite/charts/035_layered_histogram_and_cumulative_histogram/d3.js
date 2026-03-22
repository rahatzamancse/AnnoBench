(async () => {
  const movies = await d3.json("../../data/movies.json");

  const width = 300, height = 300;
  const margin = {top: 10, right: 20, bottom: 35, left: 60};

  const ratings = movies
    .map(d => d["IMDB Rating"])
    .filter(d => d != null && isFinite(d));

  const extent = d3.extent(ratings);

  const binner = d3.bin()
    .domain(extent)
    .thresholds(10)
    .value(d => d);

  const bins = binner(ratings);

  let cumulative = 0;
  const binData = bins
    .filter(b => b.x0 != null)
    .map(b => {
      cumulative += b.length;
      return {
        x0: b.x0,
        x1: b.x1,
        count: b.length,
        cumCount: cumulative
      };
    });

  const xDomain = [bins[0].x0, bins[bins.length - 1].x1];

  const yMax = d3.max(binData, d => Math.max(d.cumCount, d.count));

  const x = d3.scaleLinear()
    .domain(xDomain)
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, yMax]).nice()
    .range([height, 0]);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  g.append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y)
      .ticks(Math.ceil(height / 40))
      .tickSize(-width)
      .tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll(".cum-bar")
    .data(binData)
    .join("rect")
    .attr("x", d => x(d.x0) + 0.5)
    .attr("y", d => y(d.cumCount))
    .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
    .attr("height", d => height - y(d.cumCount))
    .attr("fill", "#4c78a8");

  g.selectAll(".count-bar")
    .data(binData)
    .join("rect")
    .attr("x", d => x(d.x0) + 0.5)
    .attr("y", d => y(d.count))
    .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
    .attr("height", d => height - y(d.count))
    .attr("fill", "yellow")
    .attr("opacity", 0.5);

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
    .text("Cumulative Count, count");
})();
