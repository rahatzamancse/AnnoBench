// d3.js script to recreate the scatterplot (no annotations/text labels)
// Assumes d3 is already loaded in the HTML.

(function () {
  const data = [
    { x: 55, y: 90, group: "Lower middle income" },
    { x: 12, y: 70, group: "Lower middle income" },
    { x: 35, y: 50, group: "Lower middle income" },
    { x: 5, y: 45, group: "Lower middle income" },
    { x: 28, y: 30, group: "Lower middle income" },
    { x: -38, y: 58, group: "Lower middle income" },
    { x: -18, y: 22, group: "Lower middle income" },

    { x: 10, y: 112, group: "Upper middle income" },
    { x: 78, y: 58, group: "Upper middle income" },
    { x: -18, y: 60, group: "Upper middle income" },
    { x: -10, y: 52, group: "Upper middle income" },
    { x: 12, y: 62, group: "Upper middle income" },
    { x: -22, y: 48, group: "Upper middle income" },
    { x: -2, y: 40, group: "Upper middle income" },

    { x: 6, y: 50, group: "High income" },
    { x: 16, y: -8, group: "High income" },
    { x: -42, y: -32, group: "High income" },

    { x: -10, y: 10, group: "High income" },
    { x: -6, y: 18, group: "High income" },
    { x: 2, y: 16, group: "High income" },
    { x: 8, y: 12, group: "High income" },
    { x: 12, y: 8, group: "High income" },
    { x: 18, y: 14, group: "High income" },
    { x: 22, y: 6, group: "High income" },
    { x: 6, y: 26, group: "High income" },
    { x: -2, y: 28, group: "High income" },
    { x: -14, y: 24, group: "High income" },
    { x: -22, y: 14, group: "High income" },
    { x: -4, y: 2, group: "High income" },
    { x: 4, y: 0, group: "High income" },
    { x: 10, y: -4, group: "High income" },
    { x: -8, y: -8, group: "High income" },
    { x: -16, y: -14, group: "High income" },
    { x: -2, y: -18, group: "High income" },
    { x: 8, y: -14, group: "High income" },
    { x: 20, y: -10, group: "High income" },
    { x: 26, y: 2, group: "High income" },

    { x: -2, y: 22, group: "Upper middle income" },
    { x: 4, y: 18, group: "Upper middle income" },
    { x: 10, y: 24, group: "Upper middle income" },
    { x: 14, y: 16, group: "Upper middle income" },
    { x: 6, y: 6, group: "Upper middle income" },
    { x: 0, y: -2, group: "Upper middle income" },
    { x: 12, y: -6, group: "Upper middle income" },

    { x: -6, y: 26, group: "Lower middle income" },
    { x: 0, y: 32, group: "Lower middle income" },
    { x: 8, y: 34, group: "Lower middle income" },
    { x: 2, y: 10, group: "Lower middle income" },
    { x: -12, y: 18, group: "Lower middle income" }
  ];

  const colors = new Map([
    ["Lower middle income", "#c74b4b"],
    ["Upper middle income", "#f2b34d"],
    ["High income", "#9ab4cb"]
  ]);

  const order = ["Lower middle income", "Upper middle income", "High income"];

  const W = 720, H = 720;
  const margin = { top: 44, right: 24, bottom: 64, left: 78 };
  const width = W;
  const height = H;

  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("background", "white");

  // Main plotting group
  const g = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  // Scales (match the Vega/Vega-Lite domains)
  const x = d3.scaleLinear().domain([-80, 80]).range([0, innerW]);
  const y = d3.scaleLinear().domain([-40, 120]).range([innerH, 0]);

  // Gridlines (light gray)
  const xGrid = d3
    .axisBottom(x)
    .tickValues([-80, -40, 40, 80])
    .tickSize(-innerH)
    .tickFormat("");

  const yGrid = d3
    .axisLeft(y)
    .tickValues([-40, 40, 80, 120])
    .tickSize(-innerW)
    .tickFormat("");

  g.append("g")
    .attr("class", "x-grid")
    .attr("transform", `translate(0,${innerH})`)
    .call(xGrid)
    .call((gg) => gg.select(".domain").remove())
    .call((gg) => gg.selectAll("line").attr("stroke", "#ededed").attr("stroke-width", 1));

  g.append("g")
    .attr("class", "y-grid")
    .call(yGrid)
    .call((gg) => gg.select(".domain").remove())
    .call((gg) => gg.selectAll("line").attr("stroke", "#ededed").attr("stroke-width", 1));

  // Axes labels (light gray, no ticks, no domain line)
  const xAxis = d3
    .axisBottom(x)
    .tickValues([-80, -40, 40, 80])
    .tickFormat(d3.format("+.0f"))
    .tickSize(0);

  const yAxis = d3
    .axisLeft(y)
    .tickValues([-40, 40, 80, 120])
    .tickFormat(d3.format("+.0f"))
    .tickSize(0);

  g.append("g")
    .attr("class", "x-axis")
    .attr("transform", `translate(0,${innerH})`)
    .call(xAxis)
    .call((aa) => aa.select(".domain").remove())
    .call((aa) =>
      aa
        .selectAll("text")
        .attr("fill", "#bfbfbf")
        .style("font-family", "sans-serif")
        .style("font-size", "13px")
        .attr("dy", "1.2em")
    );

  g.append("g")
    .attr("class", "y-axis")
    .call(yAxis)
    .call((aa) => aa.select(".domain").remove())
    .call((aa) =>
      aa
        .selectAll("text")
        .attr("fill", "#bfbfbf")
        .style("font-family", "sans-serif")
        .style("font-size", "13px")
        .attr("dx", "-0.6em")
    );

  // Zero-crossing rules (darker gray)
  g.append("line")
    .attr("x1", x(0))
    .attr("x2", x(0))
    .attr("y1", 0)
    .attr("y2", innerH)
    .attr("stroke", "#6f6f6f")
    .attr("stroke-width", 1);

  g.append("line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", y(0))
    .attr("y2", y(0))
    .attr("stroke", "#6f6f6f")
    .attr("stroke-width", 1);

  // Points (filled circles, no stroke)
  g.append("g")
    .selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", (d) => x(d.x))
    .attr("cy", (d) => y(d.y))
    .attr("r", Math.sqrt(160 / Math.PI)) // Vega size≈area; approximate with radius
    .attr("fill", (d) => colors.get(d.group))
    .attr("fill-opacity", 0.95);

  // Legend (top, horizontal)
  const legend = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${18})`);

  const legendItem = legend
    .selectAll("g")
    .data(order)
    .join("g")
    .attr("transform", (d, i) => `translate(${i * 200},0)`);

  legendItem
    .append("circle")
    .attr("cx", 0)
    .attr("cy", 0)
    .attr("r", Math.sqrt(140 / Math.PI))
    .attr("fill", (d) => colors.get(d))
    .attr("fill-opacity", 0.95);

  legendItem
    .append("text")
    .attr("x", 14)
    .attr("y", 4)
    .text((d) => d)
    .attr("fill", "#3a3a3a")
    .style("font-family", "sans-serif")
    .style("font-size", "14px");
})();

