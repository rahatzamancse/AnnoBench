# R (ggplot2) — renders the chart only (no annotations).
# If you get font issues on some systems, comment out the base_family line.

library(ggplot2)
library(dplyr)

segments <- tibble::tribble(
  ~year, ~order, ~value, ~shade,
  "2001", 1, 1.2, "light",
  "2002", 1, 0.8, "light",
  "2003", 1, 0.6, "light",
  "2004", 1, 0.7, "light",
  "2005", 1, 0.5, "light",
  "2006", 1, 0.8, "light",
  "2007", 1, 1.0, "light",

  "2008", 1, 16, "light",
  "2008", 2, 14, "light",
  "2008", 3, 13, "light",
  "2008", 4, 12, "light",
  "2008", 5, 12, "light",
  "2008", 6, 11, "light",
  "2008", 7, 11, "light",
  "2008", 8, 10, "light",
  "2008", 9, 10, "light",
  "2008", 10, 10, "light",
  "2008", 11, 9, "light",
  "2008", 12, 9, "light",
  "2008", 13, 9, "light",
  "2008", 14, 9, "light",
  "2008", 15, 8, "light",
  "2008", 16, 8, "light",
  "2008", 17, 8, "light",
  "2008", 18, 8, "light",
  "2008", 19, 7, "light",
  "2008", 20, 7, "light",
  "2008", 21, 7, "light",
  "2008", 22, 7, "light",
  "2008", 23, 6, "light",
  "2008", 24, 6, "light",
  "2008", 25, 6, "light",
  "2008", 26, 6, "light",
  "2008", 27, 5, "light",
  "2008", 28, 5, "light",
  "2008", 29, 5, "light",
  "2008", 30, 5, "light",
  "2008", 31, 4, "light",
  "2008", 32, 4, "light",
  "2008", 33, 4, "light",
  "2008", 34, 4, "light",
  "2008", 35, 10, "mid",
  "2008", 36, 9, "mid",
  "2008", 37, 8, "mid",
  "2008", 38, 8, "mid",
  "2008", 39, 7, "dark",
  "2008", 40, 7, "dark",
  "2008", 41, 6, "dark",
  "2008", 42, 6, "dark",
  "2008", 43, 6, "dark",
  "2008", 44, 6, "dark",
  "2008", 45, 6, "dark",
  "2008", 46, 6, "dark",
  "2008", 47, 6, "dark",
  "2008", 48, 6, "dark",

  "2009", 1, 14, "light",
  "2009", 2, 13, "light",
  "2009", 3, 12, "light",
  "2009", 4, 12, "light",
  "2009", 5, 11, "light",
  "2009", 6, 11, "light",
  "2009", 7, 10, "mid",
  "2009", 8, 10, "mid",
  "2009", 9, 10, "mid",
  "2009", 10, 9, "mid",
  "2009", 11, 9, "mid",
  "2009", 12, 8, "mid",
  "2009", 13, 8, "mid",
  "2009", 14, 8, "mid",
  "2009", 15, 7, "mid",
  "2009", 16, 7, "mid",
  "2009", 17, 6, "dark",
  "2009", 18, 6, "dark",
  "2009", 19, 6, "dark",
  "2009", 20, 6, "dark",
  "2009", 21, 6, "dark",
  "2009", 22, 6, "dark",
  "2009", 23, 6, "dark",
  "2009", 24, 6, "dark",

  "2010", 1, 14, "light",
  "2010", 2, 13, "light",
  "2010", 3, 12, "light",
  "2010", 4, 11, "light",
  "2010", 5, 10, "mid",
  "2010", 6, 10, "mid",
  "2010", 7, 9, "mid",
  "2010", 8, 9, "mid",
  "2010", 9, 8, "mid",
  "2010", 10, 8, "mid",
  "2010", 11, 8, "dark",
  "2010", 12, 8, "dark",
  "2010", 13, 7, "dark",
  "2010", 14, 7, "dark",
  "2010", 15, 6, "dark",

  "2011", 1, 10, "light",
  "2011", 2, 9, "light",
  "2011", 3, 9, "mid",
  "2011", 4, 8, "mid",
  "2011", 5, 8, "mid",
  "2011", 6, 7, "dark",

  "2012", 1, 6, "mid",
  "2012", 2, 5, "mid",
  "2012", 3, 4, "dark",

  "2013", 1, 4, "mid",
  "2013", 2, 3, "dark",

  "2014", 1, 2, "light",
  "2015", 1, 6, "light",
  "2016", 1, 2.5, "light",
  "2017", 1, 4.0, "light",
  "2018", 1, 0.8, "light",
  "2019", 1, 0.6, "light",
  "2020", 1, 0.4, "light",
  "2021", 1, 0.3, "light",
  "2022", 1, 0.4, "light",

  "2023", 1, 320, "light",
  "2023", 2, 95, "light",
  "2023", 3, 70, "light",
  "2023", 4, 45, "light"
)

years <- c(
  "2001","2002","2003","2004","2005","2006","2007",
  "2008","2009","2010","2011","2012","2013","2014","2015","2016","2017","2018","2019","2020","2021","2022","2023"
)

segments <- segments %>%
  mutate(
    year = factor(year, levels = years),
    shade = factor(shade, levels = c("light", "mid", "dark"))
  )

fill_cols <- c(light = "#d7e1ee", mid = "#b7c6db", dark = "#2f475f")

p <- ggplot(segments, aes(x = year, y = value, fill = shade)) +
  geom_col(
    aes(order = order),
    width = 0.65,
    color = "#5b6f86",
    linewidth = 0.35
  ) +
  scale_fill_manual(values = fill_cols, guide = "none") +
  scale_y_continuous(
    limits = c(0, 550),
    breaks = c(50,100,150,200,250,300,350,400,450,500),
    expand = c(0, 0)
  ) +
  scale_x_discrete(
    labels = function(x) paste0("'", substr(x, 3, 4)),
    expand = c(0, 0)
  ) +
  labs(
    title = "U.S. bank failures in each year, sized by total assets and\nadjusted for inflation",
    x = NULL,
    y = NULL
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#cfcfcf", linewidth = 0.35, linetype = "dashed"),
    axis.text.x = element_text(size = 10, color = "#111111"),
    axis.text.y = element_text(size = 10, color = "#222222"),
    axis.ticks = element_blank(),
    axis.line.x = element_line(color = "#333333", linewidth = 0.4),
    plot.title = element_text(size = 12, face = "bold", hjust = 0.5, margin = margin(b = 10)),
    plot.margin = margin(t = 50, r = 20, b = 40, l = 60)
  ) +
  # Top-left "$550 billion" label placed in the left margin area
  annotate(
    "text",
    x = -Inf, y = 548,
    label = "$550 billion",
    hjust = -0.12, vjust = 1,
    family = "sans", size = 3.2, color = "#111111"
  )

print(p)

