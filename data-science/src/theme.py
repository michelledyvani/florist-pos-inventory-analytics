"""Tema girly (pink-lavender) dipakai bersama oleh figur, notebook, dan dashboard."""
import matplotlib as mpl
PINK, VIOLET, ORANGE, TEAL, BLUE = "#D6336C", "#7C5CD6", "#D45F14", "#2A9D8F", "#4C6EF5"
CAT = [PINK, VIOLET, ORANGE, TEAL, BLUE]
PINK_SOFT, PINK_BG, INK, MUTED, GRID = "#F9C5D9", "#FFF5F9", "#4A2C3F", "#8A6B7D", "#F1DCE6"
SEQ = ["#FDE7F0", "#F9C5D9", "#F093B8", "#D6336C", "#9C1F4D"]
def apply():
    mpl.rcParams.update({"figure.facecolor": "white", "axes.facecolor": "white", "savefig.facecolor": "white", "axes.edgecolor": GRID, "axes.labelcolor": INK,
        "text.color": INK, "xtick.color": MUTED, "ytick.color": MUTED, "axes.grid": True, "grid.color": GRID, "grid.linewidth": .8, "axes.axisbelow": True,
        "axes.spines.top": False, "axes.spines.right": False, "axes.titleweight": "bold", "axes.titlesize": 11, "axes.titlelocation": "left", "font.size": 9,
        "legend.frameon": False, "axes.prop_cycle": mpl.cycler(color=CAT), "figure.dpi": 110, "savefig.dpi": 200, "savefig.bbox": "tight"})
