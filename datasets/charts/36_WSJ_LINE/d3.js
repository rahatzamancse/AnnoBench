// D3.js recreation of the chart (no annotations). Assumes d3 is already loaded globally.

const data = [
  { president: "Joe Biden", party: "Democrat", day: 0, orders: 9 },
  { president: "Joe Biden", party: "Democrat", day: 1, orders: 15 },
  { president: "Joe Biden", party: "Democrat", day: 2, orders: 18 },
  { president: "Joe Biden", party: "Democrat", day: 3, orders: 20 },
  { president: "Joe Biden", party: "Democrat", day: 5, orders: 22 },
  { president: "Joe Biden", party: "Democrat", day: 6, orders: 24 },
  { president: "Joe Biden", party: "Democrat", day: 10, orders: 25 },
  { president: "Joe Biden", party: "Democrat", day: 12, orders: 28 },
  { president: "Joe Biden", party: "Democrat", day: 20, orders: 29 },
  { president: "Joe Biden", party: "Democrat", day: 24, orders: 30 },
  { president: "Joe Biden", party: "Democrat", day: 27, orders: 31 },
  { president: "Joe Biden", party: "Democrat", day: 33, orders: 32 },
  { president: "Joe Biden", party: "Democrat", day: 38, orders: 34 },
  { president: "Joe Biden", party: "Democrat", day: 46, orders: 36 },
  { president: "Joe Biden", party: "Democrat", day: 47, orders: 37 },
  { president: "Joe Biden", party: "Democrat", day: 70, orders: 38 },
  { president: "Joe Biden", party: "Democrat", day: 78, orders: 39 },
  { president: "Joe Biden", party: "Democrat", day: 85, orders: 40 },
  { president: "Joe Biden", party: "Democrat", day: 100, orders: 40 },

  { president: "Donald Trump", party: "Republican", day: 0, orders: 1 },
  { president: "Donald Trump", party: "Republican", day: 3, orders: 2 },
  { president: "Donald Trump", party: "Republican", day: 7, orders: 4 },
  { president: "Donald Trump", party: "Republican", day: 12, orders: 6 },
  { president: "Donald Trump", party: "Republican", day: 18, orders: 7 },
  { president: "Donald Trump", party: "Republican", day: 20, orders: 12 },
  { president: "Donald Trump", party: "Republican", day: 37, orders: 14 },
  { president: "Donald Trump", party: "Republican", day: 45, orders: 16 },
  { president: "Donald Trump", party: "Republican", day: 52, orders: 15 },
  { president: "Donald Trump", party: "Republican", day: 60, orders: 16 },
  { president: "Donald Trump", party: "Republican", day: 67, orders: 19 },
  { president: "Donald Trump", party: "Republican", day: 70, orders: 23 },
  { president: "Donald Trump", party: "Republican", day: 86, orders: 24 },
  { president: "Donald Trump", party: "Republican", day: 90, orders: 25 },
  { president: "Donald Trump", party: "Republican", day: 94, orders: 27 },
  { president: "Donald Trump", party: "Republican", day: 96, orders: 29 },
  { president: "Donald Trump", party: "Republican", day: 97, orders: 31 },
  { president: "Donald Trump", party: "Republican", day: 98, orders: 32 },
  { president: "Donald Trump", party: "Republican", day: 100, orders: 33 },

  { president: "Barack Obama", party: "Democrat", day: 0, orders: 1 },
  { president: "Barack Obama", party: "Democrat", day: 2, orders: 4 },
  { president: "Barack Obama", party: "Democrat", day: 7, orders: 8 },
  { president: "Barack Obama", party: "Democrat", day: 15, orders: 12 },
  { president: "Barack Obama", party: "Democrat", day: 30, orders: 13 },
  { president: "Barack Obama", party: "Democrat", day: 50, orders: 15 },
  { president: "Barack Obama", party: "Democrat", day: 79, orders: 18 },
  { president: "Barack Obama", party: "Democrat", day: 100, orders: 19 },

  { president: "George W. Bush", party: "Republican", day: 0, orders: 0 },
  { president: "George W. Bush", party: "Republican", day: 70, orders: 7 },
  { president: "George W. Bush", party: "Republican", day: 76, orders: 10 },
  { president: "George W. Bush", party: "Republican", day: 100, orders: 11 },

  { president: "Other A", party: "Other", day: 0, orders: 0 },
  { president: "Other A", party: "Other", day: 10, orders: 1 },
  { president: "Other A", party: "Other", day: 20, orders: 2 },
  { president: "Other A", party: "Other", day: 30, orders: 6 },
  { president: "Other A", party: "Other", day: 45, orders: 10 },
  { president: "Other A", party: "Other", day: 60, orders: 14 },
  { president: "Other A", party: "Other", day: 80, orders: 19 },
  { president: "Other A", party: "Other", day: 95, orders: 21 },
  { president: "Other A", party: "Other", day: 100, orders: 21 },

  { president: "Other B", party: "Other", day: 0, orders: 0 },
  { president: "Other B", party: "Other", day: 8, orders: 1 },
  { president: "Other B", party: "Other", day: 16, orders: 2 },
  { president: "Other B", party: "Other", day: 25, orders: 4 },
  { president: "Other B", party: "Other", day: 40, orders: 6 },
  { president: "Other B", party: "Other", day: 55, orders: 9 },
  { president: "Other B", party: "Other", day: 70, orders: 12 },
  { president: "Other B", party: "Other", day: 90, orders: 15 },
  { president: "Other B", party: "Other", day: 100, orders: 16 },

  { president: "Other C", party: "Other", day: 0, orders: 0 },
  { president: "Other C", party: "Other", day: 12, orders: 1 },
  { president: "Other C", party: "Other", day: 22, orders: 3 },
  { president: "Other C", party: "Other", day: 35, orders: 5 },
  { president: "Other C", party: "Other", day: 50, orders: 8 },
  { president: "Other C", party: "Other", day: 62, orders: 12 },
  { president: "Other C", party: "Other", day: 78, orders: 16 },
  { president: "Other C", party: "Other", day: 92, orders: 19 },
  { president: "Other C", party: "Other", day: 100, orders: 22 },

  { president: "Other D", party: "Other", day: 0, orders: 0 },
  { president: "Other D", party: "Other", day: 6, orders: 1 },
  { president: "Other D", party: "Other", day: 14, orders: 2 },
  { president: "Other D", party: "Other", day: 28, orders: 5 },
  { president: "Other D", party: "Other", day: 44, orders: 8 },
  { president: "Other D", party: "Other", day: 58, orders: 11 },
  { president: "Other D", party: "Other", day: 66, orders: 12 },
  { president: "Other D", party: "Other", day: 82, orders: 18 },
  { president: "Other D", party: "Other", day: 100, orders: 18 },

  { president: "Other E", party: "Other", day: 0, orders: 0 },
  { president: "Other E", party: "Other", day: 5, orders: 1 },
  { president: "Other E", party: "Other", day: 18, orders: 2 },
  { president: "Other E", party: "Other", day: 33, orders: 4 },
  { president: "Other E", party: "Other", day: 52, orders: 7 },
  { president: "Other E", party: "Other", day: 64, orders: 9 },
  { president: "Other E", party: "Other", day: 74, orders: 10 },
  { president: "Other E", party: "Other", day: 90, orders: 12 },
  { president: "Other E", party: "Other", day: 100, orders: 13 },

  { president: "Other F", party: "Other", day: 0, orders: 0 },
  { president: "Other F", party: "Other", day: 9, orders: 1 },
  { president: "Other F", party: "Other", day: 21, orders: 3 },
  { president: "Other F", party: "Other", day: 30, orders: 4 },
  { president: "Other F", party: "Other", day: 48, orders: 6 },
  { president: "Other F", party: "Other", day: 65, orders: 11 },
  { president: "Other F", party: "Other", day: 70, orders: 13 },
  { president: "Other F", party: "Other", day: 95, orders: 15 },
  { president: "Other F", party: "Other", day: 100, orders: 15 }
];

