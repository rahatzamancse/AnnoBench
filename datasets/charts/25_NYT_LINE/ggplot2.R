# R / ggplot2 recreation (no annotations, no shaded projection region)
# If you see "invalid font type" errors on your system, this code avoids custom fonts.

library(ggplot2)
library(dplyr)

df <- tibble::tribble(
  ~year, ~series, ~value,
  1950, "India", 5.9,
  1955, "India", 6.0,
  1960, "India", 5.9,
  1965, "India", 5.7,
  1970, "India", 5.3,
  1975, "India", 4.8,
  1980, "India", 4.5,
  1985, "India", 4.2,
  1990, "India", 3.8,
  1995, "India", 3.5,
  2000, "India", 3.2,
  2005, "India", 2.8,
  2010, "India", 2.5,
  2015, "India", 2.2,
  2020, "India", 2.0,
  2030, "India", 1.85,
  2040, "India", 1.78,
  2050, "India", 1.73,
  2060, "India", 1.70,
  2070, "India", 1.68,
  2080, "India", 1.67,
  2090, "India", 1.66,
  2100, "India", 1.65,

  1950, "China", 6.1,
  1955, "China", 6.3,
  1960, "China", 7.6,
  1965, "China", 6.2,
  1970, "China", 5.6,
  1975, "China", 3.1,
  1980, "China", 2.7,
  1985, "China", 2.5,
  1990, "China", 2.2,
  1995, "China", 1.8,
  2000, "China", 1.6,
  2005, "China", 1.7,
  2010, "China", 1.7,
  2015, "China", 1.6,
  2020, "China", 1.4,
  2030, "China", 1.50,
  2040, "China", 1.58,
  2050, "China", 1.62,
  2060, "China", 1.64,
  2070, "China", 1.65,
  2080, "China", 1.66,
  2090, "China", 1.66,
  2100, "China", 1.67
)

df_solid <- df %>% filter(year <= 2020)
df_proj  <- df %>% filter(year >= 2020)

x_breaks <- c(1960, 1980, 2000, 2020, 2040, 2060, 2080, 2100)
y_breaks <- c(0, 2, 4, 6, 8)

p <- ggplot() +
  # horizontal reference line (dotted) around 2.1
  geom_hline(yintercept = 2.1, color = "#bdbdbd", linewidth = 0.4, linetype = "dotted") +
  # vertical divider at 2020
  geom_vline(xintercept = 2020, color = "#bdbdbd", linewidth = 0.4) +

  # solid (history)
  geom_line(
    data = df_solid,
    aes(x = year, y = value, color = series, group = series),
    linewidth = 1.1,
    lineend = "round",
    linejoin = "round"
  ) +
  # projected (dotted)
  geom_line(
    data = df_proj,
    aes(x = year, y = value, color = series, group = series),
    linewidth = 1.1,
    lineend = "round",
    linejoin = "round",
    linetype = "dotted"
  ) +

  scale_color_manual(values = c("India" = "#f07f2a", "China" = "#5aa6a6"), guide = "none") +

  scale_x_continuous(
    limits = c(1950, 2100),
    breaks = x_breaks,
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(0, 8),
    breaks = y_breaks,
    expand = c(0, 0)
  ) +

  labs(
    title = "Fertility rate",
    subtitle = "8 children per woman",
    x = NULL,
    y = NULL
  ) +

  theme_minimal(base_size = 12) +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    # gridlines: only y-major
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#e6e6e6", linewidth = 0.4),

    # axes styling
    axis.text = element_text(color = "#7a7a7a"),
    axis.ticks = element_line(color = "#cfcfcf", linewidth = 0.4),
    axis.ticks.length = grid::unit(3, "pt"),

    # minimal theme has no axis line; add only x baseline like the image
    axis.line.x = element_line(color = "#6f6f6f", linewidth = 0.5),
    axis.line.y = element_blank(),

    # title styling (top-left)
    plot.title = element_text(color = "#6f6f6f", face = "bold", size = 14, hjust = 0),
    plot.subtitle = element_text(color = "#8a8a8a", size = 12, hjust = 0),

    plot.margin = margin(t = 10, r = 10, b = 10, l = 10)
  )

print(p)

