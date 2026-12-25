const {chromium}=require('playwright');
(async()=>{let b=await chromium.launch({channel:'chrome'});try{
let p=await b.newPage({reducedMotion:'reduce',deviceScaleFactor:1});p.setDefaultTimeout(20000);
await p.goto('https://quilyn.pages.dev/#TAPI');await p.waitForSelector('.qh-call');
for(const [hash,selector] of [['TAPI','.qh-panorama'],['track/TAPI/review','#rv-lobby .assessment-scene'],['track/TAPI/mock','#mv-lobby .assessment-scene'],['shelf','.volumes']]){
await p.evaluate(h=>location.hash=h,hash);if(hash==='shelf')await p.click('[data-view=shelf]');await p.waitForSelector(selector);await p.evaluate(()=>document.fonts.ready);
for(let [width,height] of [[768,640],[800,720],[820,740],[860,650],[961,602],[1680,680],[1024,512],[1366,550],[800,600],[1280,600],[1536,695],[1920,850],[2560,1080],[900,768],[1180,820],[1152,648],[1280,800],[1000,700],[2056,1170],[1366,768],[1280,720],[1024,600],[861,620],[1440,900],[1920,1080],[2560,1440],[3440,1440],[1024,1366],[768,1024],[412,800],[360,640],[320,568],[844,390]]){
await p.setViewportSize({width,height});await p.waitForTimeout(130);
let d=await p.evaluate(sel=>{window.scrollTo(0,0);let doc=document.documentElement;let el=document.querySelector(sel);
let targets=[...document.querySelectorAll('.qh-pin,.qh-call,.qh-station,.qh-camp-title a,.chapter-caption,.journey-links a,.assessment-scene button,.track-nav a,.flip-book,.continue .call,.volume')].filter(e=>e.offsetWidth);
let bad=targets.filter(e=>{let r=e.getBoundingClientRect();return !e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}).map(e=>e.className);
for(let e of targets){e.scrollIntoView({block:'center',behavior:'instant'});let r=e.getBoundingClientRect();if(!e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))throw Error('obscured '+location.hash+' '+innerWidth+' '+e.className)}window.scrollTo(0,0);return [doc.scrollWidth-doc.clientWidth,doc.scrollHeight-innerHeight,Math.round(innerHeight-document.querySelector('.qh-camp,.journey-links,.continue').getBoundingClientRect().bottom),el.offsetHeight,bad.join(',')]},selector);
console.log(hash,width,height,...d);if(d[0]>0 || (width>860 && (d[1] || d[2] || d[4])))throw Error('Layout mismatch '+hash+' '+width+' '+height+' '+d);
}}}finally{await b.close()}})()
