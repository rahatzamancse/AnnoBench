// Requires D3 v6+ loaded in the HTML (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>)

const data = [
  { year: 1988, justice: "Kennedy", party: "R", score: 1.0 },
  { year: 1990, justice: "Kennedy", party: "R", score: 0.8 },
  { year: 1992, justice: "Kennedy", party: "R", score: 0.6 },
  { year: 1994, justice: "Kennedy", party: "R", score: 0.5 },
  { year: 1996, justice: "Kennedy", party: "R", score: 0.6 },
  { year: 1998, justice: "Kennedy", party: "R", score: 0.6 },
  { year: 2000, justice: "Kennedy", party: "R", score: 0.3 },
  { year: 2002, justice: "Kennedy", party: "R", score: 0.1 },
  { year: 2004, justice: "Kennedy", party: "R", score: 0.0 },
  { year: 2006, justice: "Kennedy", party: "R", score: 0.3 },
  { year: 2008, justice: "Kennedy", party: "R", score: 0.4 },
  { year: 2010, justice: "Kennedy", party: "R", score: 0.3 },
  { year: 2012, justice: "Kennedy", party: "R", score: 0.1 },
  { year: 2014, justice: "Kennedy", party: "R", score: -0.2 },
  { year: 2016, justice: "Kennedy", party: "R", score: 0.1 },
  { year: 2017, justice: "Kennedy", party: "R", score: 0.5 },

  { year: 1992, justice: "Thomas", party: "R", score: 2.6 },
  { year: 1994, justice: "Thomas", party: "R", score: 3.3 },
  { year: 1996, justice: "Thomas", party: "R", score: 3.7 },
  { year: 1998, justice: "Thomas", party: "R", score: 3.8 },
  { year: 2000, justice: "Thomas", party: "R", score: 3.8 },
  { year: 2002, justice: "Thomas", party: "R", score: 3.9 },
  { year: 2004, justice: "Thomas", party: "R", score: 4.0 },
  { year: 2006, justice: "Thomas", party: "R", score: 3.8 },
  { year: 2008, justice: "Thomas", party: "R", score: 3.4 },
  { year: 2010, justice: "Thomas", party: "R", score: 3.1 },
  { year: 2012, justice: "Thomas", party: "R", score: 3.0 },
  { year: 2014, justice: "Thomas", party: "R", score: 3.0 },
  { year: 2016, justice: "Thomas", party: "R", score: 3.0 },
  { year: 2017, justice: "Thomas", party: "R", score: 3.0 },

  { year: 2006, justice: "Alito", party: "R", score: 1.2 },
  { year: 2008, justice: "Alito", party: "R", score: 1.6 },
  { year: 2010, justice: "Alito", party: "R", score: 1.9 },
  { year: 2012, justice: "Alito", party: "R", score: 2.0 },
  { year: 2014, justice: "Alito", party: "R", score: 1.7 },
  { year: 2016, justice: "Alito", party: "R", score: 1.9 },
  { year: 2017, justice: "Alito", party: "R", score: 2.2 },

  { year: 2006, justice: "Roberts", party: "R", score: 1.3 },
  { year: 2008, justice: "Roberts", party: "R", score: 1.2 },
  { year: 2010, justice: "Roberts", party: "R", score: 0.9 },
  { year: 2012, justice: "Roberts", party: "R", score: 0.4 },
  { year: 2014, justice: "Roberts", party: "R", score: 0.0 },
  { year: 2016, justice: "Roberts", party: "R", score: 0.2 },
  { year: 2017, justice: "Roberts", party: "R", score: 0.6 },

  { year: 2017, justice: "Gorsuch", party: "R", score: 1.1 },

  { year: 1994, justice: "Breyer", party: "D", score: -0.4 },
  { year: 1996, justice: "Breyer", party: "D", score: -0.8 },
  { year: 1998, justice: "Breyer", party: "D", score: -1.2 },
  { year: 2000, justice: "Breyer", party: "D", score: -1.5 },
  { year: 2002, justice: "Breyer", party: "D", score: -1.6 },
  { year: 2004, justice: "Breyer", party: "D", score: -1.4 },
  { year: 2006, justice: "Breyer", party: "D", score: -1.6 },
  { year: 2008, justice: "Breyer", party: "D", score: -1.5 },
  { year: 2010, justice: "Breyer", party: "D", score: -1.6 },
  { year: 2012, justice: "Breyer", party: "D", score: -1.7 },
  { year: 2014, justice: "Breyer", party: "D", score: -1.6 },
  { year: 2016, justice: "Breyer", party: "D", score: -1.7 },
  { year: 2017, justice: "Breyer", party: "D", score: -1.7 },

  { year: 2010, justice: "Kagan", party: "D", score: -1.6 },
  { year: 2012, justice: "Kagan", party: "D", score: -1.8 },
  { year: 2014, justice: "Kagan", party: "D", score: -1.7 },
  { year: 2016, justice: "Kagan", party: "D", score: -1.8 },
  { year: 2017, justice: "Kagan", party: "D", score: -1.8 },

  { year: 1994, justice: "Ginsburg", party: "D", score: -0.6 },
  { year: 1996, justice: "Ginsburg", party: "D", score: -1.0 },
  { year: 1998, justice: "Ginsburg", party: "D", score: -1.4 },
  { year: 2000, justice: "Ginsburg", party: "D", score: -1.6 },
  { year: 2002, justice: "Ginsburg", party: "D", score: -1.7 },
  { year: 2004, justice: "Ginsburg", party: "D", score: -1.8 },
  { year: 2006, justice: "Ginsburg", party: "D", score: -1.7 },
  { year: 2008, justice: "Ginsburg", party: "D", score: -1.8 },
  { year: 2010, justice: "Ginsburg", party: "D", score: -2.4 },
  { year: 2012, justice: "Ginsburg", party: "D", score: -3.0 },
  { year: 2014, justice: "Ginsburg", party: "D", score: -3.1 },
  { year: 2016, justice: "Ginsburg", party: "D", score: -3.2 },
  { year: 2017, justice: "Ginsburg", party: "D", score: -3.0 },

  { year: 2010, justice: "Sotomayor", party: "D", score: -2.0 },
  { year: 2012, justice: "Sotomayor", party: "D", score: -2.7 },
  { year: 2014, justice: "Sotomayor", party: "D", score: -3.1 },
  { year: 2016, justice: "Sotomayor", party: "D", score: -3.4 },
  { year: 2017, justice: "Sotomayor", party: "D", score: -3.5 }
];

