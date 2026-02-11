// d3.js recreation of the forest plot (no callout annotations)
// Assumes D3 v6+ is loaded in the hosting HTML.

(function () {
  const width = 1200;
  const height = 640;

  const pad = { left: 30, right: 30, top: 20, bottom: 40 };

  const colStudyX = 20;
  const colSampleX = 170;
  const plotX = 500;
  const plotW = 590;
  const rightX = 1145;

  const yRange = [90, 600];

  const rows = [
    { id: 0, study: "Cowling 2008", studyRow: true, sampleType: "dot", sampleText: "266", illness: "L", rr: 1.15, lo: 0.7, hi: 2.1, kind: "gray" },
    { id: 1, study: "Cowling 2008", studyRow: false, sampleType: "dot", sampleText: "", illness: "S", rr: 0.9, lo: 0.6, hi: 1.6, kind: "gray" },

    { id: 2, study: "MacIntyre 2009", studyRow: true, sampleType: "dot", sampleText: "", illness: "L", rr: 2.4, lo: 0.95, hi: 6.6, kind: "gray" },
    { id: 3, study: "MacIntyre 2009", studyRow: false, sampleType: "dot", sampleText: "", illness: "S", rr: 1.15, lo: 0.78, hi: 1.75, kind: "orange" },

    { id: 4, study: "Canini 2010", studyRow: true, sampleType: "dot", sampleText: "", illness: "S", rr: 1.0, lo: 0.7, hi: 1.45, kind: "gray" },

    { id: 5, study: "Aiello 2010", studyRow: true, sampleType: "dot", sampleText: "", illness: "S*", rr: 0.86, lo: 0.72, hi: 1.03, kind: "orange" },

    { id: 6, study: "Suess 2012", studyRow: true, sampleType: "dot", sampleText: "", illness: "L", rr: 0.42, lo: 0.18, hi: 1.1, kind: "gray" },
    { id: 7, study: "Suess 2012", studyRow: false, sampleType: "dot", sampleText: "", illness: "S", rr: 0.58, lo: 0.25, hi: 1.55, kind: "gray" },

    { id: 8, study: "Aiello 2012", studyRow: true, sampleType: "dot", sampleText: "", illness: "L", rr: 0.92, lo: 0.68, hi: 1.28, kind: "orange" },
    { id: 9, study: "Aiello 2012", studyRow: false, sampleType: "dot", sampleText: "", illness: "S", rr: 1.12, lo: 0.88, hi: 1.42, kind: "orange" },

    { id: 10, study: "Barasheed 2014", studyRow: true, sampleType: "dot", sampleText: "", illness: "S", rr: 0.62, lo: 0.38, hi: 1.02, kind: "gray" },

    { id: 11, study: "MacIntyre 2016", studyRow: true, sampleType: "dot", sampleText: "", illness: "L*", rr: 1.02, lo: 0.09, hi: 14.0, kind: "gray" },
    { id: 12, study: "MacIntyre 2016", studyRow: false, sampleType: "dot", sampleText: "", illness: "S", rr: 0.35, lo: 0.07, hi: 5.5, kind: "gray" },

    { id: 13, study: "Alfelali 2020", studyRow: true, sampleType: "open", sampleText: "7,600", illness: "L", rr: 1.35, lo: 0.92, hi: 2.05, kind: "orange" },
    { id: 14, study: "Alfelali 2020", studyRow: false, sampleType: "open", sampleText: "", illness: "S", rr: 1.12, lo: 0.9, hi: 1.4, kind: "orange" },

    { id: 15, study: "Bundgaard 2021", studyRow: true, sampleType: "open", sampleText: "", illness: "L", rr: 0.85, lo: 0.7, hi: 1.03, kind: "orange" },

    { id: 16, study: "Abaluck 2022", studyRow: true, sampleType: "bubble", sampleText: "336k", illness: "L*", rr: 0.95, lo: 0.9, hi: 1.0, kind: "red" },
    { id: 17, study: "Abaluck 2022", studyRow: false, sampleType: "bubble", sampleText: "", illness: "S", rr: 0.93, lo: 0.89, hi: 0.99, kind: "red" }
  ];

  const minorTicks = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 2, 3, 4, 5, 6, 7, 8, 9];

  const ciFill = new Map([
    ["gray", "#d9d8cf"],
    ["orange", "#f7c8ba"],
    ["red", "#f7c8ba"]
  ]);

  const ptFill = new Map([
    ["gray", "#8b8a82"],
    ["orange", "#f26f4b"],
    ["red", "#e41a1c"]
  ]);

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("background", "white");

  // Background rect (keeps parity with Vega spec)
  svg.append("rect").attr("x", 0).attr("y", 0).attr("width", width).attr("height", height).attr("fill", "white");

  // Y band scale (manual to match Vega-ish band behavior)
  const ids = rows.map((d) => d.id);
  const band = d3
    .scaleBand()
    .domain(ids)
    .range(yRange)
    .paddingInner(0.25)
    .paddingOuter(0.1);

  const yCenter = (id) => band(id) + band.bandwidth() / 2;

  // X log scale
  const x = d3.scaleLog().domain([0.08, 15]).range([plotX, plotX + plotW]).clamp(false);

  // Header group
  const header = svg.append("g").attr("transform", "translate(0,0)");

  header
    .append("text")
    .attr("x", colStudyX)
    .attr("y", 55)
    .attr("font-family", "sans-serif")
    .attr("font-size", 16)
    .attr("font-weight", 600)
    .attr("fill", "#333")
    .text("Study");

  header
    .append("text")
    .attr("x", colSampleX)
    .attr("y", 55)
    .attr("font-family", "sans-serif")
    .attr("font-size", 16)
    .attr("font-weight", 600)
    .attr("fill", "#333")
    .text("Sample size");

  // Confidence legend swatches
  const swatches = [
    { x: 20, fill: "#d9d8cf" },
    { x: 40, fill: "#f7c8ba" },
    { x: 60, fill: "#f7a890" },
    { x: 80, fill: "#f26f4b" },
    { x: 100, fill: "#e41a1c" }
  ];
  header
    .selectAll("rect.conf")
    .data(swatches)
    .enter()
    .append("rect")
    .attr("class", "conf")
    .attr("x", (d) => d.x)
    .attr("y", 8)
    .attr("width", 16)
    .attr("height", 16)
    .attr("fill", (d) => d.fill);

  header
    .append("text")
    .attr("x", 125)
    .attr("y", 21)
    .attr("dominant-baseline", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("fill", "#333")
    .text("Higher confidence in estimate");

  header
    .append("text")
    .attr("x", plotX + plotW / 2 - 140)
    .attr("y", 55)
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .attr("fill", "#333")
    .text("Mask guidance reduces risk \u2190");

  header
    .append("text")
    .attr("x", plotX + plotW / 2 + 55)
    .attr("y", 55)
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .attr("fill", "#333")
    .text("\u2192 Mask guidance increases risk");

  header
    .append("text")
    .attr("x", rightX - 5)
    .attr("y", 18)
    .attr("text-anchor", "start")
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .attr("fill", "#333")
    .text("Illness:");

  header
    .append("text")
    .attr("x", rightX - 5)
    .attr("y", 38)
    .attr("text-anchor", "start")
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("fill", "#333")
    .text("L  Confirmed in lab");

  header
    .append("text")
    .attr("x", rightX - 5)
    .attr("y", 58)
    .attr("text-anchor", "start")
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("fill", "#333")
    .text("S  Self-reported");

  // Top separator under header
  svg
    .append("line")
    .attr("x1", 10)
    .attr("x2", width - 10)
    .attr("y1", 82)
    .attr("y2", 82)
    .attr("stroke", "#cfcfcf")
    .attr("stroke-width", 1);

  // Row rules
  svg
    .append("g")
    .selectAll("line.row-rule")
    .data(rows)
    .enter()
    .append("line")
    .attr("class", "row-rule")
    .attr("x1", 10)
    .attr("x2", width - 10)
    .attr("y1", (d) => yCenter(d.id))
    .attr("y2", (d) => yCenter(d.id))
    .attr("stroke", "#d8d8d8")
    .attr("stroke-width", 1);

  // Vertical reference line at 1x
  svg
    .append("line")
    .attr("x1", x(1))
    .attr("x2", x(1))
    .attr("y1", 90)
    .attr("y2", 600)
    .attr("stroke", "#111")
    .attr("stroke-width", 2);

  // CI rectangles
  svg
    .append("g")
    .selectAll("rect.ci")
    .data(rows)
    .enter()
    .append("rect")
    .attr("class", "ci")
    .attr("x", (d) => x(d.lo))
    .attr("y", (d) => yCenter(d.id) - 10)
    .attr("width", (d) => x(d.hi) - x(d.lo))
    .attr("height", 20)
    .attr("fill", (d) => ciFill.get(d.kind) || "#d9d8cf");

  // Point estimates: circles for gray, squares for orange/red
  const sym = d3.symbol();

  svg
    .append("g")
    .selectAll("path.pt")
    .data(rows)
    .enter()
    .append("path")
    .attr("class", "pt")
    .attr("transform", (d) => `translate(${x(d.rr)},${yCenter(d.id)})`)
    .attr("d", (d) => {
      const isGray = d.kind === "gray";
      sym.type(isGray ? d3.symbolCircle : d3.symbolSquare).size(170);
      return sym();
    })
    .attr("fill", (d) => ptFill.get(d.kind) || "#8b8a82");

  // Study names (only for studyRow=true)
  svg
    .append("g")
    .selectAll("text.study")
    .data(rows.filter((d) => d.studyRow))
    .enter()
    .append("text")
    .attr("class", "study")
    .attr("x", colStudyX)
    .attr("y", (d) => yCenter(d.id))
    .attr("dominant-baseline", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 16)
    .attr("fill", "#333")
    .text((d) => d.study);

  // Sample-size bullets (always)
  svg
    .append("g")
    .selectAll("text.bullet")
    .data(rows)
    .enter()
    .append("text")
    .attr("class", "bullet")
    .attr("x", colSampleX)
    .attr("y", (d) => yCenter(d.id))
    .attr("dominant-baseline", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 18)
    .attr("fill", "#333")
    .text("•");

  // Sample-size open circles (open + bubble) for studyRow=true
  // NOTE: This draws the circle around 336k as in the provided spec.
  // If you want it removed, delete the filter for 'bubble' (or the entire block).
  svg
    .append("g")
    .selectAll("circle.sampleCircle")
    .data(rows.filter((d) => d.studyRow && (d.sampleType === "open" || d.sampleType === "bubble")))
    .enter()
    .append("circle")
    .attr("class", "sampleCircle")
    .attr("cx", colSampleX - 12)
    .attr("cy", (d) => yCenter(d.id))
    .attr("r", (d) => (d.sampleType === "bubble" ? 30 : 7)) // 3600 vs 140 area-ish mapping
    .attr("fill", "transparent")
    .attr("stroke", "#333")
    .attr("stroke-width", 2);

  // Sample-size text (studyRow=true and sampleText non-empty)
  svg
    .append("g")
    .selectAll("text.sampleText")
    .data(rows.filter((d) => d.studyRow && d.sampleText && d.sampleText.trim() !== ""))
    .enter()
    .append("text")
    .attr("class", "sampleText")
    .attr("x", colSampleX + 10)
    .attr("y", (d) => yCenter(d.id))
    .attr("dominant-baseline", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("fill", "#333")
    .text((d) => d.sampleText);

  // Illness labels on right
  svg
    .append("g")
    .selectAll("text.ill")
    .data(rows)
    .enter()
    .append("text")
    .attr("class", "ill")
    .attr("x", rightX)
    .attr("y", (d) => yCenter(d.id))
    .attr("dominant-baseline", "middle")
    .attr("text-anchor", "start")
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("fill", "#555")
    .text((d) => d.illness);

  // "95% confidence interval" label
  svg
    .append("text")
    .attr("x", plotX + plotW * 0.72)
    .attr("y", 116)
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("fill", "#666")
    .text("95% confidence interval");

  // Bottom axis baseline
  svg
    .append("line")
    .attr("x1", plotX)
    .attr("x2", plotX + plotW)
    .attr("y1", 610)
    .attr("y2", 610)
    .attr("stroke", "#cfcfcf")
    .attr("stroke-width", 1);

  // Minor ticks
  svg
    .append("g")
    .selectAll("line.minTick")
    .data(minorTicks)
    .enter()
    .append("line")
    .attr("class", "minTick")
    .attr("x1", (d) => x(d))
    .attr("x2", (d) => x(d))
    .attr("y1", 610)
    .attr("y2", 604)
    .attr("stroke", "#555")
    .attr("stroke-width", 1);

  // Major ticks at 0.1, 1, 10
  const majors = [0.1, 1, 10];
  svg
    .append("g")
    .selectAll("line.majTick")
    .data(majors)
    .enter()
    .append("line")
    .attr("class", "majTick")
    .attr("x1", (d) => x(d))
    .attr("x2", (d) => x(d))
    .attr("y1", 610)
    .attr("y2", 598)
    .attr("stroke", "#555")
    .attr("stroke-width", 1);

  // Major tick labels
  const majorLabels = [
    { v: 0.1, label: "0.1x" },
    { v: 1, label: "1x" },
    { v: 10, label: "10x" }
  ];
  svg
    .append("g")
    .selectAll("text.majLbl")
    .data(majorLabels)
    .enter()
    .append("text")
    .attr("class", "majLbl")
    .attr("x", (d) => x(d.v))
    .attr("y", 632)
    .attr("text-anchor", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("fill", "#555")
    .text((d) => d.label);

  // Axis title (two lines)
  svg
    .append("text")
    .attr("x", plotX + plotW / 2)
    .attr("y", 668)
    .attr("text-anchor", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .attr("fill", "#333")
    .selectAll("tspan")
    .data(["Risk ratio of mask-wearing group", "compared with control, log scale"])
    .enter()
    .append("tspan")
    .attr("x", plotX + plotW / 2)
    .attr("dy", (d, i) => (i === 0 ? 0 : 18))
    .text((d) => d);

  // Footnote
  svg
    .append("text")
    .attr("x", 20)
    .attr("y", 700)
    .attr("font-family", "sans-serif")
    .attr("font-size", 12)
    .attr("fill", "#777")
    .text("*Not included in meta-analysis by Cochrane");

  // Covid-19 studies label
  svg
    .append("text")
    .attr("x", 215)
    .attr("y", 525)
    .attr("font-family", "sans-serif")
    .attr("font-size", 16)
    .attr("font-weight", 600)
    .attr("fill", "#333")
    .text("\u2193 Covid-19 studies");
})();

