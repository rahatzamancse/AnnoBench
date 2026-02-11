# R (ggplot2) - replicates the plain chart (no in-plot annotation text)
# Install if needed: install.packages(c("ggplot2","tidyr","dplyr","scales"))

library(ggplot2)
library(tidyr)
library(dplyr)

df <- tibble::tribble(
  ~year, ~small, ~large,
  1980, 28.4, 26.2,
  1981, 28.1, 26.3,
  1982, 28.3, 26.4,
  1983, 28.2, 25.2,
  1984, 30.0, 26.0,
  1985, 31.2, 26.6,
  1986, 32.2, 27.4,
  1987, 33.1, 27.9,
  1988, 33.7, 28.1,
  1989, 34.0, 28.6,
  1990, 34.4, 30.0,
  1991, 35.0, 30.6,
  1992, 35.6, 31.0,
  1993, 35.0, 31.1,
  1994, 35.1, 30.9,
  1995, 35.4, 31.4,
  1996, 35.8, 31.8,
  1997, 36.8, 33.0,
  1998, 37.6, 34.2,
  1999, 38.3, 35.2,
  2000, 39.0, 36.8,
  2001, 40.0, 38.2,
  2002, 40.2, 39.6,
  2003, 40.2, 41.0,
  2004, 40.6, 42.0,
  2005, 41.1, 41.2,
  2006, 41.5, 40.8,
  2007, 42.3, 41.4,
  2008, 42.2, 43.2,
  2009, 41.8, 44.2,
  2010, 39.0, 44.6,
  2011, 38.4, 42.8,
  2012, 38.3, 41.6,
  2013, 39.2, 42.5,
  2014, 39.4, 43.0,
  2015, 39.7, 45.0,
  2016, 40.0, 46.0
)

df_long <- df |>
  pivot_longer(c(small, large), names_to = "group", values_to = "value") |>
  mutate(group = factor(group, levels = c("small", "large")))

# Axis labels to mimic the figure: 1980, ’90, 2000, ’10
x_breaks <- c(1980, 1990, 2000, 2010)
x_labels <- c("1980", "\u201990", "2000", "\u201910")

# Minor tick positions (every year)
minor_years <- seq(1980, 2016, by = 1)

ggplot(df_long, aes(x = year, y = value, color = group)) +
  # major horizontal gridlines only
  geom_hline(yintercept = c(20, 25, 30, 35, 40, 45, 50),
             color = "#e6e6e6", linewidth = 0.6) +
  geom_line(linewidth = 1.6, lineend = "round", linejoin = "round") +
  # top reference line (50)
  geom_hline(yintercept = 50, color = "#e6e6e6", linewidth = 0.6) +
  # "50 million employees" label (kept as chart framing, not an annotation callout)
  annotate("text", x = 1980, y = 50, label = "50 million employees",
           hjust = 0, vjust = -0.8, size = 4.2, color = "#9a9a9a",
           family = "sans") +
  scale_color_manual(values = c("small" = "#8EC3EA", "large" = "#F59A1B"), guide = "none") +
  scale_x_continuous(
    limits = c(1980, 2016),
    breaks = x_breaks,
    labels = x_labels,
    minor_breaks = minor_years,
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(20, 50),
    breaks = c(20, 25, 30, 35, 40, 45),
    expand = c(0, 0)
  ) +
  labs(title = "Employment by employer size", x = NULL, y = NULL) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid.major.x = element_blank(),
    panel.grid.minor.x = element_blank(),
    panel.grid.major.y = element_blank(),
    panel.grid.minor.y = element_blank(),

    axis.text.x = element_text(color = "#8a8a8a", size = 12),
    axis.text.y = element_text(color = "#8a8a8a", size = 12),
    axis.ticks.x = element_line(color = "#555555", linewidth = 0.6),
    axis.ticks.length.x = grid::unit(7, "pt"),
    axis.ticks.y = element_blank(),

    # mimic minor tick marks along x-axis
    axis.ticks.length = grid::unit(7, "pt"),

    plot.title = element_text(face = "bold", size = 20, color = "#111111", hjust = 0),
    plot.margin = margin(t = 20, r = 30, b = 30, l = 20)
  ) +
  # draw a second axis layer to get smaller minor tick marks
  guides(color = "none")

