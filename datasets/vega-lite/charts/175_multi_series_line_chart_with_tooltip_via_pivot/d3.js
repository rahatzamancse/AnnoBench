const width = 400;
const height = 300;
const margin = {top: 10, right: 120, bottom: 35, left: 50};
const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const data = await d3.csv("../../data/stocks.csv", d => ({
    symbol: d.symbol,
    date: new Date(d.date),
    price: +d.price
  }));

  const symbols = [...new Set(data.map(d => d.symbol))].sort();
  const color = d3.scaleOrdinal().domain(symbols).range(categoryColors);

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.date))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.price)]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
    .attr("transform", `translate(0,${height})`)
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const line = d3.line()
    .defined(d => d.date != null && isFinite(d.price))
    .x(d => x(d.date))
    .y(d => y(d.price));

  const series = d3.groups(data, d => d.symbol);
  series.forEach(([symbol, values]) => {
    g.append("path")
      .datum(values.sort((a, b) => a.date - b.date))
      .attr("fill", "none")
      .attr("stroke", color(symbol))
      .attr("stroke-width", 2)
      .attr("d", line);
  });

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("date");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("price");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top + 10})`);

  legend.append("text").attr("y", -5).style("font-size", "10px").style("font-weight", "bold").text("symbol");
  symbols.forEach((s, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${i * 20 + 8})`);
    row.append("circle").attr("cx", 6).attr("cy", -2).attr("r", 5)
      .attr("fill", "transparent").attr("stroke", color(s)).attr("opacity", 0.7);
    row.append("text").attr("x", 16).attr("y", 2).text(s).style("font-size", "10px");
  });
})();
