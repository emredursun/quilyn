// Source-checked release corrections. Old content remains recoverable verbatim.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const file = 'data/mock-exams.json',
  bank = JSON.parse(readFileSync(file));
const original = JSON.parse(
  execFileSync('git', ['show', 'e1a36781390eaccf1458d26d55b7a42884f5c979:' + file], { encoding: 'utf8' }),
);
function revise(track, name, index, edit) {
  const q = bank[track][name][index];
  // Every Testim question named below was replaced with an original one in 2026-12.
  if (track === 'TESTIM' || q.answerReviewVersion === 1) return;
  q.previousQuestion = original[track][name][index];
  edit(q);
  q.answerReviewVersion = 1;
}
revise('PSA', 'Mock Exam 3', 19, (q) => {
  q.q =
    'A Data Page has a live REST source and a simulated source for testing. Which TWO statements describe how conditional sourcing selects the source to query?';
  q.r =
    'Conditional sourcing tests sources in configured order and uses the first true condition. The final Otherwise source supplies the fallback. Refresh strategy controls when cached content is reloaded; it is a separate concern from which conditional source is selected.';
  q.src = 'https://academy.pega.com/topic/data-sources/v1';
});
for (const [name, index] of [
  ['Mock Exam 2', 29],
  ['Mock Exam 6', 54],
])
  revise('TESTIM', name, index, (q) => {
    const order = q.previousOrder || q.o.map((_, i) => i);
    const texts = [
      'The Users screen lists teammates assigned to the current project',
      'The Users screen hides every other teammate assigned to the project',
      'Insights reports provide information about team activity within the project',
      'An external project-management integration is required to inspect built-in project activity',
    ];
    q.q = 'Which TWO built-in Testim areas help inspect project membership and team activity?';
    q.o = order.map((i) => texts[i]);
    q.a = [order.indexOf(0), order.indexOf(2)].sort((a, b) => a - b);
    q.r =
      'Project users management lists assigned teammates. Insights reports and the TestOps Dashboard provide project/team activity information, subject to permissions and plan availability. An external project-management integration is not required for those built-in views.';
    q.src = 'https://docs.tricentis.com/testim/content/administration/project-user-management.htm';
  });
for (const [name, index] of [
  ['Mock Exam 3', 9],
  ['Mock Exam 6', 37],
])
  revise('TESTIM', name, index, (q) => {
    q.q =
      'Which TWO offered values are NOT Testim Test Library management statuses in the documented Draft / Evaluating / Active / Quarantine status model?';
    q.r =
      'The documented management statuses are Draft, Evaluating, Active and Quarantine. Failed describes an execution outcome, and Archived is not one of those four management statuses. Both offered values must be selected.';
    q.src = 'https://docs.tricentis.com/testim/content/testops/testops-management/test-status.htm';
  });
revise('TAPI', 'Mock Exam 6', 0, (q) => {
  q.q =
    'For a SOAP request-response exchange using the SOAP HTTP binding, how does method usage compare with a REST API that exposes multiple HTTP methods?';
  q.o[q.a[0]] = 'The SOAP request-response binding uses POST; a REST API can expose GET, POST, PUT and DELETE methods';
  q.r =
    'The SOAP request-response HTTP binding uses POST. This is not a universal ban on other SOAP HTTP usage: SOAP 1.2 also defines a response-only exchange using GET. REST APIs can expose multiple HTTP methods according to their resource interface.';
  q.src = 'https://www.w3.org/TR/soap12-part0/';
});
writeFileSync(file, JSON.stringify(bank, null, 2) + '\n');
console.log('Reviewed six mock rows in five banks; original question snapshots retained.');
