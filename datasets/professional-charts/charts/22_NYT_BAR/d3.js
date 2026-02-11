// D3.js v7+
// Assumes d3 is already loaded in the HTML

const data = [
  { year: 1895, diff: -4.25 }, { year: 1896, diff: 3.47 }, { year: 1897, diff: -0.19 },
  { year: 1898, diff: -1.19 }, { year: 1899, diff: -2.16 }, { year: 1900, diff: -2.28 },
  { year: 1901, diff: -3.5 },  { year: 1902, diff: -3.5 },  { year: 1903, diff: 3.41 },
  { year: 1904, diff: 3.41 },  { year: 1905, diff: 3.41 },  { year: 1906, diff: -4.03 },
  { year: 1907, diff: -4.03 }, { year: 1908, diff: -2.84 }, { year: 1909, diff: -2.84 },
  { year: 1910, diff: -1.22 }, { year: 1911, diff: -1.81 }, { year: 1912, diff: -1.81 },
  { year: 1913, diff: -3.09 }, { year: 1914, diff: -3.09 }, { year: 1915, diff: -3.09 },
  { year: 1916, diff: -1.62 }, { year: 1917, diff: -1.62 }, { year: 1918, diff: 2.56 },
  { year: 1919, diff: -0.91 }, { year: 1920, diff: 0.34 },  { year: 1921, diff: 0.25 },
  { year: 1922, diff: -0.53 }, { year: 1923, diff: 1.28 },  { year: 1924, diff: 1.38 },
  { year: 1925, diff: -0.66 }, { year: 1926, diff: -3.47 }, { year: 1927, diff: 0.31 },
  { year: 1928, diff: 1.81 },  { year: 1929, diff: 2.22 },  { year: 1930, diff: -1.09 },
  { year: 1931, diff: 3.06 },  { year: 1932, diff: 3.06 },  { year: 1933, diff: -4.44 },
  { year: 1934, diff: -4.44 }, { year: 1935, diff: 1.38 },  { year: 1936, diff: 1.38 },
  { year: 1937, diff: -0.38 }, { year: 1938, diff: 1.69 },  { year: 1939, diff: 1.69 },
  { year: 1940, diff: 0.66 },  { year: 1941, diff: 0.81 },  { year: 1942, diff: 0.81 },
  { year: 1943, diff: -0.41 }, { year: 1944, diff: 0.91 },  { year: 1945, diff: 0.91 },
  { year: 1946, diff: -2.06 }, { year: 1947, diff: -2.06 }, { year: 1948, diff: 0.84 },
  { year: 1949, diff: 0.66 },  { year: 1950, diff: 3.03 },  { year: 1951, diff: 3.12 },
  { year: 1952, diff: 3.12 },  { year: 1953, diff: -0.75 }, { year: 1954, diff: -0.5 },
  { year: 1955, diff: 1.56 },  { year: 1956, diff: 1.28 },  { year: 1957, diff: -0.78 },
  { year: 1958, diff: -0.22 }, { year: 1959, diff: 0.28 },  { year: 1960, diff: -1.19 },
  { year: 1961, diff: -1.53 }, { year: 1962, diff: -1.78 }, { year: 1963, diff: -1.78 },
  { year: 1964, diff: -1.03 }, { year: 1965, diff: 0.66 },  { year: 1966, diff: -0.88 },
  { year: 1967, diff: -1.44 }, { year: 1968, diff: -1.44 }, { year: 1969, diff: -0.19 },
  { year: 1970, diff: 0.25 },  { year: 1971, diff: -1.19 }, { year: 1972, diff: -1.19 },
  { year: 1973, diff: 0.91 },  { year: 1974, diff: 2.38 },  { year: 1975, diff: 2.38 },
  { year: 1976, diff: -3.16 }, { year: 1977, diff: -5.0 },  { year: 1978, diff: -5.0 },
  { year: 1979, diff: 2.5 },   { year: 1980, diff: 2.5 },   { year: 1981, diff: -1.34 },
  { year: 1982, diff: 3.03 },  { year: 1983, diff: -1.62 }, { year: 1984, diff: -1.59 },
  { year: 1985, diff: 0.88 },  { year: 1986, diff: 2.19 },  { year: 1987, diff: -0.19 },
  { year: 1988, diff: 0.0 },   { year: 1989, diff: 1.41 },  { year: 1990, diff: 1.41 },
  { year: 1991, diff: 4.16 },  { year: 1992, diff: 4.16 },  { year: 1993, diff: -1.06 },
  { year: 1994, diff: 3.34 },  { year: 1995, diff: 3.34 },  { year: 1996, diff: 1.06 },
  { year: 1997, diff: 3.69 },  { year: 1998, diff: 4.06 },  { year: 1999, diff: 4.28 },
  { year: 2000, diff: 4.28 },  { year: 2001, diff: 3.44 },  { year: 2002, diff: 3.44 },
  { year: 2003, diff: 1.34 },  { year: 2004, diff: 3.25 },  { year: 2005, diff: 3.28 },
  { year: 2006, diff: 3.28 },  { year: 2007, diff: 1.22 },  { year: 2008, diff: 1.0 },
  { year: 2009, diff: 1.0 },   { year: 2010, diff: -1.47 }, { year: 2011, diff: -0.44 },
  { year: 2012, diff: 4.12 },  { year: 2013, diff: 2.09 },  { year: 2014, diff: -0.94 },
  { year: 2015, diff: 2.06 },  { year: 2016, diff: 4.56 },  { year: 2017, diff: 4.56 },
  { year: 2018, diff: 3.66 }
];

