# Quilyn screen map

Approved navigation design for Quilyn. The visual system for Folio and Zirve carries through to the common shell. An independent UX architect designed the route hierarchy. A second reviewer verified the corrected prototype paths for completion, exit, first track selection, Back and focus.

## Application home and study home

**Library** is the application home. Opening Quilyn at the bare URL or selecting the Quilyn logo or wordmark opens the Library. Shelf and List are two presentations of the same Library. Selecting a book opens the Study Path for that preparation track and makes it the active track. Shelf pages advance with 88 px arrow targets, a mouse drag or a touch swipe. A horizontal drag advances the shelf without opening a book. Vertical touch motion continues to scroll the page.

**Study Path** is the home for the active preparation track. The Study Path link stays visible on the Library and opens the last explicitly selected preparation track in one action. Opening and browsing the Library keep the learner's active track. A separate **Continue reading** or **Continue learning** action opens the saved position it names. The global Study Path link consistently opens the track overview.

## Global navigation

| Placement | Left to right |
| --- | --- |
| Desktop navigation | Library · Study Path · Smart Review · Mock Exams |
| Desktop utilities | Search · Bookmarks · Menu |
| Mobile dock | Library · Study · Review · Exams · Menu |
| Mobile top bar | Quilyn · Search · Bookmarks |

Use the full destination names as accessible names at every width. Use a 76 px desktop header and a 68 px mobile header, with a separate mobile dock that includes the safe-area inset. Keep the primary order, slot widths, control positions and shell height stable across ordinary destinations at a given width. Active state changes the indicator and text color with a visible focus treatment and no width change. Use fixed positions for utilities and reserve their spacing on empty screens. Switch to the mobile arrangement before the desktop links collide in a narrow or zoomed window.

Use real links for navigable destinations. Mark the matching link with `aria-current="page"` where it denotes the exact destination. For a child route, preserve the parent's visual selection and expose it as the current section, with the current screen identified by its heading and breadcrumb. Menu is a button with expanded state.

| Main destination | Selected on |
| --- | --- |
| Library | My Library, including Shelf and List |
| Study Path | The track overview, module directory, module overview, guide, pitfalls, quiz, recap, Study Plan and Bookmarks |
| Smart Review | Review lobby, review progress, review summary |
| Mock Exams | Exam lobby, sets, setup, results and answer walkthrough |

Shared tools such as Attempt History, Mistakes, Concepts and What’s New have their own heading and a current item in Menu. Search, settings and Menu preserve the underlying route. Search and Bookmarks stay in the same positions in the shell. Bookmarks opens the collection. A separate **Bookmark this lesson** control belongs beside the lesson title or within its actions.

## Routes and direct transitions

Track and module identifiers below are placeholders. Keep existing linked routes readable and do not move preparation content between tracks.

| Screen or state | Route | Main transitions |
| --- | --- | --- |
| Library | `/` or `#shelf` | Select a track book → Study Path. Switch Shelf/List within Library. Continue → named saved lesson. |
| Study Path | `#<track>`. `#home` resolves to the active track. | Continue to the suggested activity, open the current module overview or open **All modules**. |
| Module directory | `#modules/<track>`. `#modules` resolves to the active track's directory. | Search or filter within the track. Select a module → module overview. Return to Study Path. |
| Module overview | `#<track>/<module>/overview` | Open Study Guide, Exam Pitfalls, Practice Quiz, Quick Recap or named resume action. A reference module offers its reading material. |
| Lesson and quiz | `#<track>/<module>/<section>`. Keep `#<track>/<module>` and `…/resume` working. | Move between available activities and back to the module overview. Quiz results offer wrong-answer practice, review of the study guide and return to the module overview. |
| Smart Review lobby and progress | `#review`, `#review/progress` | Start a review session, view progress or open Mistakes. Progress returns to the lobby. |
| Smart Review session and summary | Session states under `#review` | Grade → next card → summary. Exit or return to lobby. |
| Mock Exams lobby, sets and setup | `#mock`, `#mock/sets`, `#mock/sets/<set>` | Browse or resume a saved attempt. Explicitly start the set after reviewing its mode and duration. Setup returns to sets. |
| Mock exam attempt, results and walkthrough | Session states opened from the selected set | Pause in practice mode. **Save and exit** returns to the list. **Abandon attempt** confirms a discard. Submit → results. Review answers → walkthrough → results. Back to practice sets → sets. |
| Study Plan | `#plan` | Open a scheduled lesson or return to Study Path. |
| Bookmarks | `#plan/bookmarks` | Open the saved track and lesson. Back returns to the same bookmark list. |
| Attempt History and Mistakes | `#history`, `#mistakes` | Filter and inspect records. Mistakes can launch a retry. Relevant recorded attempts must remain viewable. |
| Concepts, What’s New and reading guides | `#library`, `#updates`, `learn/` | Open the linked material and retain a way back to the originating list or screen. |
| Search, Settings and Menu | Overlays | Closing restores the triggering control. A chosen search result opens its exact destination. |

The internal `#library` route serves **Concepts**. Keep the visible label **Library** for the certification catalog and the logo target `#shelf`.

## Assessment navigation

