const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync('supabase-db.js','utf8');
function setup(failure){
  const started=[],pending=[];
  const client={from(table){let homepage=false;const q={select(){return q},order(){return q},eq(){homepage=true;return q},like(){return q},maybeSingle(){return q},then(resolve,reject){
    const key=homepage?'homepage':table;
    started.push(key);
    return new Promise(done=>pending.push(()=>done(key===failure?{data:null,error:new Error(key)}:{data:homepage?{settings:{theme:'test'}}:table==='site_settings'?[{id:'event-order:2026-10-22',settings:{eventIds:['e']}}]:[{id:table,award_id:'awards'}],error:null}))).then(resolve,reject);
  }};return q}};
  const c=vm.createContext({window:{SUPABASE_CONFIG:{url:'test',publishableKey:'test'},supabase:{createClient:()=>client}}});
  vm.runInContext(source,c);
  async function finish(p){for(let i=0;i<30;i++){await new Promise(setImmediate);pending.splice(0).forEach(done=>done());}return p;}
  return {load:c.window.auausaveDB.load,started,finish};
}
test('all eleven reads start before any response; mapping and order survive',async()=>{
  const s=setup(),p=s.load();
  await new Promise(setImmediate);
  const count=s.started.length;
  const r=await s.finish(p);
  assert.equal(count,11);
  for(const key of ['artists','events','awards','presenters','videos'])assert.equal(r[key].length,1);
  assert.equal(r.awards[0].sectionAssignments.length,1);
  assert.equal(r.masterData.series.length,1);
  assert.equal(r.siteSettings.theme,'test');
  assert.deepEqual(Array.from(r.eventOrderByDate['2026-10-22']),['e']);
});
for(const key of ['award_sections','award_section_assignments','homepage'])test(`${key} retains fallback`,async()=>{
  const s=setup(key),r=await s.finish(s.load());
  assert.equal(JSON.stringify(key==='homepage'?r.siteSettings:r[key]),key==='homepage'?'{}':'[]');
});
for(const key of ['artists','events','awards','presenters','videos','event_types','series','site_settings'])test(`${key} error rejects load`,async()=>{
  const s=setup(key),p=s.load();
  const check=assert.rejects(p,new RegExp(key));
  await s.finish(check);
});

test('award subtitles load, save as trimmed text, clear as null, and survive a legacy snapshot', async()=>{
  const rows=new Map([
    ['awards',[{id:'legacy',title:'Old award'},{id:'featured',title:'Award',subtitle:'Existing subtitle'}]],
    ['site_settings',[{id:'homepage',settings:{}}]],
  ]);
  const client={from(table){
    let predicate=()=>true;
    let single=false;
    let result=()=>({data:(rows.get(table)||[]).filter(predicate),error:null});
    const query={
      select(){return query},
      order(){return query},
      eq(key,value){predicate=row=>row[key]===value;return query},
      like(key,value){predicate=row=>row[key]?.startsWith(value.slice(0,-1));return query},
      maybeSingle(){single=true;return query},
      upsert(values){
        const current=rows.get(table)||[];
        for(const value of [].concat(values)){
          const index=current.findIndex(row=>row.id===value.id);
          if(index===-1)current.push(value);
          else current[index]={...current[index],...value};
        }
        rows.set(table,current);
        result=()=>({data:null,error:null});
        return query;
      },
      then(resolve,reject){
        const value=result();
        if(single)value.data=value.data[0]??null;
        return Promise.resolve(value).then(resolve,reject);
      },
    };
    return query;
  }};
  const context=vm.createContext({window:{SUPABASE_CONFIG:{url:'test',publishableKey:'test'},supabase:{createClient:()=>client}}});
  vm.runInContext(source,context);
  const db=context.window.auausaveDB;
  const snapshot=await db.load();
  assert.equal(snapshot.awards[0].subtitle,null);
  assert.equal(snapshot.awards[1].subtitle,'Existing subtitle');
  delete snapshot.awards[1].subtitle;
  snapshot.awards[0].subtitle='  ซีรีส์เรื่อง Mr. Fanboy  ';
  await db.save(snapshot);
  assert.equal(rows.get('awards')[0].subtitle,'ซีรีส์เรื่อง Mr. Fanboy');
  assert.equal(rows.get('awards')[1].subtitle,'Existing subtitle');
  const reloaded=await db.load();
  reloaded.awards[0].subtitle=null;
  await db.save(reloaded);
  assert.equal(rows.get('awards')[0].subtitle,null);
});