const margin = { top: 80, right: 30, bottom: 70, left: 70 };
const width = 1000 - margin.left - margin.right;
const height = 380 - margin.top - margin.bottom;

const svg = d3.select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleBand()
  .domain(data.map(d => d.year))
  .range([0, width])
  .paddingInner(0.35)
  .paddingOuter(0.02);

const y = d3.scaleLinear()
  .domain([-5.2, 5.2])
  .range([height, 0]);

// Gridlines
svg.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5])
      .tickSize(-width)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#dddddd")
  .attr("stroke-dasharray", "2,3");

svg.selectAll(".domain").remove();

// Bars
svg.selectAll("rect")
  .data(data)
  .enter()
  .append("rect")
  .attr("x", d => x(d.year))
  .attr("width", x.bandwidth())
  .attr("y", d => d.diff >= 0 ? y(d.diff) : y(0))
  .attr("height", d => Math.abs(y(d.diff) - y(0)))
  .attr("fill", d => d.diff >= 0 ? "#e88a96" : "#b7a9da")
  .attr("opacity", 0.95);

// Zero line
svg.append("line")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", y(0))
  .attr("y2", y(0))
  .attr("stroke", "#8f8f8f")
  .attr("stroke-width", 1);

// X-axis
svg.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3.axisBottom(x)
      .tickValues([1900, 1920, 1940, 1960, 1980, 2000, 2018])
      .tickSize(0)
  )
  .selectAll("text")
  .attr("fill", "#9a9a9a")
  .attr("font-size", 11)
  .attr("dy", "1.5em");

svg.selectAll(".domain").remove();

// Y-axis labels
svg.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5])
      .tickSize(0)
      .tickFormat(d => (d > 0 ? `+${d}` : d) + (Math.abs(d) === 5 ? "°F" : ""))
  )
  .selectAll("text")
  .attr("fill", "#9a9a9a")
  .attr("font-size", 11);

// Labels
svg.append("text")
  .attr("x", -48)
  .attr("y", 0)
  .attr("fill", "#a9a9a9")
  .attr("font-size", 11)
  .attr("text-anchor", "start")
  .text("Warmer");

svg.append("text")
  .attr("x", -48)
  .attr("y", height)
  .attr("fill", "#a9a9a9")
  .attr("font-size", 11)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "ideographic")
  .text("Cooler");

