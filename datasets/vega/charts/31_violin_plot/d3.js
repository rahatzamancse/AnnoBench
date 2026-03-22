(async () => {
  const rawData = await d3.json("../../data/penguins.json");

  const data = rawData.filter(d => d.Species != null && d["Body Mass (g)"] != null);

  const width = 500;
  const plotWidth = 60;
  const padding = 5;
  const species = [...new Set(data.map(d => d.Species))];
  const height = (plotWidth + 10) * species.length;
  const margin = { top: padding, right: padding, bottom: 30, left: 80 };
  const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b"];

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const layout = d3.scaleBand()
    .domain(species)
    .range([0, height]);

  const massExtent = d3.extent(data, d => d["Body Mass (g)"]);
  const x = d3.scaleLinear()
    .domain([2000, massExtent[1]])
    .nice()
    .range([0, width]);

  const color = d3.scaleOrdinal()
    .domain(species)
    .range(categoryColors);

  function gaussianKernel(u) {
    return Math.exp(-0.5 * u * u) / Math.sqrt(2 * Math.PI);
  }

  function kde(values, extent, bw) {
    const n = values.length;
    if (!bw) bw = 1.06 * d3.deviation(values) * Math.pow(n, -0.2);
    const nPoints = 100;
    const step = (extent[1] - extent[0]) / (nPoints - 1);
    const result = [];
    for (let i = 0; i < nPoints; i++) {
      const xVal = extent[0] + i * step;
      const density = d3.mean(values, v => gaussianKernel((xVal - v) / bw)) / bw;
      result.push({ value: xVal, density });
    }
    return result;
  }

  const grouped = d3.group(data, d => d.Species);
  let maxDensity = 0;

  const densityBySpecies = new Map();
  const statsBySpecies = new Map();

  species.forEach(sp => {
    const vals = grouped.get(sp).map(d => d["Body Mass (g)"]).sort(d3.ascending);
    const ext = d3.extent(vals);
    const densityData = kde(vals, ext, 0);
    densityBySpecies.set(sp, densityData);
    const localMax = d3.max(densityData, d => d.density);
    if (localMax > maxDensity) maxDensity = localMax;

    statsBySpecies.set(sp, {
      q1: d3.quantile(vals, 0.25),
      median: d3.quantile(vals, 0.5),
      q3: d3.quantile(vals, 0.75)
    });
  });

  const hscale = d3.scaleLinear()
    .domain([0, maxDensity])
    .range([0, plotWidth]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  g.append("g")
    .call(d3.axisLeft(layout).tickSizeOuter(0));

  species.forEach(sp => {
    const yCenter = layout(sp) + layout.bandwidth() / 2;
    const densityData = densityBySpecies.get(sp);
    const stats = statsBySpecies.get(sp);

    const violinArea = d3.area()
      .x(d => x(d.value))
      .y0(d => yCenter + hscale(d.density) / 2)
      .y1(d => yCenter - hscale(d.density) / 2)
      .curve(d3.curveBasis);

    g.append("path")
      .datum(densityData)
      .attr("fill", color(sp))
      .attr("d", violinArea);

    g.append("rect")
      .attr("x", x(stats.q1))
      .attr("width", x(stats.q3) - x(stats.q1))
      .attr("y", yCenter - 1)
      .attr("height", 2)
      .attr("fill", "black");

    g.append("rect")
      .attr("x", x(stats.median) - 1)
      .attr("width", 2)
      .attr("y", yCenter - 4)
      .attr("height", 8)
      .attr("fill", "black");
  });
})();
