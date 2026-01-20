# ggplot2 replication (no line labels / annotations)
# Assumes you have ggplot2 installed: install.packages("ggplot2")

library(ggplot2)

# --- deterministic synthetic OECD-like series (so output is stable) ---
set.seed(42)

years <- 1994:2020

# United States (approximate to match the look)
us_vals <- c(
  158, 158, 155, 152, 156, 150, 153, 149, 151, 148, 150, 144, 145, 141,
  137, 113, 110, 105, 105, 103, 102, 110, 120, 116, 113, 110, 120
)

df_us <- data.frame(
  year = years,
  value = us_vals,
  series = "United States",
  group = "US"
)

# Generate 30 additional OECD-like lines (thin gray, downward trend + noise)
gen_oecd <- function(idx) {
  series <- sprintf("OECD-%02d", idx)

  level <- runif(1, 80, 220)
  slope <- -runif(1, 0.8, 3.8)
  vol <- runif(1, 3, 11)
  spiky <- runif(1) < 0.25

  vals <- numeric(length(years))
  for (i in seq_along(years)) {
    y <- years[i]
    shock <- (runif(1) - 0.5) * vol * 2
    level <- level + slope + shock * 0.25
    v <- level + (runif(1) - 0.5) * vol * ifelse(spiky && y <= 2001, 2.2, 1.0)
    if (spiky && y <= 2000 && runif(1) < 0.08) v <- v + runif(1, 35, 90)
    v <- max(5, min(260, v))
    vals[i] <- v
  }

  data.frame(
    year = years,
    value = vals,
    series = series,
    group = "OECD"
  )
}

df_oecd <- do.call(rbind, lapply(1:30, gen_oecd))

df <- rbind(df_oecd, df_us)

# --- plot ---
p <- ggplot() +
  # thin gray background lines
  geom_line(
    data = subset(df, group == "OECD"),
    aes(x = year, y = value, group = series),
    linewidth = 0.4,
    color = "#D0D0D0",
    alpha = 0.5,
    lineend = "round",
    linejoin = "round"
  ) +
  # highlighted US line
  geom_line(
    data = df_us,
    aes(x = year, y = value),
    linewidth = 1.0,
    color = "#0B66B2",
    alpha = 1,
    lineend = "round",
    linejoin = "round"
  ) +
  scale_x_continuous(
    limits = c(1994, 2020),
    breaks = c(1995, 2000, 2005, 2010, 2015, 2020),
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(0, 250),
    breaks = c(50, 100, 150, 200, 250),
    expand = c(0, 0)
  ) +
  labs(
    title = "Deaths from road accidents,\nper million people",
    x = NULL,
    y = NULL,
    caption = "Source: Organization for Economic Cooperation and Development"
  ) +
  theme_minimal(base_family = "sans", base_size = 11) +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid = element_blank(),

    axis.line = element_line(color = "#999999", linewidth = 0.4),
    axis.ticks = element_line(color = "#999999", linewidth = 0.4),
    axis.ticks.length = unit(6, "pt"),
    axis.text = element_text(color = "#555555", size = 11),

    plot.title = element_text(
      hjust = 1, vjust = 1,
      face = "bold", size = 13, color = "#111111",
      margin = margin(b = 8)
    ),

    plot.caption = element_text(
      hjust = 0, color = "#666666", size = 10,
      margin = margin(t = 10)
    ),

    plot.margin = margin(t = 20, r = 20, b = 30, l = 55)
  ) +
  # Add "per mil." text at top-left (not a country label)
  annotate(
    "text",
    x = 1994, y = 250,
    label = "per mil.",
    hjust = 0, vjust = -0.6,
    size = 3.3, color = "#555555", family = "sans"
  ) +
  # Add "• The New York Times" at bottom-right
  annotate(
    "text",
    x = 2020, y = -18,
    label = "\u2022  The New York Times",
    hjust = 1, vjust = 1,
    size = 3.0, color = "#666666", family = "sans"
  ) +
  coord_cartesian(clip = "off")

print(p)

