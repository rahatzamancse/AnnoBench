library(ggplot2)
library(grid)

width <- 520
height <- 380

history <- data.frame(
  year = c(
    2015.0, 2015.9, 2016.0, 2016.5, 2017.0, 2017.4, 2017.8, 2018.2, 2018.5,
    2018.8, 2019.0, 2019.3, 2019.6, 2019.9, 2020.0, 2021.6, 2022.0, 2022.1,
    2022.2, 2022.3, 2022.4, 2022.6, 2022.8, 2023.1
  ),
  rate = c(
    0.25, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.25, 2.0,
    1.75, 1.5, 0.25, 0.25, 0.5, 1.0, 1.5, 2.25, 3.0, 3.75, 4.25, 4.75
  )
)

expectations_march1 <- data.frame(
  year = c(2023.1, 2023.2, 2023.3, 2023.6, 2023.8),
  rate = c(4.9, 5.1, 5.25, 5.25, 5.15)
)

expectations_march21 <- data.frame(
  year = c(2023.1, 2023.2, 2023.35, 2023.55, 2023.7, 2023.85),
  rate = c(4.9, 4.8, 4.6, 4.4, 4.2, 4.0)
)

x_labels <- function(x) {
  ifelse(x == 2015, "2015", sprintf("%02d", x %% 100))
}

plot <- ggplot() +
  geom_step(
    data = history,
    aes(x = year, y = rate),
    direction = "hv",
    linewidth = 1.2,
    color = "#1f5f8b"
  ) +
  geom_step(
    data = expectations_march1,
    aes(x = year, y = rate),
    direction = "hv",
    linewidth = 1.0,
    color = "#a9a59a"
  ) +
  geom_step(
    data = expectations_march21,
    aes(x = year, y = rate),
    direction = "hv",
    linewidth = 1.0,
    color = "#43b4c3"
  ) +
  scale_x_continuous(
    limits = c(2015, 2023.9),
    breaks = 2015:2023,
    labels = x_labels,
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(0, 6),
    breaks = 0:6,
    position = "right",
    expand = c(0, 0)
  ) +
  labs(
    title = "Course Correction",
    subtitle = "United States, federal funds raget rate, upper limit, %"
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#d9d9d9", linewidth = 0.4),
    axis.title = element_blank(),
    axis.text.x = element_text(color = "#555555", size = 10),
    axis.text.y = element_text(color = "#555555", size = 10),
    axis.ticks.x = element_blank(),
    axis.ticks.y = element_blank(),
    axis.line.x = element_line(color = "#111111", linewidth = 0.4),
    axis.line.y = element_blank(),
    plot.title = element_text(
      size = 16,
      face = "bold",
      color = "#111111",
      margin = margin(t = 5, b = 4)
    ),
    plot.subtitle = element_text(
      size = 11,
      color = "#555555",
      margin = margin(b = 10)
    ),
    plot.title.position = "plot",
    plot.caption.position = "plot",
    plot.margin = margin(22, 20, 50, 20)
  )

grid.newpage()
grid.draw(ggplotGrob(plot))

grid.rect(
  x = unit(0.08, "npc"),
  y = unit(0.965, "npc"),
  width = unit(0.08, "npc"),
  height = unit(0.008, "npc"),
  gp = gpar(col = NA, fill = "#e64b2c")
)

grid.text(
  "Source: Bloomberg",
  x = unit(0.08, "npc"),
  y = unit(0.06, "npc"),
  just = "left",
  gp = gpar(col = "#8c8c8c", fontsize = 9, fontfamily = "sans")
)

grid.text(
  "The Economist",
  x = unit(0.08, "npc"),
  y = unit(0.03, "npc"),
  just = "left",
  gp = gpar(col = "#8c8c8c", fontsize = 12, fontfamily = "serif")
)
