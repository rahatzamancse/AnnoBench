(async () => {
  const raw = await d3.csv("../../data/weather.csv", d3.autoType);
  const data = raw.filter(d => d.location === "Seattle");

  const monthAgg = d3.rollup(data,
    v => d3.mean(v, d => d.precipitation),
    d => d.date.getMonth()
  );
  const months = d3.range(0, 12);
  const monthLabels = months.map(m => new Date(2000, m, 1));
  const barData = months.map(m => ({
    month: new Date(2000, m, 1),
    mean_precipitation: monthAgg.get(m) || 0
  }));

  const binMinGen = d3.bin().value(d => d.temp_min).thresholds(10);
  const binMaxGen = d3.bin().value(d => d.temp_max).thresholds(10);
  const validData = data.filter(d => d.temp_min != null && d.temp_max != null);
  const minBins = binMinGen(validData);
  const maxBins = binMaxGen(validData);

  const scatterData = [];
  const crossMap = d3.rollup(validData, v => v.length,
    d => {
      for (const b of minBins) { if (d.temp_min >= b.x0 && d.temp_min < b.x1) return `${b.x0}-${b.x1}`; }
      return null;
    },
    d => {
      for (const b of maxBins) { if (d.temp_max >= b.x0 && d.temp_max < b.x1) return `${b.x0}-${b.x1}`; }
      return null;
    }
  );

  minBins.forEach(mb => {
    maxBins.forEach(xb => {
      const count = crossMap.get(`${mb.x0}-${mb.x1}`)?.get(`${xb.x0}-${xb.x1}`) || 0;
      if (count > 0) {
        scatterData.push({
          tempMinMid: (mb.x0 + mb.x1) / 2,
          tempMaxMid: (xb.x0 + xb.x1) / 2,
          count
        });
      }
    });
  });

  const childHeight = 300;
  const barStep = 20;
  const barWidth = 12 * barStep;
  const scatterWidth = 300;
  const margin = { top: 10, right: 130, bottom: 40, left: 60 };
  const vPadding = 20;

  const totalWidth = margin.left + Math.max(barWidth, scatterWidth) + margin.right;
  const totalHeight = margin.top + childHeight + vPadding + childHeight + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  // Bar chart
  const g1 = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const xBar = d3.scaleBand()
    .domain(monthLabels)
    .range([0, barWidth])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  const yBar = d3.scaleLinear()
    .domain([0, d3.max(barData, d => d.mean_precipitation)]).nice()
    .range([childHeight, 0]);

  g1.append("rect")
    .attr("width", barWidth).attr("height", childHeight)
    .attr("fill", "none").attr("stroke", "#ddd");

  g1.append("g")
    .call(d3.axisLeft(yBar).ticks(Math.ceil(childHeight / 40)).tickSize(-barWidth).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g1.selectAll(".bar")
    .data(barData)
    .join("rect")
    .attr("x", d => xBar(d.month))
    .attr("y", d => yBar(d.mean_precipitation))
    .attr("width", xBar.bandwidth())
    .attr("height", d => childHeight - yBar(d.mean_precipitation))
    .attr("fill", "#4c78a8");

  g1.append("g")
    .attr("transform", `translate(0,${childHeight})`)
    .call(d3.axisBottom(xBar).tickFormat(d3.timeFormat("%b")))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("x", barWidth / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("date (month)");

  g1.append("g")
    .call(d3.axisLeft(yBar).ticks(Math.ceil(childHeight / 40)))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -childHeight / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Mean of precipitation");

  // Scatter plot
  const g2 = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top + childHeight + vPadding})`);

  const xMinExtent = d3.extent(validData, d => d.temp_min);
  const xMaxExtent = d3.extent(validData, d => d.temp_max);

  const xScatter = d3.scaleLinear().domain(xMinExtent).range([0, scatterWidth]);
  const yScatter = d3.scaleLinear().domain(xMaxExtent).range([childHeight, 0]);

  const maxCount = d3.max(scatterData, d => d.count);
  const sizeScale = d3.scaleSqrt().domain([0, maxCount]).range([2, 20]);

  g2.append("rect")
    .attr("width", scatterWidth).attr("height", childHeight)
    .attr("fill", "none").attr("stroke", "#ddd");

  g2.selectAll("circle")
    .data(scatterData)
    .join("circle")
    .attr("cx", d => xScatter(d.tempMinMid))
    .attr("cy", d => yScatter(d.tempMaxMid))
    .attr("r", d => sizeScale(d.count))
    .attr("fill", "transparent")
    .attr("stroke", "#4c78a8");

  g2.append("g")
    .attr("transform", `translate(0,${childHeight})`)
    .call(d3.axisBottom(xScatter))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("x", scatterWidth / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("temp_min (binned)");

  g2.append("g")
    .call(d3.axisLeft(yScatter))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -childHeight / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("temp_max (binned)");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + scatterWidth + 15},${margin.top + childHeight + vPadding})`);
  legend.append("text").attr("font-weight", "bold").attr("font-size", "11px").text("Count of Records");
  const legendSizes = [1, Math.round(maxCount / 2), maxCount];
  legendSizes.forEach((val, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${25 + i * 30})`);
    row.append("circle")
      .attr("r", sizeScale(val))
      .attr("fill", "transparent")
      .attr("stroke", "#4c78a8");
    row.append("text")
      .attr("x", 25).attr("y", 4)
      .attr("font-size", "10px").text(val);
  });
})();
