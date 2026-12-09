# Adaptive Target Sizing Based on Pointing Difficulty

I built Pointing Study for CSE 518 to explore what a toolbar should do after someone misses a button twice. The prototype uses the click locations to decide whether to enlarge a button, which button to enlarge, and how much it should grow.

- **File tasks is the screen used in the evaluation.** It presents eight guided tasks in a simulated document workspace using Preview, Star, Duplicate, and Archive, with four live target-sizing conditions.
- **Pointing task** is the earlier demonstration: twelve circular-target trials with Fixed (24 px), Always enlarged (48 px), and Adaptive conditions; Adaptive grows the current target after misses two and four and resets each trial.
- **Results** separates the task types and provides file-task ratings, recorded-event review, exports, and offline analyses.

All documents are deterministic local fixtures; the application does not access personal files or require a backend. The assistance rules are proposed heuristics, not claims of effectiveness.

## Code structure

| Files | Responsibility |
| --- | --- |
| [App.tsx](src/App.tsx), [main.tsx](src/main.tsx) | Initialize React and connect navigation, run state, Results, and persistence. |
| [FileTasks.tsx](src/files/FileTasks.tsx), [FileTasks.css](src/files/FileTasks.css) | Render the workspace, measured toolbar, task instructions, and run controls. |
| [DocumentPreview.tsx](src/files/DocumentPreview.tsx), [workspace.ts](src/files/workspace.ts) | Present mock documents and derive file states after successful actions. |
| [tasks.ts](src/files/tasks.ts) | Define mock file metadata, four actions, and the shared eight-task sequence. |
| [geometry.ts](src/files/geometry.ts), [policy.ts](src/files/policy.ts), [config.ts](src/files/config.ts) | Define square boundary distances, candidate inference, fixed-step sizing, and provisional parameters. |
| [engine.ts](src/files/engine.ts), [pointer.ts](src/files/pointer.ts) | Apply miss-location sizing and manage file-task timing, click qualification, event logging, and run transitions. |
| [study.ts](src/study.ts) | Implement the pointing task and the shared active-duration calculation. |
| [records.ts](src/files/records.ts) | Encode versioned records, read supported legacy formats, and generate JSON and CSV exports. |
| [recovery.ts](src/files/recovery.ts), [Review.tsx](src/files/Review.tsx) | Derive post-enlargement recovery and width coverage, and display task review and ratings. |
| [inferenceReplay.ts](src/files/inferenceReplay.ts), [ReplayPanel.tsx](src/files/ReplayPanel.tsx) | Compare nearest-button and selective inference offline on the same recorded miss pair. |
| [study.test.ts](src/study.test.ts), [files.test.ts](src/files/files.test.ts), [workspace.test.ts](src/files/workspace.test.ts) | Test task flow, geometry, timing, sizing, scenario resets, and record round-tripping. |
| [recovery.test.ts](src/files/recovery.test.ts), [inferenceReplay.test.ts](src/files/inferenceReplay.test.ts) | Test analysis outcomes, missing evidence, task boundaries, denominators, and CSV compatibility. |

## Setup and verification

Use Node.js 22.12 or later and npm; development checks have run on Node 22.14. From the repository root:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The checked-in lockfile supplies reproducible dependencies through `npm ci`; `npm install` is also supported for normal dependency installation.

The commands below match [package.json](package.json):

```sh
npm test          # Focused Node tests via tsx
npm run lint     # ESLint
npm run build    # TypeScript checks and Vite production output in dist/
npm run preview  # Serve the production build locally
```

## File-task conditions and interaction

All sizes are square widths in CSS pixels. Button centers stay fixed in reserved slots; labels are outside the measured hit area.

| Live condition | Behavior |
| --- | --- |
| Fixed small | Every button remains 24 × 24. |
| Fixed large | Every button remains 48 × 48. |
| Fixed-step adaptation | Starts at 24 and grows to 36, then 48, after each qualifying miss pair. |
| Enlargement from miss locations | Starts at 24 and selects a width from 32, 40, or 48 using the qualifying pair's offsets. |

