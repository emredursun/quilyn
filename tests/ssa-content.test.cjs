const fs = require('fs');
const assert = require('assert');
const registry = JSON.parse(fs.readFileSync('data/registry.json', 'utf8'));
const track = registry.tracks.find((t) => t.trackId === 'PSSA');
assert(track, 'SSA track is registered');
assert.equal(
  Object.values(track.exam.blueprint).reduce((a, b) => a + b, 0),
  100,
);
const moduleIds = new Set();
const assessedModuleIds = new Set();
const questionIds = new Set();
const reviewLog = fs.readFileSync('docs/reports/pcssa-25-topics.md', 'utf8');
let topicCount = 0;
for (const meta of track.modules.filter((m) => m.ready !== false)) {
  assert(!moduleIds.has(meta.id), 'Unique module ID');
  moduleIds.add(meta.id);
  const data = JSON.parse(fs.readFileSync(meta.file, 'utf8'));
  assert.equal(data.moduleId, meta.id, 'Stable IDs for progress and SRS');
  assert.equal(data.examDomain, meta.examDomain);
  if (meta.examDomain) assessedModuleIds.add(meta.id);
  const sources = new Set(data.topics.map((t) => t.url));
  if (meta.examDomain) {
    topicCount += sources.size;
    assert.equal(sources.size, data.topics.length);
    for (const [index, topic] of data.topics.entries()) {
      const section = data.studyGuide.find((s) => s.sectionId === 'topic-' + (index + 1));
      assert.equal(section?.sectionTitle, topic.title);
      const elements = section.elements;
      const urls = elements.filter((e) => e.type === 'links').flatMap((e) => e.items.map((item) => item.url));
      assert.equal(new Set(urls).size, urls.length, 'Duplicate reference in ' + topic.title);
      assert(
        elements.some((e) => e.type === 'concept' && e.description),
        topic.title,
      );
      assert(
        elements.some((e) => e.type === 'links' && e.items.some((i) => i.url === topic.url)),
        topic.title,
      );
      assert(
        elements.some((e) => e.type === 'exercise' && e.prompt && e.solution),
        topic.title,
      );
      assert(
        elements.some((e) => ['table', 'list', 'steps'].includes(e.type)),
        topic.title,
      );
      assert(
        data.practiceQuiz.some((q) => q.sourceUrl === topic.url && q.lessonSection === section.sectionId),
        topic.title,
      );
      assert(reviewLog.includes(`| ${meta.id} | [${topic.title}](${topic.url}) |`), topic.title);
    }
  }
  assert(
    data.examPitfalls.length >= sources.size && data.examPitfalls.every((p) => p.trapDescription && p.bestPractice),
  );
  assert(data.quickRecap.length >= sources.size && data.quickRecap.every((r) => r.key && r.value));
  assert(data.studyGuide.length >= data.topics.length);
  for (const question of data.practiceQuiz) {
    assert(!questionIds.has(question.questionId), 'Unique SRS card ID');
    questionIds.add(question.questionId);
    assert(sources.has(question.sourceUrl), 'Question links to a module topic');
    const options = new Set(question.options.map((o) => o.id));
    assert.equal(options.size, question.options.length);
    assert(question.correctOptions.length > 0);
    assert.equal(new Set(question.correctOptions).size, question.correctOptions.length);
    assert(question.correctOptions.every((a) => options.has(a)));
    assert.equal(question.type, question.correctOptions.length === 1 ? 'single-select' : 'multi-select');
    assert(question.rationale);
    assert(question.hint === undefined || typeof question.hint === 'string');
  }
  for (const source of sources) {
    assert(
      data.practiceQuiz.some((q) => q.sourceUrl === source),
      'Each topic has retrieval practice',
    );
  }
}
assert.equal(topicCount, 69, 'All Academy topic links have lessons and practice');
console.log(`SSA content verified: ${moduleIds.size} modules, ${topicCount} topics, ${questionIds.size} questions.`);
assert.equal(assessedModuleIds.size, 25, 'All Academy-aligned SSA lessons remain available');
assert.equal(moduleIds.size, 26, 'The track also includes one applied review module');

const review = track.modules.find((m) => m.id === 'SSA-M26');
assert(review?.ready && review.examDomain === undefined, 'Applied review stays outside the mock blueprint');
const reviewData = JSON.parse(fs.readFileSync(review.file, 'utf8'));
for (const domain of Object.keys(track.exam.blueprint)) {
  const sectionId = domain.toLowerCase().replaceAll(' ', '-');
  assert(
    reviewData.studyGuide.some((section) => section.sectionId === sectionId),
    `Review covers ${domain}`,
  );
  const practice = reviewData.practiceQuiz.filter((q) => q.examDomain === domain);
  assert.equal(practice.length, 2, `Review has two scored decisions for ${domain}`);
  assert(
    practice.every((q) => q.lessonSection === sectionId),
    `Feedback points to ${domain}`,
  );
}
const offline = JSON.parse(fs.readFileSync('data/content-manifest.json', 'utf8')).tracks.find((t) => t.id === 'PSSA');
assert(
  track.modules.every((m) => offline.files.some((f) => f.path === m.file)),
  'All SSA lessons ship in the offline package',
);

const forms = JSON.parse(fs.readFileSync('data/mock-exams.json', 'utf8')).PSSA;
assert.equal(Object.keys(forms).length, 3);
const used = new Set();
for (const questions of Object.values(forms)) {
  assert.equal(questions.length, 60, 'Full exam length');
  const domains = {};
  const covered = new Set();
  for (const question of questions) {
    assert(questionIds.has(question.sourceQuestionId), 'Mock question lineage exists');
    assert(!used.has(question.sourceQuestionId), 'No repeat between forms');
    used.add(question.sourceQuestionId);
    assert(assessedModuleIds.has(question.sourceModuleId), 'Mock questions come from Academy-aligned lessons');
    covered.add(question.sourceModuleId);
    domains[question.d] = (domains[question.d] || 0) + 1;
  }
  assert.equal(covered.size, assessedModuleIds.size, 'Each form covers all Academy-aligned lessons');
  for (const [domain, percent] of Object.entries(track.exam.blueprint)) {
    assert.equal(domains[domain], (percent * 60) / 100, 'Blueprint matches official weighting');
  }
}
