(async () => {
  const rawData = await d3.json("../../data/normal-2d.json");

  const width = 500;
  const height = 100;
  const padding = 5;
  const margin = { top: padding, right: padding, bottom: 30, left: 40 };

  const binOffset = 0;
  const binStep = 0.1;
  const extent = [-1, 1];

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom + 30);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  rawData.forEach(d => {
    d.bin0 = binStep * Math.floor((d.u - binOffset) / binStep) + binOffset;
    d.bin0 = Math.round(d.bin0 * 1e10) / 1e10;
    d.bin1 = Math.round((d.bin0 + binStep) * 1e10) / 1e10;
  });

  const binMap = d3.rollup(
    rawData.filter(d => d.bin0 >= extent[0] && d.bin1 <= extent[1] + binStep),
    v => v.length,
    d => d.bin0
  );

  const binned = Array.from(binMap, ([bin0, count]) => ({
    bin0,
    bin1: Math.round((bin0 + binStep) * 1e10) / 1e10,
    count
  })).sort((a, b) => a.bin0 - b.bin0);

  const x = d3.scaleLinear().domain(extent).range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(binned, d => d.count)])
    .nice()
    .range([height, 0]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  g.append("g")
    .call(d3.axisLeft(y).ticks(5));

  g.selectAll("rect.bar")
    .data(binned)
    .join("rect")
    .attr("class", "bar")
    .attr("x", d => x(d.bin0))
    .attr("width", d => Math.max(0, x(d.bin1) - x(d.bin0) - 0.5))
    .attr("y", d => y(d.count))
    .attr("height", d => height - y(d.count))
    .attr("fill", "steelblue");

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
})();
