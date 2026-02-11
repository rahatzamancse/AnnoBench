# Replicate the chart in ggplot2 (no annotations)
# If you don't have tidyverse installed: install.packages("tidyverse")

library(ggplot2)
library(dplyr)
library(tidyr)
library(lubridate)
library(grid)

wide <- tibble::tribble(
  ~date, ~Rapeseed, ~`Sunflower seeds`, ~`Sunflower oil`, ~Wheat, ~Maize,
  "2018-01", 1.3, 1.9, 11.1, 1.4, 0.0,
  "2018-02", 7.0, 1.3, 4.4, 0.8, 0.0,
  "2018-03", 0.4, 1.7, 5.7, 0.7, 1.5,
  "2018-04", 1.7, 4.9, 3.8, 0.8, 2.7,
  "2018-05", 1.7, 2.0, 5.1, 1.5, 4.3,
  "2018-06", 0.3, 2.3, 4.2, 0.0, 2.2,
  "2018-07", 1.8, 5.7, 6.0, 1.0, 2.0,
  "2018-08", 0.0, 2.4, 7.4, 0.8, 2.5,
  "2018-09", 0.4, 0.0, 8.9, 0.0, 2.2,
  "2018-10", 0.0, 1.6, 5.4, 0.0, 0.4,
  "2018-11", 3.1, 5.1, 2.0, 0.3, 2.0,
  "2018-12", 0.0, 1.0, 2.4, 0.0, 0.0,

  "2019-01", 0.9, 0.0, 2.9, 0.0, 2.2,
  "2019-02", 0.0, 0.0, 2.2, 0.3, 3.1,
  "2019-03", 0.0, 0.0, 5.1, 0.0, 2.6,
  "2019-04", 0.0, 1.8, 4.2, 0.3, 1.0,
  "2019-05", 1.3, 1.8, 8.1, 0.0, 0.0,
  "2019-06", 8.0, 4.4, 6.0, 0.0, 0.0,
  "2019-07", 12.6, 0.0, 2.2, 0.0, 0.7,
  "2019-08", 8.7, 0.0, 0.4, 0.0, 0.0,
  "2019-09", 10.2, 1.4, 1.0, 0.0, 0.0,
  "2019-10", 7.7, 0.0, 1.0, 0.6, 0.0,
  "2019-11", 7.0, 1.0, 2.4, 0.0, 0.0,
  "2019-12", 8.7, 2.3, 1.9, 0.0, 0.0,

  "2020-01", 0.0, 0.0, 3.5, 0.0, 0.3,
  "2020-02", 0.0, 1.5, 8.8, 0.0, 2.2,
  "2020-03", 0.0, 3.5, 14.2, 0.0, 2.9,
  "2020-04", 0.0, 2.8, 18.2, 0.0, 2.6,
  "2020-05", 0.0, 1.8, 17.6, 0.0, 1.6,
  "2020-06", 0.0, 0.0, 10.5, 0.0, 1.5,
  "2020-07", 0.0, 0.0, 4.7, 0.0, 0.3,
  "2020-08", 0.0, 0.0, 4.1, 0.0, 0.0,
  "2020-09", 0.0, 0.0, 3.1, 0.0, 0.0,
  "2020-10", 0.0, 0.0, 2.7, 0.0, 0.0,
  "2020-11", 0.0, 0.0, 4.8, 0.0, 0.0,
  "2020-12", 0.0, 0.0, 6.3, 0.0, 0.0,

  "2021-01", 0.0, 1.8, 12.5, 0.0, 1.7,
  "2021-02", 0.0, 4.4, 11.7, 0.0, 1.2,
  "2021-03", 0.0, 4.0, 13.9, 0.0, 4.8,
  "2021-04", 0.0, 6.8, 10.8, 0.0, 2.0,
  "2021-05", 0.0, 6.3, 17.4, 0.0, 8.6,
  "2021-06", 0.0, 6.6, 19.0, 0.0, 5.0,
  "2021-07", 0.0, 2.2, 16.0, 0.0, 8.9,
  "2021-08", 4.6, 12.3, 14.6, 0.0, 6.0,
  "2021-09", 13.6, 17.4, 13.2, 0.0, 7.8,
  "2021-10", 12.3, 14.8, 12.3, 0.0, 6.5,
  "2021-11", 10.7, 12.5, 9.8, 0.0, 4.7,
  "2021-12", 9.1, 11.0, 10.1, 0.0, 4.2,

  "2022-01", 6.6, 41.8, 110.0, 13.2, 48.4,
  "2022-02", 9.8, 49.7, 122.6, 16.8, 57.9,
  "2022-03", 12.8, 54.5, 125.6, 19.6, 63.8,
  "2022-04", 16.1, 59.3, 127.3, 22.5, 69.7,
  "2022-05", 21.0, 68.4, 136.9, 27.4, 80.9,
  "2022-06", 25.8, 78.2, 146.8, 32.4, 92.4,
  "2022-07", 33.2, 93.4, 165.9, 39.7, 109.7,
  "2022-08", 40.4, 99.8, 157.9, 45.5, 119.6,
  "2022-09", 43.7, 100.2, 145.5, 47.4, 120.6,
  "2022-10", 50.3, 108.2, 143.5, 53.0, 130.7,
  "2022-11", 60.3, 122.0, 147.0, 61.7, 147.9,
  "2022-12", 68.1, 130.4, 141.8, 68.1, 158.8
)

