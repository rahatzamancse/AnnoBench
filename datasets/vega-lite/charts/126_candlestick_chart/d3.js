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
  const raw = await d3.json("../../data/ohlc.json");
  const data = raw.map(d => ({
    ...d,
    date: new Date(d.date)
  }));

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.date))
    .range([0, width])
    .nice();

  const yExtent = [
    d3.min(data, d => Math.min(d.low, d.open, d.close)),
    d3.max(data, d => Math.max(d.high, d.open, d.close))
  ];
  const y = d3.scaleLinear()
    .domain(yExtent).nice()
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

  g.selectAll(".wick")
    .data(data)
    .join("line")
    .attr("x1", d => x(d.date)).attr("x2", d => x(d.date))
    .attr("y1", d => y(d.low)).attr("y2", d => y(d.high))
    .attr("stroke", d => d.open < d.close ? "#06982d" : "#ae1325");

  g.selectAll(".candle")
    .data(data)
    .join("rect")
    .attr("x", d => x(d.date) - 2.5)
    .attr("y", d => y(Math.max(d.open, d.close)))
    .attr("width", 5)
    .attr("height", d => Math.max(0.5, Math.abs(y(d.open) - y(d.close))))
    .attr("fill", d => d.open < d.close ? "#06982d" : "#ae1325");

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x)
      .tickFormat(d3.timeFormat("%m/%d"))
      .ticks(Math.ceil(width / 40)))
    .call(g => g.selectAll("text")
      .attr("transform", "rotate(-45)")
      .attr("text-anchor", "end"))
    .append("text")
    .attr("x", width / 2).attr("y", 40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Date in 2009");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Price");
})();
