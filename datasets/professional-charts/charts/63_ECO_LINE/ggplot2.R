# ggplot2 recreation of the chart (no annotations)
# Packages: ggplot2, dplyr, grid

library(ggplot2)
library(dplyr)
library(grid)

# --- Data ---
solid <- tibble::tribble(
  ~series,   ~year, ~value,
  "English", 2017,  -2.0,
  "English", 2018,  -1.2,
  "English", 2019,   0.0,
  "English", 2021, -13.0,
  "English", 2022, -10.5,
  "Maths",   2017,  -0.7,
  "Maths",   2018,  -2.0,
  "Maths",   2019,   0.0,
  "Maths",   2021, -26.5,
  "Maths",   2022, -17.5
)

dashed <- tibble::tribble(
  ~series,   ~year, ~value,
  "English", 2019,   0.0,
  "English", 2021, -13.0,
  "Maths",   2019,   0.0,
  "Maths",   2021, -26.5
)

labels <- tibble::tribble(
  ~text,     ~year,   ~value,
  "English", 2021.25,  -8.5,
  "Maths",   2021.25, -27.5
)

cols <- c("English" = "#1B5A94", "Maths" = "#39B7CF")

# --- Plot ---
p <- ggplot() +
  geom_hline(yintercept = c(10, 0, -10, -20, -30), color = "#D3D3D3", linewidth = 0.9) +
  geom_hline(yintercept = 0, color = "#111111", linewidth = 1.1) +

  geom_line(
    data = solid,
    aes(x = year, y = value, color = series, group = series),
    linewidth = 1.8,
    lineend = "round",
    linejoin = "round"
  ) +
  geom_line(
    data = dashed,
    aes(x = year, y = value, color = series, group = series),
    linewidth = 1.8,
    linetype = "dashed",
    lineend = "round",
    linejoin = "round"
  ) +
  geom_point(
    data = solid,
    aes(x = year, y = value, color = series),
    size = 3.2
  ) +
  geom_text(
    data = labels,
    aes(x = year, y = value, label = text),
    hjust = 0,
    vjust = 0.5,
    size = 7,
    color = "#111111",
    family = "sans"
  ) +
  scale_color_manual(values = cols, guide = "none") +
  scale_x_continuous(
    limits = c(2017, 2022),
    breaks = c(2017, 2018, 2019, 2020, 2021, 2022),
    labels = c("2017", "18", "19", "20", "21", "22"),
    expand = expansion(mult = c(0.02, 0.02))
  ) +
  scale_y_continuous(
    limits = c(-30, 10),
    breaks = c(10, 0, -10, -20, -30),
    position = "right",
    expand = expansion(mult = c(0, 0))
  ) +
  labs(
    title = "A lot to learn",
    subtitle = "US school districts*, pass rates in standardised tests\nChange compared with 2019, %"
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    panel.grid = element_blank(),
    axis.title = element_blank(),
    axis.text.x = element_text(size = 16, color = "#111111"),
    axis.text.y = element_text(size = 16, color = "#111111"),
    axis.ticks.x = element_line(color = "#111111"),
    axis.ticks.y = element_blank(),
    axis.line.x = element_line(color = "#111111"),
    plot.title = element_text(size = 24, face = "bold", hjust = 0),
    plot.subtitle = element_text(size = 15, color = "#333333", hjust = 0),
    plot.margin = margin(20, 30, 60, 20)
  )

print(p)

# --- Economist-style extras ---
grid.rect(
  x = unit(0.095, "npc"), y = unit(0.965, "npc"),
  width = unit(0.10, "npc"), height = unit(0.012, "npc"),
  just = c("left", "top"),
  gp = gpar(col = NA, fill = "#E31A1C")
)

grid.text(
  "Source: “Post covid-19 test score recovery”, by\nClare Halloran et al., NBER working paper, 2023",
  x = unit(0.095, "npc"), y = unit(0.08, "npc"),
  just = c("left", "bottom"),
  gp = gpar(
    col = "#8A8A8A",
    fontsize = 11,
    fontfamily = "sans",
    lineheight = 1.15   # ✅ FIXED: now inside gpar()
  )
)

grid.text(
  "*Selected states",
  x = unit(0.92, "npc"), y = unit(0.055, "npc"),
  just = c("right", "bottom"),
  gp = gpar(col = "#8A8A8A", fontsize = 11, fontfamily = "sans")
)

grid.text(
  "The Economist",
  x = unit(0.095, "npc"), y = unit(0.03, "npc"),
  just = c("left", "bottom"),
  gp = gpar(col = "#8A8A8A", fontsize = 14, fontfamily = "serif")
)