const W = 820, H = 600;
const margin = { top: 70, right: 160, bottom: 55, left: 55 };
const innerW = W;
const innerH = H;

const colorByParty = new Map([
  ["Democrat", "#5095D2"],
  ["Republican", "#E5B5AA"],
  ["Other", "#D0D0D0"]
]);

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", margin.left + innerW + margin.right)
  .attr("height", margin.top + innerH + margin.bottom)
  .style("background", "white");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 34)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "22px")
  .style("font-weight", "700")
  .style("fill", "#222")
  .text("Cumulative executive orders in the first 100 days of each presidency");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear().domain([0, 100]).range([0, innerW]);
const y = d3.scaleLinear().domain([0, 42]).range([innerH, 0]);

// Horizontal gridlines (y)
const yGridTicks = [0, 10, 20, 30, 40];
g.append("g")
  .attr("class", "y-grid")
  .selectAll("line")
  .data(yGridTicks)
  .join("line")
  .attr("x1", 0)
  .attr("x2", innerW)
  .attr("y1", d => y(d))
  .attr("y2", d => y(d))
  .attr("stroke", "#E6E6E6")
  .attr("stroke-width", 1);

// Axes
const xAxis = d3
  .axisBottom(x)
  .tickValues(d3.range(0, 101, 10))
  .tickSize(6)
  .tickFormat(d => (d === 0 ? "0 days" : `${d}`));