| State | Navigation behavior |
| --- | --- |
| Lesson quiz, feedback and results | Keep the standard shell. Preserve selected answers, grading and the resume position according to the existing quiz rules. |
| Smart Review session | Present dedicated session controls with track, card position, Exit and Next/Results. Exiting early preserves graded work and gives accurate partial status. |
| Active mock attempt and pause | Present dedicated controls with set, mode, timer, progress and an explicit recovery or exit action. Practice can pause. Simulation still uses its saved deadline. |
| Smart Review summary, mock results and answer walkthrough | Restore the standard shell. Provide a clear parent action and keep the result linked to its completed attempt. |

Browser Back is navigation. It must preserve the state the learner can resume and must never submit, quit, abandon or restart an exam as an implicit effect. If a browser action cannot show the original attempt, offer the latest valid saved session or completed result. Completion in another tab wins over a stale Resume, Start fresh or Submit. Start Fresh and explicit abandonment remain separate actions with their own confirmation.

## Context and recovery

- An unopened Library can be browsed with no track chosen. If Study Path, Smart Review or Mock Exams is requested before a track has been chosen, offer a track selection with the requested destination visible. Selecting a track continues to that destination. A stored, valid track or a track-specific deep link skips the selection step. A store default alone is insufficient to imply a learner's choice.
- Show the active preparation track by name on track-specific screens. Switching a track via the menu keeps the task family where meaningful, so Review changes to the chosen track's Review lobby and Mock Exams changes to its Exams lobby. Set indices, lesson IDs and progress views are scoped to their track. A switch in a lesson opens the new track's Study Path.
- Track selections and lesson deep links update the active track. Global destinations keep the active track intact. A historical entry retains the context it was opened with, including the track matching its record or assessment set.
- On return to Library restore Shelf or List and its last position. Back from a module to the directory restores filter, scroll and the triggering module. Back from search or a record link restores the original result, filter and scroll. An in-app parent action has a predictable destination for visitors who arrive directly from an external link. Intra-module sections can replace the current history entry while retaining their deep link and parent destination.
- Within a track, a missing or unavailable lesson can return to that track's directory. Keep source-only references accessible without requiring an assessment. An unknown track offers Library recovery. Offline and no-bank screens keep the current track visible and provide an actionable return or retry.
- Dismissing an overlay restores its trigger. A new page focuses its content heading or, for a returned list, its prior item. Keep all global routes accessible by keyboard, reserve the same controls on desktop and mobile, and leave touch targets at least 44 CSS pixels.

## Implementation and verification

1. Define one route resolver for the current area, view, track, parent destination and standard or focused shell. Preserve existing hashes, lesson bookmarks and learner storage. Keep saved return context with its history entry.
2. Apply the same header and dock to Shelf, Study Path and both assessment areas. Remove the route-dependent geometry and duplicate Library shortcut. Feed active state, contextual labels and parent links from the resolver.
3. Connect existing module, assessment and utility renderers to the resolver. Represent mock answering and the answer walkthrough as separate phases, so only the active attempt hides global navigation. Keep stale-tab and timeout guards at the state boundaries.
4. Verify before release using keyboard and touch Chrome. Test narrow widths at 320 and 390 px, the 768 px tablet layout, both sides of the layout breakpoint and 1024 and 1440 px desktop widths. Check stable geometry, keyboard focus, 44 px controls, reduced motion, zoom, safe areas and both themes.

| Acceptance check | Expected behavior |
| --- | --- |
| Open the logo from any standard destination | Library opens and remembers Shelf or List. Study Path stays visible and takes one action to reopen the active track, even when its book is off screen. |
| First visit, known track, invalid track | A track-dependent destination offers a picker when needed, returns to the requested area after selection, and honors a valid track deep link. |
| Compare header geometry within a viewport | Header height, primary link positions and tool positions match across Library, Study Path, module, Review and Exams. The focus layout is the single documented phase-based exception. |
| Traverse history after switching tracks | Back and Forward find the original track, module, directory filters or utility view. Reload resolves the same track context. |
| Open and resume study material | Guide, pitfalls, quiz and recap return to their module. Reference material opens without adding assessment requirements. Resume restores the saved position. |
| Leave and resume an assessment | Quiz drafts retain their normal resume behavior. Smart Review distinguishes partial and complete sessions. A mock assessment survives save and exit, browser Back and reload without changing the simulation deadline. A stale tab cannot overwrite a completed attempt. |
| Read completed results | Both assessment summaries and the mock walkthrough restore global navigation. The walkthrough returns to the same result and contains no live submission action. |

### Baseline evidence

The 1440 px production-equivalent preview has a 104 px header in Folio and Zirve and a 76 px header in the assessment lobbies. Library hides the desktop Study Path link. The existing logo already points to Library. These are measurable shell differences, independent of the illustrations.

- [Shell height, alignment and hidden Study Path](../core/css/shell.css#L40)
- [Global logo target](../index.html#L155)
- [Lesson toolbar visibility](../core/css/studio.css#L363)
- [Track switching by route](../core/js/track-switcher.js#L117)
- [Existing assessment shell hiding](../core/css/views.css#L660)
- [Production review evidence](https://github.com/emredursun/quilyn/actions/runs/51442480138)
