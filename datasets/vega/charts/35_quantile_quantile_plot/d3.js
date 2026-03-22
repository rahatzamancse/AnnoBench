(async () => {
  const rawData = await d3.json("../../data/normal-2d.json");

  const plotWidth = 250;
  const numQuantiles = 100;
  const panelGap = 10;
  const padding = 5;
  const margin = { top: padding, right: padding, bottom: 45, left: 55 };

  const totalWidth = 2 * plotWidth + panelGap;
  const totalHeight = plotWidth;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth + margin.left + margin.right)
    .attr("height", totalHeight + margin.top + margin.bottom);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const values = rawData.map(d => d.u).sort(d3.ascending);
  const n = values.length;

  function normalQuantile(p) {
    const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
               1.383577518672690e2, -3.066479806614716e1, 2.506628277459239e0];
    const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
               6.680131188771972e1, -1.328068155288572e1];
    const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838e0,
               -2.549732539343734e0, 4.374664141464968e0, 2.938163982698783e0];
    const d = [7.784695709041462e-3, 3.224671290700398e-1,
               2.445134137142996e0, 3.754408661907416e0];
    const pLow = 0.02425;
    const pHigh = 1 - pLow;
    let q;
    if (p < pLow) {
      const t = Math.sqrt(-2 * Math.log(p));
      q = (((((c[0]*t+c[1])*t+c[2])*t+c[3])*t+c[4])*t+c[5]) /
          ((((d[0]*t+d[1])*t+d[2])*t+d[3])*t+1);
    } else if (p <= pHigh) {
      const t = p - 0.5;
      const r = t * t;
      q = (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*t /
          (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
    } else {
      const t = Math.sqrt(-2 * Math.log(1 - p));
      q = -(((((c[0]*t+c[1])*t+c[2])*t+c[3])*t+c[4])*t+c[5]) /
           ((((d[0]*t+d[1])*t+d[2])*t+d[3])*t+1);
    }
    return q;
  }

  const step = 1 / (numQuantiles + 1);
  const quantiles = [];
  for (let i = 1; i <= numQuantiles; i++) {
    const prob = i * step;
    const value = d3.quantile(values, prob);
    quantiles.push({
      prob,
      value,
      quniform: prob,
      qnormal: normalQuantile(prob)
    });
  }

  const yDomain = d3.extent(values);
  const yNice = d3.scaleLinear().domain(yDomain).nice().domain();

  const yScale = d3.scaleLinear()
    .domain(yNice)
    .range([plotWidth, 0]);

  // --- Left panel: Uniform Q-Q ---
  const leftPanel = g.append("g");

  const xUniform = d3.scaleLinear()
    .domain([0, 1])
    .range([0, plotWidth]);

  leftPanel.append("g")
    .attr("transform", `translate(0,${plotWidth})`)
    .call(d3.axisBottom(xUniform).ticks(5).tickSize(-plotWidth))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.select(".domain").remove());

  leftPanel.append("g")
    .attr("transform", `translate(0,${plotWidth})`)
    .call(d3.axisBottom(xUniform).ticks(5));

  leftPanel.append("g")
    .attr("transform", "translate(-10,0)")
    .call(d3.axisLeft(yScale).ticks(5).tickSize(-plotWidth - 10))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd").attr("x1", 10))
    .call(g => g.select(".domain").remove());

  leftPanel.append("g")
    .attr("transform", "translate(-10,0)")
    .call(d3.axisLeft(yScale).ticks(5));

  leftPanel.append("text")
    .attr("transform", `translate(${plotWidth / 2},${plotWidth + 35})`)
    .attr("text-anchor", "middle")
    .attr("font-size", 11)
    .attr("font-family", "sans-serif")
    .text("Theoretical Uniform Quantiles");

  leftPanel.append("text")
    .attr("transform", `rotate(-90) translate(${-plotWidth / 2},-40)`)
    .attr("text-anchor", "middle")
    .attr("font-size", 11)
    .attr("font-family", "sans-serif")
    .text("Empirical Data Quantiles");

  leftPanel.selectAll("circle")
    .data(quantiles)
    .join("circle")
    .attr("cx", d => xUniform(d.quniform))
    .attr("cy", d => yScale(d.value))
    .attr("r", 2)
    .attr("fill", "steelblue");

  // --- Right panel: Normal Q-Q ---
  const rightPanel = g.append("g")
    .attr("transform", `translate(${plotWidth + panelGap},0)`);

  const xNormal = d3.scaleLinear()
    .domain([-3, 3])
    .range([0, plotWidth]);

  rightPanel.append("g")
    .attr("transform", `translate(0,${plotWidth})`)
    .call(d3.axisBottom(xNormal).ticks(5).tickSize(-plotWidth))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.select(".domain").remove());

  rightPanel.append("g")
    .attr("transform", `translate(0,${plotWidth})`)
    .call(d3.axisBottom(xNormal).ticks(5));

  rightPanel.append("g")
    .call(d3.axisLeft(yScale).ticks(5).tickSize(-plotWidth))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.selectAll(".tick text").remove())
    .call(g => g.select(".domain").remove());

  rightPanel.append("text")
    .attr("transform", `translate(${plotWidth / 2},${plotWidth + 35})`)
    .attr("text-anchor", "middle")
    .attr("font-size", 11)
    .attr("font-family", "sans-serif")
    .text("Theoretical Normal Quantiles");

  rightPanel.selectAll("circle")
    .data(quantiles)
    .join("circle")
    .attr("cx", d => xNormal(d.qnormal))
    .attr("cy", d => yScale(d.value))
    .attr("r", 2)
    .attr("fill", "steelblue");
})();
