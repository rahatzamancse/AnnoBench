// d3.js chart recreation (line only, no shaded region)
// Assumes d3 is already loaded globally in the HTML (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>)

(function () {
  const data = [
    { date: "2020-03-01", value: 0 },
    { date: "2020-03-15", value: 1 },
    { date: "2020-03-29", value: 6 },
    { date: "2020-04-05", value: 16 },
    { date: "2020-04-12", value: 32 },
    { date: "2020-04-19", value: 48 },
    { date: "2020-04-26", value: 60 },
    { date: "2020-05-03", value: 70 },
    { date: "2020-05-10", value: 77 },
    { date: "2020-05-17", value: 82 },
    { date: "2020-05-24", value: 86 },
    { date: "2020-05-31", value: 90 }
  ];

  const parseDate = d3.timeParse("%Y-%m-%d");
  data.forEach(d => (d.date = parseDate(d.date)));

  const margin = { top: 44, right: 18, bottom: 52, left: 56 };
  const width = 620;
  const height = 360;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  // Title (top-left)
  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 28)
    .attr("text-anchor", "start")
    .style("font-family", "sans-serif")
    .style("font-size", "18px")
    .style("font-weight", "700")
    .style("fill", "#111111")
    .text("Projected cumulative deaths from coronavirus");

  const g = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3
    .scaleTime()
    .domain(d3.extent(data, d => d.date))
    .range([0, width]);

  const y = d3
    .scaleLinear()
    .domain([0, 200])
    .range([height, 0]);

  // Y gridlines (no labels)
  g.append("g")
    .attr("class", "y-grid")
    .call(
      d3
        .axisLeft(y)
        .tickValues([0, 50, 100, 150, 200])
        .tickSize(-width)
        .tickFormat("")
    )
    .call(sel => sel.select(".domain").remove())
    .call(sel => sel.selectAll("line").attr("stroke", "#d9d9d9").attr("stroke-width", 1))
    .call(sel => sel.selectAll("text").remove());

  // Y labels (no ticks, no domain)
  g.append("g")
    .attr("class", "y-axis")
    .call(
      d3
        .axisLeft(y)
        .tickValues([0, 50, 100, 150, 200])
        .tickSize(0)
    )
    .call(sel => sel.select(".domain").remove())
    .call(sel =>
      sel
        .selectAll("text")
        .style("font-family", "sans-serif")
        .style("font-size", "12px")
        .style("fill", "#111111")
    );

  // X axis: March / April / May ticks only (2020)
  const tickDates = [new Date(2020, 2, 1), new Date(2020, 3, 1), new Date(2020, 4, 1)];
  const monthFormat = d3.timeFormat("%B");

  g.append("g")
    .attr("class", "x-axis")
    .attr("transform", `translate(0,${height})`)
    .call(
      d3
        .axisBottom(x)
        .tickValues(tickDates)
        .tickFormat(monthFormat)
        .tickSize(0)
    )
    .call(sel => sel.select(".domain").remove())
    .call(sel =>
      sel
        .selectAll("text")
        .style("font-family", "sans-serif")
        .style("font-size", "14px")
        .style("fill", "#111111")
        .attr("dy", "1.1em")
    );

  // "THOUSANDS" label (top-left inside plot)
  g.append("text")
    .attr("x", 0)
    .attr("y", 14)
    .attr("text-anchor", "start")
    .style("font-family", "sans-serif")
    .style("font-size", "11px")
    .style("fill", "#777777")
    .text("THOUSANDS");

  // Line (monotone)
  const line = d3
    .line()
    .x(d => x(d.date))
    .y(d => y(d.value))
    .curve(d3.curveMonotoneX);

  g.append("path")
    .datum(data)
    .attr("fill", "none")
    .attr("stroke", "#111111")
    .attr("stroke-width", 3)
    .attr("stroke-linecap", "round")
    .attr("d", line);
})();

