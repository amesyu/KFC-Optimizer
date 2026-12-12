"""Reference solver for comparing browser results with PuLP.

The catalog rules mirror frontend/src/domain/catalog.js:
- choose_count is how many times an option is picked from a group.
- option.quantity is how many units of the product one pick contains (default 1).
  Catalogs before version 5 stored grams on potato options; those are read as 1.
- item_parents / item_quantities convert a product into its parent's units,
  following the chain recursively (e.g. ポテトS -> 80 x ポテト(g)).
- A menu's limit applies to the sum of all of its expanded variants.

Usage:
    python verification/pulp_reference.py            # sample orders for both catalogs
    python verification/pulp_reference.py --stdin    # JSON list of {catalog, target, exact}
"""

from __future__ import annotations

import json
import sys
from itertools import combinations_with_replacement
from math import ceil
from pathlib import Path

import pulp

CATALOG_VERSION = 5
POTATO_QUANTITIES = {"ポテトS": 80, "ポテトL": 160, "BOXポテト": 400}
POTATO_VECTOR = "ポテト(g)"


def normalize_item_name(name: str) -> str:
    return POTATO_VECTOR if name in POTATO_QUANTITIES else name


def catalog_items(catalog: dict) -> list[str]:
    items = list(dict.fromkeys(catalog["items"]))
    if any(name in items for name in POTATO_QUANTITIES) and POTATO_VECTOR not in items:
        items.insert(0, POTATO_VECTOR)
    return items


def item_parents(catalog: dict) -> dict[str, str]:
    items = set(catalog_items(catalog))
    parents = {name: POTATO_VECTOR for name in POTATO_QUANTITIES if name in items}
    parents.update(catalog.get("item_parents") or {})
    return {item: parent for item, parent in parents.items() if item in items and parent in items and item != parent}


def item_quantity(catalog: dict, name: str) -> int:
    configured = (catalog.get("item_quantities") or {}).get(name)
    if isinstance(configured, int) and configured > 0:
        return configured
    return POTATO_QUANTITIES.get(name, 1)


def resolve_item(catalog: dict, name: str) -> tuple[str, int]:
    """Return the unit the solver counts this product in, and how many of them one product is."""
    parents = item_parents(catalog)
    visited = set()
    current, root, quantity = name, name, 1
    while current and current not in visited:
        visited.add(current)
        root = current
        quantity *= item_quantity(catalog, current)
        current = parents.get(current)
    return normalize_item_name(root), quantity


def is_item_enabled(catalog: dict, name: str) -> bool:
    disabled = set(catalog.get("disabled_items", []))
    parents = item_parents(catalog)
    visited = set()
    current = name
    while current and current not in visited:
        if current in disabled:
            return False
        visited.add(current)
        current = parents.get(current)
    return True


def option_quantity(catalog: dict, option: dict) -> int:
    # Same rule as JavaScript's Number(version) >= 5: numeric strings count, anything else is legacy.
    try:
        legacy = not float(catalog.get("version")) >= CATALOG_VERSION
    except (TypeError, ValueError):
        legacy = True
    if option["name"] in POTATO_QUANTITIES and (legacy or "quantity" not in option):
        return 1
    quantity = option.get("quantity", 1)
    return quantity if isinstance(quantity, int) and quantity > 0 else 1


def menu_path(menu: dict) -> list[str]:
    return menu.get("path") or [menu.get("category", "その他")]


def is_menu_enabled(catalog: dict, menu: dict) -> bool:
    if menu.get("disabled", False):
        return False
    disabled_folders = {
        tuple(folder["path"]): folder.get("disabled", False)
        for folder in catalog.get("folders", [])
    }
    path = menu_path(menu)
    return all(not disabled_folders.get(tuple(path[:index]), False) for index in range(1, len(path) + 1))


def normalize_target(catalog: dict, target: dict[str, int]) -> dict[str, int]:
    normalized: dict[str, int] = {}
    for name, count in target.items():
        unit, quantity = resolve_item(catalog, name)
        normalized[unit] = normalized.get(unit, 0) + count * quantity
    return normalized


