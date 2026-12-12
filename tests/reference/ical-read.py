# Reads iCalendar on stdin with the Python icalendar library and prints each VTODO
# as JSON. Run: uv run --no-project --with icalendar==7.3.3 python -I ical-read.py < list.ics
import json
import sys

from icalendar import Calendar


def day(component, key):
    value = component.get(key)
    return value.dt.isoformat()[:10] if value is not None else None


def related(component):
    value = component.get("RELATED-TO")
    return [str(item) for item in (value if isinstance(value, list) else [value] if value else [])]


calendar = Calendar.from_ical(sys.stdin.read())
print(json.dumps([{"summary": str(todo.get("SUMMARY")), "status": str(todo.get("STATUS") or ""),
                   "due": day(todo, "DUE"), "start": day(todo, "DTSTART"), "completed": day(todo, "COMPLETED"),
                   "uid": str(todo.get("UID") or ""), "related": related(todo)}
                  for todo in calendar.walk("VTODO")], indent=1))
