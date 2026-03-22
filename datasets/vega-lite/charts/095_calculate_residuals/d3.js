(async () => {
  const raw = await d3.json("../../data/movies.json");
  let data = raw
    .filter(d => d["IMDB Rating"] != null && d["Release Date"])
    .map(d => ({...d, releaseDate: new Date(d["Release Date"])}))
    .filter(d => !isNaN(d.releaseDate) && d.releaseDate.getFullYear() <= 2019);

  const avgRating = d3.mean(data, d => d["IMDB Rating"]);
  data.forEach(d => { d.RatingDelta = d["IMDB Rating"] - avgRating; });
  data = data.filter(d => isFinite(d.RatingDelta));

  const width = 300;
  const height = 300;
  const margin = {top: 10, right: 100, bottom: 40, left: 55};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.releaseDate))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(data, d => d.RatingDelta)).nice()
    .range([height, 0]);

  const colorDomain = d3.extent(data, d => d.RatingDelta);
  const color = d3.scaleDiverging()
    .domain([colorDomain[0], 0, colorDomain[1]])
    .interpolator(d3.interpolateRdBu);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.releaseDate))
    .attr("cy", d => y(d.RatingDelta))
    .attr("r", Math.sqrt(20 / Math.PI))
    .attr("fill", "transparent")
    .attr("stroke", d => color(d.RatingDelta))
    .attr("opacity", 0.7);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Release Date");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Rating Delta");

  const legendWidth = 15;
  const legendHeight = Math.min(200, height);
  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 20},${margin.top + (height - legendHeight) / 2})`);

  const defs = svg.append("defs");
  const grad = defs.append("linearGradient")
    .attr("id", "colorGrad")
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");

  const nStops = 10;
  for (let i = 0; i <= nStops; i++) {
    const t = i / nStops;
    const val = colorDomain[0] + t * (colorDomain[1] - colorDomain[0]);
    grad.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", color(val))
      .attr("stop-opacity", 0.7);
  }

  legendG.append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .attr("fill", "url(#colorGrad)");

  const legendScale = d3.scaleLinear()
    .domain(colorDomain)
    .range([legendHeight, 0]);

  legendG.append("g")
    .attr("transform", `translate(${legendWidth},0)`)
    .call(d3.axisRight(legendScale).ticks(5));

  legendG.append("text")
    .attr("x", legendWidth / 2)
    .attr("y", -8)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Rating Delta");
})();
