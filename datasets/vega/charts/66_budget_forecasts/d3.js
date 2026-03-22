const width = 700;
const height = 400;
const padding = 5;
const margin = { top: 40, right: 80, bottom: 30, left: 10 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "#edf1f7");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const currentYear = 2010;

(async () => {
  const rawData = await d3.json("../../data/budgets.json");

  rawData.forEach(d => {
    d.abs = Math.abs(d.value);
    d.type = d.value < 0 ? "deficit" : "surplus";
  });

  const forecastYears = [...new Set(rawData.map(d => d.forecastYear))].sort((a, b) => a - b);

  const x = d3.scaleBand()
    .domain(forecastYears)
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(rawData, d => d.value))
    .range([height, 0]);

  // Bottom axis (grid lines as white)
  const bottomAxisValues = [1982, 1986, 1990, 1994, 1998, 2002, 2006, 2010, 2014, 2018];
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x)
      .tickValues(bottomAxisValues)
      .tickSize(0))
    .call(g => g.select(".domain").remove())
    .selectAll("text")
    .attr("dy", "1em");

  // White grid lines from bottom axis
  bottomAxisValues.forEach(v => {
    g.append("line")
      .attr("x1", x(v))
      .attr("x2", x(v))
      .attr("y1", 0)
      .attr("y2", height)
      .attr("stroke", "white")
      .attr("stroke-opacity", 0.75);
  });

  // Right axis
  const rightAxisValues = [0, -0.5, -1, -1.5];
  g.append("g")
    .attr("transform", `translate(${width},0)`)
    .call(d3.axisRight(y)
      .tickValues(rightAxisValues)
      .tickSize(0)
      .tickFormat(d => d3.format("$.1f")(d) + " trillion"))
    .call(g => g.select(".domain").remove());

  // White grid lines from right axis
  rightAxisValues.forEach(v => {
    g.append("line")
      .attr("x1", 0)
      .attr("x2", width)
      .attr("y1", y(v))
      .attr("y2", y(v))
      .attr("stroke", "white")
      .attr("stroke-opacity", 0.75);
  });

  // Filter data for current year
  const budgetsCurrent = rawData.filter(d => d.budgetYear <= currentYear);

  // Group by budgetYear for forecast lines
  const grouped = d3.groups(budgetsCurrent, d => d.budgetYear);

  const line = d3.line()
    .x(d => x(d.forecastYear))
    .y(d => y(d.value));

  // Thin forecast lines
  grouped.forEach(([, values]) => {
    g.append("path")
      .datum(values)
      .attr("fill", "none")
      .attr("stroke", "steelblue")
      .attr("stroke-width", 1)
      .attr("stroke-opacity", 0.25)
      .attr("d", line);
  });

  // Actual line (forecastYear == budgetYear - 1)
  const budgetsActual = budgetsCurrent.filter(d => d.forecastYear === d.budgetYear - 1);
  g.append("path")
    .datum(budgetsActual)
    .attr("fill", "none")
    .attr("stroke", "steelblue")
    .attr("stroke-width", 3)
    .attr("d", line);

  // Zero line up to currentYear
  g.append("line")
    .attr("x1", 0)
    .attr("x2", x(currentYear))
    .attr("y1", y(0))
    .attr("y2", y(0))
    .attr("stroke", "#000")
    .attr("stroke-width", 1);

  // Triangle handle at currentYear on zero line
  const triSize = 400;
  const triSide = Math.sqrt(triSize);
  g.append("path")
    .attr("d", d3.symbol().type(d3.symbolTriangle).size(triSize)())
    .attr("transform", `translate(${x(currentYear)},${y(0) + 1}) rotate(180)`)
    .attr("fill", "#fff")
    .attr("stroke", "#000")
    .attr("stroke-width", 0.5);

  // Year label
  g.append("text")
    .attr("x", 0)
    .attr("y", -15)
    .attr("font-size", 32)
    .attr("font-weight", "bold")
    .attr("fill", "steelblue")
    .text(currentYear);
})();
