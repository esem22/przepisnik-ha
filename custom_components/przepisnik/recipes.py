"""Validate and prepare backups from Przepisnik; independent of HA."""

import json
import re
from datetime import datetime, timezone

from .const import MAX_UPLOAD_BYTES

_IMAGE_RE = re.compile(r"^data:image/(?:png|jpeg|jpg|webp|gif|bmp|avif);base64,", re.I)
_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


def _text(value):
    if value is None:
        return ""
    if isinstance(value, (str, int, float)) and not isinstance(value, bool):
        return str(value)
    if isinstance(value, list):
        return ", ".join(_text(part) for part in value if isinstance(part, (str, int, float)))
    return ""


def _names(values):
    if not isinstance(values, list):
        return []
    return list(dict.fromkeys(_text(v).strip() for v in values if _text(v).strip()))


def _rows(value, fields, name):
    if not isinstance(value, list):
        raise ValueError(f"{name}: oczekiwano listy.")
    rows = []
    for row in value:
        if not isinstance(row, dict):
            raise ValueError(f"{name}: nieprawidłowy element.")
        clean = {key: _text(row.get(key)) for key in fields}
        clean["group"] = row.get("group") is True
        if name == "Przygotowanie":
            clean["reverse"] = row.get("reverse") is True
        rows.append(clean)
    return rows


def normalize_backup(text):
    """Read a complete Przepisnik JSON backup (version 1)."""
    if len(text.encode("utf-8")) > MAX_UPLOAD_BYTES:
        raise ValueError("Plik przekracza limit 40 MB.")
    try:
        data = json.loads(text.lstrip("\ufeff"))
    except (ValueError, RecursionError):
        raise ValueError("Nieprawidłowy plik JSON.") from None
    if not isinstance(data, dict) or type(data.get("version")) is not int or data.get("version") != 1:
        raise ValueError("Oczekiwano kopii Przepisnika w formacie version 1.")
    recipes = data.get("recipes")
    if not isinstance(recipes, list):
        raise ValueError("W kopii brakuje listy recipes.")
    if len(recipes) > 20000:
        raise ValueError("Kopia zawiera ponad 20 000 przepisów.")
    clean_recipes = []
    ids = set()
    categories = _names(data.get("categories"))
    subcategories = _names(data.get("subcategories"))
    formats = {}
    if isinstance(data.get("categoryFormats"), list):
        for item in data["categoryFormats"]:
            if not isinstance(item, dict):
                continue
            category = _text(item.get("category")).strip()
            color = _text(item.get("color"))
            if category:
                formats[category] = {
                    "icon": _text(item.get("icon"))[:32],
                    "color": color if _COLOR_RE.fullmatch(color) else "",
                }
    for index, recipe in enumerate(recipes, start=1):
        if not isinstance(recipe, dict):
            raise ValueError(f"Przepis {index}: nieprawidłowy format.")
        recipe_id = _text(recipe.get("id")).strip()
        title = _text(recipe.get("title")).strip()
        if not recipe_id or not title:
            raise ValueError(f"Przepis {index}: brakuje identyfikatora lub nazwy.")
        if recipe_id in ids:
            raise ValueError(f"Przepis {index}: powtórzony identyfikator.")
        ids.add(recipe_id)
        clean = {
            key: _text(recipe.get(key)) for key in (
                "category", "subcategory", "type", "servings", "servingsUnit",
                "prep", "cook", "tags", "source", "desc", "notes", "updated",
            )
        }
        clean.update(id=recipe_id, title=title, fav=recipe.get("fav") is True)
        clean["ingredients"] = _rows(recipe.get("ingredients", []), ("qty", "unit", "name"), "Składniki")
        clean["steps"] = _rows(recipe.get("steps", []), ("text", "time", "temp", "speed"), "Przygotowanie")
        photo = _text(recipe.get("photo"))
        clean["photo"] = photo if _IMAGE_RE.match(photo) else ""
        for field, names in (("category", categories), ("subcategory", subcategories)):
            clean[field] = clean[field].strip()
            if clean[field] and clean[field] not in names:
                names.append(clean[field])
        clean_recipes.append(clean)
    return {
        "recipes": clean_recipes,
        "categories": categories,
        "subcategories": subcategories,
        "formats": formats,
        "imported_at": datetime.now(timezone.utc).isoformat(),
    }


def summarize(data):
    """Send only small metadata in the list request; details load on demand."""
    fields = ("id", "title", "category", "subcategory", "type", "tags", "fav", "prep", "cook")
    return {
        "recipes": [{key: recipe.get(key, "") for key in fields} for recipe in data.get("recipes", [])],
        "categories": data.get("categories", []),
        "subcategories": data.get("subcategories", []),
        "formats": data.get("formats", {}),
        "imported_at": data.get("imported_at"),
    }
