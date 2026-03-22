(async () => {
  const raw = await d3.csv("../../data/seattle-weather.csv", d3.autoType);
  raw.sort((a, b) => a.date - b.date);

  raw.forEach((d, i) => {
    const windowStart = Math.max(0, i - 15);
    const windowEnd = Math.min(raw.length - 1, i + 15);
    const window = raw.slice(windowStart, windowEnd + 1);
    d.rolling_mean = d3.mean(window, w => w.temp_max);
  });

  const validRaw = raw.filter(d => !isNaN(d.date) && isFinite(d.temp_max));

  const width = 400;
  const height = 300;
  const margin = {top: 10, right: 20, bottom: 40, left: 60};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const allVals = [...validRaw.map(d => d.temp_max), ...raw.map(d => d.rolling_mean).filter(isFinite)];

  const x = d3.scaleTime()
    .domain(d3.extent(raw, d => d.date))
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
    .attr("cx", d => x(d.date))
    .attr("cy", d => y(d.temp_max))
    .attr("r", Math.sqrt(20 / Math.PI))
    .attr("fill", "transparent")
    .attr("stroke", "#4c78a8")
    .attr("opacity", 0.3);

  const line = d3.line()
    .defined(d => isFinite(d.rolling_mean))
    .x(d => x(d.date))
    .y(d => y(d.rolling_mean));

  g.append("path")
    .datum(raw)
    .attr("fill", "none")
    .attr("stroke", "red")
    .attr("stroke-width", 3)
    .attr("d", line);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Date");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -45)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Max Temperature and Rolling Mean");
})();
