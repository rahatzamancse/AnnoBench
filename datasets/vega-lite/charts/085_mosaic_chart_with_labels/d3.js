const padding = 5;
const width = 300;
const concat0Height = 20;
const concat1Height = 300;
const margin = { top: 10, right: 10, bottom: 10, left: 10 };
const gap = 10;

(async () => {
  const raw = await d3.json("../../data/cars.json");

  const counts = d3.rollups(raw, v => v.length, d => d.Origin, d => d.Cylinders);
  const flat = [];
  counts.forEach(([origin, cyls]) => {
    cyls.forEach(([cyl, count]) => {
      flat.push({ Origin: origin, Cylinders: cyl, count });
    });
  });

  const originTotals = d3.rollups(flat, v => d3.sum(v, d => d.count), d => d.Origin);
  const grandTotal = d3.sum(originTotals, d => d[1]);

  originTotals.sort((a, b) => d3.ascending(a[0], b[0]));

  let originCumX = 0;
  const originRanks = [];
  originTotals.forEach(([origin, total], idx) => {
    const x1 = originCumX / grandTotal;
    originCumX += total;
    const x2 = originCumX / grandTotal;
    originRanks.push({ Origin: origin, x: x1, x2, rank: idx + 1 });
  });

  const processed = [];
  originRanks.forEach(({ Origin: origin, x: ox, x2: ox2, rank: oRank }) => {
    const items = flat.filter(d => d.Origin === origin);
    items.sort((a, b) => d3.ascending(a.Cylinders, b.Cylinders));
    const originTotal = d3.sum(items, d => d.count);
    const distinctCyl = new Set(items.map(d => d.Cylinders)).size;

    let cumY = 0;
    items.forEach((d, idx) => {
      const y1 = cumY / originTotal;
      cumY += d.count;
      const y2 = cumY / originTotal;
      const cylRank = idx + 1;

      const ny = y1 + (cylRank - 1) * distinctCyl * 0.01 / 3;
      const ny2 = y2 + (cylRank - 1) * distinctCyl * 0.01 / 3;
      const nx = ox + (oRank - 1) * 0.01;
      const nx2 = ox2 + (oRank - 1) * 0.01;

      processed.push({
        Origin: origin,
        Cylinders: d.Cylinders,
        count: d.count,
        nx, nx2, ny, ny2,
        xc: (nx + nx2) / 2,
        yc: (ny + ny2) / 2
      });
    });
  });

  const originLabels = d3.rollups(processed, v => d3.min(v, d => d.xc), d => d.Origin)
    .map(([origin, minXc]) => ({ Origin: origin, minXc }));

  const totalHeight = concat0Height + gap + concat1Height;

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", totalHeight + margin.top + margin.bottom)
    .style("background", "white");

  const allXVals = processed.flatMap(d => [d.nx, d.nx2]).concat(originLabels.map(d => d.minXc));
  const xDomainMax = d3.max(allXVals);
  const x = d3.scaleLinear()
    .domain([0, xDomainMax]).nice()
    .range([0, width]);

  const allYVals = processed.flatMap(d => [d.ny, d.ny2]);
  const yDomainMax = d3.max(allYVals);
  const yScale = d3.scaleLinear()
    .domain([0, yDomainMax]).nice()
    .range([concat1Height, 0]);

  const color = d3.scaleOrdinal()
    .domain([...new Set(processed.map(d => d.Origin))].sort())
    .range(d3.schemeTableau10);

  const cylDomain = processed.map(d => d.Cylinders);
  const opacity = d3.scaleLinear()
    .domain([d3.min(cylDomain), d3.max(cylDomain)])
    .range([0.3, 0.8]);

  const g0 = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  g0.selectAll("text")
    .data(originLabels)
    .join("text")
    .attr("x", d => x(d.minXc))
    .attr("y", concat0Height / 2)
    .attr("dy", "0.35em")
    .attr("text-anchor", "center")
    .attr("fill", d => color(d.Origin))
    .style("font-size", "11px")
    .text(d => d.Origin);

  g0.append("g")
    .attr("transform", `translate(0,0)`)
    .call(d3.axisTop(x).ticks(Math.ceil(width / 40)).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").remove());

  g0.append("text")
    .attr("x", width / 2)
    .attr("y", -2)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Origin");

  const g1 = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top + concat0Height + gap})`);

  g1.selectAll("rect")
    .data(processed.filter(d => d.nx != null && d.ny != null && isFinite(d.Cylinders)))
    .join("rect")
    .attr("x", d => x(d.nx))
    .attr("width", d => Math.max(0, x(d.nx2) - x(d.nx)))
    .attr("y", d => yScale(d.ny2))
    .attr("height", d => Math.max(0, yScale(d.ny) - yScale(d.ny2)))
    .attr("fill", d => color(d.Origin))
    .attr("opacity", d => opacity(d.Cylinders));

  g1.selectAll(".cyl-label")
    .data(processed.filter(d => d.xc != null && d.yc != null))
    .join("text")
    .attr("class", "cyl-label")
    .attr("x", d => x(d.xc))
    .attr("y", d => yScale(d.yc))
    .attr("dy", "0.35em")
    .attr("text-anchor", "middle")
    .attr("fill", "black")
    .style("font-size", "10px")
    .text(d => d.Cylinders);

  g1.append("g")
    .call(d3.axisLeft(yScale).ticks(Math.ceil(concat1Height / 40)))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").remove());

  g1.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -concat1Height / 2)
    .attr("y", -30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Cylinders");
})();
