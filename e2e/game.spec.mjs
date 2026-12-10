import {test,expect} from '@playwright/test';
const sizes=[[360,800],[390,844],[768,1024],[1366,768],[1920,1080]];
for(const [width,height] of sizes) test('ready and playable at '+width+' × '+height,async({page},info)=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width,height});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Ready to play?'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({path:info.outputPath('ready.png'),fullPage:true});
  await page.getByRole('button',{name:'Play now'}).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('button',{name:'Hard drop'}).click();
  await expect(page.locator('#score')).not.toHaveText('000000');
  await page.getByRole('button',{name:'Pause game'}).click();
  await expect(page.getByRole('heading',{name:'Paused',exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});
test('camera denial offers a playable fallback',async({page})=>{
  await page.addInitScript(()=>{const devices=navigator.mediaDevices ?? {};
    if (!navigator.mediaDevices) Object.defineProperty(navigator,'mediaDevices',{value:devices});
    devices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError');};});
  await page.goto('/');
  await page.getByRole('button',{name:'Use camera',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Camera unavailable'})).toBeVisible();
  await page.getByRole('button',{name:'Play now'}).click();
  await expect(page.locator('#overlay')).toBeHidden();
});
test('solo shell reloads offline after service worker activation',async({page,context})=>{

  await page.goto('/');
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading',{name:'Ready to play?'})).toBeVisible();
  await page.getByRole('button',{name:'Play now'}).click();
  await expect(page.locator('#overlay')).toBeHidden();
});
