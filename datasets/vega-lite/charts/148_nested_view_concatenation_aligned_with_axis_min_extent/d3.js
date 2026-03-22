(async () => {
  const raw = await d3.json("../../data/movies.json");

  function makeBinData(field, maxbins) {
    const valid = raw.filter(d => d[field] != null && isFinite(+d[field]));
    const binGen = d3.bin().value(d => +d[field]).thresholds(maxbins);
    const bins = binGen(valid);
    return bins.map(b => ({
      x0: b.x0, x1: b.x1, count: b.length
    }));
  }

  const rtData = makeBinData("Rotten Tomatoes Rating", 20);
  const imdbData = makeBinData("IMDB Rating", 20);
  const usData = makeBinData("US Gross", 20);
  const wwData = makeBinData("Worldwide Gross", 20);

  const childWidth = 150;
  const childHeight = 50;
  const margin = { top: 10, right: 20, bottom: 40, left: 60 };
  const cellPadding = 20;
  const vPadding = 20;
  const groupTitleHeight = 20;

  const groupWidth = 2 * childWidth + cellPadding + margin.left;
  const groupHeight = childHeight + margin.bottom + groupTitleHeight;

  const totalWidth = groupWidth + margin.right;
  const totalHeight = margin.top + groupHeight + vPadding + groupHeight + 10;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  function drawHistogram(g, binData, width, height, title) {
    const xScale = d3.scaleLinear()
      .domain([binData[0].x0, binData[binData.length - 1].x1])
      .range([0, width]);
    const yScale = d3.scaleLinear()
      .domain([0, d3.max(binData, d => d.count)]).nice()
      .range([height, 0]);

    g.append("rect")
      .attr("width", width).attr("height", height)
      .attr("fill", "none").attr("stroke", "#ddd");

    g.append("g")
      .call(d3.axisLeft(yScale).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

    g.selectAll(".bar")
      .data(binData)
      .join("rect")
      .attr("x", d => xScale(d.x0) + 1)
      .attr("y", d => yScale(d.count))
      .attr("width", d => Math.max(0, xScale(d.x1) - xScale(d.x0) - 1))
      .attr("height", d => height - yScale(d.count))
      .attr("fill", "#4c78a8");

    g.append("g")
      .attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(xScale).ticks(Math.ceil(width / 10)))
      .call(g => g.selectAll("text").style("font-size", "8px"))
      .append("text")
      .attr("x", width / 2).attr("y", 28)
      .attr("fill", "black").attr("text-anchor", "middle")
      .style("font-size", "9px").text(title);

    g.append("g")
      .call(d3.axisLeft(yScale).ticks(Math.ceil(height / 40)))
      .call(g => g.selectAll("text").style("font-size", "8px"))
      .append("text")
      .attr("transform", "rotate(-90)")
      .attr("x", -height / 2).attr("y", -35)
      .attr("fill", "black").attr("text-anchor", "middle")
      .style("font-size", "9px").text("Count");
  }

  // Group 1: Ratings
  const g1Y = margin.top;
  svg.append("text")
    .attr("x", margin.left).attr("y", g1Y + 12)
    .attr("font-size", "13px").attr("font-weight", "bold").text("Ratings");

  const g1a = svg.append("g")
    .attr("transform", `translate(${margin.left},${g1Y + groupTitleHeight})`);
  drawHistogram(g1a, rtData, childWidth, childHeight, "Rotten Tomatoes Rating (binned)");

  const g1b = svg.append("g")
    .attr("transform", `translate(${margin.left + childWidth + cellPadding},${g1Y + groupTitleHeight})`);
  drawHistogram(g1b, imdbData, childWidth, childHeight, "IMDB Rating (binned)");

  // Group 2: Gross
  const g2Y = g1Y + groupHeight + vPadding;
  svg.append("text")
    .attr("x", margin.left).attr("y", g2Y + 12)
    .attr("font-size", "13px").attr("font-weight", "bold").text("Gross");

  const g2a = svg.append("g")
    .attr("transform", `translate(${margin.left},${g2Y + groupTitleHeight})`);
  drawHistogram(g2a, usData, childWidth, childHeight, "US Gross (binned)");

  const g2b = svg.append("g")
    .attr("transform", `translate(${margin.left + childWidth + cellPadding},${g2Y + groupTitleHeight})`);
  drawHistogram(g2b, wwData, childWidth, childHeight, "Worldwide Gross (binned)");
})();
