// D3.js chart recreation (no event callout annotations)
// Assumes d3 (v6+) is already loaded in the hosting HTML.

const data = [
  // Fox
  { date: "2023-03-27", net: "Fox", value: 2.6 },
  { date: "2023-03-28", net: "Fox", value: 2.9 },
  { date: "2023-03-29", net: "Fox", value: 3.1 },
  { date: "2023-03-30", net: "Fox", value: 6.4 },
  { date: "2023-03-31", net: "Fox", value: 3.2 },
  { date: "2023-04-03", net: "Fox", value: 3.0 },
  { date: "2023-04-04", net: "Fox", value: 2.7 },
  { date: "2023-04-05", net: "Fox", value: 2.8 },
  { date: "2023-04-06", net: "Fox", value: 3.0 },
  { date: "2023-04-07", net: "Fox", value: 3.5 },
  { date: "2023-04-10", net: "Fox", value: 3.4 },
  { date: "2023-04-11", net: "Fox", value: 3.1 },
  { date: "2023-04-12", net: "Fox", value: 2.3 },
  { date: "2023-04-13", net: "Fox", value: 2.6 },
  { date: "2023-04-14", net: "Fox", value: 3.1 },
  { date: "2023-04-17", net: "Fox", value: 3.2 },
  { date: "2023-04-18", net: "Fox", value: 3.0 },
  { date: "2023-04-19", net: "Fox", value: 2.9 },
  { date: "2023-04-20", net: "Fox", value: 2.5 },
  { date: "2023-04-21", net: "Fox", value: 2.45 },
  { date: "2023-04-24", net: "Fox", value: 1.6 },
  { date: "2023-04-25", net: "Fox", value: 1.3 },
  { date: "2023-04-26", net: "Fox", value: 1.4 },
  { date: "2023-04-27", net: "Fox", value: 1.1 },
  { date: "2023-04-28", net: "Fox", value: 1.2 },
  { date: "2023-05-01", net: "Fox", value: 1.35 },
  { date: "2023-05-02", net: "Fox", value: 1.5 },
  { date: "2023-05-03", net: "Fox", value: 1.4 },
  { date: "2023-05-04", net: "Fox", value: 1.6 },
  { date: "2023-05-05", net: "Fox", value: 1.5 },
  { date: "2023-05-08", net: "Fox", value: 1.3 },
  { date: "2023-05-09", net: "Fox", value: 1.35 },
  { date: "2023-05-10", net: "Fox", value: 1.4 },
  { date: "2023-05-11", net: "Fox", value: 1.3 },
  { date: "2023-05-12", net: "Fox", value: 1.45 },
  { date: "2023-05-15", net: "Fox", value: 1.55 },
  { date: "2023-05-16", net: "Fox", value: 1.45 },
  { date: "2023-05-17", net: "Fox", value: 1.35 },
  { date: "2023-05-18", net: "Fox", value: 1.45 },
  { date: "2023-05-19", net: "Fox", value: 1.6 },

  // MSNBC
  { date: "2023-03-27", net: "MSNBC", value: 1.3 },
  { date: "2023-03-28", net: "MSNBC", value: 1.35 },
  { date: "2023-03-29", net: "MSNBC", value: 1.5 },
  { date: "2023-03-30", net: "MSNBC", value: 2.6 },
  { date: "2023-03-31", net: "MSNBC", value: 1.5 },
  { date: "2023-04-03", net: "MSNBC", value: 1.7 },
  { date: "2023-04-04", net: "MSNBC", value: 1.3 },
  { date: "2023-04-05", net: "MSNBC", value: 1.3 },
  { date: "2023-04-06", net: "MSNBC", value: 1.35 },
  { date: "2023-04-07", net: "MSNBC", value: 1.25 },
  { date: "2023-04-10", net: "MSNBC", value: 1.35 },
  { date: "2023-04-11", net: "MSNBC", value: 1.4 },
  { date: "2023-04-12", net: "MSNBC", value: 1.25 },
  { date: "2023-04-13", net: "MSNBC", value: 1.25 },
  { date: "2023-04-14", net: "MSNBC", value: 1.28 },
  { date: "2023-04-17", net: "MSNBC", value: 1.3 },
  { date: "2023-04-18", net: "MSNBC", value: 1.18 },
  { date: "2023-04-19", net: "MSNBC", value: 1.26 },
  { date: "2023-04-20", net: "MSNBC", value: 1.27 },
  { date: "2023-04-21", net: "MSNBC", value: 1.3 },
  { date: "2023-04-24", net: "MSNBC", value: 1.4 },
  { date: "2023-04-25", net: "MSNBC", value: 1.35 },
  { date: "2023-04-26", net: "MSNBC", value: 1.28 },
  { date: "2023-04-27", net: "MSNBC", value: 1.18 },
  { date: "2023-04-28", net: "MSNBC", value: 1.15 },
  { date: "2023-05-01", net: "MSNBC", value: 1.12 },
  { date: "2023-05-02", net: "MSNBC", value: 1.2 },
  { date: "2023-05-03", net: "MSNBC", value: 1.35 },
  { date: "2023-05-04", net: "MSNBC", value: 1.32 },
  { date: "2023-05-05", net: "MSNBC", value: 1.28 },
  { date: "2023-05-08", net: "MSNBC", value: 1.3 },
  { date: "2023-05-09", net: "MSNBC", value: 1.28 },
  { date: "2023-05-10", net: "MSNBC", value: 1.26 },
  { date: "2023-05-11", net: "MSNBC", value: 1.22 },
  { date: "2023-05-12", net: "MSNBC", value: 1.05 },
  { date: "2023-05-15", net: "MSNBC", value: 1.12 },
  { date: "2023-05-16", net: "MSNBC", value: 1.15 },
  { date: "2023-05-17", net: "MSNBC", value: 1.18 },
  { date: "2023-05-18", net: "MSNBC", value: 1.22 },
  { date: "2023-05-19", net: "MSNBC", value: 1.25 },

  // CNN
  { date: "2023-03-27", net: "CNN", value: 0.6 },
  { date: "2023-03-28", net: "CNN", value: 0.7 },
  { date: "2023-03-29", net: "CNN", value: 0.8 },
  { date: "2023-03-30", net: "CNN", value: 2.2 },
  { date: "2023-03-31", net: "CNN", value: 0.7 },
  { date: "2023-04-03", net: "CNN", value: 0.75 },
  { date: "2023-04-04", net: "CNN", value: 0.55 },
  { date: "2023-04-05", net: "CNN", value: 0.58 },
  { date: "2023-04-06", net: "CNN", value: 0.62 },
  { date: "2023-04-07", net: "CNN", value: 0.65 },
  { date: "2023-04-10", net: "CNN", value: 0.6 },
  { date: "2023-04-11", net: "CNN", value: 0.6 },
  { date: "2023-04-12", net: "CNN", value: 0.72 },
  { date: "2023-04-13", net: "CNN", value: 0.58 },
  { date: "2023-04-14", net: "CNN", value: 0.58 },
  { date: "2023-04-17", net: "CNN", value: 0.58 },
  { date: "2023-04-18", net: "CNN", value: 0.66 },
  { date: "2023-04-19", net: "CNN", value: 0.58 },
  { date: "2023-04-20", net: "CNN", value: 0.5 },
  { date: "2023-04-21", net: "CNN", value: 0.52 },
  { date: "2023-04-24", net: "CNN", value: 0.58 },
  { date: "2023-04-25", net: "CNN", value: 0.62 },
  { date: "2023-04-26", net: "CNN", value: 0.58 },
  { date: "2023-04-27", net: "CNN", value: 0.5 },
  { date: "2023-04-28", net: "CNN", value: 0.52 },
  { date: "2023-05-01", net: "CNN", value: 0.54 },
  { date: "2023-05-02", net: "CNN", value: 0.56 },
  { date: "2023-05-03", net: "CNN", value: 0.55 },
  { date: "2023-05-04", net: "CNN", value: 0.54 },
  { date: "2023-05-05", net: "CNN", value: 0.48 },
  { date: "2023-05-08", net: "CNN", value: 0.5 },
  { date: "2023-05-09", net: "CNN", value: 0.58 },
  { date: "2023-05-10", net: "CNN", value: 0.62 },
  { date: "2023-05-11", net: "CNN", value: 3.3 },
  { date: "2023-05-12", net: "CNN", value: 0.55 },
  { date: "2023-05-15", net: "CNN", value: 0.38 },
  { date: "2023-05-16", net: "CNN", value: 0.42 },
  { date: "2023-05-17", net: "CNN", value: 0.45 },
  { date: "2023-05-18", net: "CNN", value: 0.48 },
  { date: "2023-05-19", net: "CNN", value: 0.5 },

  // Newsmax
  { date: "2023-03-27", net: "Newsmax", value: 0.12 },
  { date: "2023-03-28", net: "Newsmax", value: 0.13 },
  { date: "2023-03-29", net: "Newsmax", value: 0.14 },
  { date: "2023-03-30", net: "Newsmax", value: 0.75 },
  { date: "2023-03-31", net: "Newsmax", value: 0.14 },
  { date: "2023-04-03", net: "Newsmax", value: 0.16 },
  { date: "2023-04-04", net: "Newsmax", value: 0.11 },
  { date: "2023-04-05", net: "Newsmax", value: 0.12 },
  { date: "2023-04-06", net: "Newsmax", value: 0.13 },
  { date: "2023-04-07", net: "Newsmax", value: 0.06 },
  { date: "2023-04-10", net: "Newsmax", value: 0.07 },
  { date: "2023-04-11", net: "Newsmax", value: 0.08 },
  { date: "2023-04-12", net: "Newsmax", value: 0.1 },
  { date: "2023-04-13", net: "Newsmax", value: 0.09 },
  { date: "2023-04-14", net: "Newsmax", value: 0.08 },
  { date: "2023-04-17", net: "Newsmax", value: 0.07 },
  { date: "2023-04-18", net: "Newsmax", value: 0.09 },
  { date: "2023-04-19", net: "Newsmax", value: 0.08 },
  { date: "2023-04-20", net: "Newsmax", value: 0.07 },
  { date: "2023-04-21", net: "Newsmax", value: 0.28 },
  { date: "2023-04-24", net: "Newsmax", value: 0.45 },
  { date: "2023-04-25", net: "Newsmax", value: 0.44 },
  { date: "2023-04-26", net: "Newsmax", value: 0.4 },
  { date: "2023-04-27", net: "Newsmax", value: 0.36 },
  { date: "2023-04-28", net: "Newsmax", value: 0.38 },
  { date: "2023-05-01", net: "Newsmax", value: 0.4 },
  { date: "2023-05-02", net: "Newsmax", value: 0.42 },
  { date: "2023-05-03", net: "Newsmax", value: 0.44 },
  { date: "2023-05-04", net: "Newsmax", value: 0.46 },
  { date: "2023-05-05", net: "Newsmax", value: 0.4 },
  { date: "2023-05-08", net: "Newsmax", value: 0.41 },
  { date: "2023-05-09", net: "Newsmax", value: 0.42 },
  { date: "2023-05-10", net: "Newsmax", value: 0.43 },
  { date: "2023-05-11", net: "Newsmax", value: 0.4 },
  { date: "2023-05-12", net: "Newsmax", value: 0.42 },
  { date: "2023-05-15", net: "Newsmax", value: 0.44 },
  { date: "2023-05-16", net: "Newsmax", value: 0.45 },
  { date: "2023-05-17", net: "Newsmax", value: 0.46 },
  { date: "2023-05-18", net: "Newsmax", value: 0.48 },
  { date: "2023-05-19", net: "Newsmax", value: 0.5 }
];

