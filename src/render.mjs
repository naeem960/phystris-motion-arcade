import {shapes} from './engine.mjs';
const themes={neon: ['','#37e6b4','#ffcd6a','#b386ff','#ff648a','#75dc72','#6ca7ff','#ff965c','#67718e'],ember:['','#ffae5e','#ffe185','#fc7794','#e44f60','#f9a68a','#a88ffc','#f48042','#786285'],ice:['','#5cffe8','#d3f2ff','#86a4ff','#f598df','#9ae8c9','#78cfff','#cabeff','#596592']};
export const themeNames={neon:'Neon',ember:'Ember',ice:'Glacier'};
let palette=themes.neon;
export function applyTheme(theme){palette=themes[theme]??themes.neon;}
export function renderer(canvas) {
  const ctx = canvas.getContext('2d');
  let unit = 26, width = 10, height = 20;
  function tile(x,y,id,ghost = false) {
    if (y<0) return;
    const bx=x*unit+2, by=y*unit+2, side=unit-4;
    ctx.strokeStyle = ctx.fillStyle = palette[id];
    if (ghost) {
      ctx.globalAlpha=.43; ctx.strokeRect(bx+.5,by+.5,side-1,side-1);ctx.globalAlpha=1;
      return;
    }
    ctx.fillRect(bx,by,side,side);
    ctx.fillStyle='#ffffff48';ctx.fillRect(bx+2,by+2,side-4,2);
    ctx.fillStyle='#070a253d';ctx.fillRect(bx+2,by+side-4,side-4,2);
    ctx.strokeStyle='#10132550';ctx.strokeRect(bx+3.5,by+5.5,side-7,side-10);
  }
  return {
    draw(game, flash = 0,progress = 0) {
      width=game.width; height=game.height;
      const size=Math.max(12,Math.round(canvas.clientWidth*(devicePixelRatio || 1)/width));
      if (size !== unit || canvas.width !== size*width || canvas.height !== size*height) {
        unit=size;canvas.width=unit*width;canvas.height=unit*height;
      }
      ctx.fillStyle='#0b0d19';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.strokeStyle='#1a1e30';ctx.beginPath();
      for(let x=1;x<width;x++){ctx.moveTo(x*unit+.5,0);ctx.lineTo(x*unit+.5,canvas.height);}
      for(let y=1;y<height;y++){ctx.moveTo(0,y*unit+.5);ctx.lineTo(canvas.width,y*unit+.5);}
      ctx.stroke();
      game.board.forEach((row,y)=>row.forEach((id,x)=>{if(id)tile(x,y,id);}));
      if(game.state==='playing'){
        const ghost=game.ghost();
        for(const [x,y] of ghost.cells)tile(x+ghost.x,y+ghost.y,ghost.id+1,true);
        const piece=game.piece;
        for(const [x,y] of piece.cells)tile(x+piece.x,y+piece.y,piece.id+1);
      }
      if (flash>0) {
        ctx.globalAlpha=flash;
        ctx.fillStyle='#a7ffe5';
        for(const row of game.cleared) {
          ctx.fillRect(0,row*unit,canvas.width,unit);
          for(let i=0;i<width*3;i++) {
            const x=(i+.5)*unit/3+Math.sin(i*17)*progress*unit*2;
            const y=(row+.5)*unit-Math.abs(Math.cos(i*13))*progress*unit*2.8;
            ctx.fillStyle=palette[1+i%7];ctx.fillRect(x,y,Math.max(2,unit*.12),Math.max(2,unit*.12));
          }
        }
        ctx.globalAlpha=1;
      }
    }
  };
}
export function preview(canvas,id) {
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if (id == null) return;
  const cells=shapes[id], right=Math.max(...cells.map(c=>c[0])), bottom=Math.max(...cells.map(c=>c[1]));
  const size=13, offsetX=(canvas.width-(right+1)*size)/2, offsetY=(canvas.height-(bottom+1)*size)/2;
  for(const [x,y] of cells) {
    ctx.fillStyle=palette[id+1];ctx.fillRect(offsetX+x*size+1,offsetY+y*size+1,size-2,size-2);
    ctx.fillStyle='#ffffff50';ctx.fillRect(offsetX+x*size+3,offsetY+y*size+3,size-6,1);
  }
}
