(async () => {
  const raw = await d3.csv("../../data/stocks.csv", d => ({
    symbol: d.symbol,
    date: new Date(d.date),
    price: +d.price
  }));
  const data = raw.filter(d => d.symbol !== "GOOG");

  const symbols = [...new Set(data.map(d => d.symbol))].sort();

  const category10 = ["#1f77b4","#ff7f0e","#2ca02c","#d62728","#9467bd","#8c564b","#e377c2","#7f7f7f","#bcbd22","#17becf"];
  const color = d3.scaleOrdinal().domain(symbols).range(category10);

  const childWidth = 300;
  const childHeight = 40;
  const margin = { top: 20, right: 20, bottom: 50, left: 80 };
  const rowPadding = 20;

  const totalWidth = margin.left + childWidth + margin.right;
  const totalHeight = margin.top + symbols.length * childHeight + (symbols.length - 1) * rowPadding + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.date))
    .range([0, childWidth]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.price)]).nice()
    .range([childHeight, 0]);

  const area = d3.area()
    .x(d => x(d.date))
    .y0(childHeight)
    .y1(d => y(d.price))
    .defined(d => d.date != null && d.price != null);

  svg.append("text")
    .attr("transform", `translate(${12},${margin.top + symbols.length * (childHeight + rowPadding) / 2}) rotate(-90)`)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Symbol");

  symbols.forEach((sym, i) => {
    const yOff = margin.top + i * (childHeight + rowPadding);
    const g = svg.append("g")
      .attr("transform", `translate(${margin.left},${yOff})`);

    const symData = data.filter(d => d.symbol === sym).sort((a, b) => a.date - b.date);

    g.append("path")
      .datum(symData)
      .attr("d", area)
      .attr("fill", color(sym));

    svg.append("text")
      .attr("x", margin.left - 40)
      .attr("y", yOff + childHeight / 2)
      .attr("text-anchor", "middle")
      .attr("font-size", "11px")
      .attr("dominant-baseline", "middle")
      .text(sym);

    g.append("g")
      .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)))
      .call(g => g.selectAll("text").style("font-size", "9px"));

    if (i === 0) {
      g.append("g")
        .call(d3.axisLeft(y).ticks(0))
        .append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -childHeight / 2).attr("y", -40)
        .attr("fill", "black").attr("text-anchor", "middle")
        .style("font-size", "11px").text("Price");
    }
  });

  const lastY = margin.top + (symbols.length - 1) * (childHeight + rowPadding);
  svg.append("g")
    .attr("transform", `translate(${margin.left},${lastY + childHeight})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("x", childWidth / 2).attr("y", 35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Time");
})();