const colors = new Map([
  ["Fox", "#ef4b43"],
  ["MSNBC", "#84a7cc"],
  ["CNN", "#1c5a9e"],
  ["Newsmax", "#ff8a86"]
]);

// Parse dates
const parseDate = d3.timeParse("%Y-%m-%d");
data.forEach(d => (d.dateObj = parseDate(d.date)));

const width = 1120;
const height = 660;
const margin = { top: 70, right: 70, bottom: 55, left: 40 };

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Title
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 38)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "30px")
  .style("font-weight", "700")
  .text("Viewers of the 8pm weekday slot, m");

// Scales
const x = d3
  .scaleTime()
  .domain(d3.extent(data, d => d.dateObj))
  .range([0, width]);

const y = d3.scaleLinear().domain([0, 7]).range([height, 0]);

// Horizontal gridlines + right-axis labels
const yVals = d3.range(0, 8, 1);

g.append("g")
  .selectAll("line.grid")
  .data(yVals)
  .join("line")
  .attr("class", "grid")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", d => y(d))
  .attr("y2", d => y(d))
  .attr("stroke", "#d7d7d7")
  .attr("stroke-width", 1);

g.append("g")
  .selectAll("text.ytick")
  .data(yVals)
  .join("text")
  .attr("class", "ytick")
  .attr("x", width + 58)
  .attr("y", d => y(d))
  .attr("dy", "0.35em")
  .attr("text-anchor", "end")
  .style("font-family", "sans-serif")
  .style("font-size", "22px")
  .style("fill", "#111")
  .text(d => d);

