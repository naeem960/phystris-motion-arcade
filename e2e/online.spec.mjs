import {test,expect} from '@playwright/test';

test('two independent players create a room, compete, reconnect and rematch',async({browser,baseURL},info)=>{
  test.setTimeout(60000);
  const alpha=await browser.newContext({baseURL});
  const beta=await browser.newContext({baseURL});
  try{
    const a=await alpha.newPage(),b=await beta.newPage();
    await Promise.all([a.goto('/'),b.goto('/')]);
    await a.getByRole('button',{name:'Online',exact:true}).click();
    await a.getByRole('textbox',{name:'Guest name'}).fill('Alpha');
    await a.getByRole('button',{name:'Create room',exact:true}).click();
    await expect(a.locator('#room-info')).toHaveText(/Room [A-F0-9]{10}/);
    const code=(await a.locator('#room-info').textContent()).split(' ')[1];
    await b.goto('/?room='+code);
    await b.getByRole('button',{name:'Online',exact:true}).click();
    await b.getByRole('textbox',{name:'Guest name'}).fill('Beta');
    await expect(b.getByRole('textbox',{name:'Room code'})).toHaveValue(code);
    await b.getByRole('button',{name:'Join room'}).click();
    await expect(b.locator('#room-info')).toContainText('Alpha');
    await a.getByRole('button',{name:'Ready',exact:true}).click();
    await b.getByRole('button',{name:'Ready',exact:true}).click();
    await expect(a.locator('#overlay')).toBeHidden({timeout:12000});
    await expect(b.locator('#overlay')).toBeHidden({timeout:12000});
    await a.keyboard.press('Space');
    await expect(b.locator('#room-status')).not.toHaveText(/^0 pts/);
    await expect(b.getByLabel('Opponent playfield')).toBeVisible();
    await b.screenshot({path:info.outputPath('live-match.png'),fullPage:true});
    await b.reload();
    await b.getByRole('button',{name:'Online',exact:true}).click();
    await b.getByRole('button',{name:'Reconnect to room'}).click();
    await expect(b.locator('#overlay')).toBeHidden({timeout:12000});
    for(let i=0;i<18;i++){
      if(!(await a.locator('#overlay').isHidden()))break;
      await a.keyboard.press('Space');
      await a.waitForTimeout(130);
    }
    await expect(a.getByRole('heading',{name:'Defeat',exact:true})).toBeVisible({timeout:12000});
    await expect(b.getByRole('heading',{name:'Victory',exact:true})).toBeVisible({timeout:12000});
    await a.getByRole('button',{name:'Rematch',exact:true}).click();
    await b.getByRole('button',{name:'Rematch',exact:true}).click();
    await expect(a.locator('#overlay')).toBeHidden({timeout:12000});
    await expect(b.locator('#overlay')).toBeHidden({timeout:12000});
    await b.getByRole('button',{name:'Leave',exact:true}).click();
    await expect(a.getByRole('heading',{name:'Victory',exact:true})).toBeVisible({timeout:12000});
    await a.getByRole('button',{name:'Leave',exact:true}).click();
    await expect(a.getByRole('heading',{name:'Ready to play?'})).toBeVisible();
    let polls=0;
    a.on('request',request=>{if(request.url().endsWith('/api/room'))polls++;});
    await a.waitForTimeout(850);
    expect(polls).toBe(0);
  }finally{await Promise.all([alpha.close(),beta.close()]);}
});
