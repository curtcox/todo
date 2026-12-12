# Reads Markdown on stdin with cmark-gfm, GitHub's own parser, through the cmarkgfm
# binding, and prints each task-list item as JSON: whether it is ticked, and its text.
# The binding renders only HTML; cmark-gfm marks a task item with a disabled checkbox.
# Run: uv run --no-project --with cmarkgfm==2025.10.22 python -I gfm-read.py < list.md
import json
import sys
from html.parser import HTMLParser

import cmarkgfm


class Items(HTMLParser):
    def __init__(self):
        super().__init__()
        self.items, self.depth, self.open = [], 0, []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "li":
            self.open.append(None)
        elif tag == "ul" and self.open and self.open[-1] is not None:
            self.open[-1]["closed"] = True  # a nested list ends the item's own text
        elif tag == "input" and attrs.get("type") == "checkbox" and self.open and self.open[-1] is None:
            item = {"done": "checked" in attrs, "title": "", "closed": False}
            self.open[-1] = item
            self.items.append(item)

    def handle_endtag(self, tag):
        if tag == "li" and self.open:
            self.open.pop()

    def handle_data(self, data):
        if self.open and self.open[-1] is not None and not self.open[-1]["closed"]:
            self.open[-1]["title"] += data


parser = Items()
parser.feed(cmarkgfm.github_flavored_markdown_to_html(sys.stdin.read()))
print(json.dumps([{"done": item["done"], "title": " ".join(item["title"].split())} for item in parser.items], indent=1))
