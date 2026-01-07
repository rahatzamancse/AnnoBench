# install.packages(c("ggplot2", "scales", "grid"))
library(ggplot2)
library(scales)
library(grid)

df <- data.frame(
  year   = 2006:2017,
  income = c(58746, 59200, 57300, 56700, 55500, 54850, 54569, 54700, 56300, 58200, 60200, 61372)
)

# Format like 40k / 50k / 60k
k_fmt <- function(x) paste0(formatC(x / 1000, format = "fg", digits = 0), "k")

p <- ggplot(df, aes(x = year, y = income)) +
  geom_hline(yintercept = c(40000, 50000, 60000), color = "#e6e6e6", linewidth = 0.6) +
  geom_line(color = "#2f6f8f", linewidth = 1.2, lineend = "round", linejoin = "round") +
  geom_point(shape = 21, size = 3.0, stroke = 0.9, fill = "#2f6f8f", color = "white") +
  scale_x_continuous(
    limits = c(2006, 2017),
    breaks = c(2006, 2012, 2017),
    labels = c("2006", "2012", "2017"),
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(40000, 62000),
    breaks = c(40000, 50000, 60000),
    labels = k_fmt,
    expand = c(0, 0)
  ) +
  labs(
    title = "Middle-Class Income (Median Household Income)",
    subtitle = "(Obama era shaded)"
  ) +
  theme_minimal(base_family = "sans", base_size = 12) +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid = element_blank(),          # we drew gridlines manually
    axis.title = element_blank(),
    axis.text = element_text(color = "#6b6b6b"),
    axis.ticks = element_blank(),
    plot.title = element_text(color = "#2b2b2b", face = "bold", size = 20, hjust = 0),
    plot.subtitle = element_text(color = "#6b6b6b", size = 12, hjust = 0),
    plot.margin = margin(t = 18, r = 25, b = 55, l = 70, unit = "pt")
  )

# Optional: slightly nudge subtitle upward to mimic the reference spacing
# (ggplot uses fixed title/subtitle spacing; this adds a small adjustment.)
g <- ggplotGrob(p)
sub_idx <- which(g$layout$name == "subtitle")
if (length(sub_idx) == 1) {
  g$grobs[[sub_idx]]$y <- unit(0.98, "npc")
}

grid.newpage()
grid.draw(g)

