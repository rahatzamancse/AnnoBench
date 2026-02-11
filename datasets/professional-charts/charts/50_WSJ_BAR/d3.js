// D3.js (assumes d3 is already loaded globally)

const data = [
  { name: "Nvidia", bear: -48, bull: 466 },
  { name: "Apple", bear: -28, bull: 224 },
  { name: "Alphabet", bear: -27, bull: 175 },
  { name: "Microsoft", bear: -28, bull: 146 },
  { name: "Meta Platforms", bear: -51, bull: 129 }
];

const W = 768;
const H = 300;

// Layout tuned to match the reference image
const chartTop = 34;
const chartHeight = 230;
const chartBottom = chartTop + chartHeight;

const leftEdge = 20;
const junction = 160;
const rightEdge = 420;
const textPanelX = 470;

const colors = {
  bear: "#6b6b6b",
  bull: "#e3c342",
  dark: "#111111",
  text: "#333333",
  note: "#777777"
};

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", W)
  .attr("height", H)
  .style("background", "white");

// Scales
const y = d3
  .scaleBand()
  .domain(data.map((d) => d.name))
  .range([chartTop, chartTop + chartHeight])
  .paddingInner(0.35)
  .paddingOuter(0.15);

const bearX = d3
  .scaleLinear()
  .domain([-60, 0])
  .range([junction, leftEdge]);

const bullX = d3
  .scaleLinear()
  .domain([0, 480])
  .range([junction, rightEdge]);

// ---------- Legend ----------
const legendG = svg.append("g").attr("transform", "translate(0,0)");

legendG
  .append("rect")
  .attr("x", 10)
  .attr("y", 10)
  .attr("width", 10)
  .attr("height", 10)
  .attr("fill", colors.bear);

legendG
  .append("text")
  .attr("x", 26)
  .attr("y", 18)
  .attr("font-family", "sans-serif")
  .attr("font-size", 12)
  .attr("fill", colors.text)
  .attr("dominant-baseline", "middle")
  .text("Current bear market");

legendG
  .append("rect")
  .attr("x", 150)
  .attr("y", 10)
  .attr("width", 10)
  .attr("height", 10)
  .attr("fill", colors.bull);

legendG
  .append("text")
  .attr("x", 166)
  .attr("y", 18)
  .attr("font-family", "sans-serif")
  .attr("font-size", 12)
  .attr("fill", colors.text)
  .attr("dominant-baseline", "middle")
  .text("Pandemic bull market");

// ---------- Bars: Bear (left) ----------
svg
  .append("g")
  .selectAll("rect.bear")
  .data(data)
  .enter()
  .append("rect")
  .attr("class", "bear")
  .attr("y", (d) => y(d.name))
  .attr("height", y.bandwidth())
  .attr("x", (d) => Math.min(bearX(d.bear), bearX(0)))
  .attr("width", (d) => Math.abs(bearX(d.bear) - bearX(0)))
  .attr("fill", colors.bear);

// ---------- Bars: Bull (right) ----------
svg
  .append("g")
  .selectAll("rect.bull")
  .data(data)
  .enter()
  .append("rect")
  .attr("class", "bull")
  .attr("y", (d) => y(d.name))
  .attr("height", y.bandwidth())
  .attr("x", bullX(0))
  .attr("width", (d) => bullX(d.bull) - bullX(0))
  .attr("fill", colors.bull);

// ---------- Company labels (bold, at junction) ----------
svg
  .append("g")
  .selectAll("text.name")
  .data(data)
  .enter()
  .append("text")
  .attr("class", "name")
  .attr("x", junction + 10)
  .attr("y", (d) => y(d.name) + y.bandwidth() / 2)
  .attr("font-family", "sans-serif")
  .attr("font-size", 13)
  .attr("font-weight", 700)
  .attr("fill", colors.dark)
  .attr("dominant-baseline", "middle")
  .attr("text-anchor", "start")
  .text((d) => d.name);

