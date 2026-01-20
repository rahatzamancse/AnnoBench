// U.S. labor-force participation rate, change from February 2020
// Plain chart recreation (no annotations)

const data = [
  // Fathers
  {date:"2020-02-01",group:"Fathers",value:0.0},
  {date:"2020-03-01",group:"Fathers",value:-0.1},
  {date:"2020-04-01",group:"Fathers",value:-2.3},
  {date:"2020-05-01",group:"Fathers",value:-1.1},
  {date:"2020-06-01",group:"Fathers",value:-0.2},
  {date:"2020-07-01",group:"Fathers",value:-0.6},
  {date:"2020-08-01",group:"Fathers",value:-1.1},
  {date:"2020-09-01",group:"Fathers",value:-1.0},
  {date:"2020-10-01",group:"Fathers",value:-0.7},
  {date:"2020-11-01",group:"Fathers",value:-0.8},
  {date:"2020-12-01",group:"Fathers",value:-0.9},
  {date:"2021-01-01",group:"Fathers",value:-0.6},
  {date:"2021-02-01",group:"Fathers",value:-0.7},
  {date:"2021-03-01",group:"Fathers",value:-0.8},

  // Women, no children
  {date:"2020-02-01",group:"Women, no children",value:0.0},
  {date:"2020-03-01",group:"Women, no children",value:-0.6},
  {date:"2020-04-01",group:"Women, no children",value:-3.5},
  {date:"2020-05-01",group:"Women, no children",value:-3.3},
  {date:"2020-06-01",group:"Women, no children",value:-2.0},
  {date:"2020-07-01",group:"Women, no children",value:-2.6},
  {date:"2020-08-01",group:"Women, no children",value:-2.0},
  {date:"2020-09-01",group:"Women, no children",value:-1.4},
  {date:"2020-10-01",group:"Women, no children",value:-1.2},
  {date:"2020-11-01",group:"Women, no children",value:-0.9},
  {date:"2020-12-01",group:"Women, no children",value:-1.3},
  {date:"2021-01-01",group:"Women, no children",value:-2.0},
  {date:"2021-02-01",group:"Women, no children",value:-1.7},
  {date:"2021-03-01",group:"Women, no children",value:-1.2},

  // Men, no children
  {date:"2020-02-01",group:"Men, no children",value:0.0},
  {date:"2020-03-01",group:"Men, no children",value:-0.3},
  {date:"2020-04-01",group:"Men, no children",value:-3.9},
  {date:"2020-05-01",group:"Men, no children",value:-3.1},
  {date:"2020-06-01",group:"Men, no children",value:-2.7},
  {date:"2020-07-01",group:"Men, no children",value:-2.8},
  {date:"2020-08-01",group:"Men, no children",value:-1.6},
  {date:"2020-09-01",group:"Men, no children",value:-1.7},
  {date:"2020-10-01",group:"Men, no children",value:-2.2},
  {date:"2020-11-01",group:"Men, no children",value:-2.4},
  {date:"2020-12-01",group:"Men, no children",value:-2.2},
  {date:"2021-01-01",group:"Men, no children",value:-2.4},
  {date:"2021-02-01",group:"Men, no children",value:-2.4},
  {date:"2021-03-01",group:"Men, no children",value:-2.0},

  // Mothers
  {date:"2020-02-01",group:"Mothers",value:0.0},
  {date:"2020-03-01",group:"Mothers",value:-1.2},
  {date:"2020-04-01",group:"Mothers",value:-3.8},
  {date:"2020-05-01",group:"Mothers",value:-2.8},
  {date:"2020-06-01",group:"Mothers",value:-2.3},
  {date:"2020-07-01",group:"Mothers",value:-1.6},
  {date:"2020-08-01",group:"Mothers",value:-2.6},
  {date:"2020-09-01",group:"Mothers",value:-3.3},
  {date:"2020-10-01",group:"Mothers",value:-2.5},
  {date:"2020-11-01",group:"Mothers",value:-2.6},
  {date:"2020-12-01",group:"Mothers",value:-2.5},
  {date:"2021-01-01",group:"Mothers",value:-2.55},
  {date:"2021-02-01",group:"Mothers",value:-2.52},
  {date:"2021-03-01",group:"Mothers",value:-2.55}
];

