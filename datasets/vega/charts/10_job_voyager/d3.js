(async () => {
  const width = 800;
  const height = 500;
  const padding = 5;
  const margin = { top: padding, right: 60, bottom: 30, left: padding };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const rawJobs = await d3.json("../../data/jobs.json");

  const allKeys = [...new Set(rawJobs.map(d => `${d.job}||${d.sex}`))];
  allKeys.sort((a, b) => {
    const [jobA, sexA] = a.split("||");
    const [jobB, sexB] = b.split("||");
    if (jobA !== jobB) return jobB.localeCompare(jobA);
    return sexB.localeCompare(sexA);
  });

  const years = [...new Set(rawJobs.map(d => d.year))].sort((a, b) => a - b);

  const lookup = new Map();
  rawJobs.forEach(d => lookup.set(`${d.year}||${d.job}||${d.sex}`, d.perc));

  const pivoted = years.map(year => {
    const row = { year };
    allKeys.forEach(key => {
      const [job, sex] = key.split("||");
      row[key] = lookup.get(`${year}||${job}||${sex}`) || 0;
    });
    return row;
  });

  const stack = d3.stack().keys(allKeys).order(d3.stackOrderNone).offset(d3.stackOffsetNone);
  const series = stack(pivoted);

  const seriesMeta = series.map(s => {
    const [job, sex] = s.key.split("||");
    let sum = 0;
    let argmax = { perc: 0, year: 0, y0: 0, y1: 0 };
    s.forEach(pt => {
      const perc = pt.data[s.key];
      sum += perc;
      if (perc > argmax.perc) {
        argmax = { perc, year: pt.data.year, y0: pt[0], y1: pt[1] };
      }
    });
    return { key: s.key, job, sex, sum, argmax, points: s };
  });

  const x = d3.scaleLinear()
    .domain(d3.extent(years))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(series, s => d3.max(s, d => d[1]))])
    .range([height, 0]);

  const color = d3.scaleOrdinal()
    .domain(["men", "women"])
    .range(["#33f", "#f33"]);

  const alpha = d3.scaleLinear()
    .domain([0, d3.max(seriesMeta, d => d.sum)])
    .range([0.4, 0.8]);

  const fontScale = d3.scaleSqrt()
    .domain([0, d3.max(seriesMeta, d => d.argmax.perc)])
    .range([0, 20]);

  const opacityScale = d3.scaleQuantile()
    .domain(seriesMeta.map(d => d.argmax.perc))
    .range([0, 0, 0, 0, 0, 0.1, 0.2, 0.4, 0.7, 1.0]);

  const alignScale = d3.scaleQuantize()
    .domain([1730, 2130])
    .range(["left", "center", "right"]);

  const offsetScale = d3.scaleQuantize()
    .domain([1730, 2130])
    .range([6, 0, -6]);

  const area = d3.area()
    .x(d => x(d.data.year))
    .y0(d => y(d[0]))
    .y1(d => y(d[1]));

  g.selectAll("path.series")
    .data(seriesMeta)
    .join("path")
    .attr("class", "series")
    .attr("d", d => area(d.points))
    .attr("fill", d => color(d.sex))
    .attr("fill-opacity", d => alpha(d.sum));

  g.selectAll("text.label")
    .data(seriesMeta)
    .join("text")
    .attr("class", "label")
    .attr("x", d => x(d.argmax.year) + offsetScale(d.argmax.year))
    .attr("y", d => y(0.5 * (d.argmax.y0 + d.argmax.y1)))
    .attr("fill", "#000")
    .attr("fill-opacity", d => opacityScale(d.argmax.perc))
    .attr("font-size", d => Math.round(fontScale(d.argmax.perc)) + 5)
    .attr("text-anchor", d => {
      const a = alignScale(d.argmax.year);
      return a === "left" ? "start" : a === "right" ? "end" : "middle";
    })
    .attr("dominant-baseline", "middle")
    .text(d => d.job);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(15).tickFormat(d3.format("d")));

  const rightAxis = g.append("g")
    .attr("transform", `translate(${width},0)`)
    .call(d3.axisRight(y).tickFormat(d3.format("%")).tickSize(12));

  rightAxis.select(".domain").remove();
  rightAxis.selectAll(".tick line").attr("stroke", "#ccc");

  g.append("g")
    .attr("class", "grid")
    .attr("transform", `translate(${width},0)`)
    .call(d3.axisRight(y).tickSize(-width).tickFormat(() => ""))
    .call(gg => gg.select(".domain").remove())
    .call(gg => gg.selectAll(".tick line").attr("stroke", "#ccc"));
})();
