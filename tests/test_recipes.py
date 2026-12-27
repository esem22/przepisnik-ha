"""Parser and metadata tests without a live Home Assistant instance."""

import importlib.util
import json
from pathlib import Path
import sys
import types
import unittest

ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "przepisnik"
package = types.ModuleType("przepisnik_test")
package.__path__ = [str(ROOT)]
sys.modules[package.__name__] = package
spec = importlib.util.spec_from_file_location("przepisnik_test.recipes", ROOT / "recipes.py")
module = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = module
spec.loader.exec_module(module)
normalize = module.normalize_backup
summarize = module.summarize


def example():
    return {
        "version": 1,
        "recipes": [{
            "id": "test1", "title": "Przykładowy przepis", "category": "Ciasto",
            "subcategory": "Boże Narodzenie", "type": "traditional", "fav": True,
            "photo": "data:image/png;base64,AAAA", "prep": 25,
            "ingredients": [{"qty": "", "unit": "", "name": "Masa", "group": True},
                            {"qty": "150", "unit": "g", "name": "Mąka", "group": False}],
            "steps": [{"text": "CIASTO", "group": True},
                      {"text": "Mieszaj", "time": "10 s", "temp": "60°C", "speed": "4", "reverse": True}],
            "notes": "Przykładowe uwagi",
        }],
        "categories": ["Ciasto"],
        "subcategories": ["Boże Narodzenie"],
        "categoryFormats": [{"category": "Ciasto", "icon": "🍰", "color": "#8c0046"}],
    }


class TestRecipes(unittest.TestCase):
    def test_roundtrip(self):
        data = normalize(json.dumps(example(), ensure_ascii=False))
        recipe = data["recipes"][0]
        self.assertEqual(recipe["prep"], "25")
        self.assertTrue(recipe["fav"])
        self.assertTrue(recipe["ingredients"][0]["group"])
        self.assertTrue(recipe["steps"][1]["reverse"])
        self.assertEqual(recipe["steps"][1]["temp"], "60°C")
        self.assertEqual(data["formats"]["Ciasto"]["icon"], "🍰")
        self.assertTrue(recipe["photo"].startswith("data:image/png"))
        self.assertNotIn("photo", summarize(data)["recipes"][0])

    def test_no_remote_photo(self):
        d = example()
        d["recipes"][0]["photo"] = "https://example.com/image.jpg"
        self.assertEqual(normalize(json.dumps(d))["recipes"][0]["photo"], "")

    def test_no_unsafe_photo(self):
        d = example()
        d["recipes"][0]["photo"] = "data:image/svg+xml;base64,AAAA"
        self.assertEqual(normalize(json.dumps(d))["recipes"][0]["photo"], "")

    def test_invalid(self):
        bad = ["", "[]", '{"version":2,"recipes":[]}', '{"version":1,"recipes":{}}']
        for value in bad:
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize(value)

    def test_duplicate(self):
        d = example()
        d["recipes"] += d["recipes"]
        with self.assertRaises(ValueError):
            normalize(json.dumps(d))

    def test_empty_is_valid(self):
        self.assertEqual(normalize('{"version":1,"recipes":[]}')["recipes"], [])

    def test_bom(self):
        self.assertEqual(len(normalize("\ufeff" + json.dumps(example()))["recipes"]), 1)


if __name__ == "__main__":
    unittest.main()
