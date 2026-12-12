# Reads todo.txt on stdin with topydo, the reference for its tags, and prints each
# task as JSON. Run: uv run --no-project --with topydo==0.16 python -I topydo-read.py < list.txt
import json
import sys

from topydo.lib.Todo import Todo


def day(value):
    return value.isoformat() if value else None


tasks = []
for line in sys.stdin.read().splitlines():
    if not line.strip():
        continue
    todo = Todo(line)
    tasks.append({"text": todo.text(), "done": todo.is_completed(), "priority": todo.priority(),
                  "due": day(todo.due_date()), "start": day(todo.start_date()),
                  "completed": day(todo.completion_date()), "created": day(todo.creation_date()),
                  "tags": todo.tags()})
print(json.dumps(tasks, indent=1))
