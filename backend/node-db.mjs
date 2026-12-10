import {DatabaseSync} from 'node:sqlite';
export function openDatabase(path=':memory:'){
  const db=new DatabaseSync(path);
  return {
    run:(query,...data)=>db.prepare(query).run(...data),
    get:(query,...data)=>db.prepare(query).get(...data),
    all:(query,...data)=>db.prepare(query).all(...data),
    close:()=>db.close()
  };
}
