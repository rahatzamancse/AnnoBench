const width = 300;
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
  const raw = await d3.csv("../../data/stocks.csv", d => ({
    symbol: d.symbol,
    date: new Date(d.date),
    price: +d.price
  }));

  const pivoted = d3.groups(raw, d => d.date.getTime()).map(([ms, rows]) => {
    const obj = {date: new Date(ms)};
    rows.forEach(r => { obj[r.symbol] = r.price; });
    return obj;
  }).sort((a, b) => a.date - b.date);

  const symbols = ["AAPL", "AMZN", "GOOG", "IBM", "MSFT"];
  const color = d3.scaleOrdinal().domain(symbols).range(categoryColors);

  const x = d3.scaleTime()
    .domain(d3.extent(pivoted, d => d.date))
    .range([0, width]);

  const allVals = pivoted.flatMap(d => symbols.map(s => d[s]).filter(v => v != null));
  const y = d3.scaleLinear()
    .domain([0, d3.max(allVals)]).nice()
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

  symbols.forEach(sym => {
    const lineGen = d3.line()
      .defined(d => d[sym] != null && isFinite(d[sym]))
      .x(d => x(d.date))
      .y(d => y(d[sym]));

    g.append("path")
      .datum(pivoted)
      .attr("fill", "none")
      .attr("stroke", "white")
      .attr("stroke-width", 4)
      .attr("d", lineGen);

    g.append("path")
      .datum(pivoted)
      .attr("fill", "none")
      .attr("stroke", color(sym))
      .attr("stroke-width", 2)
      .attr("d", lineGen);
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

  symbols.forEach((s, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${i * 20})`);
    row.append("line").attr("x1", 0).attr("x2", 15).attr("y1", 0).attr("y2", 0)
      .attr("stroke", color(s)).attr("stroke-width", 2);
    row.append("text").attr("x", 20).attr("y", 4).text(s).style("font-size", "11px");
  });
})();
