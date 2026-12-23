const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = 'https://quilyn.pages.dev/';
const release = process.env.QUILYN_RELEASE;
const source = (page, selector) => page.locator(selector).first();
const journal = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('quilyn_learning')).attempts);
const examSet = '#track/TAS1/mock/sets/1';
const savedKey = 'pegaMock_TAS1_Mock Exam 1';

async function waitForLiveRelease() {
  let observed;
  for (let attempt = 0; attempt < 36; attempt++) {
    try {
      const request = await fetch(origin + 'health.json?verification=' + release + '-' + attempt, {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (request.ok) {
        const health = await request.json();
        if (health.release === release) {
          assert.equal(health.environment, 'production');
          assert.equal(health.status, 'ok');
          console.log('Production fingerprint matches ' + health.release);
          return;
        }
        observed = health.release;
      }
    } catch (error) {
      observed = error.message;
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  assert.fail('Production release did not match ' + release + '. Observed ' + observed);
}

async function verifyLayout(browser, viewport) {
  const mobile = viewport.width < 600;
  const context = await browser.newContext({
    viewport, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.setDefaultTimeout(12000);
  try {
    await page.goto(origin);
    await source(page,'.flatlist a').waitFor();
    assert.equal(await page.evaluate(() => window.QuilynConfig.release), release);
    assert.equal(await source(page,'.library-title h1').innerText(),'Preparation tracks');
    assert.equal(await page.locator('.flatlist a').count(),12);
    assert.equal(await source(page,'.flatlist').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),mobile ? 1 : 3);
    const art = await page.locator('.flatlist .jacket').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).backgroundImage));
    assert.ok(art.slice(0,3).every(layer=>layer.includes('ql-books.webp')));
    assert.ok(art.slice(3).every(layer=>layer.includes('z-more.webp')));
    assert.equal(await source(page,'#paWorkspace').isVisible(),false);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), true);

    await source(page,'.view-select [data-view="shelf"]').click();
    await source(page,'.volume.front').waitFor();
    const arrow = await source(page,'.flip-book').boundingBox();
    assert.ok(Math.abs(arrow.width - 70.4) < 0.1);
    const first = await source(page,'.volume.front').getAttribute('href');
    await source(page,'[data-shift="1"]').click();
    assert.notEqual(await source(page,'.volume.front').getAttribute('href'),first);
    await source(page,'.view-select [data-view="list"]').click();

    const book = page.getByRole('link',{name:'Pega Senior System Architect'});
    if (mobile) await book.tap();
    else await book.click();
    await source(page,'.qh-camp-title a[href="#modules/PSSA"]').waitFor();
    assert.equal(new URL(page.url()).hash,'#PSSA');
    assert.match(await source(page,'.qh-scene').evaluate(el=>getComputedStyle(el).backgroundImage),/ql-ridge\.webp/);
    assert.equal(await source(page,'#paTrackStudy').getAttribute('aria-current'),'page');

    await source(page,'.qh-camp-title a[href="#modules/PSSA"]').click();
    await source(page,'#directory a[href="#PSSA/SSA-M01/overview"]').click();
    await source(page,'.chapter-line[href$="/guide"]').click();
    await source(page,'#v-guide').waitFor();
    assert.equal(await source(page,'#paTrackStudy').getAttribute('aria-current'),'location');

    await source(page,'#paNavReview').click();
    await source(page,'#rv-btn-start').waitFor();
    assert.equal(new URL(page.url()).hash,'#track/PSSA/review');
    assert.match(await source(page,'#rv-lobby .assessment-scene').evaluate(el=>getComputedStyle(el).backgroundImage),/z-land\.webp/);
    await source(page,'#rv-btn-start').click();
    await source(page,'#rv-session:not(.v-hide)').waitFor();
    assert.equal(await source(page,'#paWorkspace').isVisible(),false);
    await source(page,'#rv-session .opt input').check();
    const confidence = source(page,'#rv-session .cbtn');
    const inputs = page.locator('#rv-session .opt input');
    for(let i = 1; i < await inputs.count() && !await confidence.isVisible(); i++) await inputs.nth(i).check();
    await confidence.click();
    await source(page,'#rv-btn-quit').click();
    await source(page,'#paWorkspace').waitFor();

    await source(page,'#paNavMock').click();
    await source(page,'#mv-browse').waitFor();
    assert.equal(new URL(page.url()).hash,'#track/PSSA/mock');
    assert.match(await source(page,'#mv-lobby .assessment-scene').evaluate(el=>getComputedStyle(el).backgroundImage),/z-land\.webp/);
    await source(page,'#mv-browse').click();
    await source(page,'.examcard').click();
    await source(page,'#mv-start').waitFor();
    assert.equal(new URL(page.url()).hash,'#track/PSSA/mock/sets/1');

    await source(page,'#paMenuToggle').click();
    await page.getByRole('link',{name:'Change track'}).click();
    await source(page,'.flatlist').waitFor();
    assert.equal(await source(page,'#paNavHome').getAttribute('href'),'#PSSA');
    assert.deepEqual(errors,[]);
    console.log(`${viewport.width}×${viewport.height}: catalogue, Shelf, Study Path, module, graded Review, examination setup and mobile/desktop navigation passed`);
  } finally { await context.close(); }
}

