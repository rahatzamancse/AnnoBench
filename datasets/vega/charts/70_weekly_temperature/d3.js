(async () => {
  const width = 250;
  const height = 200;
  const margin = { top: 20, right: 40, bottom: 5, left: 5 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const weather = await d3.json("../../data/weekly-weather.json");
  const actual = weather.filter(d => d.actual);
  const forecast = weather.filter(d => d.forecast);

  const x = d3.scaleBand()
    .domain(weather.map(d => d.id))
    .range([0, width])
    .padding(0.1);

  const allTemps = weather.flatMap(d => [d.record.low, d.record.high]);
  const y = d3.scaleLinear()
    .domain(d3.extent(allTemps)).nice()
    .range([height, 0]);

  const bw = x.bandwidth();

  g.selectAll("text.day")
    .data(weather)
    .join("text")
    .attr("x", d => x(d.id) + bw / 2)
    .attr("y", 0)
    .attr("fill", "#000")
    .attr("text-anchor", "center")
    .attr("dominant-baseline", "auto")
    .attr("font-size", 11)
    .text(d => d.day);

  g.selectAll("rect.record")
    .data(weather)
    .join("rect")
    .attr("x", d => x(d.id))
    .attr("width", bw - 1)
    .attr("y", d => y(d.record.high))
    .attr("height", d => y(d.record.low) - y(d.record.high))
    .attr("fill", "#ccc");

  g.selectAll("rect.normal")
    .data(weather)
    .join("rect")
    .attr("x", d => x(d.id))
    .attr("width", bw - 1)
    .attr("y", d => y(d.normal.high))
    .attr("height", d => y(d.normal.low) - y(d.normal.high))
    .attr("fill", "#999");

  g.selectAll("rect.actual")
    .data(actual)
    .join("rect")
    .attr("x", d => x(d.id) + 4)
    .attr("width", bw - 8 - 1)
    .attr("y", d => y(d.actual.high))
    .attr("height", d => y(d.actual.low) - y(d.actual.high))
    .attr("fill", "#000");

  g.selectAll("rect.forecast-outer")
    .data(forecast)
    .join("rect")
    .attr("x", d => x(d.id) + 9)
    .attr("width", bw - 18 - 1)
    .attr("y", d => y(d.forecast.high.high))
    .attr("height", d => y(d.forecast.low.low) - y(d.forecast.high.high))
    .attr("fill", "#000");

  g.selectAll("rect.forecast-low")
    .data(forecast)
    .join("rect")
    .attr("x", d => x(d.id) + 4)
    .attr("width", bw - 8 - 1)
    .attr("y", d => y(d.forecast.low.high))
    .attr("height", d => y(d.forecast.low.low) - y(d.forecast.low.high))
    .attr("fill", "#000");

  g.selectAll("rect.forecast-high")
    .data(forecast)
    .join("rect")
    .attr("x", d => x(d.id) + 4)
    .attr("width", bw - 8 - 1)
    .attr("y", d => y(d.forecast.high.high))
    .attr("height", d => y(d.forecast.high.low) - y(d.forecast.high.high))
    .attr("fill", "#000");

  const rightAxis = g.append("g")
    .attr("transform", `translate(${width},0)`)
    .call(
      d3.axisRight(y)
        .ticks(3)
        .tickSize(0)
        .tickPadding(0)
    );

  rightAxis.select(".domain").remove();

  g.append("g")
    .attr("transform", `translate(${width},0)`)
    .call(d3.axisRight(y).ticks(3).tickSize(-width).tickFormat(() => ""))
    .call(gg => gg.select(".domain").remove())
    .call(gg => gg.selectAll(".tick line").attr("stroke", "white"))
    .lower();
})();
