# install.packages(c("ggplot2", "scales", "grid"))
library(ggplot2)
library(scales)
library(grid)

df <- data.frame(
  year  = 1985:2018,
  weeks = c(30, 30, 30, 30, 31, 32, 33, 35, 37, 36, 35, 35, 36, 36, 37,
            38, 40, 42, 43, 43, 44, 44, 45, 44, 43, 44, 45, 46, 47, 49,
            49, 50, 51, 53)
)

p <- ggplot(df, aes(x = year, y = weeks)) +

  # Gridlines at y = 20, 40, 60
  geom_hline(yintercept = c(20, 40, 60), color = "#e0e0e0", linewidth = 0.6) +

  # Main line
  geom_line(color = "#222222", linewidth = 1.1, lineend = "round", linejoin = "round") +

  scale_x_continuous(
    limits = c(1985, 2018),
    breaks = c(1985, 2015),
    labels = c("1985", "2015"),
    expand = c(0.02, 0)
  ) +
  scale_y_continuous(
    limits = c(20, 60),
    breaks = c(20, 40, 60),
    labels = function(x) paste0(x, " weeks"),
    expand = c(0, 0)
  ) +
  labs(
    title    = "Not adding up",
    subtitle = "Weeks of male income needed to cover a year of major expenses\nfor a family of four",
    caption  = "Source: The Cost-of-Thriving Index"
  ) +
  theme_minimal(base_family = "sans", base_size = 12) +
  theme(
    plot.background  = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid       = element_blank(),
    axis.title       = element_blank(),
    axis.text        = element_text(color = "#6b6b6b"),
    axis.ticks       = element_blank(),
    plot.title       = element_text(color = "#222222", face = "bold", size = 20, hjust = 0),
    plot.subtitle    = element_text(color = "#555555", size = 12, hjust = 0),
    plot.caption     = element_text(color = "#777777", size = 9, hjust = 0),
    plot.title.position   = "plot",
    plot.caption.position = "plot",
    plot.margin = margin(t = 18, r = 40, b = 20, l = 80, unit = "pt")
  ) +
  coord_cartesian(clip = "off")

print(p)
