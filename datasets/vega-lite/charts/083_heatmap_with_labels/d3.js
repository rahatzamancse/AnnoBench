(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Cylinders != null && d.Origin != null);

  const grouped = d3.rollup(data,
    v => v.length,
    d => d.Origin,
    d => d.Cylinders
  );

  const processed = [];
  grouped.forEach((cyls, origin) => {
    cyls.forEach((count, cyl) => {
      processed.push({ Origin: origin, Cylinders: cyl, num_cars: count });
    });
  });

  const cylinders = [...new Set(processed.map(d => d.Cylinders))].sort((a, b) => a - b);
  const origins = [...new Set(processed.map(d => d.Origin))].sort();

  const xStep = 20;
  const yStep = 20;
  const width = cylinders.length * xStep;
  const height = origins.length * yStep;
  const margin = { top: 10, right: 130, bottom: 40, left: 50 };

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

  const validData = processed.filter(d => d.num_cars != null && isFinite(d.num_cars));
  const countExtent = d3.extent(validData, d => d.num_cars);
  const color = d3.scaleSequential(d3.interpolateYlGnBu)
    .domain(countExtent);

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
    .data(validData)
    .join("rect")
    .attr("x", d => x(d.Cylinders))
    .attr("y", d => y(d.Origin))
    .attr("width", x.bandwidth())
    .attr("height", y.bandwidth())
    .attr("fill", d => color(d.num_cars));

  g.selectAll(".label")
    .data(processed)
    .join("text")
    .attr("class", "label")
    .attr("x", d => x(d.Cylinders) + x.bandwidth() / 2)
    .attr("y", d => y(d.Origin) + y.bandwidth() / 2)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "middle")
    .attr("fill", d => d.num_cars < 40 ? "black" : "white")
    .style("font-size", "10px")
    .style("font-family", "sans-serif")
    .text(d => d.num_cars);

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

  const legendWidth = 120;
  const legendHeight = 15;
  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15}, ${margin.top})`);

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "hl-grad")
    .attr("x1", "0%").attr("y1", "0%")
    .attr("x2", "100%").attr("y2", "0%");

  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    gradient.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", color(countExtent[0] + t * (countExtent[1] - countExtent[0])));
  }

  legendG.append("text")
    .attr("x", legendWidth / 2)
    .attr("y", -5)
    .attr("text-anchor", "middle")
    .style("font-size", "9px")
    .style("font-family", "sans-serif")
    .text("Count of Records");

  legendG.append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .style("fill", "url(#hl-grad)");

  const legendScale = d3.scaleLinear()
    .domain(countExtent)
    .range([0, legendWidth]);

  legendG.append("g")
    .attr("transform", `translate(0, ${legendHeight})`)
    .call(d3.axisBottom(legendScale).ticks(5))
    .call(g => g.selectAll("text").style("font-size", "8px"));
})();
