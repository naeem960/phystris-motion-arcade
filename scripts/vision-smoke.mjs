import {chromium} from 'playwright';
const baseURL=process.argv[2] ?? 'http://127.0.0.1:43781';
const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try{
  const page=await browser.newPage({permissions:['camera'],viewport:{width:1366,height:768}});
  page.on('pageerror',error=>console.log('Page error:',error.message));
  page.on('requestfailed',request=>console.log('Failed request:',request.url(),request.failure()?.errorText));
  await page.goto(baseURL);
  await page.getByRole('button',{name:'Use camera',exact:true}).click();
  await page.waitForFunction(()=>/Body not detected|Partial body detected|Shoulders detected/.test(document.querySelector('#tracking').textContent),null,{timeout:45000});
  console.log('Real MediaPipe model processed Chromium-generated camera frames.');
  await page.getByRole('button',{name:'Play without camera'}).click();
  await page.locator('#overlay').waitFor({state:'hidden'});
  const timings=await page.evaluate(()=>new Promise(resolve=>{
    const frames=[];
    function tick(now){frames.push(now); if(frames.length<122)requestAnimationFrame(tick);else resolve(frames.slice(1).map((x,i)=>x-frames[i]));}
    requestAnimationFrame(tick);
  }));
  timings.sort((a,b)=>a-b);
  console.log(JSON.stringify({frames:timings.length,medianFrameMs:timings[60],p95FrameMs:timings[114]}));
}finally{await browser.close();}
