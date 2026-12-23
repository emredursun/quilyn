# PCSSA ’25 preparation coverage

Checked against Pega Academy on December 23, 2026. The [certification catalogue](https://academy.pega.com/certifications) lists the Senior System Architect ’25 mission and exam. The [mission](https://academy.pega.com/mission/senior-system-architect/v8) and the [exam page](https://academy.pega.com/exam/certified-pega-senior-system-architect-6) both specify Pega Platform ’25. `v8` identifies the Academy mission revision. The exam code is `PEGACPSSA25V1`, with 60 questions, 90 minutes, and a 70% passing score. A Pega System Architect certification is a prerequisite.

See the [topic review](pcssa-25-topics.md) for all 69 Academy sources and the corresponding practice decisions.

## Academy mission and Quilyn lessons

| Academy component | Quilyn modules | Academy status |
| --- | --- | --- |
| [Application Development Intermediate](https://academy.pega.com/mission/application-development-intermediate/v6/in/92306) | `SSA-M01`–`SSA-M06` | Required on the mission |
| [Case Management Intermediate](https://academy.pega.com/mission/case-management-intermediate/v7/in/92306) | `SSA-M07`–`SSA-M11` | Listed on the mission. Case Management accounts for 20% of the exam. |
| [Data and Integration Intermediate](https://academy.pega.com/mission/data-and-integration-intermediate/v7/in/92306) | `SSA-M12`–`SSA-M16` | Required on the mission |
| Nine modules on the [parent mission](https://academy.pega.com/mission/senior-system-architect/v8) | `SSA-M17`–`SSA-M25` | Access control and Background processing are marked required. |

**Mission review and applied practice** (`SSA-M26`) is a Quilyn module that brings the six exam domains together. Use it after the topic lessons to explain a design choice and check the outcome before taking the practice quiz. Examples use fictional cases and data. Where Academy shares a page across releases, the ’25 applicability governs this track.

Maintain the study notes and question feedback in the JSON files registered under `PSSA`, and the reviewed practice forms in `data/mock-exams.json`. The historical bootstrap scripts under `scripts/content/` exit if they would replace existing lessons or forms. Run `npm run manifest:content` after updating the registered content.

## Exam objectives by lesson

| Domain | Topics in Quilyn |
| --- | --- |
| Application Development · 30% | Class hierarchy, modular reuse, and application creation (`M01`). Rule resolution and availability (`M05`). Effects of circumstancing and single-variable versus multivariant rules (`M04`). Queue processors and job schedulers (`M21`). Activities and property-change automation (`M20`). Versioning and skimming (`M02`). Ruleset configuration and validation (`M03`). Migration with Product Rules (`M06`). |
| Case Management · 20% | Organization records, Work Groups, and Work Queues (`M11`). Parallel processing (`M08`). Case locking (`M09`). Flow Action pre- and post-processing (`M10`). SLA timing and urgency (`M07`). |
| Data and Integration · 20% | Pattern validation (`M13`). Keyed Data Pages (`M14`). Data exchange (`M15`). Connector errors (`M16`). Field Value Rules (`M12`). |
| User Experience · 5% | Portal design, Web Embed, Constellation SDKs and DX components, grouped fields in Views, and DX API requests and responses (`M25`). |
| System Administration · 15% | Performance measurement (`M22`). Debugging (`M24`). System and performance events in logs (`M23`). Application Settings purpose, configuration, and integration resource settings (`M19`). |
| Security · 10% | RBAC, ABAC, CBAC, and attachment categories (`M17`). Data encryption and auditing (`M18`). |

`M01`–`M25` refer to the corresponding `SSA-M` module IDs. This map indexes the 37 objectives listed by Pega Academy. The three 60-question Quilyn mock forms draw from the topic lessons. Their scores provide practice feedback, since learners may already have seen those questions during module practice.

## Pega Academy hands-on practice

The links below point to the 23 challenges listed across the mission and its embedded missions. Use the Academy exercise environment for the official tasks. Quilyn's lessons and questions are independently authored and can be studied offline.

| Mission area | Official challenges |
| --- | --- |
| Application Development Intermediate | [Skim a Ruleset](https://academy.pega.com/challenge/skimming-ruleset/v8/in/92306/92331), [configure application Rulesets](https://academy.pega.com/challenge/configuring-application-rulesets/v9/in/92306/92331), [circumstance on a single variable](https://academy.pega.com/challenge/circumstancing-rules-single-variable/v10/in/92306/92331), [circumstance on multiple variables](https://academy.pega.com/challenge/circumstancing-rules-multiple-variables/v10/in/92306/92331), [export an application](https://academy.pega.com/challenge/exporting-application/v10/in/92306/92331) |
| Case Management Intermediate | [Override Case urgency](https://academy.pega.com/challenge/overriding-case-urgency/v8/in/92306/92316), [configure parallel processing](https://academy.pega.com/challenge/configuring-parallel-processing/v9/in/92306/92316), [configure Case locking](https://academy.pega.com/challenge/configuring-case-locking/v7/in/92306/92316), [configure Flow Action post-processing](https://academy.pega.com/challenge/configuring-flow-action-post-processing/v9/in/92306/92316), [update Assignment routing](https://academy.pega.com/challenge/updating-assignment-routing/v9/in/92306/92316) |
| Data and Integration Intermediate | [Validate a data pattern](https://academy.pega.com/challenge/validating-data-against-pattern/v8/in/92336), [source a page property from a Keyed Data Page](https://academy.pega.com/challenge/sourcing-page-property-keyed-data-page/v9/in/92336), [create a SOAP connector](https://academy.pega.com/challenge/creating-soap-connector/v9/in/92336), [access a Pega application through the Pega API](https://academy.pega.com/challenge/accessing-pega-application-using-pega-api/v9/in/92336) |
| Parent mission · access control | [Apply ABAC](https://academy.pega.com/challenge/securing-application-using-attribute-based-access-control/v9/in/92306), [restrict dashboards with RBAC](https://academy.pega.com/challenge/using-rbac-manage-access-dashboards/v1/in/92306), [audit field changes](https://academy.pega.com/challenge/auditing-changes-value-fields/v9/in/92306) |
| Parent mission · automation and performance | [Act when a property changes](https://academy.pega.com/challenge/automating-actions-when-property-value-changes/v8/in/92306), [queue a background task](https://academy.pega.com/challenge/queuing-task-background-processing/v9/in/92306), [assess application performance](https://academy.pega.com/challenge/assessing-application-performance/v11/in/92306), [debug a Constellation application](https://academy.pega.com/challenge/debugging-constellation-applications/v3/in/92306) |
| Parent mission · user experience | [Blend Traditional UI and Constellation](https://academy.pega.com/challenge/blending-traditional-ui-and-constellation/v3/in/92306), [explore the DX API](https://academy.pega.com/challenge/exploring-dx-api/v3/in/92306) |
