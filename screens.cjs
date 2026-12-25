const {chromium}=require('playwright');
const origin=process.argv[2]||'https://quilyn.pages.dev';
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
await Promise.all(JSON.parse(process.argv[3]||"[[320,568],[360,640],[412,800]]").map(async([width,height])=>{
const p=await b.newPage({viewport:{width,height},isMobile:width<861,hasTouch:width<861,reducedMotion:'reduce',serviceWorkers:'allow'});p.setDefaultTimeout(15000);
p.on('pageerror',e=>{process.exitCode=1;console.log('ERROR',width,e.message)});
const click=s=>p.locator(s).first().click();
async function scan(name){
await p.waitForTimeout(650);await p.evaluate(()=>document.fonts.ready);
const r=await p.evaluate(async()=>{
const doc=document.documentElement;
window.scrollTo(0,doc.scrollHeight);await new Promise(r=>setTimeout(r,80));
const dock=document.querySelector('.pa-nav');const menu=document.querySelector('.pa-sidebar.open');const bound=!menu&&dock&&dock.offsetHeight&&getComputedStyle(dock).position==='fixed'?dock.getBoundingClientRect().top:innerHeight;
const issues=[];if(doc.scrollWidth>innerWidth)issues.push('width '+doc.scrollWidth);
for(const el of document.querySelectorAll(menu?'.pa-sidebar.open :is(a,button)':'main a,main button,main input,main select,main h1,main h2,main h3,dialog[open] button,.pa-sidebar.open a')){
let {x,right,bottom,width:w,height:h}=el.getBoundingClientRect();if(w<3||h<3||!el.checkVisibility({checkVisibilityCSS:true}))continue;
if(x< -2||right>innerWidth+2||bottom>bound+2) issues.push((el.id||el.className||el.tagName)+' '+el.innerText?.slice(0,14)+' '+[x,right,bottom,bound].map(Math.round))
}
window.scrollTo(0,0);return [location.hash,issues.slice(0,5),document.querySelector('main')?.innerText.slice(0,32).replaceAll('\n',' ')]});
console.log(width,name,JSON.stringify(r));if(r[1].length)process.exitCode=1;if(false)await p.screenshot({path:'/tmp/qa-'+width+'-'+name.replaceAll('/','_')+'.png'});
}
try{
await p.goto(origin+'/#PSSA');await p.waitForSelector('.qh-call');for(const h of ['shelf','PSSA','modules/PSSA',...['overview','guide','pitfalls','quiz','recap'].map(a=>'PSSA/SSA-M01/'+a),'track/PSSA/review/progress','plan','plan/bookmarks','history','mistakes','library','updates','track/PSSA/mock/sets','track/PSSA/mock/sets/1']){await p.evaluate(h=>location.hash=h,h);if(h.endsWith('sets'))await p.waitForSelector('.examcard');if(h.endsWith('/1'))await p.waitForSelector('#mv-start');await scan(h)}
await click('#mv-start');await p.waitForSelector('#mv-questions .opt');await scan('attempt');await click('#mv-questions .opt input');await click('#mv-submitBtn2');await scan('confirm');await click('#mv-confirmOk');await p.waitForSelector('#mv-reviewBtn');await scan('result');await click('#mv-reviewBtn');await scan('walkthrough');
await p.goto(origin+'/#track/PSSA/review');await click('#rv-btn-start');await scan('session');const inputs=p.locator('#rv-session .opt input');for(let i=0;i<await inputs.count()&&!await p.locator('#rv-session .cbtn').first().isVisible();i++)await inputs.nth(i).check();await click('#rv-session .cbtn');await scan('graded');await click('#rv-btn-quit');await scan('summary');
await click('#paSearchBtn');await scan('search');await p.keyboard.press('Escape');await click('#paMenuToggle');await scan('menu');await click('#paSettingsBtn');await scan('settings');await p.goto(origin+'/learn/');await scan('reading');const l=await p.locator('main a[href*="/"]').first().getAttribute('href');await p.goto(new URL(l,p.url()).href);await scan('article');
}catch(e){process.exitCode=1;console.log('FAIL',width,p.url(),e.message.slice(0,350))}finally{await p.close()}
}))}finally{await b.close()}})()