data.forEach(d => d.t = new Date(d.date));

const margin = { top: 55, right: 260, bottom: 55, left: 70 };
const width = 900;
const height = 440;

const svg = d3.select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleTime()
  .domain(d3.extent(data, d => d.t))
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([-4.1, 0.05])
  .range([height, 0]);

const color = d3.scaleOrdinal()
  .domain(["Fathers","Women, no children","Men, no children","Mothers"])
  .range(["#A7D38B","#6A3D9A","#A7D38B","#6A3D9A"]);

const dash = d3.scaleOrdinal()
  .domain(["Fathers","Women, no children","Men, no children","Mothers"])
  .range([null,"1.2,4","1.2,4",null]);

// Y grid + axis
svg.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([0,-1,-2,-3,-4])
      .tickSize(0)
  )
  .call(g => g.selectAll(".domain").remove())
  .call(g => g.selectAll("text")
    .style("font-family","Arial")
    .style("font-size","16px")
    .style("fill","#4A4A4A")
  )
  .call(g => g.selectAll(".tick")
    .append("line")
    .attr("x1",0)
    .attr("x2",width)
    .attr("y1",0)
    .attr("y2",0)
    .attr("stroke","#E6E6E6")
  );

// X axis
svg.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3.axisBottom(x)
      .ticks(d3.timeMonth.every(1))
      .tickFormat(d => {
        if (d.getMonth() === 1 && d.getFullYear() === 2020) return "Feb. 2020";
        if (d.getMonth() === 0 && d.getFullYear() === 2021) return "Jan.’21";
        return "";
      })
  )
  .call(g => g.selectAll(".domain").remove())
  .call(g => g.selectAll("text")
    .style("font-family","Arial")
    .style("font-size","16px")
    .style("fill","#4A4A4A")
  );

// Zero line
svg.append("line")
  .attr("x1",0)
  .attr("x2",width)
  .attr("y1",y(0))
  .attr("y2",y(0))
  .attr("stroke","#6B6B6B")
  .attr("stroke-width",2);

// Title
svg.append("text")
  .attr("x",0)
  .attr("y",-20)
  .text("U.S. labor-force participation rate, change from February 2020")
  .style("font-family","Arial")
  .style("font-size","22px")
  .style("font-weight","bold")
  .style("fill","#2F2F2F");

// 0 pct. pts. label
svg.append("text")
  .attr("x",-52)
  .attr("y",y(0))
  .attr("dy","0.35em")
  .text("0 pct. pts.")
  .style("font-family","Arial")
  .style("font-size","16px")
  .style("fill","#4A4A4A");

// Lines
const line = d3.line()
  .x(d => x(d.t))
  .y(d => y(d.value));

const groups = d3.group(data, d => d.group);

svg.selectAll(".series")
  .data(groups)
  .enter()
  .append("path")
  .attr("fill","none")
  .attr("stroke", d => color(d[0]))
  .attr("stroke-width",3)
  .attr("stroke-dasharray", d => dash(d[0]))
  .attr("stroke-linecap","round")
  .attr("stroke-linejoin","round")
  .attr("d", d => line(d[1]));

// Legend
const legend = svg.append("g")
  .attr("transform", `translate(${width + 30},50)`);

const legendItems = ["Fathers","Women, no children","Men, no children","Mothers"];

legendItems.forEach((g,i) => {
  const y0 = i * 40;
  legend.append("rect")
    .attr("x",0)
    .attr("y",y0 - 10)
    .attr("width",18)
    .attr("height",18)
    .attr("fill","none")
    .attr("stroke",color(g))
    .attr("stroke-width",3)
    .attr("stroke-dasharray",dash(g));

  legend.append("text")
    .attr("x",28)
    .attr("y",y0 + 4)
    .text(g)
    .style("font-family","Arial")
    .style("font-size","20px")
    .style("font-weight","bold")
    .style("fill","#2F2F2F");
});

