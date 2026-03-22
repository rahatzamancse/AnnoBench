(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Horsepower != null && d.Cylinders != null && d.Origin != null);

  const grouped = d3.rollup(data,
    v => d3.mean(v, d => +d.Horsepower),
    d => d.Cylinders,
    d => d.Origin
  );

  const processed = [];
  grouped.forEach((origins, cyl) => {
    origins.forEach((meanHP, origin) => {
      if (meanHP != null && isFinite(meanHP)) {
        processed.push({ Cylinders: cyl, Origin: origin, mean_Horsepower: meanHP });
      }
    });
  });

  const cylinders = [...new Set(processed.map(d => d.Cylinders))].sort((a, b) => a - b);
  const origins = [...new Set(processed.map(d => d.Origin))].sort();

  const xStep = 20;
  const yStep = 20;
  const width = cylinders.length * xStep;
  const height = origins.length * yStep;
  const margin = { top: 10, right: 100, bottom: 40, left: 50 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(cylinders)
    .range([0, width])
    .paddingInner(0)
    .paddingOuter(0);

  const y = d3.scaleBand()
    .domain(origins)
    .range([0, height])
    .paddingInner(0)
    .paddingOuter(0);

  const hpExtent = d3.extent(processed, d => d.mean_Horsepower);
  const color = d3.scaleSequential(d3.interpolateYlGnBu)
    .domain(hpExtent);

  g.selectAll(".grid-x")
    .data(cylinders.slice(0, -1))
    .join("line")
    .attr("class", "grid-x")
    .attr("x1", d => x(d) + x.bandwidth())
    .attr("x2", d => x(d) + x.bandwidth())
    .attr("y1", 0)
    .attr("y2", height)
    .attr("stroke", "#ddd");

  g.selectAll(".grid-y")
    .data(origins.slice(0, -1))
    .join("line")
    .attr("class", "grid-y")
    .attr("x1", 0)
    .attr("x2", width)
    .attr("y1", d => y(d) + y.bandwidth())
    .attr("y2", d => y(d) + y.bandwidth())
    .attr("stroke", "#ddd");

  g.selectAll("rect")
    .data(processed)
    .join("rect")
    .attr("x", d => x(d.Cylinders))
    .attr("y", d => y(d.Origin))
    .attr("width", x.bandwidth())
    .attr("height", y.bandwidth())
    .attr("fill", d => color(d.mean_Horsepower));

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x))
    .call(g => g.selectAll("text")
      .attr("text-anchor", "end")
      .attr("transform", "rotate(-90)")
      .attr("dx", "-0.5em")
      .attr("dy", "-0.5em")
      .style("font-size", "10px"))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").remove());

  g.append("text")
    .attr("x", width / 2)
    .attr("y", height + 35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .style("font-family", "sans-serif")
    .text("Cylinders");

  g.append("g")
    .call(d3.axisLeft(y))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").remove())
    .call(g => g.selectAll("text").style("font-size", "10px"));

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .style("font-family", "sans-serif")
    .text("Origin");

  const legendHeight = Math.min(Math.max(height, 64), 200);
  const legendWidth = 15;
  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15}, ${margin.top + (height - legendHeight) / 2})`);

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "hm-grad")
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");

  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    gradient.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", color(hpExtent[0] + t * (hpExtent[1] - hpExtent[0])));
  }

  legendG.append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .style("fill", "url(#hm-grad)");

  const legendScale = d3.scaleLinear()
    .domain(hpExtent)
    .range([legendHeight, 0]);

  legendG.append("g")
    .attr("transform", `translate(${legendWidth}, 0)`)
    .call(d3.axisRight(legendScale).ticks(5))
    .call(g => g.selectAll("text").style("font-size", "9px"));

  legendG.append("text")
    .attr("x", legendWidth / 2)
    .attr("y", -8)
    .attr("text-anchor", "middle")
    .style("font-size", "9px")
    .style("font-family", "sans-serif")
    .text("Mean of Horsepower");
})();
