// Recreate: Past recessions since 1857, sorted by duration (no annotations)
// Assumes d3 v7+ is already loaded in the HTML

const data = [
  { start: "October 1873", months: 65, era: "1857-1979" },
  { start: "August 1929", months: 43, era: "1857-1979" },
  { start: "March 1882", months: 38, era: "1857-1979" },
  { start: "April 1865", months: 30, era: "1857-1979" },
  { start: "January 1910", months: 24, era: "1857-1979" },
  { start: "September 1902", months: 23, era: "1857-1979" },
  { start: "January 1913", months: 23, era: "1857-1979" },
  { start: "June 1857", months: 18, era: "1857-1979" },
  { start: "June 1869", months: 18, era: "1857-1979" },
  { start: "December 1895", months: 18, era: "1857-1979" },
  { start: "June 1899", months: 18, era: "1857-1979" },
  { start: "January 1920", months: 18, era: "1857-1979" },
  { start: "December 2007", months: 18, era: "1980-2022" },
  { start: "January 1893", months: 17, era: "1857-1979" },
  { start: "November 1973", months: 16, era: "1857-1979" },
  { start: "July 1981", months: 16, era: "1980-2022" },
  { start: "May 1923", months: 14, era: "1857-1979" },
  { start: "March 1887", months: 13, era: "1857-1979" },
  { start: "May 1907", months: 13, era: "1857-1979" },
  { start: "October 1926", months: 13, era: "1857-1979" },
  { start: "May 1937", months: 13, era: "1857-1979" },
  { start: "November 1948", months: 11, era: "1857-1979" },
  { start: "December 1969", months: 11, era: "1857-1979" },
  { start: "July 1953", months: 10, era: "1857-1979" },
  { start: "April 1960", months: 10, era: "1857-1979" },
  { start: "July 1890", months: 8, era: "1857-1979" },
  { start: "October 1860", months: 8, era: "1857-1979" },
  { start: "February 1945", months: 8, era: "1857-1979" },
  { start: "August 1957", months: 8, era: "1857-1979" },
  { start: "July 1990", months: 8, era: "1980-2022" },
  { start: "March 2001", months: 8, era: "1980-2022" },
  { start: "August 1918", months: 7, era: "1857-1979" },
  { start: "January 1980", months: 6, era: "1980-2022" },
  { start: "February 2020", months: 2, era: "1980-2022" }
];

// Sort by duration (descending)
data.sort((a, b) => b.months - a.months);

const margin = { top: 55, right: 140, bottom: 45, left: 150 };
const width = 620;
const height = 680;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Scales
const x = d3
  .scaleLinear()
  .domain([0, 66])
  .range([0, width]);

const y = d3
  .scaleBand()
  .domain(data.map(d => d.start))
  .range([0, height])
  .paddingInner(0.25)
  .paddingOuter(0.08);

const color = d3
  .scaleOrdinal()
  .domain(["1857-1979", "1980-2022"])
  .range(["#d99ab4", "#6f6f6f"]);

// X axis (top)
g.append("g")
  .call(
    d3
      .axisTop(x)
      .tickValues([0, 12, 24, 36, 48, 60])
      .tickSize(4)
  )
  .call(g => g.selectAll(".tick line").attr("stroke", "#cfcfcf"))
  .call(g => g.selectAll(".domain").attr("stroke", "#cfcfcf"))
  .call(g =>
    g
      .selectAll("text")
      .style("font-family", "sans-serif")
      .style("font-size", "12px")
      .style("fill", "#4a4a4a")
  );

// Gridlines
g.append("g")
  .attr("class", "grid")
  .call(
    d3
      .axisTop(x)
      .tickValues([0, 12, 24, 36, 48, 60])
      .tickSize(-height)
      .tickFormat("")
  )
  .call(g => g.selectAll("line").attr("stroke", "#e9e9e9"))
  .call(g => g.select(".domain").remove());

// Y axis (left)
g.append("g")
  .call(d3.axisLeft(y).tickSize(0))
  .call(g => g.select(".domain").remove())
  .call(g =>
    g
      .selectAll("text")
      .style("font-family", "sans-serif")
      .style("font-size", "12px")
      .style("fill", "#4a4a4a")
  );

// Bars
g.selectAll("rect")
  .data(data)
  .enter()
  .append("rect")
  .attr("y", d => y(d.start))
  .attr("x", 0)
  .attr("height", y.bandwidth())
  .attr("width", d => x(d.months))
  .attr("fill", d => color(d.era));

// Title
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 30)
  .text("Past recessions since 1857, sorted by duration")
  .style("font-family", "sans-serif")
  .style("font-size", "16px")
  .style("font-weight", "bold")
  .style("fill", "#000");

// X-axis title
svg
  .append("text")
  .attr("x", margin.left + width / 2)
  .attr("y", margin.top - 25)
  .attr("text-anchor", "middle")
  .text("MONTHS")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("font-weight", "bold")
  .style("fill", "#4a4a4a");

// Y-axis title
svg
  .append("text")
  .attr("x", 20)
  .attr("y", margin.top + 20)
  .text("START DATE")
  .style("font-family", "sans-serif")
  .style("font-size", "11px")
  .style("font-weight", "bold")
  .style("fill", "#7a7a7a");

// Legend
const legend = svg
  .append("g")
  .attr("transform", `translate(${margin.left + 395},${margin.top + 235})`);

["1857-1979", "1980-2022"].forEach((key, i) => {
  const row = legend.append("g").attr("transform", `translate(0,${i * 22})`);

  row
    .append("rect")
    .attr("width", 12)
    .attr("height", 12)
    .attr("fill", color(key));

  row
    .append("text")
    .attr("x", 18)
    .attr("y", 10)
    .text(key)
    .style("font-family", "sans-serif")
    .style("font-size", "12px")
    .style("fill", "#4a4a4a");
});

// Source
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + 30)
  .text("Source: National Bureau of Economic Research")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#6b6b6b");

