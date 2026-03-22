const padding = 5;
const width = 200;
const yStep = 16;
const margin = { top: 10, right: 20, bottom: 40, left: 10 };

(async () => {
  const raw = await d3.json("../../data/movies.json");

  const grouped = d3.rollups(raw, v => ({
    count: v.length,
    meanRating: d3.mean(v, d => d["IMDB Rating"])
  }), d => d["Major Genre"]);

  const allData = grouped.map(([genre, vals]) => ({
    genre,
    count: vals.count,
    meanRating: vals.meanRating
  }));

  const barData = allData.filter(d => d.meanRating != null && isFinite(d.meanRating));
  const genreDomain = [...new Set(allData.map(d => d.genre))].filter(g => g != null).sort();
  const height = genreDomain.length * yStep;

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain([0, 10])
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(genreDomain)
    .range([0, height])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  g.append("g")
    .selectAll("line")
    .data(x.ticks(Math.ceil(width / 40)))
    .join("line")
    .attr("x1", d => x(d))
    .attr("x2", d => x(d))
    .attr("y1", 0)
    .attr("y2", height)
    .attr("stroke", "#ddd")
    .attr("stroke-width", 1);

  g.selectAll(".bar")
    .data(barData)
    .join("rect")
    .attr("class", "bar")
    .attr("x", 0)
    .attr("width", d => x(d.meanRating))
    .attr("y", d => y(d.genre))
    .attr("height", y.bandwidth())
    .attr("fill", "#ddd");

  g.selectAll(".label")
    .data(allData.filter(d => d.genre != null))
    .join("text")
    .attr("class", "label")
    .attr("x", 5)
    .attr("y", d => y(d.genre) + y.bandwidth() / 2)
    .attr("dy", "0.35em")
    .attr("text-anchor", "start")
    .attr("fill", "black")
    .style("font-size", "11px")
    .text(d => d.genre);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)));

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .append("text")
    .attr("x", width / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Mean IMDB Ratings");
})();