const yAxis = d3
  .axisLeft(y)
  .tickValues(yGridTicks)
  .tickSize(0);

const gx = g
  .append("g")
  .attr("transform", `translate(0,${innerH})`)
  .call(xAxis);

gx.selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "14px")
  .style("fill", "#333");
gx.selectAll("line").attr("stroke", "#333");
gx.select(".domain").attr("stroke", "#333");

const gy = g.append("g").call(yAxis);
gy.selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "14px")
  .style("fill", "#333");
gy.select(".domain").remove();

// Legend (top-left, horizontal)
const legend = g.append("g").attr("transform", `translate(0,${-38})`);

const legendItems = [
  { label: "Democrat", color: colorByParty.get("Democrat") },
  { label: "Republican", color: colorByParty.get("Republican") }
];

const legendSymbolArea = 140;
const legendR = Math.sqrt(legendSymbolArea / Math.PI);

const li = legend
  .selectAll("g.item")
  .data(legendItems)
  .join("g")
  .attr("class", "item")
  .attr("transform", (d, i) => `translate(${i * 120},0)`);

li.append("circle")
  .attr("cx", 10)
  .attr("cy", 0)
  .attr("r", legendR)
  .attr("fill", d => d.color);

li.append("text")
  .attr("x", 24)
  .attr("y", 0)
  .attr("dominant-baseline", "middle")
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "18px")
  .style("fill", "#333")
  .text(d => d.label);

// Lines
const byPresident = d3.group(data, d => d.president);

const line = d3
  .line()
  .x(d => x(d.day))
  .y(d => y(d.orders))
  .curve(d3.curveStepAfter);

g.append("g")
  .selectAll("path")
  .data(Array.from(byPresident, ([president, values]) => ({
    president,
    values: values.slice().sort((a, b) => d3.ascending(a.day, b.day))
  })))
  .join("path")
  .attr("fill", "none")
  .attr("d", d => line(d.values))
  .attr("stroke", d => colorByParty.get(d.values[0].party) || "#D0D0D0")
  .attr("stroke-width", d => {
    const party = d.values[0].party;
    if (party === "Other") return 2;
    if (d.president === "Joe Biden") return 4;
    return 2.5;
  })
  .attr("stroke-opacity", d => (d.values[0].party === "Other" ? 0.85 : 1));

// Highlight dots (endpoints at day=100 for 4 presidents)
const highlightSet = new Set(["Joe Biden", "Donald Trump", "Barack Obama", "George W. Bush"]);
const endDots = data.filter(d => d.day === 100 && highlightSet.has(d.president));

function rFromArea(area) {
  return Math.sqrt(area / Math.PI);
}

g.append("g")
  .selectAll("circle")
  .data(endDots)
  .join("circle")
  .attr("cx", d => x(d.day))
  .attr("cy", d => y(d.orders))
  .attr("r", d => rFromArea(d.president === "Joe Biden" ? 170 : 120))
  .attr("fill", d => colorByParty.get(d.party) || "#D0D0D0");

