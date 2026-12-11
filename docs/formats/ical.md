# iCalendar

To-dos (`VTODO`) in an [iCalendar](https://www.rfc-editor.org/rfc/rfc5545) file, as calendar apps export them.

```text
BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VTODO
UID:base
DTSTAMP:20270305T000000Z
SUMMARY:Lay the foundation
DUE;VALUE=DATE:20270314
RELATED-TO;RELTYPE=DEPENDS-ON:site
END:VTODO
END:VCALENDAR
```

| Read | As |
| --- | --- |
| `SUMMARY` `DESCRIPTION` | Title and notes |
| `STATUS`, else `COMPLETED` or `PERCENT-COMPLETE` | Open, in progress, done or cancelled |
| `DUE`, or `DTSTART` with `DURATION` | Due date |
| `DTSTART` `COMPLETED` `CREATED` | Start, completion and creation dates |
| `PRIORITY` `CATEGORIES` `ATTENDEE` | Priority, tags, and who does it |
| `RRULE` | Repeats (shown only) |
| `UID` | Name |
| `RELATED-TO` | Part of another task; `RELTYPE=DEPENDS-ON` or `FINISHTOSTART` and the like ([RFC 9253](https://www.rfc-editor.org/rfc/rfc9253)), what waits for what |
| `IMAGE`, or an `ATTACH` with an image type | Picture |
| `ESTIMATED-DURATION` | Estimate |
| `VAVAILABILITY` with weekly `AVAILABLE` times ([RFC 7953](https://www.rfc-editor.org/rfc/rfc7953)) | When a person is free. `ORGANIZER`’s `CN` names them |
| `X-TODO-NEEDS` `X-TODO-GIVES` `X-TODO-SECTION` `X-TODO-PERSON` `X-TODO-CAN` `X-TODO-AWAY` `X-TODO-WAITS-FOR-PARTS` `X-TODO-ALT` | This app's extensions |

Tasks have dates but not times: a time of day is dropped, with no time zone
conversion, though editing a due date keeps it in the source. Events and
journal entries are counted but not shown, as are changed repeats of a task.

Ticking a task sets `STATUS` and `COMPLETED`; `DTSTAMP` and `LAST-MODIFIED` are
not updated. Downloading the source gives it the CRLF line ends the standard
asks for.
