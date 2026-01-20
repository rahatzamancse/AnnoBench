// d3.js (v7+) — renders the chart into an empty <body>
// Assumes D3 is already loaded in the HTML (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>)

const data = [
  {
    outlet: "Fox News",
    "Strong Democrat": 9,
    "Weak Democrat": 7,
    "Lean Democrat": 9,
    Independent: 11,
    "Lean Republican": 20,
    "Weak Republican": 12,
    "Strong Republican": 32
  },
  {
    outlet: "All television",
    "Strong Democrat": 18,
    "Weak Democrat": 12,
    "Lean Democrat": 14,
    Independent: 11,
    "Lean Republican": 13,
    "Weak Republican": 13,
    "Strong Republican": 19
  },
  {
    outlet: "All national\nbroadcast news",
    "Strong Democrat": 22,
    "Weak Democrat": 11,
    "Lean Democrat": 15,
    Independent: 11,
    "Lean Republican": 11,
    "Weak Republican": 13,
    "Strong Republican": 17
  },
  {
    outlet: "CNN",
    "Strong Democrat": 33,
    "Weak Democrat": 14,
    "Lean Democrat": 20,
    Independent: 9,
    "Lean Republican": 9,
    "Weak Republican": 7,
    "Strong Republican": 8
  },
  {
    outlet: "MSNBC",
    "Strong Democrat": 41,
    "Weak Democrat": 11,
    "Lean Democrat": 20,
    Independent: 8,
    "Lean Republican": 9,
    "Weak Republican": 5,
    "Strong Republican": 6
  }
];

const categories = [
  "Strong Democrat",
  "Weak Democrat",
  "Lean Democrat",
  "Independent",
  "Lean Republican",
  "Weak Republican",
  "Strong Republican"
];

const color = new Map([
  ["Strong Democrat", "#1E5D99"],
  ["Weak Democrat", "#6B8FB3"],
  ["Lean Democrat", "#A9BED6"],
  ["Independent", "#DFDFDF"],
  ["Lean Republican", "#FFA3A3"],
  ["Weak Republican", "#FF5E5E"],
  ["Strong Republican", "#E10F0F"]
]);

// --- Layout (match Vega-Lite-ish geometry) ---
const innerW = 1178;
const innerH = 440;

const margin = { top: 110, right: 40, bottom: 70, left: 200 };
const W = innerW + margin.left + margin.right;
const H = innerH + margin.top + margin.bottom;

// --- SVG ---
const svg = d3
  .select("body")
  .append("svg")
  .attr("width", W)
  .attr("height", H)
  .attr("viewBox", `0 0 ${W} ${H}`)
  .style("background", "white");

const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

// --- Title block (top-left) ---
svg
  .append("text")
  .attr("x", 30)
  .attr("y", 55)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "hanging")
  .style("font-family", "sans-serif")
  .style("font-size", "34px")
  .style("font-weight", "700")
  .style("fill", "#000")
  .text("Share of total audience, %");

svg
  .append("text")
  .attr("x", 30)
  .attr("y", 97)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "hanging")
  .style("font-family", "sans-serif")
  .style("font-size", "24px")
  .style("font-weight", "400")
  .style("fill", "#000")
  .text("Who watch at least eight hours per month");

// --- Scales ---
const x = d3.scaleLinear().domain([0, 100]).range([0, innerW]);

// We want similar vertical spacing to Vega band with paddingInner ~0.45, paddingOuter ~0.15
const y = d3
  .scaleBand()
  .domain(data.map(d => d.outlet))
  .range([0, innerH])
  .paddingInner(0.45)
  .paddingOuter(0.15);

// --- Build stacked segments with x0/x1 ---
const stacked = data.map(row => {
  let cum = 0;
  return categories.map(cat => {
    const v = +row[cat];
    const x0 = cum;
    cum += v;
    return {
      outlet: row.outlet,
      category: cat,
      value: v,
      x0,
      x1: cum,
      mid: (x0 + cum) / 2
    };
  });
}).flat();

// --- Bars ---
g.append("g")
  .selectAll("rect")
  .data(stacked)
  .join("rect")
  .attr("x", d => x(d.x0))
  .attr("y", d => y(d.outlet))
  .attr("width", d => x(d.x1) - x(d.x0))
  .attr("height", y.bandwidth())
  .attr("fill", d => color.get(d.category));

// --- Left labels (outlet names) ---
g.append("g")
  .selectAll("text")
  .data(data)
  .join("text")
  .attr("x", -170)
  .attr("y", d => y(d.outlet) + y.bandwidth() / 2)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "26px")
  .style("fill", "#000")
  .text(d => d.outlet);

// --- Bottom axis (0–100) ---
const axisBottom = d3.axisBottom(x).tickValues([0, 20, 40, 60, 80, 100]).tickSize(12);

const ax = g
  .append("g")
  .attr("transform", `translate(0,${innerH})`)
  .call(axisBottom);

ax.select(".domain").attr("stroke", "#000").attr("stroke-width", 2);

ax.selectAll(".tick line").attr("stroke", "#000").attr("stroke-width", 2);

ax.selectAll(".tick text")
  .style("font-family", "sans-serif")
  .style("font-size", "22px")
  .style("fill", "#000");

// --- Group labels above bars: Democrat / Independent / Republican ---
const labelY = margin.top - 20; // position in SVG coords (above plot area)
const labelLayer = svg.append("g");

labelLayer
  .append("text")
  .attr("x", margin.left + x(12))
  .attr("y", labelY)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "alphabetic")
  .style("font-family", "sans-serif")
  .style("font-size", "26px")
  .style("font-weight", "700")
  .style("fill", "#1E5D99")
  .text("Democrat");

labelLayer
  .append("text")
  .attr("x", margin.left + x(38))
  .attr("y", labelY)
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "alphabetic")
  .style("font-family", "sans-serif")
  .style("font-size", "26px")
  .style("font-weight", "700")
  .style("fill", "#7A7A7A")
  .text("Independent");

labelLayer
  .append("text")
  .attr("x", margin.left + x(98))
  .attr("y", labelY)
  .attr("text-anchor", "end")
  .attr("dominant-baseline", "alphabetic")
  .style("font-family", "sans-serif")
  .style("font-size", "26px")
  .style("font-weight", "700")
  .style("fill", "#E10F0F")
  .text("Republican");

// --- Segment labels inside Fox News and MSNBC only ---
function segmentLabel(d) {
  if (d.outlet === "Fox News") {
    if (d.category === "Lean Republican") return "Lean";
    if (d.category === "Weak Republican") return "Weak";
    if (d.category === "Strong Republican") return "Strong";
  }
  if (d.outlet === "MSNBC") {
    if (d.category === "Strong Democrat") return "Strong";
    if (d.category === "Weak Democrat") return "Weak";
    if (d.category === "Lean Democrat") return "Lean";
  }
  return "";
}

const labeled = stacked
  .map(d => ({ ...d, segLabel: segmentLabel(d) }))
  .filter(d => d.segLabel !== "");

g.append("g")
  .selectAll("text")
  .data(labeled)
  .join("text")
  .attr("x", d => x(d.mid))
  .attr("y", d => y(d.outlet) + y.bandwidth() / 2)
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "26px")
  .style("font-weight", "700")
  .style("fill", "#fff")
  .text(d => d.segLabel);

