(async () => {
  const rawData = await d3.json("../../data/normal-2d.json");

  const width = 500;
  const padding = 5;
  const symbolDiameter = 4;
  const binOffset = 0;
  const binStep = 0.075;
  const extent = [-1, 1];
  const margin = { top: padding, right: padding, bottom: 30, left: 40 };

  rawData.forEach(d => {
    d.bin0 = binStep * Math.floor((d.u - binOffset) / binStep) + binOffset;
    d.bin0 = Math.round(d.bin0 * 1e10) / 1e10;
    d.bin1 = Math.round((d.bin0 + binStep) * 1e10) / 1e10;
  });

  const groups = d3.group(rawData, d => d.bin0);
  groups.forEach((items, key) => {
    items.sort((a, b) => a.u - b.u);
    items.forEach((d, i) => {
      d.y0 = i;
      d.y1 = i + 1;
    });
  });

  const maxY1 = d3.max(rawData, d => d.y1);
  const height = maxY1 * (1 + symbolDiameter);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain(extent).range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, maxY1])
    .range([height, 0]);

  const binBoundaries = [];
  for (let v = extent[0] + binOffset; v <= extent[1] + binStep; v += binStep) {
    binBoundaries.push(Math.round(v * 1e10) / 1e10);
  }

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(
      d3.axisBottom(x)
        .tickValues(binBoundaries)
        .tickSize(-height)
        .tickFormat(() => "")
    )
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.select(".domain").remove());

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  g.selectAll("circle")
    .data(rawData)
    .join("circle")
    .attr("cx", d => x(d.u))
    .attr("cy", d => y(d.y0))
    .attr("r", symbolDiameter / 2)
    .attr("fill", "transparent")
    .attr("stroke", "steelblue")
    .attr("stroke-width", 0.5);
})();
