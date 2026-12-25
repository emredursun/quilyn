const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
for(const [width,height] of [[360,640],[375,667],[412,800],[393,766],[412,915],[360,740],[390,844],[320,568],[430,932],[768,1024],[1440,960]]){
const p=await b.newPage({viewport:{width,height},isMobile:width<861,hasTouch:true,serviceWorkers:'allow'});
await p.goto(process.argv[2]+'/#CTFL');await p.waitForSelector('.qh-camp',{timeout:15000});
await p.click('.qh-call:visible',{timeout:15000});await p.waitForTimeout(500);
for(const [hash,sel] of [['CTFL','.qh-camp'],['track/CTFL/review','#rv-lobby .journey-links'],['track/CTFL/mock','#mv-lobby .journey-links'],['shelf','.volumes']]){
await p.evaluate(h=>location.hash=h,hash);if(hash==='shelf')await p.click('[data-view=shelf]',{timeout:15000});
await p.waitForSelector(sel,{timeout:15000});await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(150);
console.log(width,hash,await p.evaluate(()=>[document.documentElement.scrollHeight,document.documentElement.scrollWidth,...Array.from(document.querySelectorAll('.pa-topbar,.track-workspace,.qh-panorama,.qh-camp,.assessment-scene,.journey-links,.library-title,.volumes,.continue,.pa-nav')).filter(e=>e.offsetHeight).map(e=>e.classList[0]+':'+Math.round(e.getBoundingClientRect().top)+'+'+e.offsetHeight)].join(' ')));
if(width>=360 && width<861)await p.evaluate(()=>{if(document.documentElement.scrollHeight>innerHeight+1)throw Error('initial overflow '+location.hash);});
await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await p.waitForTimeout(350);
if(width<861)await p.evaluate(sel=>{const el=document.querySelector(sel==='.volumes'?'.continue .call':sel),nav=document.querySelector('.pa-nav'); if(el.getBoundingClientRect().bottom>nav.getBoundingClientRect().top+1||document.documentElement.scrollWidth>innerWidth||sel==='.volumes'&&document.querySelector('.front').offsetWidth<100)throw Error('overflow '+location.hash);},sel);
if(process.argv[2].startsWith('http:') && (width===412||width===360)) await p.screenshot({path:'/tmp/q265-'+height+'-'+hash.split('/').pop()+'.png'});
}await p.close()}}finally{await b.close()}})()