Both adaptive conditions use the same detector: two consecutive empty-space misses must identify the same nearest button, each within **12 px** of its visible boundary and at least **8 px** closer than the second-nearest button. Distances are Euclidean distances to the square boundary. Rejected misses and any button hit clear the pending pair; a different qualifying candidate begins a new pair. The instruction is not used to choose which button grows.

For miss-location sizing, let `r` be the largest absolute horizontal or vertical offset of either miss from the button center. Required width is `2 × (r + 2)`. Choose the smallest candidate in `[32, 40, 48]` covering that requirement, or 48 if none fits; never shrink an existing button. The 2 px margin and other thresholds are provisional. Each sizing decision clears the pair, and the next task resets sizes and evidence. Triggering clicks remain misses and never execute an action.

Each task starts with its file selected and a fresh scenario. A wrong action records an error without changing the files; a correct action shows its simulated result and enables Continue. After task eight, **View results** completes and saves the run. Conditions and file browsing lock during measured tasks. Pause and completion feedback are excluded from timing; navigation away or hiding the tab pauses active timing. A workspace size change requires Restart.

**Short demo:** Choose Enlargement from miss locations and press Start. On Preview, miss twice about 5 px outside the original square's right edge: the required width is approximately 38 px, so the button grows from 24 to 40 px. Keep the pointer where you made the second miss and click again. That spot now falls inside Preview, so the document opens. Select Continue after each task, finish all eight tasks, and select View results. Under File-task review and post-run ratings, expand this run and its first task to inspect the enlargement and the click that opened Preview.

## Measurements, retention, and exports

Timing uses `performance.now()` and retains all active time and errors before enlargement. File-task clicks record identifiers, coordinates, elapsed time, pre-click button centers/bounds/sizes, outcome, inferred candidate, and rejection reason. Sizing decisions retain supporting event IDs and required, selected, previous, and resulting widths, including cap information. Anonymous codes are generated per run; names and email addresses are not collected.

Completed **File tasks runs persist in localStorage** under `pointing-study-file-runs`, in a versioned format, on the same browser origin. Results offers optional 1–5 ratings for ease, predictability, and distraction; skipped ratings remain missing. **Pointing task results are session-only.**

- **JSON** includes detailed run records and derived recovery and inference-replay analysis.
- **CSV** includes task summaries and analysis summary rows identified by `record_type`; `enlargements` counts size increases within one task and `condition_enlargements` is the total for that condition.

Storage/export errors are displayed. Supported legacy records retain missing fields without invented values; the legacy `nearest` identifier is readable but is not a current live menu option. Export before clearing browser data or changing origins.

## Results analyses

**Post-enlargement recovery** examines the next measured click strictly after each actual increase within the same task. It counts correct selections even if a different button grew and classifies successes on the enlarged requested button as old-area or added-area hits when geometry is available. Summaries show enlarged tasks / completed tasks, recoveries / observed follow-ups, recoveries after other-button growth / observed other-button follow-ups, and added-area successes / classifiable successes.

For the first growth of the requested button from 24 px, identifiable qualifying evidence also permits comparing fixed-step and miss-location widths against the same next-click coordinates: both, fixed-step only, miss-location only, or neither. Missing observations or geometry are unavailable, not failures; square boundaries are included.

**“Which button did the misses point to?” is an offline replay, not a fifth live condition.** It uses the first pair of consecutive empty-space misses in a task, even if nothing grew; a click on any button breaks the sequence. The nearest-button rule picks the button whose boundary is closest to the second click, with ties resolved Preview → Star → Duplicate → Archive. The selective rule can wait when the clicks are too far away, ambiguous, or point to different buttons. Results shows both decisions beside the requested action; counts use pairs with enough recorded geometry to compare. The instruction is the scoring reference, not a measurement of private intent. Only the displayed condition records how the participant actually responded, so the replay does not show time saved or how someone would have clicked under another rule.

## Verification limits

Automated checks cover the measurement and analysis logic; browser visual and interaction checks remain manual. Before demonstrating, check the desktop layout, Pause/Resume, geometry protection, a full file-task run, reload persistence, and both downloads. Timing begins in event handlers rather than at calibrated display presentation, and browser zoom and input devices are not controlled by the application.
