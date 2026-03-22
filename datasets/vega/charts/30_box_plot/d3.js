(async () => {
  const rawData = await d3.json("../../data/penguins.json");

  const data = rawData.filter(d => d.Species != null && d["Body Mass (g)"] != null);

  const width = 500;
  const plotWidth = 60;
  const padding = 5;
  const species = [...new Set(data.map(d => d.Species))];
  const height = (plotWidth + 10) * species.length;
  const margin = { top: padding, right: padding, bottom: 30, left: 80 };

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

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  g.append("g")
    .call(d3.axisLeft(layout).tickSizeOuter(0));

  const grouped = d3.group(data, d => d.Species);

  species.forEach(sp => {
    const vals = grouped.get(sp).map(d => d["Body Mass (g)"]).sort(d3.ascending);
    const min = d3.min(vals);
    const q1 = d3.quantile(vals, 0.25);
    const median = d3.quantile(vals, 0.5);
    const q3 = d3.quantile(vals, 0.75);
    const max = d3.max(vals);

    const yCenter = layout(sp) + layout.bandwidth() / 2;
    const boxHeight = plotWidth / 2;

    g.append("line")
      .attr("x1", x(min))
      .attr("x2", x(max))
      .attr("y1", yCenter)
      .attr("y2", yCenter)
      .attr("stroke", "black")
      .attr("stroke-width", 1);

    g.append("rect")
      .attr("x", x(q1))
      .attr("width", x(q3) - x(q1))
      .attr("y", yCenter - boxHeight / 2)
      .attr("height", boxHeight)
      .attr("fill", "steelblue")
      .attr("rx", 4)
      .attr("ry", 4);

    g.append("rect")
      .attr("x", x(median) - 1)
      .attr("width", 2)
      .attr("y", yCenter - boxHeight / 2)
      .attr("height", boxHeight)
      .attr("fill", "aliceblue");
  });
})();
