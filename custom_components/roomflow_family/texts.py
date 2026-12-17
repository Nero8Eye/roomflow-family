"""Language dependent texts for sensor states (free of Home Assistant imports)."""

from __future__ import annotations

from typing import Any, Final

_EN: Final[dict[str, Any]] = {
    "units": {
        "years": ("year", "years"),
        "months": ("month", "months"),
        "days": ("day", "days"),
    },
    "fruits": {
        "poppy_seed": "poppy seed", "sesame_seed": "sesame seed", "lentil": "lentil",
        "blueberry": "blueberry", "raspberry": "raspberry", "cherry": "cherry",
        "strawberry": "strawberry", "fig": "fig", "lime": "lime", "lemon": "lemon", "peach": "peach",
        "apple": "apple", "avocado": "avocado", "pear": "pear", "bell_pepper": "bell pepper",
        "mango": "mango", "banana": "banana", "carrot": "carrot", "papaya": "papaya",
        "grapefruit": "grapefruit", "corn": "corn cob", "turnip": "turnip", "scallion": "scallion",
        "cauliflower": "cauliflower", "eggplant": "eggplant", "butternut_squash": "butternut squash",
        "cabbage": "cabbage", "coconut": "coconut", "squash": "spaghetti squash",
        "pineapple": "pineapple", "cantaloupe": "cantaloupe", "honeydew": "honeydew melon",
        "romaine": "romaine lettuce", "chard": "swiss chard", "leek": "leek",
        "mini_watermelon": "mini watermelon", "pumpkin": "pumpkin", "watermelon": "watermelon",
    },
}

_DE: Final[dict[str, Any]] = {
    "units": {
        "years": ("Jahr", "Jahre"),
        "months": ("Monat", "Monate"),
        "days": ("Tag", "Tage"),
    },
    "fruits": {
        "poppy_seed": "Mohnsamen", "sesame_seed": "Sesamkorn", "lentil": "Linse",
        "blueberry": "Heidelbeere", "raspberry": "Himbeere", "cherry": "Kirsche",
        "strawberry": "Erdbeere", "fig": "Feige", "lime": "Limette", "lemon": "Zitrone",
        "peach": "Pfirsich", "apple": "Apfel", "avocado": "Avocado", "pear": "Birne",
        "bell_pepper": "Paprika", "mango": "Mango", "banana": "Banane", "carrot": "Karotte",
        "papaya": "Papaya", "grapefruit": "Grapefruit", "corn": "Maiskolben", "turnip": "Rübe",
        "scallion": "Frühlingszwiebel", "cauliflower": "Blumenkohl", "eggplant": "Aubergine",
        "butternut_squash": "Butternusskürbis", "cabbage": "Weisskohl", "coconut": "Kokosnuss",
        "squash": "Spaghettikürbis", "pineapple": "Ananas", "cantaloupe": "Cantaloupe-Melone",
        "honeydew": "Honigmelone", "romaine": "Romanasalat", "chard": "Mangold", "leek": "Lauch",
        "mini_watermelon": "Mini-Wassermelone", "pumpkin": "Kürbis", "watermelon": "Wassermelone",
    },
}

_TEXTS: Final[dict[str, dict[str, Any]]] = {"en": _EN, "de": _DE}


def get_texts(language: str) -> dict[str, Any]:
    """Return the text table for a language code such as "de" or "de-CH"."""
    return _TEXTS.get(language.split("-")[0].lower(), _EN)


def _unit(texts: dict[str, Any], unit: str, count: int) -> str:
    singular, plural = texts["units"][unit]
    return f"{count} {singular if count == 1 else plural}"


def age_text(years: int, months: int, days: int, language: str) -> str:
    """Age as readable text: days for the first month, then months and days, then years and months."""
    texts = get_texts(language)
    if years == 0 and months == 0:
        return _unit(texts, "days", days)
    if years == 0:
        if months < 6 and days:
            return f"{_unit(texts, 'months', months)}, {_unit(texts, 'days', days)}"
        return _unit(texts, "months", months)
    if months == 0:
        return _unit(texts, "years", years)
    return f"{_unit(texts, 'years', years)}, {_unit(texts, 'months', months)}"


def fruit_name(key: str | None, language: str) -> str | None:
    if key is None:
        return None
    return get_texts(language)["fruits"].get(key)
