# ggplot2 recreation (no annotations)
# install.packages(c("ggplot2", "dplyr"))

library(ggplot2)

df <- data.frame(
  year = c(
    1895,1896,1897,1898,1899,1900,1901,1902,1903,1904,1905,1906,1907,1908,1909,
    1910,1911,1912,1913,1914,1915,1916,1917,1918,1919,1920,1921,1922,1923,1924,
    1925,1926,1927,1928,1929,1930,1931,1932,1933,1934,1935,1936,1937,1938,1939,
    1940,1941,1942,1943,1944,1945,1946,1947,1948,1949,1950,1951,1952,1953,1954,
    1955,1956,1957,1958,1959,1960,1961,1962,1963,1964,1965,1966,1967,1968,1969,
    1970,1971,1972,1973,1974,1975,1976,1977,1978,1979,1980,1981,1982,1983,1984,
    1985,1986,1987,1988,1989,1990,1991,1992,1993,1994,1995,1996,1997,1998,1999,
    2000,2001,2002,2003,2004,2005,2006,2007,2008,2009,2010,2011,2012,2013,2014,
    2015,2016,2017,2018
  ),
  diff = c(
    -4.25,3.47,-0.19,-1.19,-2.16,-2.28,-3.5,-3.5,3.41,3.41,3.41,-4.03,-4.03,-2.84,-2.84,
    -1.22,-1.81,-1.81,-3.09,-3.09,-3.09,-1.62,-1.62,2.56,-0.91,0.34,0.25,-0.53,1.28,1.38,
    -0.66,-3.47,0.31,1.81,2.22,-1.09,3.06,3.06,-4.44,-4.44,1.38,1.38,-0.38,1.69,1.69,
    0.66,0.81,0.81,-0.41,0.91,0.91,-2.06,-2.06,0.84,0.66,3.03,3.12,3.12,-0.75,-0.5,
    1.56,1.28,-0.78,-0.22,0.28,-1.19,-1.53,-1.78,-1.78,-1.03,0.66,-0.88,-1.44,-1.44,-0.19,
    0.25,-1.19,-1.19,0.91,2.38,2.38,-3.16,-5.0,-5.0,2.5,2.5,-1.34,3.03,-1.62,-1.59,
    0.88,2.19,-0.19,0.0,1.41,1.41,4.16,4.16,-1.06,3.34,3.34,1.06,3.69,4.06,4.28,
    4.28,3.44,3.44,1.34,3.25,3.28,3.28,1.22,1.0,1.0,-1.47,-0.44,4.12,2.09,-0.94,
    2.06,4.56,4.56,3.66
  )
)

df$sign <- ifelse(df$diff >= 0, "pos", "neg")

pos_col <- "#e88a96"
neg_col <- "#b7a9da"
grid_col <- "#dddddd"
axis_col <- "#9a9a9a"
zero_col <- "#8f8f8f"

p <- ggplot(df, aes(x = factor(year), y = diff, fill = sign)) +
  geom_col(width = 0.68, alpha = 0.95) +
  geom_hline(yintercept = 0, color = zero_col, linewidth = 0.6) +
  scale_fill_manual(values = c(pos = pos_col, neg = neg_col), guide = "none") +
  scale_y_continuous(
    limits = c(-5.2, 5.2),
    breaks = c(-5, -4, -3, -2, -1, 1, 2, 3, 4, 5),
    labels = function(v) {
      sapply(v, function(x) {
        lab <- if (x > 0) paste0("+", x) else as.character(x)
        if (abs(x) == 5) paste0(lab, "°F") else lab
      })
    },
    expand = c(0, 0)
  ) +
  scale_x_discrete(
    breaks = as.character(c(1900, 1920, 1940, 1960, 1980, 2000, 2018))
  ) +
  labs(
    title = "Difference between average winter temperatures",
    subtitle = "by year and a 20th century average",
    x = NULL, y = NULL
  ) +
  coord_cartesian(clip = "off") +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = grid_col, linetype = "dashed", linewidth = 0.4),
    axis.text.x = element_text(color = axis_col, size = 11, margin = margin(t = 10)),
    axis.text.y = element_text(color = axis_col, size = 11),
    axis.ticks = element_blank(),
    axis.line = element_blank(),
    plot.title = element_text(face = "bold", size = 14, hjust = 0.5, margin = margin(b = 2)),
    plot.subtitle = element_text(size = 12, hjust = 0.5, margin = margin(b = 15)),
    plot.margin = margin(t = 30, r = 30, b = 55, l = 70)
  )

# Add "Warmer" and "Cooler" labels (not callouts/annotations; just static labels like the original)
p <- p +
  annotate("text", x = 1, y = 5.15, label = "Warmer", hjust = 0, vjust = 1,
           color = "#a9a9a9", size = 3.5) +
  annotate("text", x = 1, y = -5.15, label = "Cooler", hjust = 0, vjust = 0,
           color = "#a9a9a9", size = 3.5)

print(p)

