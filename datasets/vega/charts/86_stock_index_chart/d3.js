const width = 650;
const height = 300;
const padding = 5;
const margin = { top: 20, right: 60, bottom: 30, left: 50 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const indexDate = new Date("2005-01-01");
const maxDate = new Date("2010-03-01");

(async () => {
  const raw = await d3.csv("../../data/stocks.csv", d => ({
    symbol: d.symbol,
    date: new Date(d.date),
    price: +d.price
  }));

  const symbols = [...new Set(raw.map(d => d.symbol))];

  // Find index prices (Jan 2005)
  const indexPrices = {};
  raw.forEach(d => {
    if (d.date.getMonth() === indexDate.getMonth() && d.date.getFullYear() === indexDate.getFullYear()) {
      indexPrices[d.symbol] = d.price;
    }
  });

  const indexed = raw.map(d => ({
    ...d,
    indexed_price: indexPrices[d.symbol] > 0
      ? (d.price - indexPrices[d.symbol]) / indexPrices[d.symbol]
      : 0
  }));

  const x = d3.scaleTime()
    .domain(d3.extent(raw, d => d.date))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(indexed, d => d.indexed_price)).nice()
    .range([height, 0]);

  const color = d3.scaleOrdinal()
    .domain(symbols)
    .range(d3.schemeCategory10);

  // Left axis with grid and % format
  g.append("g")
    .call(d3.axisLeft(y)
      .tickFormat(d3.format(".0%")))
    .call(g => g.selectAll(".tick line")
      .clone()
      .attr("x2", width)
      .attr("stroke", "#ddd"));

  // Zero line
  g.append("line")
    .attr("x1", 0).attr("x2", width)
    .attr("y1", y(0) + 0.5).attr("y2", y(0) + 0.5)
    .attr("stroke", "black")
    .attr("stroke-width", 1);

  // Lines per symbol
  const line = d3.line()
    .x(d => x(d.date))
    .y(d => y(d.indexed_price));

  const grouped = d3.groups(indexed, d => d.symbol);

  grouped.forEach(([symbol, values]) => {
    values.sort((a, b) => a.date - b.date);

    g.append("path")
      .datum(values)
      .attr("fill", "none")
      .attr("stroke", color(symbol))
      .attr("stroke-width", 2)
      .attr("d", line);

    // End label at maxDate
    const labelPoint = values.find(d =>
      d.date.getMonth() === maxDate.getMonth() && d.date.getFullYear() === maxDate.getFullYear()
    );
    if (labelPoint) {
      g.append("text")
        .attr("x", x(labelPoint.date) + 2)
        .attr("y", y(labelPoint.indexed_price))
        .attr("fill", color(symbol))
        .attr("font-size", 11)
        .attr("dominant-baseline", "middle")
        .text(symbol);
    }
  });

  // Vertical index date line
  g.append("line")
    .attr("x1", x(indexDate) + 0.5)
    .attr("x2", x(indexDate) + 0.5)
    .attr("y1", 0)
    .attr("y2", height)
    .attr("stroke", "firebrick");

  // Index date label
  g.append("text")
    .attr("x", x(indexDate))
    .attr("y", height + 15)
    .attr("text-anchor", "middle")
    .attr("fill", "firebrick")
    .attr("font-size", 11)
    .text(d3.timeFormat("%b %Y")(indexDate));
})();