// ---- Layout ----
const outerW = 740 + 70 + 90;
const outerH = 360 + 30 + 40;

const margin = { top: 30, right: 90, bottom: 40, left: 70 };
const width = 740;
const height = 360;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", outerW)
  .attr("height", outerH)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// ---- Scales ----
const x = d3
  .scaleLinear()
  .domain(d3.extent(data, (d) => d.year))
  .range([0, width]);

const y = d3.scaleLinear().domain([-4, 4]).range([height, 0]);

// ---- Axes styling ----
const xAxis = d3
  .axisBottom(x)
  .ticks(8)
  .tickFormat(d3.format("d"));

const yTickValues = [-4, -2, 2, 4];
const yAxis = d3
  .axisLeft(y)
  .tickValues(yTickValues)
  .tickFormat((d) => (d > 0 ? `+${d}` : `${d}`))
  .tickSize(0);

// Gridlines (y)
g.append("g")
  .attr("class", "y-grid")
  .call(
    d3
      .axisLeft(y)
      .tickValues(yTickValues)
      .tickSize(-width)
      .tickFormat("")
  )
  .call((sel) => sel.select(".domain").remove())
  .call((sel) =>
    sel
      .selectAll("line")
      .attr("stroke", "#e6e6e6")
      .attr("stroke-width", 1)
  );

// Zero line
g.append("line")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", y(0))
  .attr("y2", y(0))
  .attr("stroke", "#333333")
  .attr("stroke-width", 1);

// Y axis
g.append("g")
  .attr("class", "y-axis")
  .call(yAxis)
  .call((sel) => sel.select(".domain").remove())
  .call((sel) =>
    sel
      .selectAll("text")
      .attr("font-family", "sans-serif")
      .attr("font-size", 12)
      .attr("fill", "#777")
  );

// X axis
g.append("g")
  .attr("class", "x-axis")
  .attr("transform", `translate(0,${height})`)
  .call(xAxis)
  .call((sel) => sel.select(".domain").attr("stroke", "#cccccc"))
  .call((sel) => sel.selectAll("line").attr("stroke", "#cccccc"))
  .call((sel) =>
    sel
      .selectAll("text")
      .attr("font-family", "sans-serif")
      .attr("font-size", 12)
      .attr("fill", "#555")
  );

// ---- Y label (multi-line) ----
g.append("text")
  .attr("x", 0)
  .attr("y", height / 2)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "middle")
  .attr("font-family", "sans-serif")
  .attr("font-size", 14)
  .attr("fill", "#777")
  .selectAll("tspan")
  .data(["Martin-", "Quinn", "score"])
  .enter()
  .append("tspan")
  .attr("x", 0)
  .attr("dy", (d, i) => (i === 0 ? 0 : 14))
  .text((d) => d);

// ---- Legend (top) ----
const legend = g.append("g").attr("transform", `translate(${width / 2 - 170},${-20})`);

const legendItems = [
  { label: "Nominated by a Republican", color: "#D7191C" },
  { label: "Nominated by a Democrat", color: "#2C7BB6" }
];

legendItems.forEach((item, i) => {
  const x0 = i === 0 ? 0 : 250;

  legend
    .append("line")
    .attr("x1", x0)
    .attr("x2", x0 + 46)
    .attr("y1", 0)
    .attr("y2", 0)
    .attr("stroke", item.color)
    .attr("stroke-width", 2);

  legend
    .append("text")
    .attr("x", x0 + 54)
    .attr("y", 0)
    .attr("text-anchor", "start")
    .attr("dominant-baseline", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 13)
    .attr("fill", "#555")
    .text(item.label);
});

// ---- Lines ----
const colorFor = (d) => (d.justice === "Kennedy" ? "#F2C84B" : d.party === "R" ? "#D7191C" : "#2C7BB6");

const grouped = d3.groups(
  data.slice().sort((a, b) => d3.ascending(a.year, b.year)),
  (d) => d.justice
);

const line = d3
  .line()
  .x((d) => x(d.year))
  .y((d) => y(d.score));

g.append("g")
  .attr("class", "lines")
  .selectAll("path")
  .data(grouped)
  .enter()
  .append("path")
  .attr("fill", "none")
  .attr("stroke", (d) => colorFor(d[1][0]))
  .attr("stroke-width", 2)
  .attr("d", (d) => line(d[1]));