// Bottom axis: daily ticks only
const xAxis = d3
  .axisBottom(x)
  .ticks(d3.timeDay.every(1))
  .tickSize(12)
  .tickFormat(() => "");

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(xAxis)
  .call(ax => ax.select(".domain").attr("stroke", "#111").attr("stroke-width", 2))
  .call(ax => ax.selectAll(".tick line").attr("stroke", "#111").attr("stroke-width", 2))
  .call(ax => ax.selectAll(".tick text").remove());

// Little top-left rule
g.append("line")
  .attr("x1", 0)
  .attr("x2", 70)
  .attr("y1", -42)
  .attr("y2", -42)
  .attr("stroke", "#111")
  .attr("stroke-width", 3);

// Group by network
const byNet = d3.group(data, d => d.net);

const line = d3
  .line()
  .x(d => x(d.dateObj))
  .y(d => y(d.value))
  .curve(d3.curveLinear);

for (const [net, rows] of byNet) {
  const rowsSorted = rows.slice().sort((a, b) => a.dateObj - b.dateObj);

  // line
  g.append("path")
    .datum(rowsSorted)
    .attr("fill", "none")
    .attr("stroke", colors.get(net))
    .attr("stroke-width", 5)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("d", line);

  // points
  g.append("g")
    .selectAll(`circle.pt-${net}`)
    .data(rowsSorted)
    .join("circle")
    .attr("r", 5.5)
    .attr("cx", d => x(d.dateObj))
    .attr("cy", d => y(d.value))
    .attr("fill", colors.get(net))
    .attr("stroke", colors.get(net))
    .attr("stroke-width", 1);
}

// In-plot series labels (approximate positions to match the image)
const labelSpecs = [
  { net: "Fox", date: "2023-04-03", value: 4.5 },
  { net: "MSNBC", date: "2023-04-13", value: 1.55 },
  { net: "CNN", date: "2023-04-13", value: 0.8 },
  { net: "Newsmax", date: "2023-04-24", value: 0.2 }
];

g.append("g")
  .selectAll("text.series-label")
  .data(labelSpecs)
  .join("text")
  .attr("class", "series-label")
  .attr("x", d => x(parseDate(d.date)) + 6)
  .attr("y", d => y(d.value))
  .attr("dy", "0.35em")
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "26px")
  .style("font-weight", "700")
  .style("fill", d => colors.get(d.net))
  .text(d => d.net);

// Month labels
const monthLabels = [
  { date: "2023-04-03", label: "April 2023" },
  { date: "2023-05-01", label: "May" }
];

g.append("g")
  .selectAll("text.month")
  .data(monthLabels)
  .join("text")
  .attr("class", "month")
  .attr("x", d => x(parseDate(d.date)))
  .attr("y", height + 40)
  .attr("text-anchor", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "26px")
  .style("fill", "#111")
  .text(d => d.label);

