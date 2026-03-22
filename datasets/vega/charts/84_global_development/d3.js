const width = 800;
const height = 600;
const padding = 5;

const clusterNames = {
  0: "South Asia",
  1: "Europe & Central Asia",
  2: "Sub-Saharan Africa",
  3: "America",
  4: "East Asia & Pacific",
  5: "Middle East & North Africa"
};

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 160)
  .attr("height", height + padding * 2 + 50);

const g = svg.append("g")
  .attr("transform", `translate(${padding + 50},${padding + 10})`);

(async () => {
  const gapminder = await d3.json("../../data/gapminder.json");
  const currentYear = 1980;
  const thisYear = gapminder.filter(d => d.year === currentYear);

  const x = d3.scaleLinear()
    .domain(d3.extent(gapminder, d => d.fertility)).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(gapminder, d => d.life_expect)).nice()
    .range([height, 0]);

  const clusters = [...new Set(gapminder.map(d => d.cluster))].sort();
  const color = d3.scaleOrdinal()
    .domain(clusters)
    .range(d3.schemeCategory10);

  g.append("g").attr("class", "grid")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(5).tickSize(-height).tickFormat(() => ""))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.select(".domain").remove());

  g.append("g").attr("class", "grid")
    .call(d3.axisLeft(y).ticks(5).tickSize(-width).tickFormat(() => ""))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.select(".domain").remove());

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(5));

  g.append("text")
    .attr("x", width / 2).attr("y", height + 35)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text("Fertility");

  g.append("g")
    .call(d3.axisLeft(y).ticks(5));

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text("Life Expectancy");

  g.append("text")
    .attr("x", 300).attr("y", 300)
    .attr("fill", "grey")
    .attr("fill-opacity", 0.25)
    .attr("font-size", "100px")
    .text(currentYear);

  g.selectAll("circle")
    .data(thisYear)
    .join("circle")
    .attr("cx", d => x(d.fertility))
    .attr("cy", d => y(d.life_expect))
    .attr("r", Math.sqrt(150 / Math.PI))
    .attr("fill", d => color(d.cluster))
    .attr("fill-opacity", 0.5);

  const legendG = svg.append("g")
    .attr("transform", `translate(${width + 65 + padding}, ${padding + 20})`);

  legendG.append("text")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Region");

  clusters.forEach((c, i) => {
    legendG.append("circle")
      .attr("cx", 8)
      .attr("cy", 20 + i * 20)
      .attr("r", 6)
      .attr("fill", color(c))
      .attr("fill-opacity", 0.5);

    legendG.append("text")
      .attr("x", 20)
      .attr("y", 20 + i * 20 + 4)
      .attr("font-size", "10px")
      .text(clusterNames[c] || `Cluster ${c}`);
  });
})();
