# ggplot2 recreation (no annotations/captions)
# If you see font errors on your system, try changing family = "sans" to "Arial" or remove family args.

library(ggplot2)
library(tidyr)
library(dplyr)

df <- tibble::tribble(
  ~label,    ~successful, ~withdrawn,
  "'10",      0.75,        0.12,
  "'11",      0.95,        0.10,
  "'12",      0.90,        0.13,
  "'13",      0.98,        0.16,
  "'14",      1.35,        0.28,
  "'15",      1.78,        0.22,
  "'16",      1.90,        0.38,
  "'17",      1.58,        0.16,
  "'18",      1.76,        0.12,
  "'19",      1.55,        0.09,
  "'20",      1.38,        0.14,
  "'21",      2.62,        0.14,
  "'22",      1.62,        0.14,
  "'23 YTD",  0.28,        0.08
)

# Long format for stacked bars
dfl <- df %>%
  pivot_longer(c(successful, withdrawn), names_to = "series", values_to = "value") %>%
  mutate(
    label = factor(label, levels = df$label),
    # Put withdrawn at bottom, successful on top
    series = factor(series, levels = c("withdrawn", "successful"),
                    labels = c("Withdrawn deals", "Successful deals"))
  )

# Show only selected x tick labels
tick_keep <- c("'10", "'15", "'20", "'23 YTD")

p <- ggplot(dfl, aes(x = label, y = value, fill = series)) +
  geom_col(width = 0.65) +
  # "$3 trillion" text at top-left
  annotate(
    "text",
    x = 0.55, y = 3.02, label = "$3 trillion",
    hjust = 0, vjust = 0,
    size = 4.2, family = "sans", color = "#6f6f6f"
  ) +
  scale_fill_manual(
    values = c("Successful deals" = "#9FBFD3", "Withdrawn deals" = "#B07A18"),
    name = "Total value of..."
  ) +
  scale_y_continuous(
    limits = c(0, 3),
    breaks = c(1, 2, 3),
    expand = expansion(mult = c(0, 0.02))
  ) +
  scale_x_discrete(
    labels = function(x) ifelse(x %in% tick_keep, x, "")
  ) +
  labs(title = "U.S. mergers and acquisitions", x = NULL, y = NULL) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    # Gridlines: dashed horizontal only
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#d9d9d9", linewidth = 0.4, linetype = "dashed"),

    # Axes styling
    axis.text.x = element_text(color = "#6f6f6f", size = 11, margin = margin(t = 8)),
    axis.text.y = element_text(color = "#6f6f6f", size = 11),
    axis.ticks = element_blank(),

    # Title (left, bold)
    plot.title = element_text(face = "bold", size = 16, hjust = 0, margin = margin(b = 10)),

    # Legend positioned under title, left aligned; square keys
    legend.position = c(0.06, 0.88),
    legend.justification = c(0, 1),
    legend.direction = "vertical",
    legend.title = element_text(face = "bold", size = 12, color = "#4a4a4a"),
    legend.text = element_text(size = 12, color = "#4a4a4a"),
    legend.key = element_rect(fill = NA, color = NA),
    legend.key.size = grid::unit(0.45, "cm"),

    # Extra padding similar to the original
    plot.margin = margin(t = 12, r = 16, b = 18, l = 16)
  ) +
  guides(fill = guide_legend(override.aes = list(shape = 15)))

print(p)

