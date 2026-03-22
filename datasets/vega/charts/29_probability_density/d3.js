(async () => {
  const rawData = await d3.json("../../data/normal-2d.json");

  const width = 500;
  const height = 100;
  const padding = 5;
  const margin = { top: padding + 20, right: padding, bottom: 30, left: 40 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom + 30);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const values = rawData.map(d => d.u);
  const n = values.length;
  const mean = d3.mean(values);
  const stdev = d3.deviation(values);

  const x = d3.scaleLinear()
    .domain(d3.extent(values))
    .nice()
    .range([0, width]);

  const xDomain = x.domain();

  function gaussianKernel(x) {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
  }

  const bandwidth = 1.06 * stdev * Math.pow(n, -0.2);

  const kdePoints = 200;
  const kdeXValues = d3.range(kdePoints).map(i =>
    xDomain[0] + (xDomain[1] - xDomain[0]) * i / (kdePoints - 1)
  );

  const kdeDensity = kdeXValues.map(xVal => {
    const density = d3.mean(values, v => gaussianKernel((xVal - v) / bandwidth)) / bandwidth;
    return { value: xVal, density };
  });

  function normalPDF(xVal, mu, sigma) {
    const z = (xVal - mu) / sigma;
    return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
  }

  const normalDensity = kdeXValues.map(xVal => ({
    value: xVal,
    density: normalPDF(xVal, mean, stdev)
  }));

  const maxDensity = Math.max(
    d3.max(kdeDensity, d => d.density),
    d3.max(normalDensity, d => d.density)
  );

  const y = d3.scaleLinear()
    .domain([0, maxDensity])
    .range([height, 0]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  const area = d3.area()
    .x(d => x(d.value))
    .y0(y(0))
    .y1(d => y(d.density));

  g.append("path")
    .datum(kdeDensity)
    .attr("fill", "steelblue")
    .attr("d", area);

  const line = d3.line()
    .x(d => x(d.value))
    .y(d => y(d.density));

  g.append("path")
    .datum(normalDensity)
    .attr("fill", "none")
    .attr("stroke", "#444")
    .attr("stroke-width", 2)
    .attr("d", line);

  g.selectAll("rect.rug")
    .data(rawData)
    .join("rect")
    .attr("class", "rug")
    .attr("x", d => x(d.u))
    .attr("width", 1)
    .attr("y", height + 25)
    .attr("height", 5)
    .attr("fill", "steelblue")
    .attr("fill-opacity", 0.4);

  const legendData = [
    { label: "Normal Estimate", color: "#444" },
    { label: "Kernel Density Estimate", color: "steelblue" }
  ];

  const legend = g.append("g")
    .attr("transform", "translate(0,0)");

  legendData.forEach((d, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0,${i * 16})`);
    row.append("rect")
      .attr("width", 12)
      .attr("height", 12)
      .attr("fill", d.color);
    row.append("text")
      .attr("x", 16)
      .attr("y", 10)
      .attr("font-size", 11)
      .attr("font-family", "sans-serif")
      .text(d.label);
  });
})();
