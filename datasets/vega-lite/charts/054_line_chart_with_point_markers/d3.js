const width = 300;
const height = 300;
const margin = {top: 10, right: 120, bottom: 35, left: 60};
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

  const yearData = raw.map(d => ({
    ...d,
    year_date: d3.timeYear.floor(d.date)
  }));

  const grouped = d3.rollups(yearData, v => d3.mean(v, d => d.price), d => `${d.symbol}-${d.year_date.getTime()}`, d => d.symbol, d => d.year_date);

  const data = [];
  d3.rollups(yearData, v => d3.mean(v, d => d.price), d => d.symbol, d => d.year_date.getTime())
    .forEach(([symbol, yearEntries]) => {
      yearEntries.forEach(([yearMs, mean_price]) => {
        data.push({symbol, year_date: new Date(yearMs), mean_price});
      });
    });

  const symbols = [...new Set(data.map(d => d.symbol))].sort();
  const color = d3.scaleOrdinal().domain(symbols).range(categoryColors);

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.year_date))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.mean_price)]).nice()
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
    .defined(d => d.year_date != null && isFinite(d.mean_price))
    .x(d => x(d.year_date))
    .y(d => y(d.mean_price));

  const series = d3.groups(data, d => d.symbol);

  series.forEach(([symbol, values]) => {
    g.append("path")
      .datum(values.sort((a, b) => a.year_date - b.year_date))
      .attr("fill", "none")
      .attr("stroke", color(symbol))
      .attr("stroke-width", 2)
      .attr("d", line);
  });

  g.selectAll(".point")
    .data(data.filter(d => d.year_date != null && isFinite(d.mean_price)))
    .join("circle")
    .attr("cx", d => x(d.year_date))
    .attr("cy", d => y(d.mean_price))
    .attr("r", 4)
    .attr("fill", d => color(d.symbol));

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickFormat(d3.timeFormat("%Y")))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("date (year)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Mean of price");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top + 10})`);

  symbols.forEach((s, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${i * 20})`);
    row.append("circle").attr("r", 5).attr("cx", 5).attr("cy", 0).attr("fill", color(s));
    row.append("text").attr("x", 15).attr("y", 4).text(s).style("font-size", "11px");
  });

  legend.append("text").attr("y", -8).attr("font-weight", "bold").style("font-size", "11px").text("symbol");
})();