def expand_catalog(catalog: dict) -> list[dict]:
    entries = []
    for menu_index, menu in enumerate(catalog["menus"]):
        if not is_menu_enabled(catalog, menu):
            continue
        variants = [{"items": {}, "price": menu["base_price"]}]
        for group in menu["groups"]:
            options = [option for option in group["options"] if is_item_enabled(catalog, option["name"])]
            group_variants = []
            for choices in combinations_with_replacement(options, group["choose_count"]):
                products: dict[str, int] = {}
                price = 0
                for option in choices:
                    products[option["name"]] = products.get(option["name"], 0) + option_quantity(catalog, option)
                    price += option["price_delta"]
                group_variants.append({"items": products, "price": price})
            next_variants = []
            for current in variants:
                for variant in group_variants:
                    products = dict(current["items"])
                    for name, count in variant["items"].items():
                        products[name] = products.get(name, 0) + count
                    next_variants.append({"items": products, "price": current["price"] + variant["price"]})
            variants = next_variants
        for variant in variants:
            units = normalize_target(catalog, variant["items"])
            if not all(is_item_enabled(catalog, unit) for unit in units):
                continue
            entries.append({
                "menu": menu.get("id") or f"menu-{menu_index + 1}",
                "name": menu["name"],
                "price": variant["price"],
                "items": units,
                "limit": menu["limit"],
                "attributes": menu.get("attributes", []),
                "requires_any_attributes": menu.get("requires_any_attributes", []),
            })
    return entries


def solve(catalog: dict, target: dict[str, int], exact: bool = False) -> dict:
    if not all(is_item_enabled(catalog, name) for name in target):
        return {"status": "Infeasible", "total_price": None}
    target = normalize_target(catalog, target)
    entries = expand_catalog(catalog)
    item_names = sorted(set(catalog_items(catalog)) | set(target))
    problem = pulp.LpProblem("KFC_reference", pulp.LpMinimize)
    variables = [
        pulp.LpVariable(
            f"menu_{index}",
            lowBound=0,
            upBound=None if entry["limit"] == -1 else entry["limit"],
            cat=pulp.LpInteger,
        )
        for index, entry in enumerate(entries)
    ]
    problem += pulp.lpSum(entry["price"] * variables[index] for index, entry in enumerate(entries))
    for item_name in item_names:
        quantity = pulp.lpSum(entry["items"].get(item_name, 0) * variables[index] for index, entry in enumerate(entries))
        problem += quantity == target.get(item_name, 0) if exact else quantity >= target.get(item_name, 0)

    # A menu's limit covers all of its sizes and choices together.
    limited: dict[str, list] = {}
    for index, entry in enumerate(entries):
        if entry["limit"] > 0:
            limited.setdefault(entry["menu"], []).append(index)
    for indexes in limited.values():
        problem += pulp.lpSum(variables[index] for index in indexes) <= entries[indexes[0]]["limit"]

    conditions = {}
    for entry_index, entry in enumerate(entries):
        required = frozenset(entry["requires_any_attributes"])
        if not required:
            continue
        if required not in conditions:
            flag = pulp.LpVariable(f"eligible_{len(conditions)}", cat=pulp.LpBinary)
            conditions[required] = flag
            problem += flag <= pulp.lpSum(
                variables[index] for index, candidate in enumerate(entries)
                if required.intersection(candidate["attributes"])
            )
        max_count = max([1] + [ceil(target.get(name, 0) / count) for name, count in entry["items"].items()])
        problem += variables[entry_index] <= max_count * conditions[required]

    status = problem.solve(pulp.PULP_CBC_CMD(msg=False))
    optimal = pulp.LpStatus[status] == "Optimal"
    return {
        "status": pulp.LpStatus[status],
        "total_price": round(pulp.value(problem.objective)) if optimal else None,
    }


if __name__ == "__main__":
    if "--stdin" in sys.argv:
        cases = json.load(sys.stdin)
        results = [solve(case["catalog"], case["target"], case.get("exact", False)) for case in cases]
        json.dump(results, sys.stdout, ensure_ascii=False)
        sys.exit(0)
    root = Path(__file__).resolve().parents[1]
    for period in ("lunch", "dinner"):
        catalog = json.loads((root / "config" / f"menu_catalog_{period}.json").read_text(encoding="utf-8"))
        target = {"オリジナルチキンバーガー": 1, "ポテトS": 1, "ドリンクM": 1}
        print(period, json.dumps(solve(catalog, target), ensure_ascii=False))
