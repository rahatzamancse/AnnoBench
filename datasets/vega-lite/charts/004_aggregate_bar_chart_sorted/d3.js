(async () => {
  const raw = await d3.json("../../data/population.json");

  const filtered = raw.filter(d => d.year === 2000);
  const agg = d3.rollup(filtered, v => d3.sum(v, d => d.people), d => d.age);
  const data = Array.from(agg, ([age, sum_people]) => ({age, sum_people}))
    .sort((a, b) => d3.descending(a.sum_people, b.sum_people));

  const width = 300;
  const step = 17;
  const paddingInner = 0.1;
  const paddingOuter = 0.05;
  const n = data.length;
  const height = step * (n - paddingInner + 2 * paddingOuter);
  const margin = {top: 10, right: 20, bottom: 40, left: 40};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.sum_people)]).nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(data.map(d => d.age))
    .range([0, height])
    .paddingInner(paddingInner)
    .paddingOuter(paddingOuter);

  g.append("g")
    .call(d3.axisBottom(x)
      .ticks(Math.ceil(width / 40))
      .tickSize(-height)
      .tickFormat(() => ""))
    .attr("transform", `translate(0,${height})`)
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line")
      .attr("stroke", "#ddd")
      .attr("transform", `translate(0,${-height})`));

  g.selectAll(".bar")
    .data(data)
    .join("rect")
    .attr("x", 0)
    .attr("y", d => y(d.age))
    .attr("width", d => x(d.sum_people))
    .attr("height", y.bandwidth())
    .attr("fill", "#4c78a8");

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("population");

  g.append("g")
    .call(d3.axisLeft(y))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -28)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("age");
})();
