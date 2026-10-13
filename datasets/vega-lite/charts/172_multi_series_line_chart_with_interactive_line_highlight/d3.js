const width = 300;
const height = 300;
const margin = {top: 10, right: 50, bottom: 35, left: 50};
const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const raw = await d3.csv("../../data/stocks.csv", d => ({
    symbol: d.symbol,
    date: new Date(d.date),
    price: +d.price
  }));
  const data = raw.filter(d => d.symbol !== "IBM");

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

  const lastPoints = symbols.map(symbol => {
    const vals = data.filter(d => d.symbol === symbol);
    const maxDate = d3.max(vals, d => d.date);
    return vals.find(d => d.date.getTime() === maxDate.getTime());
  });

  lastPoints.forEach(d => {
    g.append("circle")
      .attr("cx", x(d.date))
      .attr("cy", y(d.price))
      .attr("r", 4)
      .attr("fill", color(d.symbol));

    g.append("text")
      .attr("x", x(d.date) + 4)
      .attr("y", y(d.price))
      .attr("fill", color(d.symbol))
      .attr("dominant-baseline", "middle")
      .attr("text-anchor", "left")
      .style("font-size", "10px")
      .text(d.symbol);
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
})();
