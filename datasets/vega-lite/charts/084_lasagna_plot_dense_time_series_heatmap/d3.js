(async () => {
  const raw = await d3.csv("../../data/stocks.csv", d => ({
    symbol: d.symbol,
    date: new Date(d.date),
    price: +d.price
  }));

  const filtered = raw.filter(d => d.symbol !== "GOOG" && d.date && isFinite(d.price));

  const grouped = d3.rollup(filtered,
    v => d3.sum(v, d => d.price),
    d => d.date.getTime(),
    d => d.symbol
  );

  const processed = [];
  grouped.forEach((symbols, dateMs) => {
    symbols.forEach((sumPrice, symbol) => {
      if (sumPrice != null && isFinite(sumPrice)) {
        processed.push({ date: new Date(dateMs), symbol, sum_price: sumPrice });
      }
    });
  });

  processed.sort((a, b) => a.date - b.date);

  const uniqueDates = [...new Set(processed.map(d => d.date.getTime()))].sort((a, b) => a - b);
  const symbols = [...new Set(processed.map(d => d.symbol))].sort();

  const width = 300;
  const height = 100;
  const margin = { top: 10, right: 80, bottom: 30, left: 50 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(uniqueDates)
    .range([0, width])
    .paddingInner(0)
    .paddingOuter(0);

  const y = d3.scaleBand()
    .domain(symbols)
    .range([0, height])
    .paddingInner(0)
    .paddingOuter(0);

  const priceExtent = d3.extent(processed, d => d.sum_price);
  const color = d3.scaleSequential(d3.interpolateYlGnBu)
    .domain(priceExtent);

  g.selectAll("rect")
    .data(processed)
    .join("rect")
    .attr("x", d => x(d.date.getTime()))
    .attr("y", d => y(d.symbol))
    .attr("width", Math.max(0.25, x.bandwidth()))
    .attr("height", Math.max(0.25, y.bandwidth()))
    .attr("fill", d => color(d.sum_price));

  const jan1Dates = uniqueDates.filter(ms => {
    const d = new Date(ms);
    return d.getMonth() === 0 && d.getDate() === 1;
  });

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x)
      .tickValues(jan1Dates)
      .tickFormat(d => new Date(d).getFullYear())
    )
    .call(g => g.selectAll("text").style("font-size", "9px"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 25)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Time");

  g.append("g")
    .call(d3.axisLeft(y))
    .call(g => g.selectAll("text").style("font-size", "9px"))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").remove());

  const legendHeight = Math.min(Math.max(height, 64), 200);
  const legendWidth = 15;
  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 10}, ${margin.top + (height - legendHeight) / 2})`);

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "lp-grad")
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");

  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    gradient.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", color(priceExtent[0] + t * (priceExtent[1] - priceExtent[0])));
  }

  legendG.append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .style("fill", "url(#lp-grad)");

  const legendScale = d3.scaleLinear()
    .domain(priceExtent)
    .range([legendHeight, 0]);

  legendG.append("g")
    .attr("transform", `translate(${legendWidth}, 0)`)
    .call(d3.axisRight(legendScale).ticks(5))
    .call(g => g.selectAll("text").style("font-size", "9px"));

  legendG.append("text")
    .attr("x", legendWidth / 2)
    .attr("y", -8)
    .attr("text-anchor", "middle")
    .style("font-size", "9px")
    .style("font-family", "sans-serif")
    .text("Price");
})();
