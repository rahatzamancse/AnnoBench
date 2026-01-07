// d3 v6+
// Assumes the HTML page loads d3 and then this script, with an empty <body>.

const data = [
  { site: "CNN.com", value: 131.4 },
  { site: "Vox Media", value: 87.2 },
  { site: "The New York Times Brand", value: 78.8 },
  { site: "Washingtonpost.com", value: 75.0 },
  { site: "BuzzFeed", value: 72.3 },
  { site: "USAToday.com", value: 69.7 },
  { site: "The Wall Street Journal Online", value: 47.2 },
  { site: "The Guardian US", value: 43.5 },
  { site: "HuffPost US", value: 29.6 }
].slice().sort((a, b) => d3.descending(a.value, b.value));

const width = 520;
const height = 300;
const margin = { top: 40, right: 30, bottom: 40, left: 210 };

const outerW = width + margin.left + margin.right;
const outerH = height + margin.top + margin.bottom;

const barH = 24; // fixed bar thickness to mimic the reference

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", outerW)
  .attr("height", outerH)
  .style("background", "white");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 18)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "16px")
  .style("font-weight", "700")
  .style("fill", "#111")
  .text("Total Digital Population, Unique Visitors (millions), May 2021");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear().domain([0, 140]).range([0, width]);
const y = d3
  .scaleBand()
  .domain(data.map((d) => d.site))
  .range([0, height])
  .paddingInner(0.35)
  .paddingOuter(0.15);

// ----- Gridlines (top x-axis grid) -----
const tickVals = [0, 20, 40, 60, 80, 100, 120];

g.append("g")
  .attr("class", "x-grid")
  .call(
    d3
      .axisTop(x)
      .tickValues(tickVals)
      .tickSize(-height)
      .tickFormat("")
  )
  .call((sel) => sel.select(".domain").remove())
  .call((sel) =>
    sel
      .selectAll("line")
      .attr("stroke", "#D9D9D9")
      .attr("stroke-width", 1)
  );

// ----- X axis (top) -----
const xAxis = g
  .append("g")
  .attr("class", "x-axis")
  .call(
    d3
      .axisTop(x)
      .tickValues(tickVals)
      .tickSize(4)
      .tickPadding(6)
  );

xAxis
  .selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#666666");

xAxis
  .selectAll("line")
  .attr("stroke", "#777777")
  .attr("stroke-width", 1);

xAxis
  .select(".domain")
  .attr("stroke", "#777777")
  .attr("stroke-width", 1);

// ----- Y axis (left) -----
const yAxis = g.append("g").attr("class", "y-axis").call(d3.axisLeft(y).tickSize(0).tickPadding(10));

yAxis
  .selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "13px")
  .style("fill", "#444444");

yAxis.select(".domain").attr("stroke", "#777777").attr("stroke-width", 1);

// Ensure no tick lines
yAxis.selectAll("line").remove();

// ----- Bars -----
const row = g
  .append("g")
  .selectAll("g.row")
  .data(data)
  .enter()
  .append("g")
  .attr("class", "row")
  .attr("transform", (d) => `translate(0,${y(d.site)})`);

row
  .append("rect")
  .attr("x", x(0))
  .attr("y", (y.bandwidth() - barH) / 2)
  .attr("width", (d) => x(d.value) - x(0))
  .attr("height", barH)
  .attr("fill", "#D7D7D2");

// ----- Value labels at bar end -----
row
  .append("text")
  .attr("x", (d) => x(d.value) + 8)
  .attr("y", y.bandwidth() / 2)
  .attr("dy", "0.35em")
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "13px")
  .style("fill", "#444444")
  .text((d) => d.value.toFixed(1));

// ----- Source note (footnote) -----
svg
  .append("text")
  .attr("x", 12)
  .attr("y", outerH - 12)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "11px")
  .style("fill", "#777777")
  .text(
    "Source: Comscore Media Metrix* Multi-Platform, Custom-Defined List (including Entities Above), Total Digital Audience, May 2021, U.S."
  );

