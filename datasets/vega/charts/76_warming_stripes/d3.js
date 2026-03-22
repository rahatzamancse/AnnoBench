(async () => {
  const width = 650;
  const height = 200;
  const pad = 10;
  const margin = { top: 65, right: 80, bottom: 50, left: pad };
  const basePeriodS = 1951;
  const basePeriodE = 1980;

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const dataset = await d3.csv("../../data/global-temp.csv", d => ({
    year: +d.year,
    temp: +d.temp
  }));

  const reversedScheme = [
    "#08306B","#08519C","#2171B5","#4292C6","#6BAED6","#9ECAE1",
    "#C6DBEF","#DEEBF7","#FFFFFF","#FEE0D2","#FCBBA1","#FC9272",
    "#FB6A4A","#EF3B2C","#CB181D","#A50F15","#67000D"
  ];

  const tempExtent = d3.extent(dataset, d => d.temp);
  const colorScale = d3.scaleDiverging()
    .domain([tempExtent[0], 0, tempExtent[1]])
    .interpolator(d3.piecewise(d3.interpolateRgb, reversedScheme));

  const x = d3.scaleLinear()
    .domain(d3.extent(dataset, d => d.year))
    .range([0, width]);

  const stripeHeight = height * 0.92;
  const stripeY = (height - stripeHeight) / 2;

  g.selectAll("rect.stripe")
    .data(dataset)
    .join("rect")
    .attr("class", "stripe")
    .attr("x", d => x(d.year) - 2)
    .attr("y", stripeY)
    .attr("width", 4)
    .attr("height", stripeHeight)
    .attr("fill", d => colorScale(d.temp));

  svg.append("text")
    .attr("x", margin.left)
    .attr("y", 22)
    .attr("font-family", "Tahoma")
    .attr("font-size", 16)
    .attr("font-weight", "lighter")
    .text(`Global Temperature in 1880-2021 (compared to ${basePeriodS}-${basePeriodE} average)`);

  svg.append("text")
    .attr("x", margin.left)
    .attr("y", 40)
    .attr("font-family", "Tahoma")
    .attr("font-size", 12)
    .attr("fill", "#666")
    .text("Reproduction of 'warming stripes' chart originally designed by Ed Hawkins");

  const bottomAxis = g.append("g")
    .attr("transform", `translate(0,${height})`);

  const tickYears = [1880, 1900, 1920, 1940, 1960, 1980, 2000, 2020].filter(
    yr => yr >= dataset[0].year && yr <= dataset[dataset.length - 1].year
  );

  bottomAxis.selectAll("line.tick")
    .data(tickYears)
    .join("line")
    .attr("class", "tick")
    .attr("x1", d => x(d)).attr("x2", d => x(d))
    .attr("y1", -3).attr("y2", 3)
    .attr("stroke", "#808080");

  bottomAxis.selectAll("text.tick")
    .data(tickYears)
    .join("text")
    .attr("class", "tick")
    .attr("x", d => x(d))
    .attr("y", 8)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "hanging")
    .attr("fill", "#808080")
    .attr("font-size", d => (d === 1900 || d === 2000) ? 20 : 14)
    .text(d => d);

  const bpX1 = x(basePeriodS);
  const bpX2 = x(basePeriodE);

  g.append("line")
    .attr("x1", bpX1).attr("x2", bpX2)
    .attr("y1", 0).attr("y2", 0)
    .attr("stroke", "black")
    .attr("stroke-width", 0.9);

  g.append("line")
    .attr("x1", bpX1).attr("x2", bpX1)
    .attr("y1", -5).attr("y2", 5)
    .attr("stroke", "black");

  g.append("line")
    .attr("x1", bpX2).attr("x2", bpX2)
    .attr("y1", -5).attr("y2", 5)
    .attr("stroke", "black");

  g.append("text")
    .attr("x", bpX1).attr("y", -8)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .text(basePeriodS);

  g.append("text")
    .attr("x", bpX2).attr("y", -8)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .text(basePeriodE);

  const legendX = width + 40;
  const legendHeight = height;
  const legendWidth = 15;
  const legendSteps = 100;

  const legendScale = d3.scaleLinear()
    .domain([tempExtent[1], tempExtent[0]])
    .range([0, legendHeight]);

  const legendG = g.append("g")
    .attr("transform", `translate(${legendX},-10)`);

  legendG.append("text")
    .attr("x", 0).attr("y", -8)
    .attr("font-size", 14)
    .attr("fill", "gray")
    .text("°C");

  for (let i = 0; i < legendSteps; i++) {
    const t = tempExtent[1] - (tempExtent[1] - tempExtent[0]) * i / (legendSteps - 1);
    legendG.append("rect")
      .attr("x", 0)
      .attr("y", legendScale(t))
      .attr("width", legendWidth)
      .attr("height", legendHeight / legendSteps + 1)
      .attr("fill", colorScale(t));
  }

  const tickCount = 10;
  const tickStep = (tempExtent[1] - tempExtent[0]) / tickCount;
  for (let t = tempExtent[0]; t <= tempExtent[1] + 0.001; t += tickStep) {
    const rounded = Math.round(t * 10) / 10;
    legendG.append("line")
      .attr("x1", legendWidth).attr("x2", legendWidth + 5)
      .attr("y1", legendScale(rounded)).attr("y2", legendScale(rounded))
      .attr("stroke", "#808080");
    legendG.append("text")
      .attr("x", legendWidth + 8)
      .attr("y", legendScale(rounded))
      .attr("dominant-baseline", "middle")
      .attr("font-size", 12)
      .attr("fill", "#808080")
      .text((rounded > 0 ? "+" : "") + rounded.toFixed(1));
  }

  g.append("text")
    .attr("x", width)
    .attr("y", height + 40)
    .attr("font-size", 12)
    .attr("fill", "#CCCCCC")
    .text("Data Source: NASA");
})();
