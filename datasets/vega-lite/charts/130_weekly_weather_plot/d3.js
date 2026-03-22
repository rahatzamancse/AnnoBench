const width = 250;
const height = 200;
const margin = {top: 50, right: 10, bottom: 30, left: 50};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

svg.append("text")
  .attr("x", margin.left + width / 2)
  .attr("y", 18).attr("text-anchor", "middle")
  .attr("font-size", 13).attr("font-weight", "bold")
  .text("Weekly Weather");
svg.append("text")
  .attr("x", margin.left + width / 2)
  .attr("y", 33).attr("text-anchor", "middle")
  .attr("font-size", 13).attr("font-weight", "bold")
  .text("Observations and Predictions");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const data = await d3.json("../../data/weekly-weather.json");

  const ids = data.map(d => d.id).sort((a, b) => a - b);

  const x = d3.scaleBand()
    .domain(ids)
    .range([0, width])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  const y = d3.scaleLinear()
    .domain([10, 70])
    .range([height, 0]);

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const bc = d => x(d.id) + x.bandwidth() / 2;

  data.forEach(d => {
    if (d.record) {
      g.append("rect")
        .attr("x", bc(d) - 10).attr("width", 20)
        .attr("y", y(d.record.high))
        .attr("height", y(d.record.low) - y(d.record.high))
        .attr("fill", "#ccc");
    }
    if (d.normal) {
      g.append("rect")
        .attr("x", bc(d) - 10).attr("width", 20)
        .attr("y", y(d.normal.high))
        .attr("height", y(d.normal.low) - y(d.normal.high))
        .attr("fill", "#999");
    }
    if (d.actual) {
      g.append("rect")
        .attr("x", bc(d) - 6).attr("width", 12)
        .attr("y", y(d.actual.high))
        .attr("height", y(d.actual.low) - y(d.actual.high))
        .attr("fill", "#000");
    }
    if (d.forecast) {
      if (d.forecast.low) {
        g.append("rect")
          .attr("x", bc(d) - 6).attr("width", 12)
          .attr("y", y(d.forecast.low.high))
          .attr("height", y(d.forecast.low.low) - y(d.forecast.low.high))
          .attr("fill", "#000");
      }
      if (d.forecast.low && d.forecast.high) {
        g.append("rect")
          .attr("x", bc(d) - 1.5).attr("width", 3)
          .attr("y", y(d.forecast.high.low))
          .attr("height", y(d.forecast.low.high) - y(d.forecast.high.low))
          .attr("fill", "#000");
      }
      if (d.forecast.high) {
        g.append("rect")
          .attr("x", bc(d) - 6).attr("width", 12)
          .attr("y", y(d.forecast.high.high))
          .attr("height", y(d.forecast.high.low) - y(d.forecast.high.high))
          .attr("fill", "#000");
      }
    }
  });

  g.selectAll(".day-label")
    .data(data)
    .join("text")
    .attr("x", d => bc(d))
    .attr("y", -5)
    .attr("text-anchor", "middle")
    .attr("font-size", 10)
    .attr("fill", "black")
    .text(d => d.day);

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Temperature (F)");
})();
