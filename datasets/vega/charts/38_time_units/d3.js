(async () => {
  const flights = await d3.json("../../data/flights-20k.json");

  const width = 600;
  const height = 300;
  const margin = { top: 55, right: 10, bottom: 30, left: 60 };

  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  const dayCounts = d3.rollups(
    flights,
    v => d3.mean(v, d => d.delay),
    d => new Date(d.date).getDay()
  )
    .sort((a, b) => a[0] - b[0])
    .map(([day, delay]) => ({ day: dayNames[day], delay }));

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  svg.append("text")
    .attr("x", margin.left)
    .attr("y", 20)
    .attr("font-size", "13px")
    .attr("font-weight", "bold")
    .text("U.S. Flight Statistics");

  svg.append("text")
    .attr("x", margin.left)
    .attr("y", 38)
    .attr("font-size", "11px")
    .attr("font-style", "italic")
    .text("20k Sample, January \u2013 March 2001");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(dayCounts.map(d => d.day))
    .range([0, width]);
    .padding(0.05)

  const y = d3.scaleLinear()
    .domain([0, d3.max(dayCounts, d => d.delay)])
    .nice()
    .range([height, 0]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  const yAxisG = g.append("g")
    .call(d3.axisLeft(y).ticks(7));

  yAxisG.append("text")
    .attr("transform", "rotate(-90)")
    .attr("y", -45)
    .attr("x", -height / 2)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .text("Average Delay (min)");

  g.selectAll("rect")
    .data(dayCounts)
    .join("rect")
    .attr("x", d => x(d.day))
    .attr("y", d => y(d.delay))
    .attr("width", x.bandwidth())
    .attr("height", d => height - y(d.delay))
    .attr("fill", "steelblue");
})();
