"""Build PokéBinder's dated USD reference prices from the daily TCGCSV export."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from subprocess import check_output

ROOT = "https://tcgcsv.com"
GROUPS = {"base1": 604, "base2": 635, "base3": 630, "base4": 605,
          "base5": 1373, "gym1": 1441, "gym2": 1440, "sv3pt5": 23237}
PRINTINGS = ["Unlimited", "Unlimited Holofoil", "Normal", "Holofoil"]
OUTPUT = Path(__file__).resolve().parents[1] / "assets/market-prices.json"


def read(path):
    return check_output(["curl", "-fsSL", "--retry", "3", "--max-time", "45", f"{ROOT}/{path}"], text=True).strip()


def prices_for_set(item):
    set_id, group = item
    path = f"tcgplayer/3/{group}"
    products = json.loads(read(f"{path}/products"))["results"]
    prices = {}
    for row in json.loads(read(f"{path}/prices"))["results"]:
        if row["marketPrice"] is not None:
            prices.setdefault(row["productId"], {})[row["subTypeName"]] = row["marketPrice"]
    cards = {}
    for product in products:
        if any(label in product["name"] for label in ["(Black Dot Error)", "(151 Metal Card)"]):
            continue
        number = next((v["value"] for v in product["extendedData"] if v["name"] == "Number"), "")
        match = re.fullmatch(r"(\d+)(?:/\d+)?", number)
        if not match:
            continue
        card_id = f"{set_id}-{int(match[1])}"
        options = prices.get(product["productId"], {})
        for printing in PRINTINGS:
            if printing in options:
                if card_id in cards:
                    raise ValueError(f"Ambiguous product for {card_id}")
                cards[card_id] = [options[printing], printing, product["productId"]]
                break
    if not cards:
        raise ValueError(f"No prices for {set_id}")
    return cards


if __name__ == "__main__":
    timestamp = read("last-updated.txt")
    with ThreadPoolExecutor(max_workers=8) as pool:
        cards = {k: v for group in pool.map(prices_for_set, GROUPS.items()) for k, v in group.items()}
    if timestamp != read("last-updated.txt"):
        raise RuntimeError("Feed updated during import. Retry.")
    OUTPUT.write_text(json.dumps({"version": 2, "date": timestamp[:10], "cards": cards}, sort_keys=True) + "\n")
