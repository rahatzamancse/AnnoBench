// D3.js (assumes d3 is already loaded in the page)

const width = 560;
const height = 400;

const margin = { top: 28, right: 22, bottom: 62, left: 58 };
const innerW = width - margin.left - margin.right;
const innerH = height - margin.top - margin.bottom;

// --- Deterministic RNG for synthetic OECD lines (so output is stable) ---
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);

const years = d3.range(1994, 2021);

// --- Key series (approximate to match the look of the reference image) ---
const usVals = new Map([
  [1994, 158], [1995, 158], [1996, 155], [1997, 152], [1998, 156], [1999, 150],
  [2000, 153], [2001, 149], [2002, 151], [2003, 148], [2004, 150], [2005, 144],
  [2006, 145], [2007, 141], [2008, 137], [2009, 113], [2010, 110], [2011, 105],
  [2012, 105], [2013, 103], [2014, 102], [2015, 110], [2016, 120], [2017, 116],
  [2018, 113], [2019, 110], [2020, 120]
]);

function seriesFromMap(name, map) {
  return { name, values: years.map(y => ({ year: y, value: map.get(y) ?? null })) };
}

const UnitedStates = seriesFromMap("United States", usVals);

// --- 30 additional OECD-like lines (thin light gray), downward trend with noise ---
function genOECDSeries(idx) {
  const name = `OECD-${String(idx).padStart(2, "0")}`;

  // start level and slope chosen to resemble the spread in the reference
  let level = 80 + rand() * 140;      // ~80..220
  const slope = -(0.8 + rand() * 3.0); // decline per year
  let vol = 3 + rand() * 8;           // noise scale

  // occasional "spiky" countries early on (to resemble tall left-side traces)
  const spiky = rand() < 0.25;

  const values = years.map((y, i) => {
    const t = i;
    // noise with mild autocorrelation
    const shock = (rand() - 0.5) * vol * 2;
    level = level + slope + shock * 0.25;

    // extra variability early in series
    let v = level + (rand() - 0.5) * vol * (spiky && y < 2002 ? 2.2 : 1.0);

    // occasional early spike
    if (spiky && y >= 1994 && y <= 2000 && rand() < 0.08) v += 35 + rand() * 55;

    // keep in domain
    v = Math.max(5, Math.min(260, v));

    return { year: y, value: v };
  });

  return { name, values };
}

const oecdSeries = d3.range(1, 31).map(genOECDSeries);

// --- SVG ---
const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// --- Scales ---
const x = d3.scaleLinear().domain([1994, 2020]).range([0, innerW]);
const y = d3.scaleLinear().domain([0, 250]).range([innerH, 0]);

// --- Axes (no grid) ---
const xAxis = d3
  .axisBottom(x)
  .tickValues([1995, 2000, 2005, 2010, 2015, 2020])
  .tickSize(6)
  .tickPadding(8)
  .tickFormat(d3.format("d"));

const yAxis = d3
  .axisLeft(y)
  .tickValues([50, 100, 150, 200, 250])
  .tickSize(6)
  .tickPadding(6)
  .tickFormat(d => d);

const gx = g
  .append("g")
  .attr("transform", `translate(0,${innerH})`)
  .call(xAxis);

gx.selectAll("text").attr("fill", "#555").style("font-size", "11px");
gx.selectAll("line").attr("stroke", "#999");
gx.select(".domain").attr("stroke", "#999").attr("stroke-width", 1);

const gy = g.append("g").call(yAxis);
gy.selectAll("text").attr("fill", "#555").style("font-size", "11px");
gy.selectAll("line").attr("stroke", "#999");
gy.select(".domain").attr("stroke", "#999").attr("stroke-width", 1);

// --- Line generator ---
const line = d3
  .line()
  .defined(d => d.value != null)
  .x(d => x(d.year))
  .y(d => y(d.value));

// --- Draw thin gray OECD lines (behind) ---
g.append("g")
  .selectAll("path")
  .data(oecdSeries)
  .join("path")
  .attr("d", d => line(d.values))
  .attr("fill", "none")
  .attr("stroke", "#D0D0D0")
  .attr("stroke-width", 1)
  .attr("stroke-opacity", 0.5)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round");

// --- Draw United States line (highlighted) ---
g.append("path")
  .datum(UnitedStates.values)
  .attr("d", line)
  .attr("fill", "none")
  .attr("stroke", "#0B66B2")
  .attr("stroke-width", 3)
  .attr("stroke-opacity", 1)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round");

// --- Title (top-right, bold, two lines) ---
svg
  .append("text")
  .attr("x", margin.left + innerW)
  .attr("y", 22)
  .attr("text-anchor", "end")
  .attr("fill", "#111")
  .style("font-family", "sans-serif")
  .style("font-size", "13px")
  .style("font-weight", "700")
  .text("Deaths from road accidents,");

svg
  .append("text")
  .attr("x", margin.left + innerW)
  .attr("y", 38)
  .attr("text-anchor", "end")
  .attr("fill", "#111")
  .style("font-family", "sans-serif")
  .style("font-size", "13px")
  .style("font-weight", "700")
  .text("per million people");

// --- Y-axis unit label ("per mil.") at top-left ---
svg
  .append("text")
  .attr("x", margin.left - 38)
  .attr("y", 18)
  .attr("text-anchor", "start")
  .attr("fill", "#555")
  .style("font-family", "sans-serif")
  .style("font-size", "11px")
  .text("per mil.");

// --- Footer/source line (bottom-left) ---
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", height - 14)
  .attr("text-anchor", "start")
  .attr("fill", "#666")
  .style("font-family", "sans-serif")
  .style("font-size", "10px")
  .text("Source: Organization for Economic Cooperation and Development");

// --- Footer (bottom-right) ---
svg
  .append("text")
  .attr("x", margin.left + innerW)
  .attr("y", height - 14)
  .attr("text-anchor", "end")
  .attr("fill", "#666")
  .style("font-family", "sans-serif")
  .style("font-size", "10px")
  .text("•  The New York Times");

