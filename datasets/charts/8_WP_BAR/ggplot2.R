# Recreate the chart (no annotations) with ggplot2

library(ggplot2)
library(dplyr)
library(tidyr)
library(grid)

df <- tibble::tribble(
  ~month,  ~total, ~used, ~capType,
  "JAN.",   0.3,   0.02,  "other",
  "FEB.",   0.4,   0.03,  "other",
  "MARCH",  0.6,   0.02,  "spring",
  "APRIL",  0.8,   0.28,  "spring",
  "MAY",    0.6,   0.22,  "spring",
  "JUNE",   0.9,   0.34,  "spring",
  "JULY",   0.5,   0.02,  "spring",
  "AUG.",   0.3,   0.04,  "other",
  "SEPT.",  0.4,   0.02,  "other"
) %>%
  mutate(
    month = factor(month, levels = c("JAN.","FEB.","MARCH","APRIL","MAY","JUNE","JULY","AUG.","SEPT.")),
    excluding = total - used
  )

# Build "stacked" bars explicitly (base + cap)
bars <- df %>%
  transmute(
    month,
    capType,
    base_ymin = 0,
    base_ymax = excluding,
    cap_ymin  = excluding,
    cap_ymax  = total
  )

# Colors approximating the original
c_base   <- "#e9e9e9"
c_spring <- "#f7da86"
c_other  <- "#9fb6bc"

# Helper for y tick labels like the graphic
y_breaks <- c(0, 0.25, 0.5, 0.75)
y_labels <- function(x) {
  ifelse(x == 0, "0", sub("0$", "", sprintf("%.2f", x)))
}

p <- ggplot() +
  # base bar (inflation excluding used vehicles)
  geom_rect(
    data = bars,
    aes(xmin = as.numeric(month) - 0.28, xmax = as.numeric(month) + 0.28,
        ymin = base_ymin, ymax = base_ymax),
    fill = c_base
  ) +
  # cap bar (used vehicles contribution)
  geom_rect(
    data = bars,
    aes(xmin = as.numeric(month) - 0.28, xmax = as.numeric(month) + 0.28,
        ymin = cap_ymin, ymax = cap_ymax, fill = capType),
    color = NA
  ) +
  scale_fill_manual(values = c(spring = c_spring, other = c_other), guide = "none") +
  # value labels
  geom_text(
    data = df,
    aes(x = as.numeric(month), y = total, label = sprintf("%.1f%%", total)),
    vjust = 1.2,  # sits a bit above bar
    size = 4,
    family = "sans"
  ) +
  # italic center label
  annotate(
    "text",
    x = (1 + nlevels(df$month)) / 2,
    y = 0.12,
    label = "INFLATION EXCLUDING USED VEHICLES",
    family = "sans",
    fontface = "italic",
    size = 5,
    colour = "#8a8a8a"
  ) +
  # titles
  labs(
    title = "Used cars and trucks drove spring inflation spike",
    subtitle = "Change in consumer price index from prior month, seasonally adjusted",
    x = NULL, y = NULL,
    caption = "Source: Bureau of Labor Statistics"
  ) +
  scale_x_continuous(
    breaks = seq_along(levels(df$month)),
    labels = levels(df$month),
    expand = expansion(mult = c(0.02, 0.02))
  ) +
  scale_y_continuous(
    limits = c(0, 0.95),
    breaks = y_breaks,
    labels = y_labels,
    expand = c(0, 0)
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", colour = NA),
    panel.background = element_rect(fill = "white", colour = NA),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(colour = "#dedede", linewidth = 0.6),
    axis.text.x = element_text(size = 12, colour = "#111111", margin = margin(t = 8)),
    axis.text.y = element_text(size = 12, colour = "#4a4a4a"),
    axis.ticks = element_blank(),
    plot.title = element_text(size = 18, face = "bold", hjust = 0, margin = margin(b = 6)),
    plot.subtitle = element_text(size = 11, colour = "#4a4a4a", hjust = 0, margin = margin(b = 12)),
    plot.caption = element_text(size = 10, colour = "#333333", hjust = 0, margin = margin(t = 10)),
    plot.margin = margin(t = 10, r = 18, b = 10, l = 18)
  )

# Add "THE WASHINGTON POST" bottom-right like the original
g <- ggplotGrob(p)
g <- gtable::gtable_add_grob(
  g,
  grobs = textGrob(
    "THE WASHINGTON POST",
    x = unit(1, "npc"), y = unit(0, "npc"),
    just = c("right", "bottom"),
    gp = gpar(fontfamily = "sans", fontsize = 10, col = "#333333")
  ),
  t = nrow(g), l = 1, r = ncol(g)
)

grid.newpage()
grid.draw(g)

