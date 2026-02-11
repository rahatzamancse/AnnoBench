library(ggplot2)

series_data <- data.frame(
  year = c(
    1979, 1980, 1981, 1982, 1983, 1984, 1985, 1986, 1987, 1988,
    1989, 1990, 1991, 1992, 1993, 1994, 1995, 1996, 1997, 1998,
    1999, 2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008,
    2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019,
    1979, 1980, 1981, 1982, 1983, 1984, 1985, 1986, 1987, 1988,
    1989, 1990, 1991, 1992, 1993, 1994, 1995, 1996, 1997, 1998,
    1999, 2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008,
    2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019
  ),
  value = c(
    52.0, 51.0, 49.5, 47.8, 46.5, 45.3, 44.0, 42.8, 41.6, 40.6,
    39.6, 38.6, 37.6, 36.7, 36.2, 35.9, 35.6, 35.8, 36.0, 35.9,
    36.3, 38.0, 40.5, 43.5, 46.5, 48.8, 50.0, 52.0, 55.0, 58.5,
    61.0, 63.0, 65.0, 67.5, 70.5, 73.5, 76.0, 79.0, 82.0, 81.0, 82.5,
    25.0, 24.8, 24.6, 24.3, 24.1, 23.9, 23.7, 23.7, 23.6, 23.6,
    23.5, 23.4, 23.3, 23.2, 23.1, 23.1, 23.0, 22.9, 22.8, 22.8,
    22.9, 23.0, 24.0, 25.0, 26.0, 26.6, 27.2, 28.2, 29.2, 30.4,
    31.2, 31.8, 32.4, 33.2, 34.2, 35.2, 37.0, 39.6, 44.0, 46.0, 47.0
  ),
  group = c(
    rep("Whites aged 45-64", 41),
    rep("All", 41)
  )
)

label_positions <- data.frame(
  year = c(2014, 2018.2),
  value = c(81.0, 44.0),
  label = c("Whites aged 45-64", "All"),
  color = c("#34b3c9", "#1b4f8c")
)

ggplot(series_data, aes(x = year, y = value, color = group)) +
  geom_line(linewidth = 1.1, lineend = "round", linejoin = "round") +
  geom_text(
    data = label_positions,
    aes(x = year, y = value, label = label),
    inherit.aes = FALSE,
    hjust = 0,
    vjust = 0.5,
    fontface = "bold",
    size = 5,
    color = label_positions$color
  ) +
  scale_color_manual(
    values = c("Whites aged 45-64" = "#34b3c9", "All" = "#1b4f8c"),
    guide = "none"
  ) +
  scale_x_continuous(
    breaks = c(1979, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2019),
    labels = c("1979", "85", "90", "95", "2000", "05", "10", "15", "19"),
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    breaks = c(20, 30, 40, 50, 60, 70, 80),
    position = "right",
    expand = c(0, 0)
  ) +
  coord_cartesian(ylim = c(20, 82), clip = "off") +
  labs(title = "United States, deaths of despair* per 100,000 people") +
  annotate(
    "rect",
    xmin = 1979,
    xmax = 1981,
    ymin = 83.2,
    ymax = 83.6,
    fill = "#111111"
  ) +
  annotate(
    "text",
    x = 2019,
    y = 15.8,
    label = "*Suicide, drug or alcohol-related",
    hjust = 1,
    vjust = 0,
    size = 4,
    color = "#8c8c8c"
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    plot.title.position = "plot",
    axis.title = element_blank(),
    axis.text.x = element_text(color = "#222222", size = 13),
    axis.text.y = element_text(color = "#222222", size = 13),
    axis.ticks.x = element_line(color = "#222222"),
    axis.ticks.length = unit(6, "pt"),
    axis.ticks.y = element_blank(),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#d9d9d9", linewidth = 0.4),
    plot.margin = margin(100, 70, 90, 60),
    plot.title = element_text(
      size = 24,
      face = "bold",
      color = "#111111",
      hjust = 0,
      margin = margin(bottom = 12)
    )
  )
