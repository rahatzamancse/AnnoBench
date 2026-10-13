const width = 300;
const height = 300;
const margin = {top: 10, right: 150, bottom: 35, left: 50};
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

  const sizeScale = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.price)])
    .range([1, 4]);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
    .attr("transform", `translate(0,${height})`)
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const series = d3.groups(data, d => d.symbol);

  series.forEach(([symbol, values]) => {
    const sorted = values.sort((a, b) => a.date - b.date)
      .filter(d => d.date != null && isFinite(d.price));

    for (let i = 0; i < sorted.length - 1; i++) {
      const d0 = sorted[i], d1 = sorted[i + 1];
      const avgPrice = (d0.price + d1.price) / 2;
      g.append("line")
        .attr("x1", x(d0.date))
        .attr("y1", y(d0.price))
        .attr("x2", x(d1.date))
        .attr("y2", y(d1.price))
        .attr("stroke", color(symbol))
        .attr("stroke-width", sizeScale(avgPrice))
        .attr("stroke-linecap", "round");
    }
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

  legend.append("text").attr("font-weight", "bold").style("font-size", "11px").text("symbol");
  symbols.forEach((s, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${(i + 1) * 20})`);
    row.append("line").attr("x1", 0).attr("x2", 15).attr("y1", 0).attr("y2", 0)
      .attr("stroke", color(s)).attr("stroke-width", 2);
    row.append("text").attr("x", 20).attr("y", 4).text(s).style("font-size", "11px");
  });

  const sizeLegendY = (symbols.length + 2) * 20;
  legend.append("text").attr("y", sizeLegendY).attr("font-weight", "bold").style("font-size", "11px").text("price");

  const sizeTicks = sizeScale.ticks(5);
  sizeTicks.forEach((t, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${sizeLegendY + (i + 1) * 18})`);
    row.append("line").attr("x1", 0).attr("x2", 15).attr("y1", 0).attr("y2", 0)
      .attr("stroke", "#888").attr("stroke-width", sizeScale(t));
    row.append("text").attr("x", 20).attr("y", 4).text(t).style("font-size", "10px");
  });
})();
