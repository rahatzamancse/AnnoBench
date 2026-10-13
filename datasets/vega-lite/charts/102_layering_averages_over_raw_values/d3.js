(async () => {
  const raw = await d3.csv("../../data/stocks.csv", d => ({
    symbol: d.symbol,
    date: new Date(d.date),
    price: +d.price
  }));
  const data = raw.filter(d => d.symbol === "GOOG");
  data.forEach(d => {
    d.year_date = new Date(d.date.getFullYear(), 0, 1);
  });

  const validRaw = data.filter(d => !isNaN(d.year_date) && isFinite(d.price));

  const yearAgg = d3.rollup(data, v => d3.mean(v, d => d.price), d => +d.year_date);
  const avgData = Array.from(yearAgg, ([ts, mean_price]) => ({year_date: new Date(ts), mean_price}))
    .filter(d => isFinite(d.mean_price))
    .sort((a, b) => a.year_date - b.year_date);

  const width = 300;
  const height = 300;
  const margin = {top: 10, right: 20, bottom: 40, left: 55};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const allDates = [...validRaw.map(d => d.year_date), ...avgData.map(d => d.year_date)];
  const allVals = [...validRaw.map(d => d.price), ...avgData.map(d => d.mean_price)];

  const x = d3.scaleTime()
    .domain(d3.extent(allDates))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(allVals)]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("circle")
    .data(validRaw)
    .join("circle")
    .attr("cx", d => x(d.year_date))
    .attr("cy", d => y(d.price))
    .attr("r", Math.sqrt(20 / Math.PI))
    .attr("fill", "transparent")
    .attr("stroke", "#4c78a8")
    .attr("opacity", 0.3);

  const line = d3.line()
    .defined(d => isFinite(d.mean_price))
    .x(d => x(d.year_date))
    .y(d => y(d.mean_price));

  g.append("path")
    .datum(avgData)
    .attr("fill", "none")
    .attr("stroke", "#4c78a8")
    .attr("stroke-width", 2)
    .attr("d", line);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickFormat(d3.timeFormat("%Y")))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("date (year)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("price, Mean of price");
})();