async function verifyResume(browser, viewport) {
  const mobile = viewport.width < 600;
  const context = await browser.newContext({
    viewport, isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce',
  });
  const a = await context.newPage();
  const b = await context.newPage();
  a.setDefaultTimeout(12000);
  b.setDefaultTimeout(12000);
  try {
    await b.bringToFront();
    await b.goto(origin + examSet);
    await source(b,'#mv-simulation').check();
    await source(b,'#mv-start').click();
    await source(b,'#mv-questions .opt input').check();
    const draft = await b.evaluate(key=>JSON.parse(localStorage.getItem(key)), savedKey);
    assert.ok(draft.deadline && draft.attemptId);
    await a.bringToFront();
    await a.goto(origin + examSet);
    const stale = source(a,'#mv-start');
    assert.equal(await stale.innerText(),'Resume saved attempt');
    await b.bringToFront();
    await source(b,'#mv-submitBtn2').click();
    await source(b,'#mv-confirmOk').click();
    await source(b,'#mv-results:not(.v-hide)').waitFor();
    const final = await journal(b);
    assert.equal(final.length,1);
    assert.equal(final[0].id,draft.attemptId);
    assert.equal(final[0].status,'completed');
    assert.equal(final[0].rows[0].selected.length,1);

    await a.bringToFront();
    await stale.click();
    await source(a,'#mv-saved-exam-notice').waitFor();
    assert.equal(await source(a,'#mv-exam').isVisible(),false);
    assert.deepEqual(await journal(a),final);
    const link = '#history/' + encodeURIComponent(final[0].id);
    await a.goto(origin + '#CTFL');
    await source(a,'.qh-camp-title').waitFor();
    await a.goto(origin + link + '/');
    await a.getByRole('heading',{name:/Completed result/}).waitFor();
    assert.equal(new URL(a.url()).hash,link);
    assert.equal(await source(a,'#paNavMock').getAttribute('href'),'#track/TAS1/mock');
    assert.equal(await source(a,'#paNavMock').getAttribute('aria-current'),'location');
    console.log(`${viewport.width}×${viewport.height}: stale Resume left the single completed result intact and the result link kept its track`);
  } finally { await context.close(); }
}

(async()=>{
  assert.match(release,/^[a-f0-9]{40}$/);
  await waitForLiveRelease();
  const browser = await chromium.launch({channel:'chrome'});
  try {
    console.log('Google Chrome ' + browser.version());
    for(const viewport of [{width:1440,height:960},{width:390,height:844}]) {
      await verifyLayout(browser,viewport);
      await verifyResume(browser,viewport);
    }
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
