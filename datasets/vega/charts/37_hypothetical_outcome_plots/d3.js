(() => {
  const width = 300;
  const height = 200;
  const margin = { top: 5, right: 5, bottom: 30, left: 35 };
  const baseline = 5;
  const noise = 2;
  const trend = 0;

  const months = [];
  for (let i = 0; i < 12; i++) {
    const date = new Date(2015, i, 1);
    const month = date.toLocaleString("en-US", { month: "short" });
    const value = Math.max(0, Math.min(10,
      baseline - 0.5 * trend * (5.5 - i) + noise * (2 * Math.random() - 1)
    ));
    months.push({ month, value, index: i });
  }

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(months.map(d => d.month))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, 10])
    .range([height, 0]);

  g.append("g")
    .call(d3.axisLeft(y));

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  g.selectAll("rect")
    .data(months)
    .join("rect")
    .attr("x", d => x(d.month))
    .attr("width", Math.max(0, x.bandwidth() - 1))
    .attr("y", d => y(d.value))
    .attr("height", d => height - y(d.value))
    .attr("fill", "steelblue");
})();
