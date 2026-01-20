// Dimensions
const width = 654;
const height = 245;

// Key y positions (matched to Vega spec)
const baselineY = 132;
const topY = 72;

// Data (exactly from Vega-Lite spec)
const data = [
  { x: 238, x2: 288, v: 3.4, c: "#f3c37a", lab: "3.4%" },
  { x: 294, x2: 344, v: 3.3, c: "#f0a22a", lab: "3.3" },
  { x: 350, x2: 400, v: 5.3, c: "#cf8e2a", lab: "5.3" },
  { x: 468, x2: 518, v: 1.8, c: "#cfe8c2", lab: "1.8" },
  { x: 524, x2: 574, v: 1.0, c: "#63b344", lab: "1.0" },
  { x: 580, x2: 630, v: 4.2, c: "#5a983d", lab: "4.2" }
];

// Scales
const yScale = d3.scaleLinear()
  .domain([0, 5.5])
  .range([baselineY, topY])
  .nice(false);

// SVG
const svg = d3.select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

// Title
svg.append("text")
  .attr("x", width / 2)
  .attr("y", 24)
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "15px")
  .style("font-weight", "700")
  .style("fill", "#2f2f2f")
  .text("Consumer goods prices, change from a year earlier");

// Baseline (0)
svg.append("line")
  .attr("x1", 210)
  .attr("x2", 612)
  .attr("y1", baselineY)
  .attr("y2", baselineY)
  .attr("stroke", "#4a4a4a")
  .attr("stroke-width", 2);

// Vertical reference line
svg.append("line")
  .attr("x1", 410)
  .attr("x2", 410)
  .attr("y1", topY)
  .attr("y2", baselineY)
  .attr("stroke", "#cfcfcf")
  .attr("stroke-width", 2);

// Y labels (5% and 0)
svg.append("text")
  .attr("x", 410)
  .attr("y", topY)
  .attr("dy", -6)
  .attr("text-anchor", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#555555")
  .text("5%");

svg.append("text")
  .attr("x", 410)
  .attr("y", baselineY)
  .attr("dy", -4)
  .attr("text-anchor", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#555555")
  .text("0");

// Group headers
svg.append("text")
  .attr("x", 319)
  .attr("y", 62)
  .attr("text-anchor", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("font-weight", "700")
  .style("line-height", "14px")
  .style("fill", "#f0a22a")
  .text("NONEDIBLE\nPRODUCTS")
  .call(wrap, 2);

svg.append("text")
  .attr("x", 549)
  .attr("y", 62)
  .attr("text-anchor", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("font-weight", "700")
  .style("line-height", "14px")
  .style("fill", "#63b344")
  .text("EDIBLE\nPRODUCTS")
  .call(wrap, 2);

// Bars
svg.selectAll("rect.bar")
  .data(data)
  .enter()
  .append("rect")
  .attr("class", "bar")
  .attr("x", d => d.x)
  .attr("width", d => d.x2 - d.x)
  .attr("y", d => yScale(d.v))
  .attr("height", d => baselineY - yScale(d.v))
  .attr("fill", d => d.c);

// Value labels
svg.selectAll("text.value")
  .data(data)
  .enter()
  .append("text")
  .attr("class", "value")
  .attr("x", d => (d.x + d.x2) / 2)
  .attr("y", d => yScale(d.v))
  .attr("dy", -8)
  .attr("text-anchor", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "14px")
  .style("font-weight", "700")
  .style("fill", "#2f2f2f")
  .text(d => d.lab);

// Helper function for multiline text
function wrap(text, lines) {
  text.each(function () {
    const textSel = d3.select(this);
    const words = textSel.text().split("\n");
    textSel.text(null);
    words.forEach((w, i) => {
      textSel.append("tspan")
        .attr("x", textSel.attr("x"))
        .attr("dy", i === 0 ? 0 : 14)
        .text(w);
    });
  });
}

