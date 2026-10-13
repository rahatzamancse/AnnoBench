const width = 400;
const height = 300;
const margin = {top: 10, right: 20, bottom: 45, left: 50};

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
  const data = raw.filter(d => d.symbol === "GOOG")
    .filter(d => {
      const yr = d.date.getFullYear();
      return yr >= 2006 && yr <= 2007;
    });

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.date))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.price)]).nice()
    .range([height, 0]);

  const xGridAxis = d3.axisBottom(x).ticks(8).tickSize(-height).tickFormat(() => "");
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(xGridAxis)
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").each(function(d) {
      const isJan = d.getMonth() === 0;
      d3.select(this)
        .attr("stroke", "#ddd")
        .attr("stroke-dasharray", isJan ? null : "2,2");
    }));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const line = d3.line()
    .defined(d => d.date != null && isFinite(d.price))
    .x(d => x(d.date))
    .y(d => y(d.price));

  g.append("path")
    .datum(data.sort((a, b) => a.date - b.date))
    .attr("fill", "none")
    .attr("stroke", "#4c78a8")
    .attr("stroke-width", 2)
    .attr("d", line);

  const xAxis = d3.axisBottom(x).ticks(8).tickSize(30);
  const xAxisG = g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(xAxis);

  xAxisG.select(".domain").attr("stroke", "#ddd");

  xAxisG.selectAll(".tick line").each(function(d) {
    const isJan = d.getMonth() === 0;
    d3.select(this)
      .attr("stroke", "#ddd")
      .attr("stroke-dasharray", isJan ? null : "2,2");
  });

  xAxisG.selectAll(".tick text").each(function(d) {
    const month = d3.timeFormat("%b")(d);
    const isJan = d.getMonth() === 0;
    const yearLabel = isJan ? d3.timeFormat("%Y")(d) : "";
    d3.select(this)
      .text(month)
      .attr("text-anchor", "start")
      .attr("dx", "4px")
      .attr("dy", "-24px")
      .style("font-size", "11px");

    if (yearLabel) {
      d3.select(this.parentNode).append("text")
        .attr("text-anchor", "start")
        .attr("dx", "4px")
        .attr("dy", "4px")
        .style("font-size", "11px")
        .text(yearLabel);
    }
  });

  xAxisG.append("text")
    .attr("x", width / 2).attr("y", 42)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("date");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .call(g => g.select(".domain").attr("stroke", "#ddd"))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("price");
})();
