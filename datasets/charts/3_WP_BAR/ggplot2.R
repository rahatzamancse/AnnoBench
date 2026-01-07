# R / ggplot2
# Replicates the plain chart (no callout/arrow annotation) with thicker weekly bars.

library(ggplot2)
library(dplyr)
library(lubridate)

df <- tibble::tibble(
  date = c(
    "2020-01-04","2020-01-11","2020-01-18","2020-01-25",
    "2020-02-01","2020-02-08","2020-02-15","2020-02-22","2020-02-29",
    "2020-03-07","2020-03-14","2020-03-21","2020-03-28",
    "2020-04-04","2020-04-11","2020-04-18","2020-04-25",
    "2020-05-02","2020-05-09","2020-05-16","2020-05-23","2020-05-30",
    "2020-06-06","2020-06-13","2020-06-20","2020-06-27",
    "2020-07-04","2020-07-11"
  ),
  claims_m = c(
    0.214,0.205,0.204,0.216,
    0.202,0.202,0.208,0.201,0.215,
    0.211,0.281,3.307,6.867,
    6.615,5.237,4.442,3.846,
    3.169,2.687,2.446,2.125,1.877,
    1.542,1.508,1.475,1.427,
    1.385,1.300
  )
) %>%
  mutate(d = as.Date(date))

# Tick positions/labels like the reference figure
tick_dates <- as.Date(c("2020-01-04","2020-02-01","2020-03-07","2020-04-04","2020-05-02","2020-06-06","2020-07-04"))
tick_labels <- c("Jan.\n2020","Feb.","March","April","May","June","July")

title_txt <- "U.S. initial claims for unemployment insurance in 2020"
caption_txt <- "Note: Seasonally adjusted\nSource: Labor Department                         THE WASHINGTON POST"

ggplot(df, aes(x = d, y = claims_m)) +
  # Use geom_col with explicit weekly width (in days) to make bars thick like the original
  geom_col(
    width = 6.5,                 # ~weekly bar thickness
    fill = "#F3D78A",
    color = "#8B6B3F",
    linewidth = 0.4
  ) +
  scale_y_continuous(
    limits = c(0, 7),
    breaks = 0:7,
    labels = function(v) ifelse(v == 0, "0", paste0(v, " million")),
    expand = expansion(mult = c(0, 0.02))
  ) +
  scale_x_date(
    breaks = tick_dates,
    labels = tick_labels,
    expand = expansion(mult = c(0.02, 0.02))
  ) +
  labs(title = title_txt, x = NULL, y = NULL, caption = caption_txt) +
  theme_minimal(base_family = "sans") +
  theme(
    # Title + caption left aligned
    plot.title.position = "plot",
    plot.caption.position = "plot",
    plot.title = element_text(size = 20, face = "bold", hjust = 0),
    plot.caption = element_text(size = 11, colour = "#333333", hjust = 0, lineheight = 1.1),

    # Grid: horizontal only, light gray
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(colour = "#E8E8E8", linewidth = 0.5),

    # Axes styling
    axis.text.x = element_text(size = 13, colour = "#333333"),
    axis.text.y = element_text(size = 13, colour = "#333333"),
    axis.ticks = element_blank(),

    # Thick baseline at bottom like reference
    axis.line.x.bottom = element_line(colour = "#222222", linewidth = 1.0),
    axis.line.y.left = element_blank(),

    # Background
    plot.background = element_rect(fill = "white", colour = NA),
    panel.background = element_rect(fill = "white", colour = NA),

    # Margins close to the original layout
    plot.margin = margin(t = 10, r = 10, b = 10, l = 10)
  )