df <- wide %>%
  mutate(t = ymd(paste0(date, "-01"))) %>%
  pivot_longer(
    cols = c("Rapeseed", "Sunflower seeds", "Sunflower oil", "Wheat", "Maize"),
    names_to = "category",
    values_to = "value"
  ) %>%
  mutate(
    # stack order bottom->top to match Vega stack
    category = factor(
      category,
      levels = c("Maize", "Wheat", "Sunflower oil", "Sunflower seeds", "Rapeseed")
    )
  )

# Legend should show top->bottom as in the figure
legend_order <- c("Rapeseed", "Sunflower seeds", "Sunflower oil", "Wheat", "Maize")

fill_map <- c(
  "Rapeseed" = "#b9cfe0",
  "Sunflower seeds" = "#b7b09c",
  "Sunflower oil" = "#6b685a",
  "Wheat" = "#3bb7cf",
  "Maize" = "#1f5a9d"
)

# X ticks: monthly minor ticks (no labels) + yearly labels (2019, 20, 21, 22)
x_years <- ymd(c("2019-01-01", "2020-01-01", "2021-01-01", "2022-01-01"))
x_year_labels <- c("2019", "20", "21", "22")

p <- ggplot(df, aes(x = t, y = value, fill = category)) +
  geom_col(width = 31, color = NA) + # width in days ~= 1 month; visually matches rect x..x2
  scale_fill_manual(
    values = fill_map,
    breaks = legend_order,
    guide = guide_legend(
      title = NULL,
      reverse = FALSE,
      override.aes = list(size = 8)
    )
  ) +
  scale_y_continuous(
    limits = c(0, 600),
    breaks = seq(0, 600, 100),
    expand = c(0, 0),
    position = "right"
  ) +
  scale_x_date(
    breaks = x_years,
    labels = x_year_labels,
    expand = c(0, 0)
  ) +
  labs(
    title = "Against the grain",
    subtitle = "Ukraine, selected food exports to neighbouring countries*, $m"
  ) +
  theme_minimal(base_family = "sans-serif") +
  theme(
    panel.grid.major.x = element_blank(),
    panel.grid.minor.x = element_blank(),
    panel.grid.major.y = element_line(color = "#d9d9d9", linewidth = 1.2),
    panel.grid.minor.y = element_blank(),
    axis.title = element_blank(),
    axis.text.y = element_text(size = 18, color = "#111"),
    axis.text.x = element_text(size = 18, color = "#111", margin = margin(t = 10)),
    axis.ticks.x = element_line(color = "#111", linewidth = 0.8),
    axis.ticks.length.x = unit(0.6, "lines"),
    axis.line.x = element_line(color = "#111", linewidth = 1.2),
    axis.line.y = element_blank(),
    plot.title = element_text(size = 24, face = "bold", color = "#111", hjust = 0),
    plot.subtitle = element_text(size = 18, color = "#111", hjust = 0, margin = margin(b = 10)),
    legend.position = c(0.02, 0.78),
    legend.justification = c(0, 1),
    legend.text = element_text(size = 16, color = "#111"),
    legend.key = element_rect(fill = NA, color = NA),
    legend.key.size = unit(0.7, "cm"),
    plot.margin = margin(20, 30, 30, 20)
  )

# Add the small red bar above the title + footnotes using grid
# (ggplot doesn't have a built-in "red rule" like the original header)
g <- ggplotGrob(p)

# Draw
grid.newpage()
grid.draw(g)

# Red header rule (approximate placement)
grid.rect(
  x = unit(0.06, "npc"), y = unit(0.965, "npc"),
  width = unit(0.06, "npc"), height = unit(0.01, "npc"),
  gp = gpar(fill = "#d91515", col = NA)
)

# Footnotes (bottom left / right)
grid.text(
  "Source: UN Comtrade",
  x = unit(0.06, "npc"), y = unit(0.04, "npc"),
  just = c("left", "bottom"),
  gp = gpar(col = "#8d8d8d", fontsize = 12, fontfamily = "sans-serif")
)
grid.text(
  "*Poland, Hungary, Slovakia, Bulgaria and Romania",
  x = unit(0.94, "npc"), y = unit(0.04, "npc"),
  just = c("right", "bottom"),
  gp = gpar(col = "#8d8d8d", fontsize = 12, fontfamily = "sans-serif")
)

# Note:
# If you want the monthly minor ticks like the original (thin ticks without labels),
# you can add them using annotation segments; but the styling above is a close match.

