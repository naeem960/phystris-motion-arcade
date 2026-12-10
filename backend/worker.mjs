import {Arcade,respond} from './arcade.mjs';

export class ArcadeState {
  constructor(state) {
    const sql=state.storage.sql;
    this.arcade=new Arcade({run:(query,...args)=>sql.exec(query,...args),
      get:(query,...args)=>sql.exec(query,...args).toArray()[0],
      all:(query,...args)=>sql.exec(query,...args).toArray()});
  }
  fetch(request){return respond(this.arcade,request,request.headers.get('cf-connecting-ip')??'unknown');}
}
export default {
  fetch(request, env) {
    if(new URL(request.url).pathname.startsWith('/api/')){
      return env.ARCADE.getByName('phystris').fetch(request);
    }
    return env.ASSETS.fetch(request);
  }
};
