import {test,expect} from '@playwright/test';
test.use({serviceWorkers:'block'});
test('synthetic camera calibrates, controls pieces and recovers after tracking loss',async({page})=>{
  await page.route('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@*/vision_bundle.mjs',route=>route.fulfill({
    contentType:'text/javascript',
    headers:{'access-control-allow-origin':'*'},
    body:`
      export const FilesetResolver={forVisionTasks:async()=>({})};
      export const PoseLandmarker={createFromOptions:async()=>({
        close(){},
        detectForVideo(){
          if(window.testPose==='lost')return {landmarks:[]};
          const p=[];
          p[11]={x:.61,y:.40,visibility:1};p[12]={x:.39,y:.40,visibility:1};
          const handY=window.testPose==='drop'?.12:.65;
          p[15]={x:.65,y:handY,visibility:1};p[16]={x:.35,y:handY,visibility:1};
          return {landmarks:[p]};
        }
      })};
    `
  }));
  await page.addInitScript(()=>{
    const devices=navigator.mediaDevices ?? {};
    if (!navigator.mediaDevices) Object.defineProperty(navigator,'mediaDevices',{value:devices});
    devices.getUserMedia=async()=>{
      const canvas=document.createElement('canvas');
      canvas.width=320;canvas.height=240;
      const ctx=canvas.getContext('2d');
      document.body.append(canvas);
      canvas.style.cssText='position:fixed;left:-400px;top:0';
      const stream=canvas.captureStream(28);
      let frame=0;
      const timer=setInterval(()=>{
        if(stream.getTracks().every(track=>track.readyState==='ended')) {clearInterval(timer);canvas.remove();return;}
        ctx.fillStyle=frame++%2?'#ddd':'#aaa';ctx.fillRect(0,0,320,240);
      },35);
      return stream;
    };
  });
  await page.goto('/');
  const canCapture=await page.evaluate(()=>typeof HTMLCanvasElement.prototype.captureStream==='function');
  test.skip(!canCapture,'This browser build does not expose canvas.captureStream for generated camera frames.');
  await page.getByRole('button',{name:'Use camera',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Motion controls ready'})).toBeVisible({timeout:10000}).catch(async error=>{
    console.log(await page.locator('#video').evaluate(v=>({time:v.currentTime,state:v.readyState,paused:v.paused,width:v.videoWidth,status:document.querySelector('#tracking').textContent})));
    throw error;
  });
  await page.getByRole('button',{name:'Start motion game'}).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.evaluate(()=>{window.testPose='drop';});
  await expect(page.locator('#score')).not.toHaveText('000000');
  await page.evaluate(()=>{window.testPose='lost';});
  await expect(page.getByRole('heading',{name:'Tracking paused'})).toBeVisible();
  await page.evaluate(()=>{window.testPose='neutral';});
  await expect(page.locator('#overlay')).toBeHidden();
  await page.getByRole('button',{name:'Camera off',exact:true}).click();
  await expect(page.locator('#tracking')).toHaveText('Camera off');
  expect(await page.locator('#video').evaluate(video=>video.srcObject)).toBeNull();
});
