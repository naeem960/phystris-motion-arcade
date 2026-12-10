import {test,expect} from '@playwright/test';

test('friend video requires consent from both peers and stops on withdrawal',async({browser,baseURL,browserName},info)=>{
  test.skip(browserName!=='chromium','Generated WebRTC media fixture uses Chromium.');
  const users=await Promise.all([browser.newContext({baseURL}),browser.newContext({baseURL})]);
  try{
    for(const user of users)await user.addInitScript(()=>{
      navigator.mediaDevices.getUserMedia=async()=>{
        const canvas=document.createElement('canvas');
        canvas.width=160;canvas.height=120;
        canvas.style.cssText='position:fixed;top:-500px';document.body.append(canvas);
        const ctx=canvas.getContext('2d'), stream=canvas.captureStream(15);
        const audio=new AudioContext(),dest=audio.createMediaStreamDestination();
        stream.addTrack(dest.stream.getAudioTracks()[0]);
        let color=false;
        const timer=setInterval(()=>{
          if(stream.getVideoTracks()[0].readyState==='ended'){
            clearInterval(timer);canvas.remove();audio.close().catch(()=>{});return;
          }
          color=!color;ctx.fillStyle=color?'#268694':'#55458c';ctx.fillRect(0,0,160,120);
        },65);
        return stream;
      };
    });
    const [a,b]=await Promise.all(users.map(user=>user.newPage()));
    await a.goto('/');
    await a.getByRole('button',{name:'Online',exact:true}).click();
    await a.getByRole('button',{name:'Create video room',exact:true}).click();
    await expect(a.locator('#room-info')).toHaveText(/Room [A-F0-9]{10}/);
    const code=(await a.locator('#room-info').textContent()).split(' ')[1];
    await b.goto('/?room='+code);
    await b.getByRole('button',{name:'Online',exact:true}).click();
    await b.getByRole('button',{name:'Join room'}).click();
    await a.getByRole('button',{name:'Share camera'}).click();
    await expect(a.locator('#outgoing')).toBeVisible();
    expect(await a.locator('#incoming').evaluate(video=>video.srcObject===null)).toBe(true);
    expect(await a.locator('#outgoing').evaluate(video=>video.srcObject.getAudioTracks()[0].enabled)).toBe(false);
    await b.getByRole('button',{name:'Share camera'}).click();
    for(const page of [a,b]){
      await expect.poll(()=>page.locator('#incoming').evaluate(video=>!!video.srcObject?.getVideoTracks().length),{timeout:18000}).toBe(true);
    }
    await a.getByRole('button',{name:'Mute camera',exact:true}).click();
    expect(await a.locator('#outgoing').evaluate(video=>video.srcObject.getVideoTracks()[0].enabled)).toBe(false);
    await a.getByRole('button',{name:'Unmute microphone',exact:true}).click();
    expect(await a.locator('#outgoing').evaluate(video=>video.srcObject.getAudioTracks()[0].enabled)).toBe(true);
    await a.screenshot({path:info.outputPath('friend-room.png'),fullPage:true});
    await a.getByRole('button',{name:'Stop sharing',exact:true}).click();
    await expect.poll(()=>b.locator('#incoming').evaluate(video=>video.srcObject===null)).toBe(true);
    expect(await a.locator('#outgoing').evaluate(video=>video.srcObject===null)).toBe(true);
  }finally{
    await Promise.all(users.map(user=>user.close()));
  }
});
