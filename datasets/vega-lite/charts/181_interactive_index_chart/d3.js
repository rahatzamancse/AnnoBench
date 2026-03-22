const svg = d3.select("body").append("svg")
  .attr("width", 660)
  .attr("height", 310)
  .style("background", "white");

(async () => {
  const raw = await d3.csv("../../data/stocks.csv", d => ({
    symbol: d.symbol,
    date: new Date(d.date),
    price: +d.price
  }));

  const width = 650, height = 300, padding = 5;
  const margin = { top: 10, right: 80, bottom: 30, left: 50 };
  const g = svg.append("g").attr("transform", `translate(${padding + margin.left},${padding + margin.top})`);
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const indexDate = new Date(2005, 0, 1);

  const symbols = [...new Set(raw.map(d => d.symbol))].sort();
  const indexPrices = {};
  symbols.forEach(sym => {
    const match = raw.filter(d => d.symbol === sym).sort((a, b) => Math.abs(a.date - indexDate) - Math.abs(b.date - indexDate))[0];
    indexPrices[sym] = match ? match.price : 1;
  });

  const data = raw.map(d => ({
    ...d,
    indexed_price: indexPrices[d.symbol] > 0 ? (d.price - indexPrices[d.symbol]) / indexPrices[d.symbol] : 0
  }));

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.date))
    .range([0, plotW]);

  const y = d3.scaleLinear()
    .domain(d3.extent(data, d => d.indexed_price)).nice()
    .range([plotH, 0]);

  const color = d3.scaleOrdinal().domain(symbols).range(d3.schemeCategory10);

  g.append("g").attr("transform", `translate(0,${plotH})`).call(d3.axisBottom(x));
  g.append("g").call(d3.axisLeft(y).tickFormat(d3.format(".0%")).ticks(plotH / 40));
  g.append("text").attr("transform", "rotate(-90)").attr("x", -plotH / 2).attr("y", -40).attr("text-anchor", "middle").attr("font-size", 11).text("indexed_price");

  const line = d3.line()
    .defined(d => isFinite(d.indexed_price))
    .x(d => x(d.date))
    .y(d => y(d.indexed_price));

  const grouped = d3.groups(data, d => d.symbol);

  grouped.forEach(([sym, values]) => {
    g.append("path")
      .datum(values.sort((a, b) => a.date - b.date))
      .attr("fill", "none")
      .attr("stroke", color(sym))
      .attr("stroke-width", 1.5)
      .attr("d", line);
  });

  const refData = data.filter(d => Math.abs(d.date - indexDate) < 86400000 * 30);
  if (refData.length > 0) {
    const refX = x(indexDate);
    g.append("line").attr("x1", refX).attr("x2", refX).attr("y1", 0).attr("y2", plotH).attr("stroke", "firebrick").attr("stroke-width", 0.5);
    g.append("text").attr("x", refX).attr("y", plotH + 20).attr("text-anchor", "center").attr("fill", "firebrick").attr("font-size", 10).attr("font-weight", 100).text(d3.timeFormat("%b %Y")(indexDate));
  }

  const legend = g.append("g").attr("transform", `translate(${plotW + 10},0)`);
  legend.append("text").attr("font-size", 11).attr("font-weight", "bold").text("symbol");
  symbols.forEach((s, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${15 + i * 18})`);
    row.append("line").attr("x1", 0).attr("x2", 15).attr("y1", 0).attr("y2", 0).attr("stroke", color(s)).attr("stroke-width", 2);
    row.append("text").attr("x", 20).attr("y", 4).attr("font-size", 10).text(s);
  });
})();
