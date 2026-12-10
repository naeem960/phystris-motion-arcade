import {test,expect} from '@playwright/test';
test.use({serviceWorkers:'block'});
test('live pose readiness, practice actions, countdown and tracking recovery',async({page},info)=>{
  test.setTimeout(60000);
  await page.route('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@*/vision_bundle.mjs',route=>route.fulfill({
    contentType:'text/javascript',
    headers:{'access-control-allow-origin':'*'},
    body:`
      export const FilesetResolver={forVisionTasks:async()=>({})};
      export const PoseLandmarker={createFromOptions:async()=>({
        close(){},
        detectForVideo(){
          const action=window.testPose;
          if(action==='lost')return {landmarks:[]};
          const p=[];
          const shift=action==='left'?.17:action==='right'?-.17:0;
          const wrist=(index,x,y)=>{p[index]={x,y,visibility:1};};
          wrist(11,.61+shift,.40);wrist(12,.39+shift,.40);
          wrist(13,.66+shift,.51);wrist(14,.34+shift,.51);
          wrist(15,.65+shift,.65);wrist(16,.35+shift,.65);
          if(action==='ccw'||action==='drop')wrist(15,.65,.12);
          if(action==='cw'||action==='drop')wrist(16,.35,.12);
          if(action==='down'){wrist(15,.88,.40);wrist(16,.12,.40);}
          if(action==='hold'){wrist(15,.44,.51);wrist(16,.56,.51);}
          return {landmarks:[p]};
        }
      })};
    `
  }));
  await page.addInitScript(()=>{
    window.testPose='lost';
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
        if(stream.getTracks().every(track=>track.readyState==='ended')){clearInterval(timer);canvas.remove();return;}
        ctx.fillStyle=frame++%2?'#354858':'#425666';ctx.fillRect(0,0,320,240);
      },35);
      return stream;
    };
  });
  await page.goto('/');
  const canCapture=await page.evaluate(()=>typeof HTMLCanvasElement.prototype.captureStream==='function');
  test.skip(!canCapture,'This browser build does not expose canvas.captureStream for generated camera frames.');
  await page.setViewportSize({width:1366,height:850});
  await page.getByRole('button',{name:'Use camera',exact:true}).click();
  await expect(page.locator('#camera-state')).toHaveText('Camera live',{timeout:10000});
  await expect(page.locator('#tracking')).toContainText('Body not detected');
  await expect(page.locator('#pose-overlay')).toBeHidden();
  await expect(page.getByRole('button',{name:'Start Game',exact:true})).toBeHidden();
  await page.getByRole('button',{name:'Skip calibration',exact:true}).click();
  await expect(page.locator('#motion-readiness')).toHaveText('Waiting for a usable pose');
  await page.evaluate(()=>{window.testPose='neutral';});
  await expect(page.getByRole('heading',{name:'Ready to Play',exact:true})).toBeVisible({timeout:10000});
  await expect(page.locator('#overlay-label')).toHaveText('Calibration Complete');
  await expect(page.locator('#tracking')).toHaveText('Upper body detected.');
  await expect.poll(()=>page.locator('#pose-overlay').evaluate(canvas=>Array.from(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data).some(Boolean))).toBe(true);
  await page.screenshot({path:info.outputPath('calibration-ready.png'),fullPage:true});
  await page.evaluate(()=>{window.testPose='lost';});
  await expect(page.getByRole('button',{name:'Start Game',exact:true})).toBeDisabled();
  await expect(page.locator('#motion-readiness')).toContainText('body out of view');
  await page.evaluate(()=>{window.testPose='neutral';});
  await expect(page.getByRole('button',{name:'Start Game',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'Recalibrate',exact:true}).click();
  await expect(page.locator('#overlay-label')).toHaveText('Calibration Complete',{timeout:10000});
  await page.getByRole('button',{name:'Try gestures',exact:true}).click();
  await expect(page.getByText('Gesture Practice',{exact:true})).toBeVisible();
  const pixels=()=>page.locator('#board').evaluate(canvas=>canvas.toDataURL());
  for(const [action,name] of [['left','Move Left'],['right','Move Right'],['ccw','Rotate Left'],['cw','Rotate Right'],['down','Soft Drop'],['hold','Hold'],['drop','Hard Drop']]){
    await page.evaluate(()=>{window.testPose='neutral';});
    await page.waitForTimeout(460);
    const before=await pixels();
    await page.evaluate(value=>{window.testPose=value;},action);
    await expect(page.locator('#recognition')).toHaveText('Recognized: '+name);
    await expect.poll(pixels).not.toBe(before);
  }
  await expect(page.locator('#score')).not.toHaveText('000000');
  await page.screenshot({path:info.outputPath('gesture-practice.png'),fullPage:true});
  await page.setViewportSize({width:360,height:800});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const guide=page.locator('#gesture-reference');
  if(await guide.evaluate(details=>details.open))await guide.locator('summary').click();
  await page.screenshot({path:info.outputPath('gesture-practice-mobile.png'),fullPage:true});
  await guide.locator('summary').click();
  await expect(guide.getByText('Lean toward the left edge of the camera preview.')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({path:info.outputPath('gesture-guide-mobile.png'),fullPage:true});
  await guide.locator('summary').click();
  await page.evaluate(()=>{window.testPose='neutral';});
  await page.getByRole('button',{name:'Start Game',exact:true}).click();
  for(const number of ['3','2','1'])await expect(page.locator('#overlay-title')).toHaveText(number);
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#score')).toHaveText('000000');
  await page.evaluate(()=>{window.testPose='drop';});
  await expect(page.locator('#score')).not.toHaveText('000000');
  await page.locator('#gesture-reference summary').click();
  await expect(page.locator('#gesture-list')).toContainText('Lift both hands above your shoulders');
  await expect(page.locator('#overlay')).toBeHidden();
  await page.evaluate(()=>{window.testPose='lost';});
  await expect(page.getByRole('heading',{name:'Tracking paused'})).toBeVisible();
  await page.evaluate(()=>{window.testPose='neutral';});
  await expect(page.locator('#overlay')).toBeHidden({timeout:8000});
  await page.getByRole('button',{name:'Camera off',exact:true}).click();
  await expect(page.locator('#camera-state')).toHaveText('Camera off');
  expect(await page.locator('#video').evaluate(video=>video.srcObject)).toBeNull();
});
