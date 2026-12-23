# Tricentis Academy curriculum follow-up

The prior [Tosca core](tosca-core-curriculum-review.md) and [specialist](tricentis-specialist-curriculum-review.md) reports identify what was verifiable before Academy sign-in. This follow-up used a signed-in Chrome session to inspect live course outlines, the enrolled syllabus and available lesson summaries. The figures below count Academy player items, including exercises, solutions, reference downloads and final steps where present. Study material in Quilyn groups practical decisions into fewer modules.

| Academy course | Observed material | Local interpretation |
| --- | --- | --- |
| [AS1](https://academy.tricentis.com/learn/courses/567/tricentis-tosca-fundamentals-automating-web-application-testing-as1) | 11 sections, 131 items. Tosca 14.x. Welcome page describes installation, license and browser extension. | Intro and modules 01–08 cover the technical sequence from Getting Started through advanced topics. Guides and setup material support that sequence. |
| [AS2](https://academy.tricentis.com/learn/courses/568/tricentis-tosca-fundamentals-optimizing-test-automation-with-centralized-test-data-as2) | 13 sections, 44 items. Tosca 12.0. TestSheet, templates, modifications, conditions, reports, linking recap, API theory and practice, grand scenario. | The local guide splits the reusable design and run/report workflow from the API example and puts them together in the grand scenario. |
| [API Testing](https://academy.tricentis.com/learn/courses/556/tricentis-tosca-deep-dive-automating-api-test-cases) | 16 sections, 50 items. Tosca 12.x. API Scan, project and response inspection, export, Modules, TestCases, SOAP and REST, XML Modules and XML data. | The local guide has separate Scan, export, reusable Module, test assembly, SOAP and XML lessons. It relies on current documentation for 2026.1 UI and configuration. |
| [TDS1](https://academy.tricentis.com/learn/learning-plans/78/tricentis-tosca-on-prem-product-consultant/courses/577/tricentis-tosca-deep-dive-structuring-your-test-cases-and-test-data-tds1) | 17 sections, 46 items. Tosca 12.x. Requirements, Attributes, Instances, combinatorics, specifications, Classes, links, new Attributes, maintenance and generation, followed by three scenarios. | The ten instructional topics map to local modules M01–M10. M11 integrates their practice. |
| [TDS2](https://academy.tricentis.com/learn/learning-plans/78/tricentis-tosca-on-prem-product-consultant/courses/578/tricentis-tosca-deep-dive-managing-your-stateful-data-tds2) | 10 sections, 26 items. Tosca 12.x. The welcome page directs learners to the supported TDS expression syntax for Tosca 15.2 and later. | M01 teaches theory, M02 setup, M03 create/register, M04 retrieve/update, M05 Expert and M06 the [additional repository API lesson](https://academy.tricentis.com/learn/learning-plans/78/tricentis-tosca-on-prem-product-consultant/courses/578/tricentis-tosca-deep-dive-managing-your-stateful-data-tds2/lessons/3067/additional-lesson). Product guidance uses modern expression syntax. |
| [AE1](https://academy.tricentis.com/learn/learning-plans/78/tricentis-tosca-on-prem-product-consultant/courses/564/tricentis-tosca-deep-dive-automating-beyond-web-applications-ae1) | 16 sections, 121 items. Tosca 16.0. TBox foundations, Excel, PDF, Mail, WinX and UIA, self-healing, custom controls, Standard Modules, image-based controls, Android, and a grand scenario. Vision AI and other hands-on cases are marked optional. | The engineering modules group the corresponding technologies. The advanced sources retain their historical exercise version. |
| [Tosca Mobile 1311](https://academy.tricentis.com/learn/learning-plans/78/tricentis-tosca-on-prem-product-consultant/courses/1311/getting-started-with-mobile-test-automation-with-tricentis-tosca-mobile) | 2 items, Tosca 2024.2. Installation, configuration, connection, scan and execution. | TMOB foundation includes a separate local preparation path for Android and iOS. |
| [Tosca Mobile 1408](https://academy.tricentis.com/learn/learning-plans/78/tricentis-tosca-on-prem-product-consultant/courses/1408/automating-mobile-apps-on-tma-with-tricentis-tosca-mobile) | 3 items, Tosca 2024.2. AVD integration with TMA, native/hybrid/web execution, dynamic capabilities and troubleshooting. | Applied material maps to the AVD and app-type lessons, device capabilities, reporting and troubleshooting. |
| [Tosca Mobile 1459](https://academy.tricentis.com/learn/learning-plans/78/tricentis-tosca-on-prem-product-consultant/courses/1459/handling-advanced-mobile-automation-use-cases-with-tricentis-tosca-mobile) | 2 items, Tosca 2024.2. Image-based testing, Module properties, Appium capabilities and parallel execution. | Advanced material maps to image identification and tuning, capabilities and orchestration. |

TDS1 and TDS2 also expose separate [TDS1 lesson transcript](https://academy.tricentis.com/learn/learning-plans/78/tricentis-tosca-on-prem-product-consultant/courses/577/tricentis-tosca-deep-dive-structuring-your-test-cases-and-test-data-tds1/lessons/6927/lessons-transcript) and [TDS2 full lesson transcript](https://academy.tricentis.com/learn/learning-plans/78/tricentis-tosca-on-prem-product-consultant/courses/578/tricentis-tosca-deep-dive-managing-your-stateful-data-tds2/lessons/3069/full-lesson-transcript) lesson records. The user supplied local copies of both transcripts and their workbooks. The follow-up below records the content comparison. The expanded syllabus exposed the titles of supporting videos, exercises, solutions and some course assessments. This does not establish their answer keys.

## Testim Product Consultant

The [Academy learning plan](https://academy.tricentis.com/learn/learning-plans/145/tricentis-testim-product-consultant) lists 32 learning courses plus a separate certification exam. The mobile course is optional in that plan. The outlines largely identify Testim 2.31.0, with Fundamentals identified as Testim 2023.02. Product documentation in Quilyn remains labeled separately for changes to menu names, supported step types and runner options.

| Quilyn | Official outline checked | Local teaching topic |
| --- | --- | --- |
| M00 | First codeless test | Record, save, validate and view results |
| M01 | Fundamentals | Reusable tests and shared groups |
| M02 | Editing tests | Test editing and step maintenance |
| M03 | Advanced customization | Conditions, data variation and step search |
| M04 | Advanced editing | Parameters, extracted values and waits |
| M05 | Test execution | Local and scheduled runs, Incognito and result views |
| M06 | Advanced management | Libraries, revisions and test plans |
| M07 | Validating steps | CSS, data-driven actions and custom checks |
| M08 | Excel-driven tests | File inputs, parameters and per-row checks |
| M09 | Loop validations | Repeated checks within one test |
| M10 | SMS messages and email service | Academy email-service context and distinct direct-provider pathway |
| M11 | Copilot with CLI actions | AI-assisted CLI steps and execution context |
| M12 | Copilot with custom actions | Code generation and browser custom actions |
| M13 | Auto Grouping | Repeated sequences and duplication levels |
| M14 | API testing | API steps in standalone and mixed test flows |
| M15 | Hooks | Preparation and cleanup at the appropriate scope |
| M16 | Results analysis | Runtime inspection, filtering and failure types |
| M17 | CLI | Setup and repeatable command-line runs |
| M18 | Cross-browser execution | Local Chrome, supported grids and configurations |
| M19 | Exports | Filtered Test Runs, Suite Runs and Test List CSVs |
| M20 | CI integration | Runner setup and test execution in CI |
| M21 | Azure DevOps and GitHub Actions | Pipeline execution, Boards reporting and after-test action |
| M22 | Integrations | CI and Jira/TTM result linkage |
| M23 | Recording around failures | Debug and insert newly recorded steps |
| M24 | Reporting | Historical metrics and report filters |
| M25 | CLI prerequisites | Runner installation requirements |
| M26 | Debugging | Inspect failed behavior during a controlled run |
| M27 | TestOps and debugging | Dashboard, Turbo Mode and recording evidence |
| M28 | Project management | CLI scaffolding, roles and project administration |
| M29 | REST API | Testim service API scope and authorized execution |
| M30 | Automating logins | Reusable login flow and state isolation |
| M31 | Mobile testing | Builds, devices, schedules, authoring modes and locators |

Nine Testim lesson or summary links were verified in the Academy player. Their local guides and feedback now distinguish Academy objectives from current product-documentation specifics. The CSV workflow distinction is taught in the study guide. All ten unresolved Testim question records and the mock forms retain their complete production wording, options and keys.

The outlines and available summaries establish what is taught. They do not independently establish official wording or grading for all ten earlier Testim comparisons. The Academy certification exam was not opened and no assessment was attempted. The earlier unresolved answer-key items remain pending where direct grading evidence is absent. Recorded Testim demonstrations, unsupported grading keys and live execution remain outside the verified scope.

## Transcript and workbook comparison

Local Academy reference material supplied by the user includes the TDS1 12.x lesson transcript, the TDS1 full workbook and four early exercise booklets, the TDS2 12.x full lesson transcript and the TDS2 workbook v2.0. Original PDFs and images stay outside the repository. Page numbers in the table are printed transcript pages, except for the TDS1 workbook scenario pages.

| Local module | Academy source | Result |
| --- | --- | --- |
| TDS1-M00 | TDS1 transcript pp. 4–6 | The lifecycle context and risk-based design fit the local roadmap. Current installation guidance stays versioned. |
| TDS1-M01 | TDS1 transcript pp. 7–10 | Matched hierarchy, frequency, damage and recalculation. Added a version distinction for Relative Weight and Contribution. |
| TDS1-M02 | TDS1 transcript pp. 11–12 | Matched nested Attributes and the recommended practice structure. Current BusinessRelevant behavior stays tied to product documentation. |
| TDS1-M03 | TDS1 transcript pp. 13–14 | Matched Character and Position and the distinction between expected invalid behavior and a failed test. |
| TDS1-M04 | TDS1 transcript pp. 15–17 | Matched all combinations, one-value coverage, pair coverage and straight-through expansion. The current guide keeps the choice tied to constraints. |
| TDS1-M05 | TDS1 transcript pp. 18–19 | Matched value filling, filtering and Attributes holding values without a separate Instance. |
| TDS1-M06 | TDS1 transcript pp. 20–21 | Compared manual, Attribute, Module and historical TestSheet extraction paths. Added current-version guidance for inspecting the resulting Class Reference and collection. |
| TDS1-M07 | TDS1 transcript p. 22 | Matched design links and physical execution evidence. |
| TDS1-M08 | TDS1 transcript p. 23 and workbook exercise 8 | Matched additional delivery alternatives, inapplicable conditions and propagation through parent levels. Updated the worked guidance and quiz explanation. |
| TDS1-M09 | TDS1 transcript pp. 24–25 | Matched reusable structure and Given–When–Then. Review and execution scope still depend on risk. |
| TDS1-M10 | TDS1 transcript pp. 26–27 and workbook exercise 10 | Matched selected-scope generation, sheet-level generation and completion after change. Added a before-and-after check. |
| TDS1-M11 | TDS1 full workbook pp. 55–57 | Verified the three scenarios and added their coverage decisions plus a separate original discount exercise with a worked solution. |
| TDS2-M00 | TDS2 transcript pp. 4–5 | Matched stateful data needs and how TDS differs from TestCase-Design. |
| TDS2-M01 | TDS2 transcript pp. 6–9 | Matched repositories, types, records, state and reuse. Independent examples focus on test dependencies. |
| TDS2-M02 | TDS2 transcript pp. 10–12 and workbook setup | Matched server setup, repository selection and TestCase configuration. The preparation track uses the supported configuration for the installed release. |
| TDS2-M03 | TDS2 transcript pp. 13–15 and workbook registration | Verified the historical default-alias example. Added registration-to-selection checks and preserved the distinction between an alias and a selection criterion. |
| TDS2-M04 | TDS2 transcript pp. 16–18 and workbook retrieval | Verified the customer-to-order-to-payment handoff. Added an explicit test that a failed order cannot be selected as ready. |
| TDS2-M05 | TDS2 transcript pp. 19–20 and workbook Exercise 04A | Matched reserved mutable data versus shared read-only inspection. Current Expert task names and lock behavior are version-specific. |
| TDS2-M06 | TDS2 transcript pp. 21–23 | Matched separate repository operations and an independent management-page check. The current lesson uses the installed API definition for methods and payloads. |

The only Testim image identified in the supplied Tosca folder is a Fundamentals completion badge. It establishes course completion and provides no graded feedback for the earlier ten Testim questions. Those question differences remain open where there is no direct assessment evidence.
