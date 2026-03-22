(async () => {
  const raw = await d3.json("../../data/movies.json");
  let data = raw.filter(d => d["IMDB Rating"] != null && d["Release Date"]);
  data.forEach(d => {
    d.releaseDate = new Date(d["Release Date"]);
    d.year = d.releaseDate.getFullYear();
  });

  const yearMeans = d3.rollup(data, v => d3.mean(v, d => d["IMDB Rating"]), d => d.year);
  data.forEach(d => { d.AverageYearRating = yearMeans.get(d.year); });
  data = data.filter(d => (d["IMDB Rating"] - d.AverageYearRating) > 2.5);

  const titles = [...new Set([...data.map(d => d.Title)])].sort();
  data.sort((a, b) => d3.ascending(a.Title, b.Title));

  const yStep = 20;
  const width = 300;
  const n = titles.length;
  const height = yStep * (n - 0.1 + 2 * 0.05);
  const margin = {top: 10, right: 20, bottom: 35, left: 200};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const xMax = d3.max([
    ...data.map(d => d["IMDB Rating"]),
    ...data.map(d => d.AverageYearRating)
  ]);

  const x = d3.scaleLinear()
    .domain([0, xMax]).nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(titles)
    .range([0, height])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll(".bar")
    .data(data)
    .join("rect")
    .attr("fill", "#4c78a8")
    .attr("x", 0)
    .attr("y", d => y(d.Title))
    .attr("width", d => x(d["IMDB Rating"]))
    .attr("height", y.bandwidth());

  g.selectAll(".tick-mark")
    .data(data)
    .join("rect")
    .attr("fill", "red")
    .attr("opacity", 0.7)
    .attr("x", d => x(d.AverageYearRating) - 0.5)
    .attr("y", d => y(d.Title))
    .attr("width", 1)
    .attr("height", y.bandwidth());

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("IMDB Rating");

  g.append("g")
    .call(d3.axisLeft(y))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -190)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Title");
})();
