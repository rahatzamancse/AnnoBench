function _1(md){return(
md`<div style="color: grey; font: 13px/25.5px var(--sans-serif); text-transform: uppercase;"><h1 style="display: none;">Normal quantile plot</h1><a href="https://d3js.org/">D3</a> › <a href="/@d3/gallery">Gallery</a></div>

# Normal quantile plot

The [normal quantile plot](https://en.wikipedia.org/wiki/Normal_probability_plot) is a special case of the [Q–Q plot](/@d3/q-q-plot) that compares a given distribution to the standard normal distribution. If the plotted points fall along a straight line, the distribution is approximately normal.`
)}

function _chart(d3,ss,qy,z,n)
{
  const width = 640;
  const height = width;
  const marginTop = 20;
  const marginRight = 40;
  const marginBottom = 30;
  const marginLeft = 40;

  const x = d3.scaleLinear()
      .domain([-3, 3]).nice()
      .range([marginLeft, width - marginRight]);

  const regression = x.domain().map(ss.linearRegressionLine(ss.linearRegression(Array.from(qy, (d, i) => ([z(i), d])))));

  const y = d3.scaleLinear()
      .domain(regression).nice()
      .range([height - marginBottom, marginTop]);
  
  const svg = d3.create("svg")
      .attr("viewBox", [0, 0, width, height])
      .style("max-width", `${width}px`);

  svg.append("g")
      .attr("transform", `translate(0,${height - marginBottom + 6})`)
      .call(d3.axisBottom(x.copy().interpolate(d3.interpolateRound)))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").clone()
          .attr("stroke-opacity", 0.1)
          .attr("y1", -height))
      .call(g => g.append("text")
          .attr("x", width - marginRight)
          .attr("y", -3)
          .attr("fill", "currentColor")
          .attr("font-weight", "bold")
          .text("z"));

  svg.append("g")
      .attr("transform", `translate(${marginLeft - 6},0)`)
      .call(d3.axisLeft(y.copy().interpolate(d3.interpolateRound)))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").clone()
          .attr("stroke-opacity", 0.1)
          .attr("x1", width))
      .call(g => g.select(".tick:last-of-type text").clone()
          .attr("x", 3)
          .attr("text-anchor", "start")
          .attr("font-weight", "bold")
          .text("Strength"));

  svg.append("line")
      .attr("stroke", "currentColor")
      .attr("stroke-opacity", 0.3)
      .attr("x1", x.range()[0])
      .attr("x2", x.range()[1])
      .attr("y1", y(regression[0]))
      .attr("y2", y(regression[1]));

  svg.append("g")
      .attr("fill", "none")
      .attr("stroke", "steelblue")
      .attr("stroke-width", 1.5)
    .selectAll("circle")
    .data(d3.range(n))
    .join("circle")
      .attr("cx", i => x(z(i)))
      .attr("cy", i => y(qy[i]))
      .attr("r", 3);

  return svg.node();
}


function _qy(data){return(
Float64Array.from(data).sort()
)}

function _n(qy){return(
qy.length
)}

function _z(qnorm,a,n){return(
i => qnorm((i + a) / (n + 1 - 2 * a))
)}

function _a(n){return(
n <= 10 ? 5 / 8 : 0.5
)}

function _qnorm(erfinv){return(
p => Math.SQRT2 * erfinv(2 * p - 1)
)}

function _erfinv()
{
  const a = 8 * (Math.PI - 3) / (3 * Math.PI * (4 - Math.PI));
  return x => {
    const b = Math.log(1 - x * x);
    const c = b / 2 + (2 / (Math.PI * a));
    return Math.sign(x) * Math.sqrt(Math.sqrt((c * c) - b / a) - c);
  };
}


function _data(FileAttachment){return(
FileAttachment("JAHANMI2.DAT")
  .text()
  .then((text) =>
    text.split("\r\n")
      .slice(50, -1)
      .map((l) => +l.trim().split(/\s+/g)[4])
  )
)}

function _ss(require){return(
require("simple-statistics@7")
)}

export default function define(runtime, observer) {
  const main = runtime.module();
  function toString() { return this.url; }
  const fileAttachments = new Map([
    ["JAHANMI2.DAT", {url: new URL("./files/2f2908ce35834c7f1e23b3cc7ed81ea51de00f7d573fd07f97a01ab959a9abc9ffd3b6c916aae32a9350c057bd69713daf618f6663c0ee6225e964a42acd7cb4.bin", import.meta.url), mimeType: "application/octet-stream", toString}]
  ]);
  main.builtin("FileAttachment", runtime.fileAttachments(name => fileAttachments.get(name)));
  main.variable(observer()).define(["md"], _1);
  main.variable(observer("chart")).define("chart", ["d3","ss","qy","z","n"], _chart);
  main.variable(observer("qy")).define("qy", ["data"], _qy);
  main.variable(observer("n")).define("n", ["qy"], _n);
  main.variable(observer("z")).define("z", ["qnorm","a","n"], _z);
  main.variable(observer("a")).define("a", ["n"], _a);
  main.variable(observer("qnorm")).define("qnorm", ["erfinv"], _qnorm);
  main.variable(observer("erfinv")).define("erfinv", _erfinv);
  main.variable(observer("data")).define("data", ["FileAttachment"], _data);
  main.variable(observer("ss")).define("ss", ["require"], _ss);
  return main;
}
