## [Unreleased]

### Added

- The New issue command on a board (`dejan.todos.new-issue`): `c`, or the command menu, opens the add sheet on the
  issue's make form.

### Changed

- The issue make form: the description comes first and starts at five lines, growing with its text; status, priority
  and assignee are folded under "More options" (a sheet of choices on a phone, a menu on a desktop), start open when a
  Make request suggests non-default values, and the optional fields say so in their placeholders. The form fits a
  320px phone and a desktop's modal alike.
- The make form keeps its unfinished draft (fields and whether More options is open) per board, so closing the sheet, a
  reload or crossing 48rem finds it again; making the issue clears it. It proposes the issue's title from the
  description's first line until the person renames it.

## [0.1.0]

### Added

- First version.
