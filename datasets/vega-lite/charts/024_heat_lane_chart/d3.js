(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Horsepower != null && isFinite(+d.Horsepower));

  const width = 400;
  const height = 150;
  const margin = { top: 25, right: 120, bottom: 35, left: 10 };

  const hpValues = data.map(d => +d.Horsepower);
  const hpBinner = d3.bin().domain(d3.extent(hpValues)).thresholds(10);
  const hpBins = hpBinner(hpValues);

  const binned = hpBins.map(b => ({
    bin_HP_start: b.x0,
    bin_HP_end: b.x1,
    count: b.length
  })).filter(d => d.count > 0);

  const countValues = binned.map(d => d.count);
  const countBinner = d3.bin().domain(d3.extent(countValues)).thresholds(10);
  const countBins = countBinner(countValues);

  binned.forEach(d => {
    const cb = countBins.find(b => d.count >= b.x0 && d.count < b.x1) || countBins[countBins.length - 1];
    d.bin_count_end = cb.x1;
  });

  const maxBinCountEnd = d3.max(binned, d => d.bin_count_end);
  binned.forEach(d => d.max_bin_count_end = maxBinCountEnd);

  const x = d3.scaleLinear()
    .domain([0, d3.max(binned, d => d.bin_HP_end)]).nice()
    .range([0, width]);

  const yCenter = height / 2;
  const maxHalfHeight = height / 2 - 5;

  const lighttealblue = ["#e3e9e0", "#c0dccf", "#a1d0c1", "#85c4bb", "#6bb8bf",
                          "#4fabbc", "#369eb1", "#2191a6", "#0e849b", "#047791", "#016b87"];

  const allColorValues = [...new Set(binned.flatMap(d => [d.max_bin_count_end, d.bin_count_end]))].sort((a, b) => a - b);
  const colorInterp = d3.scaleQuantize()
    .domain([d3.min(allColorValues), d3.max(allColorValues)])
    .range(lighttealblue);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  svg.append("text")
    .attr("x", margin.left + width / 2)
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .style("font-size", "13px")
    .style("font-weight", "bold")
    .style("font-family", "sans-serif")
    .text("Heat Lane of Horsepower");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const barHeightScale = d3.scaleLinear()
    .domain([0, maxBinCountEnd])
    .range([0, maxHalfHeight]);

  g.selectAll(".bg-rect")
    .data(binned)
    .join("rect")
    .attr("class", "bg-rect")
    .attr("x", d => x(d.bin_HP_start) + 2)
    .attr("width", d => Math.max(0, x(d.bin_HP_end) - x(d.bin_HP_start) - 4))
    .attr("y", d => yCenter - barHeightScale(d.max_bin_count_end))
    .attr("height", d => barHeightScale(d.max_bin_count_end) * 2)
    .attr("rx", 3)
    .attr("fill", d => colorInterp(d.max_bin_count_end));

  g.selectAll(".fg-rect")
    .data(binned)
    .join("rect")
    .attr("class", "fg-rect")
    .attr("x", d => x(d.bin_HP_start) + 2)
    .attr("width", d => Math.max(0, x(d.bin_HP_end) - x(d.bin_HP_start) - 4))
    .attr("y", d => yCenter - barHeightScale(d.bin_count_end) + 3)
    .attr("height", d => Math.max(0, barHeightScale(d.bin_count_end) * 2 - 6))
    .attr("fill", d => colorInterp(d.bin_count_end));

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 28)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Horsepower");

  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15}, ${margin.top + 10})`);

  legendG.append("text")
    .attr("font-weight", "bold")
    .style("font-size", "10px")
    .style("font-family", "sans-serif")
    .text("count");

  const legendDomain = allColorValues.slice(0, 8);
  legendDomain.forEach((val, i) => {
    const row = legendG.append("g")
      .attr("transform", `translate(0, ${16 + i * 15})`);
    row.append("rect")
      .attr("width", 10)
      .attr("height", 10)
      .attr("fill", colorInterp(val));
    row.append("text")
      .attr("x", 14)
      .attr("y", 9)
      .style("font-size", "9px")
      .style("font-family", "sans-serif")
      .text(val);
  });
})();
