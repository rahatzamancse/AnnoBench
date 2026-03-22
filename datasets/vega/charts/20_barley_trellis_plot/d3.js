const cellWidth = 200;
const offset = 15;
const cellHeight = 100;
const padding = 5;

const svg = d3.select("body").append("svg");

(async () => {
  const barley = await d3.json("../../data/barley.json");

  const siteMedians = d3.rollups(barley, v => d3.median(v, d => d.yield), d => d.site)
    .sort((a, b) => d3.descending(a[1], b[1]));
  const siteOrder = siteMedians.map(d => d[0]);

  const varietyMedians = d3.rollups(barley, v => d3.median(v, d => d.yield), d => d.variety)
    .sort((a, b) => d3.descending(a[1], b[1]));
  const varietyOrder = varietyMedians.map(d => d[0]);

  const totalHeight = siteOrder.length * (offset + cellHeight);
  const years = [...new Set(barley.map(d => d.year))].sort();

  svg.attr("width", cellWidth + padding * 2 + 160)
    .attr("height", totalHeight + padding * 2 + 40);

  const g = svg.append("g")
    .attr("transform", `translate(${padding + 70},${padding + 10})`);

  const xscale = d3.scaleLinear()
    .domain(d3.extent(barley, d => d.yield)).nice()
    .range([0, cellWidth]);

  const color = d3.scaleOrdinal()
    .domain(years)
    .range(d3.schemeCategory10);

  g.append("g")
    .attr("transform", `translate(0,${totalHeight})`)
    .call(d3.axisBottom(xscale));

  siteOrder.forEach((site, si) => {
    const yTop = si * (offset + cellHeight) + offset;
    const siteData = barley.filter(d => d.site === site);

    const yscale = d3.scalePoint()
      .domain(varietyOrder)
      .range([0, cellHeight])
      .padding(1);

    const cellG = g.append("g")
      .attr("transform", `translate(0,${yTop})`);

    cellG.append("rect")
      .attr("width", cellWidth)
      .attr("height", cellHeight)
      .attr("fill", "none")
      .attr("stroke", "#ccc");

    g.append("text")
      .attr("x", cellWidth / 2)
      .attr("y", yTop - 2)
      .attr("text-anchor", "middle")
      .attr("font-size", "11px")
      .attr("font-weight", "bold")
      .text(site);

    varietyOrder.forEach(v => {
      cellG.append("line")
        .attr("x1", 0).attr("x2", cellWidth)
        .attr("y1", yscale(v)).attr("y2", yscale(v))
        .attr("stroke", "#ddd")
        .attr("stroke-dasharray", "3,3");
    });

    cellG.append("g")
      .call(d3.axisLeft(yscale).tickSize(0))
      .call(g => g.select(".domain").remove());

    cellG.append("g")
      .attr("transform", `translate(${cellWidth},0)`)
      .call(d3.axisRight(yscale).tickSize(0))
      .call(g => g.select(".domain").remove());

    siteData.forEach(d => {
      cellG.append("circle")
        .attr("cx", xscale(d.yield))
        .attr("cy", yscale(d.variety))
        .attr("r", Math.sqrt(50 / Math.PI))
        .attr("fill", "none")
        .attr("stroke", color(d.year))
        .attr("stroke-width", 2);
    });
  });

  const legendG = svg.append("g")
    .attr("transform", `translate(${cellWidth + 90 + padding}, ${padding + 20})`);

  legendG.append("text")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Year");

  years.forEach((yr, i) => {
    legendG.append("circle")
      .attr("cx", 8)
      .attr("cy", 20 + i * 20)
      .attr("r", Math.sqrt(50 / Math.PI))
      .attr("fill", "none")
      .attr("stroke", color(yr))
      .attr("stroke-width", 2);

    legendG.append("text")
      .attr("x", 22)
      .attr("y", 20 + i * 20 + 4)
      .attr("font-size", "10px")
      .text(yr);
  });
})();
