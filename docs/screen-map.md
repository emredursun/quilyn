# Quilyn screen map

Library is the application home. Track activities are available from the selected preparation track. The navigation uses the approved Folio and Zirve visual system.

## Screen hierarchy

A Library book represents a preparation track. A module is one lesson within that track. Smart Review and Mock Exams operate on the selected track.

```mermaid
flowchart TD
    L["Library · Shelf / List"]
    L -->|"Choose a book"| T["Selected preparation track"]
    T --> S["Study Path"]
    T --> R["Smart Review"]
    T --> E["Mock Exams"]
    S --> M["All modules → Module overview → Lesson activities"]
    R --> P["Review progress / Review session → Summary"]
    E --> X["Practice sets → Setup → Attempt → Results"]
```

| Screen | Entry and next action |
| --- | --- |
| Library | The bare URL, logo and Library link open the same catalogue. The illustrated List is the initial presentation. An explicit Shelf or List choice is remembered while browsing, and Back restores the view and focused book. Any book opened from Shelf, List or search lands on that track’s Study Path. |
| Study Path | The track’s default screen. It shows the original Zirve overview and next lesson. **All modules** opens its own directory. A module opens its overview or the exact named activity from a saved item. |
| Smart Review | A tab within the selected track. It opens that track’s illustrated review lobby with access to review progress and sessions. |
| Mock Exams | A tab within the selected track. It opens that track’s illustrated exam lobby with access to its practice sets, saved attempts and results. |
| Shared utilities | Search and Menu can open anywhere. Search results for books open Study Path. Results for modules, bookmarks and records open the exact item with its track. Study plan, bookmarks, history and mistakes keep their existing track scope and display that context. |

## Navigation on desktop and mobile

- The application header uses a 76 px desktop height and a 68 px mobile height with a separate mobile dock. The wordmark, Library link and utilities retain fixed positions within each layout. The Library entry is always available on ordinary screens. Outside a track, a **Study Path** shortcut is available when a learner has an explicitly selected track. It opens the track overview. A named **Continue reading** action keeps its separate meaning and opens the saved lesson position.
- Inside a track, a single local navigation row shows the preparation track name and the three sibling destinations in the same order. Only this row contains Review and Exams. The track name uses the same label as the Library book. The Study Path shortcut outside the track gives way to the local Study Path link inside it.
- On mobile, keep Library and Menu in their application positions. The contextual row remains visible above the current workspace content at the narrowest supported widths. Keep all three destinations in the row using clear wrapping, keyboard focus and at least 44 px hit targets. No assessment tab is moved into the hamburger menu. Use links with `aria-current` for current-page or parent-section state.
- **Change track** opens the same Library. Folio uses the original large covers on Shelf and smaller covers in the navy catalogue. The track overview and both assessment lobbies retain their original artwork.
- Active assessment sessions keep their dedicated controls and identify the track. A summary, result or answer walkthrough returns to the workspace shell with the assessment tab selected. An active mock exam can be saved and exited through its existing control. Moving between screens never marks it abandoned or changes its stored deadline.

## URLs and return behaviour

| Destination | Route contract |
| --- | --- |
| Library | `/` or `#shelf`. Library selection always opens the chosen track overview. |
| Study Path and lessons | Keep `#<track>`, `#modules/<track>` and the existing `#<track>/<module>/<activity>` links. These already carry their track. |
| Track review | `#track/<id>/review` and `#track/<id>/review/progress`. |
| Track exams | `#track/<id>/mock`, `#track/<id>/mock/sets` and `#track/<id>/mock/sets/<set>`. A linked result resolves to the exact attempt and track. |
| Legacy aliases | Resolve `#home`, `#review`, `#mock` and their existing subroutes using the valid track saved with that history entry, then the learner’s explicitly selected track. A visit with no valid track opens Library. A known track in a link opens directly on a fresh browser. |
| Missing target | An unknown track offers Library. A missing module returns to the correct track directory. An unavailable assessment set or result stays within that track’s assessment area and explains the specific recovery action. |

Switching tracks starts at the new Study Path. Set IDs, review progress, attempt IDs and lesson identifiers stay with their owning track. Back and Forward resolve the track from the visited entry, restore the originating list’s filter, scroll and focus where applicable, and leave the learner’s saved assessment data intact.

## Acceptance checks

| Scenario | Expected result |
| --- | --- |
| Fresh visit without learner data | A single Library catalogue. No default track is chosen. Only after selecting a book do the three track tabs appear. |
| Choose one Library book, then a different book | Each opens its own Study Path. Switching among the three tabs changes the page while keeping the same track. No second catalogue appears. |
| Open an assessment deep link in a new tab or reload | The named track, tab and valid set or attempt remain the same even when the most recently used track differs. |
| Open and return from a module, search result or saved item | In-page parent links have a predictable target. Browser Back restores the original list, item or overlay and relevant focus. |
| Leave and resume an active assessment | The correct attempt and its answers and deadline remain intact. Completed or expired attempts follow the existing assessment rules. The exact completed result remains accessible. |
| Compare standard screens on desktop and mobile | The application header geometry stays stable at each width. Track identity and local tab selection are clear. Validate keyboard navigation, touch, zoom and 320 px layout. Check that the existing illustrations and Library presentation still match the approved visual baseline. |

## Assessment and history details

- Selecting a practice set shows its setup before starting an attempt. A saved attempt opens through an explicit Resume action. Simulation continues against its original deadline, including while another screen or tab is open.
- Practice mode can pause and be saved. Starting fresh and abandoning an attempt use their existing explicit confirmations. Back and Forward preserve work and do not write completion or abandonment. A completed record wins over stale controls.
- Smart Review distinguishes a partial session from a complete one. Results and walkthroughs restore the track navigation, with no live submission action in the walkthrough.
- Search, Menu and Settings use their existing focus restoration. The track name and selected tab orient the learner on real navigation links. Completed result URLs resolve the attempt owner from the saved record.
