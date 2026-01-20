# Replicate the chart (no annotations) using ggplot2
# Packages
library(ggplot2)
library(dplyr)
library(tidyr)
library(scales)

df <- tibble::tribble(
  ~income,  ~current, ~older, ~younger,
  0,        0,        3000,   3600,
  2500,     0,        3000,   3600,
  5000,     350,      3000,   3600,
  7500,     730,      3000,   3600,
  10000,    1110,     3000,   3600,
  12500,    1480,     3000,   3600,
  19400,    1990,     3000,   3600,
  21000,    1990,     3000,   3600,
  23000,    1990,     3000,   3600,
  30000,    1990,     3000,   3600,
  60000,    1990,     3000,   3600,
  90000,    1990,     3000,   3600,
  112500,   1990,     3000,   3600,
  117500,   1990,     3000,   3600,
  122500,   1990,     3000,   3600,
  127500,   1990,     2850,   2850,
  132500,   1990,     2840,   2840,
  137500,   1990,     2650,   2650,
  142500,   1990,     2510,   2510,
  147500,   1990,     2510,   2510,
  200000,   1990,     1990,   1990,
  205000,   1840,     1840,   1840,
  210000,   1690,     1690,   1690,
  215000,   1540,     1540,   1540,
  220000,   1260,     1260,   1260,
  225000,   990,      990,    990,
  230000,   730,      730,    730,
  235000,   470,      470,    470,
  240000,   220,      220,    220
)

# Keep y-order exactly as provided (top-to-bottom)
income_levels <- df$income
df <- df %>% mutate(income_f = factor(income, levels = income_levels))

# Build stacked "range bars" as three segments (current, older-current, younger-older)
seg_current <- df %>%
  transmute(income_f, x0 = 0, x1 = current, fill = "current")

seg_older <- df %>%
  filter(older > current) %>%
  transmute(income_f, x0 = current, x1 = older, fill = "older")

seg_younger <- df %>%
  filter(younger > older) %>%
  transmute(income_f, x0 = older, x1 = younger, fill = "younger")

seg <- bind_rows(seg_current, seg_older, seg_younger) %>%
  mutate(fill = factor(fill, levels = c("current", "older", "younger")))

ticks_x <- c(500, 1000, 1500, 2000, 2500, 3000, 3600)

ggplot(seg) +
  geom_rect(
    aes(
      xmin = x0, xmax = x1,
      ymin = as.numeric(income_f) - 0.5 + 0.06,
      ymax = as.numeric(income_f) + 0.5 - 0.06,
      fill = fill
    ),
    color = "white",
    linewidth = 0.6
  ) +
  scale_fill_manual(
    values = c(current = "#8ca19d", older = "#bc8ebc", younger = "#d2b6d4"),
    guide = "none"
  ) +
  scale_x_continuous(
    limits = c(0, 3600),
    breaks = ticks_x,
    labels = function(x) paste0("$", comma(x)),
    position = "top",
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    breaks = seq_along(income_levels),
    labels = paste0("$", comma(income_levels)),
    expand = c(0, 0)
  ) +
  coord_cartesian(clip = "off") +
  labs(
    title = "How a New Credit Would Look With a Pandemic-Like Expansion",
    subtitle = paste0(
      "Democrats say they are modeling a new child tax credit proposal after the 2021\n",
      "expansion, but their proposal is likely to be more modest."
    ),
    x = "Credit per child",
    y = "Single-parent\nincome"
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    # match compact look
    plot.title = element_text(size = 14, face = "bold", hjust = 0),
    plot.subtitle = element_text(size = 10.5, color = "#6a6a6a", hjust = 0),

    # gridlines: only vertical (x) major
    panel.grid.major.y = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.x = element_line(color = "#d9d9d9", linewidth = 0.6),

    # axes styling
    axis.title.x.top = element_text(size = 11, hjust = 0),
    axis.title.y = element_text(size = 11, hjust = 0),
    axis.text.x.top = element_text(size = 10, color = "#111"),
    axis.text.y = element_text(size = 10, color = "#111"),
    axis.ticks = element_blank(),

    # remove panel border
    panel.border = element_blank(),

    # approximate margins similar to Vega padding
    plot.margin = margin(t = 10, r = 18, b = 22, l = 96, unit = "pt")
  )

