(async () => {
  const [groups, people] = await Promise.all([
    d3.csv("../../data/lookup_groups.csv", d3.autoType),
    d3.csv("../../data/lookup_people.csv", d3.autoType)
  ]);

  const peopleLookup = new Map(people.map(d => [d.name, d]));
  groups.forEach(d => {
    const person = peopleLookup.get(d.person);
    d.age = person ? person.age : null;
    d.height = person ? person.height : null;
  });

  const byGroup = d3.rollup(
    groups.filter(d => d.age != null),
    v => d3.mean(v, d => d.age),
    d => d.group
  );
  let plotData = Array.from(byGroup, ([group, mean_age]) => ({group, mean_age}));
  plotData = plotData.filter(d => isFinite(d.mean_age));
  plotData.sort((a, b) => d3.ascending(a.group, b.group));

  const xStep = 20;
  const heightVal = 300;
  const n = plotData.length;
  const widthVal = xStep * (n - 0.1 + 2 * 0.05);
  const margin = {top: 10, right: 20, bottom: 50, left: 55};

  const svg = d3.select("body").append("svg")
    .attr("width", widthVal + margin.left + margin.right)
    .attr("height", heightVal + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(plotData.map(d => d.group))
    .range([0, widthVal])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  const y = d3.scaleLinear()
    .domain([0, d3.max(plotData, d => d.mean_age)]).nice()
    .range([heightVal, 0]);

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(heightVal / 40)).tickSize(-widthVal).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll(".bar")
    .data(plotData)
    .join("rect")
    .attr("fill", "#4c78a8")
    .attr("x", d => x(d.group))
    .attr("y", d => y(d.mean_age))
    .attr("width", x.bandwidth())
    .attr("height", d => heightVal - y(d.mean_age));

  g.append("g")
    .attr("transform", `translate(0,${heightVal})`)
    .call(d3.axisBottom(x))
    .call(g => g.selectAll("text")
      .style("font-size", "11px")
      .attr("text-anchor", "end")
      .attr("transform", "rotate(-90)")
      .attr("dx", "-0.5em")
      .attr("dy", "-0.5em"))
    .append("text")
    .attr("x", widthVal / 2).attr("y", 45)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("group");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(heightVal / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -heightVal / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Mean of age");
})();
