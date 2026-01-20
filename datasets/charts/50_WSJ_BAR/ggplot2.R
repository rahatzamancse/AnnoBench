library(ggplot2)
library(grid)

df <- data.frame(
  name = factor(
    c("Nvidia","Apple","Alphabet","Microsoft","Meta Platforms"),
    levels = c("Nvidia","Apple","Alphabet","Microsoft","Meta Platforms")
  ),
  bear = c(-48, -28, -27, -28, -51),
  bull = c(466, 224, 175, 146, 129)
)

cols <- list(
  bear = "#6b6b6b",
  bull = "#e3c342",
  dark = "#111111",
  text = "#333333",
  note = "#777777"
)

# ---------------- LEFT: Bear market ----------------
p_left <- ggplot(df, aes(y = name)) +
  geom_col(aes(x = bear), fill = cols$bear, width = 0.65) +
  geom_vline(xintercept = -22, linetype = "dotted", linewidth = 1) +
  geom_text(
    aes(x = bear, label = sprintf("%+d%%", bear)),
    hjust = 1.05, size = 3.4, color = cols$bear
  ) +
  scale_x_continuous(limits = c(-60, 0), expand = c(0, 0)) +
  theme_void(base_family = "sans") +
  theme(plot.margin = margin(30, 0, 40, 10)) +
  annotate(
    "text", x = -22, y = 0.4,
    label = "S&P 500\nbear market\n-22%",
    size = 3.1, color = cols$text, vjust = 1
  )

# ---------------- MIDDLE: Bull market ----------------
p_mid <- ggplot(df, aes(y = name)) +
  geom_col(aes(x = bull), fill = cols$bull, width = 0.65) +
  geom_vline(xintercept = 114, linetype = "dotted", linewidth = 1) +
  geom_text(
    aes(x = 0, label = name),
    hjust = 0, nudge_x = 10,
    fontface = "bold", size = 3.8, color = cols$dark
  ) +
  geom_text(
    aes(x = bull,
        label = ifelse(name == "Nvidia",
                       sprintf("%+d%%", bull),
                       sprintf("%+d", bull))),
    hjust = -0.05, size = 3.4, color = cols$text
  ) +
  scale_x_continuous(limits = c(0, 480), expand = c(0, 0)) +
  theme_void(base_family = "sans") +
  theme(plot.margin = margin(30, 0, 40, 0)) +
  annotate(
    "text", x = 114, y = 0.4,
    label = "S&P 500\nbull market\n+114%",
    size = 3.1, color = cols$text, vjust = 1
  )

# ---------------- RIGHT: Text panel ----------------
p_text <- ggplot() +
  theme_void(base_family = "sans") +
  annotate(
    "text", x = 0, y = 1,
    label = "Performance during the\npandemic bull market and\ncurrent bear market",
    hjust = 0, vjust = 1,
    fontface = "bold", size = 4.2, color = cols$text
  ) +
  annotate(
    "text", x = 0, y = 0.62,
    label =
      "Note: Bull-market performance\nwas March 23, 2020, through the\nindex’s record close on Jan. 3, 2022.\nBear market is since Jan. 3.\n\nSource: FactSet",
    hjust = 0, vjust = 1,
    size = 3.2, color = cols$note, lineheight = 1.15
  ) +
  coord_cartesian(xlim = c(0, 1), ylim = c(0, 1), clip = "off")

# ---------------- DRAW USING GRID VIEWPORTS ----------------
grid.newpage()

# Legend (top)
pushViewport(viewport(x = 0, y = 1, width = 1, height = 0.15,
                       just = c("left","top")))
grid.rect(x = 0.02, y = 0.5, width = 0.015, height = 0.25,
          gp = gpar(fill = cols$bear, col = NA))
grid.text("Current bear market", x = 0.045, y = 0.5,
          just = "left", gp = gpar(col = cols$text, fontsize = 11))

grid.rect(x = 0.23, y = 0.5, width = 0.015, height = 0.25,
          gp = gpar(fill = cols$bull, col = NA))
grid.text("Pandemic bull market", x = 0.255, y = 0.5,
          just = "left", gp = gpar(col = cols$text, fontsize = 11))
popViewport()

# Panels
pushViewport(viewport(y = 0, height = 0.85, just = c("center","bottom")))

print(p_left,
      vp = viewport(x = 0.18, width = 0.32, height = 1))
print(p_mid,
      vp = viewport(x = 0.46, width = 0.36, height = 1))
print(p_text,
      vp = viewport(x = 0.80, width = 0.28, height = 1))

popViewport()

