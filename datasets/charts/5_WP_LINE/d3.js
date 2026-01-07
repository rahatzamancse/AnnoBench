// Assumes d3 v7+ is already loaded in the HTML

const data = [
  { sp: 1031, ur: 9.4 }, { sp: 1060, ur: 9.6 }, { sp: 1085, ur: 9.7 },
  { sp: 1100, ur: 9.8 }, { sp: 1120, ur: 9.6 }, { sp: 1145, ur: 9.4 },
  { sp: 1160, ur: 9.2 }, { sp: 1180, ur: 9.1 }, { sp: 1200, ur: 9.0 },
  { sp: 1225, ur: 9.0 }, { sp: 1250, ur: 9.1 }, { sp: 1275, ur: 9.0 },
  { sp: 1300, ur: 8.9 }, { sp: 1325, ur: 8.8 }, { sp: 1350, ur: 8.7 },
  { sp: 1375, ur: 8.6 }, { sp: 1400, ur: 8.5 }, { sp: 1425, ur: 8.4 },
  { sp: 1450, ur: 8.2 }, { sp: 1475, ur: 8.1 }, { sp: 1500, ur: 8.0 },
  { sp: 1525, ur: 7.9 }, { sp: 1550, ur: 7.8 }, { sp: 1575, ur: 7.7 },
  { sp: 1600, ur: 7.6 }, { sp: 1625, ur: 7.5 }, { sp: 1650, ur: 7.4 },
  { sp: 1675, ur: 7.3 }, { sp: 1700, ur: 7.2 }, { sp: 1725, ur: 7.1 },
  { sp: 1750, ur: 7.0 }, { sp: 1775, ur: 6.9 }, { sp: 1800, ur: 6.8 },
  { sp: 1825, ur: 6.6 }, { sp: 1850, ur: 6.5 }, { sp: 1875, ur: 6.4 },
  { sp: 1900, ur: 6.2 }, { sp: 1925, ur: 6.1 }, { sp: 1950, ur: 5.9 },
  { sp: 1975, ur: 5.8 }, { sp: 2000, ur: 5.6 }, { sp: 2025, ur: 5.5 },
  { sp: 2050, ur: 5.4 }, { sp: 2075, ur: 5.3 }, { sp: 2100, ur: 5.2 },
  { sp: 2125, ur: 5.1 }, { sp: 2150, ur: 5.0 }, { sp: 2175, ur: 4.9 },
  { sp: 2200, ur: 4.9 }, { sp: 2225, ur: 4.8 }, { sp: 2250, ur: 4.7 },
  { sp: 2275, ur: 4.7 }, { sp: 2300, ur: 4.6 }, { sp: 2325, ur: 4.6 },
  { sp: 2350, ur: 4.5 }, { sp: 2375, ur: 4.4 }, { sp: 2400, ur: 4.4 },
  { sp: 2425, ur: 4.3 }, { sp: 2450, ur: 4.2 }, { sp: 2475, ur: 4.1 },
  { sp: 2500, ur: 4.1 }, { sp: 2525, ur: 4.0 }, { sp: 2550, ur: 3.9 },
  { sp: 2575, ur: 3.9 }, { sp: 2585, ur: 4.4 }, { sp: 2625, ur: 3.9 },
  { sp: 2650, ur: 3.8 }, { sp: 2675, ur: 3.8 }, { sp: 2700, ur: 3.7 },
  { sp: 2725, ur: 3.7 }, { sp: 2750, ur: 3.6 }, { sp: 2775, ur: 3.6 },
  { sp: 2800, ur: 3.6 }, { sp: 2825, ur: 3.6 }, { sp: 2850, ur: 3.6 },
  { sp: 2875, ur: 3.6 }, { sp: 2900, ur: 3.6 }, { sp: 2925, ur: 3.5 },
  { sp: 2950, ur: 3.5 }, { sp: 2975, ur: 3.5 }, { sp: 3000, ur: 3.5 },
  { sp: 3025, ur: 3.5 }, { sp: 3050, ur: 3.5 }, { sp: 3075, ur: 3.5 },
  { sp: 3100, ur: 3.5 }, { sp: 3125, ur: 3.5 }, { sp: 3150, ur: 3.5 },
  { sp: 3180, ur: 3.5 }, { sp: 3200, ur: 3.5 }
];

const margin = { top: 70, right: 30, bottom: 80, left: 75 };
const width = 560;
const height = 420;

const svg = d3.select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear()
  .domain([1000, 3500])
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([3, 15])
  .range([height, 0]);

// Gridlines
g.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([3, 6, 9, 12, 15])
      .tickSize(-width)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#d9d9d9");

g.append("g")
  .call(
    d3.axisBottom(x)
      .tickValues([1000, 1500, 2000, 2500, 3000, 3500])
      .tickSize(-height)
      .tickFormat("")
  )
  .attr("transform", `translate(0,${height})`)
  .selectAll("line")
  .attr("stroke", "#d9d9d9");

// Axes
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3.axisBottom(x)
      .tickValues([1000, 1500, 2000, 2500, 3000, 3500])
      .tickFormat(d3.format(",d"))
  )
  .call(g => g.select(".domain").remove());

g.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([3, 6, 9, 12, 15])
  )
  .call(g => g.select(".domain").remove());

// Line
g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#d38b2a")
  .attr("stroke-width", 2)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round")
  .attr("d", d3.line()
    .x(d => x(d.sp))
    .y(d => y(d.ur))
  );

// Points
g.selectAll("circle")
  .data(data)
  .enter()
  .append("circle")
  .attr("cx", d => x(d.sp))
  .attr("cy", d => y(d.ur))
  .attr("r", 3)
  .attr("fill", "white")
  .attr("stroke", "#d38b2a")
  .attr("stroke-width", 1.5);

// Titles
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 32)
  .attr("text-anchor", "start")
  .attr("font-size", 24)
  .attr("font-weight", "bold")
  .text("The stock market-job market link");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 58)
  .attr("text-anchor", "start")
  .attr("font-size", 16)
  .attr("fill", "#666")
  .text("S&P 500 vs. monthly unemployment rate since June 2010");

// Axis labels
svg.append("text")
  .attr("x", margin.left + width / 2)
  .attr("y", margin.top + height + 50)
  .attr("text-anchor", "middle")
  .attr("font-weight", "bold")
  .text("S&P 500");

svg.append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -(margin.top + height / 2))
  .attr("y", 20)
  .attr("text-anchor", "middle")
  .attr("font-weight", "bold")
  .text("UNEMPLOYMENT RATE");

// Footer
svg.append("text")
  .attr("x", margin.left)
  .attr("y", margin.top + height + 70)
  .attr("text-anchor", "start")
  .attr("font-size", 12)
  .attr("fill", "#444")
  .text("Source: St. Louis Federal Reserve");

svg.append("text")
  .attr("x", margin.left + width)
  .attr("y", margin.top + height + 70)
  .attr("text-anchor", "end")
  .attr("font-size", 12)
  .attr("font-weight", "bold")
  .attr("fill", "#444")
  .text("THE WASHINGTON POST");