// ---------- Value labels: Bear ----------
svg
  .append("g")
  .selectAll("text.bearVal")
  .data(data)
  .enter()
  .append("text")
  .attr("class", "bearVal")
  .attr("x", (d) => bearX(d.bear) - 6)
  .attr("y", (d) => y(d.name) + y.bandwidth() / 2)
  .attr("font-family", "sans-serif")
  .attr("font-size", 12)
  .attr("fill", colors.bear)
  .attr("dominant-baseline", "middle")
  .attr("text-anchor", "end")
  .text((d) => `${d.bear > 0 ? "+" : ""}${d.bear}%`);

// ---------- Value labels: Bull ----------
svg
  .append("g")
  .selectAll("text.bullVal")
  .data(data)
  .enter()
  .append("text")
  .attr("class", "bullVal")
  .attr("x", (d) => bullX(d.bull) + 6)
  .attr("y", (d) => y(d.name) + y.bandwidth() / 2)
  .attr("font-family", "sans-serif")
  .attr("font-size", 12)
  .attr("fill", colors.text)
  .attr("dominant-baseline", "middle")
  .attr("text-anchor", "start")
  .text((d) => {
    const v = `${d.bull > 0 ? "+" : ""}${d.bull}`;
    // In the reference, Nvidia shows +466% explicitly; others appear as +###.
    return d.name === "Nvidia" ? `${v}%` : v;
  });

// ---------- Dashed reference rules ----------
const ruleY1 = chartTop + 5;
const ruleY2 = chartBottom - 5;

function addDashedRule(x) {
  svg
    .append("line")
    .attr("x1", x)
    .attr("x2", x)
    .attr("y1", ruleY1)
    .attr("y2", ruleY2)
    .attr("stroke", colors.dark)
    .attr("stroke-width", 2)
    .attr("stroke-dasharray", "2,3");
}

addDashedRule(bearX(-22));
addDashedRule(bullX(114));

// Bottom captions under rules (multiline)
function addMultilineText(x, y0, lines, opts = {}) {
  const t = svg
    .append("text")
    .attr("x", x)
    .attr("y", y0)
    .attr("font-family", "sans-serif")
    .attr("font-size", opts.size ?? 11)
    .attr("fill", opts.fill ?? colors.text)
    .attr("text-anchor", opts.anchor ?? "middle")
    .attr("dominant-baseline", "hanging");

  lines.forEach((line, i) => {
    t.append("tspan")
      .attr("x", x)
      .attr("dy", i === 0 ? 0 : (opts.lineHeight ?? 13))
      .text(line);
  });
}

addMultilineText(bearX(-22), chartBottom + 20, ["S&P 500", "bear market", "-22%"]);
addMultilineText(bullX(114), chartBottom + 20, ["S&P 500", "bull market", "+114%"]);

// ---------- Right-side explanatory text ----------
addMultilineText(
  textPanelX,
  105,
  ["Performance during the", "pandemic bull market and", "current bear market"],
  { anchor: "start", size: 14, lineHeight: 18, fill: colors.text }
);

// Bold title effect (draw again on top with font-weight)
const title = svg
  .append("text")
  .attr("x", textPanelX)
  .attr("y", 105)
  .attr("font-family", "sans-serif")
  .attr("font-size", 14)
  .attr("font-weight", 700)
  .attr("fill", colors.text)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "hanging");

["Performance during the", "pandemic bull market and", "current bear market"].forEach((line, i) => {
  title
    .append("tspan")
    .attr("x", textPanelX)
    .attr("dy", i === 0 ? 0 : 18)
    .text(line);
});

addMultilineText(
  textPanelX,
  168,
  [
    "Note: Bull-market performance",
    "was March 23, 2020, through the",
    "index’s record close on Jan. 3, 2022.",
    "Bear market is since Jan. 3.",
    "",
    "Source: FactSet"
  ],
  { anchor: "start", size: 11, lineHeight: 14, fill: colors.note }
);

