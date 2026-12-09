"""Validate the public map catalog before publishing its visible records."""
from collections import Counter
import json
import re
from urllib.parse import urlsplit


def validate_catalog(raw):
    data = json.loads(raw)
    if not isinstance(data, dict) or set(data) != {"projects", "outputs", "resources"}:
        raise ValueError("Catalog must contain projects, outputs and resources.")

    def require(condition, message):
        if not condition:
            raise ValueError(f"{label}: {message}")

    def unique(value, seen, field):
        require(value not in seen, f"duplicate {field}: {value}")
        seen.add(value)

    fields = {
        "projects": {"name", "plotId", "building", "stage"},
        "outputs": {"title", "kind", "identifier", "treeId", "url"},
        "resources": {"name", "category", "url"},
    }
    plots, trees, identifiers, resource_urls = set(), set(), set(), set()
    capacity = Counter()
    for group, extra_fields in fields.items():
        label = group
        require(isinstance(data[group], list), "expected an array")
        ids = set()
        mandatory = {"id", "visible"} | extra_fields
        for index, record in enumerate(data[group]):
            label = f"{group}[{index}]"
            require(isinstance(record, dict), "expected an object")
            require(set(record) == mandatory or (group == "projects" and set(record) == mandatory | {"url"}),
                    "missing or unknown fields")
            for key, value in record.items():
                if key not in {"visible", "building"}:
                    require(isinstance(value, str) and value and value == value.strip(), f"invalid {key}")
            require(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", record["id"]), "invalid id")
            unique(record["id"], ids, "id")
            require(type(record["visible"]) is bool, "visible must be boolean")
            if "url" in record:
                url = record["url"]
                require(not any(char.isspace() or ord(char) < 32 or char == "\\" for char in url), "invalid URL")
                parsed = urlsplit(url)
                require(parsed.scheme == "https" and parsed.hostname and not parsed.username and not parsed.password,
                        "expected a public HTTPS URL without credentials")
            if group == "projects":
                require(re.fullmatch(r"C(?:0[1-9]|10)", record["plotId"]), "plotId must be C01 through C10")
                require(type(record["building"]) is int and 0 <= record["building"] <= 4, "building must be 0 through 4")
                require(record["stage"] in {"construction", "finished"}, "unknown project stage")
                if record["visible"]:
                    unique(record["plotId"], plots, "active plot")
            elif group == "outputs":
                kind = record["kind"]
                require(kind in {"paper", "patent"}, "unknown output kind")
                limit = 24 if kind == "paper" else 12
                require(record["treeId"] in {f"{kind}-{i}" for i in range(1, limit + 1)}, "invalid treeId for kind")
                unique(record["treeId"], trees, "reserved tree")
                identifier = record["identifier"].lower()
                if kind == "paper":
                    require(re.fullmatch(r"10\.\d{4,9}/\S+", identifier), "expected a bare DOI")
                else:
                    require(re.fullmatch(r"[a-z]{2}[a-z0-9]+", identifier), "expected a patent number without spaces")
                unique((kind, identifier), identifiers, "identifier")
            else:
                category = record["category"]
                require(category in {"news", "paper", "data", "tool", "quota"}, "unknown resource category")
                unique(record["url"], resource_urls, "resource URL")
                if record["visible"]:
                    capacity[category] += 1
                    require(capacity[category] <= 6, "category may show at most six resources")
    return data
