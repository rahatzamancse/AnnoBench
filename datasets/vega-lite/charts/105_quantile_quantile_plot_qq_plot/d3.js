const childWidth = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 40, left: 50};
const gap = 20;

const totalWidth = 2 * childWidth + 2 * (margin.left + margin.right) + gap;
const totalHeight = height + margin.top + margin.bottom;

const svg = d3.select("body").append("svg")
  .attr("width", totalWidth)
  .attr("height", totalHeight)
  .style("background", "white");

d3.json("../../data/normal-2d.json").then(raw => {
  const uValues = raw.map(d => +d.u).filter(isFinite).sort(d3.ascending);
  const n = uValues.length;

  const quantiles = [];
  for (let i = 0; i < 100; i++) {
    const p = (i + 0.5) / 100;
    const idx = Math.floor(p * n);
    const v = uValues[Math.min(idx, n - 1)];
    quantiles.push({p, v, unif: p, norm: jstat_qnorm(p)});
  }

  function jstat_qnorm(p) {
    if (p <= 0) return -Infinity;
    if (p >= 1) return Infinity;
    if (p === 0.5) return 0;
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    const pLow = 0.02425;
    const pHigh = 1 - pLow;
    let q, r;
    if (p < pLow) {
      q = Math.sqrt(-2 * Math.log(p));
      return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
    } else if (p <= pHigh) {
      q = p - 0.5;
      r = q * q;
      return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
    } else {
      q = Math.sqrt(-2 * Math.log(1 - p));
      return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
    }
  }

  function drawPanel(parentG, data, xField, xTitle, yField, yTitle) {
    const xVals = data.map(d => d[xField]).filter(isFinite);
    const yVals = data.map(d => d[yField]).filter(isFinite);

    const x = d3.scaleLinear()
      .domain([Math.min(0, d3.min(xVals)), d3.max(xVals)]).nice()
      .range([0, childWidth]);

    const y = d3.scaleLinear()
      .domain([Math.min(0, d3.min(yVals)), d3.max(yVals)]).nice()
      .range([height, 0]);

    parentG.append("g")
      .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)).tickSize(height).tickFormat(() => ""))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

    parentG.append("g")
      .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-childWidth).tickFormat(() => ""))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

    const filtered = data.filter(d => isFinite(d[xField]) && isFinite(d[yField]));

    parentG.selectAll("circle")
      .data(filtered)
      .join("circle")
      .attr("cx", d => x(d[xField]))
      .attr("cy", d => y(d[yField]))
      .attr("r", Math.sqrt(20 / Math.PI))
      .attr("fill", "transparent")
      .attr("stroke", "#4c78a8")
      .attr("opacity", 0.7);

    parentG.append("g")
      .attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)))
      .append("text")
      .attr("x", childWidth / 2).attr("y", 30)
      .attr("fill", "black").attr("text-anchor", "middle")
      .style("font-size", "11px")
      .text(xTitle);

    parentG.append("g")
      .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
      .append("text")
      .attr("transform", "rotate(-90)")
      .attr("x", -height / 2).attr("y", -35)
      .attr("fill", "black").attr("text-anchor", "middle")
      .style("font-size", "11px")
      .text(yTitle);
  }

  const g0 = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);
  drawPanel(g0, quantiles, "unif", "unif", "v", "v");

  const g1 = svg.append("g")
    .attr("transform", `translate(${margin.left + childWidth + margin.right + gap + margin.left},${margin.top})`);
  drawPanel(g1, quantiles, "norm", "norm", "v", "v");
});
