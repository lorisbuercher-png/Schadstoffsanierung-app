import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const admin='00000000-0000-0000-0000-000000000001', foreman='00000000-0000-0000-0000-000000000002';
const org='10000000-0000-0000-0000-000000000001';
const sql=(f)=>readFileSync(new URL(`../supabase/migrations/${f}`,import.meta.url),'utf8');
test('v2: Vorarbeiter protokollieren vor Ort, jede Version bleibt unveränderbar erhalten',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
    create table public.organisationen(id uuid primary key);
    create table public.profile(id uuid primary key,organisation_id uuid,rolle text,aktiv boolean);
    create function public.meine_organisation_id() returns uuid language sql as $$select organisation_id from public.profile where id=auth.uid() and aktiv$$;
    insert into auth.users values('${admin}'),('${foreman}');
    insert into organisationen values('${org}');
    insert into profile values('${admin}','${org}','admin',true),('${foreman}','${org}','vorarbeiter',true);
    grant usage on schema auth to authenticated; grant select on public.profile to authenticated;`);
    await db.exec(sql('002_shared_app_records.sql'));
    await db.exec(sql('004_v2_baustellenordner.sql'));
    await db.exec(`set role authenticated; set app.uid='${admin}';`);
    const save=async(changes)=>(await db.query('select save_app_records($1,$2::jsonb) as result',[crypto.randomUUID(),JSON.stringify(changes)])).rows[0].result;
    const bs={id:'b1',nr:'1',name:'MFH',team:{va:true},tage:{}};
    await save([{key:'v2-bs-b1',value:JSON.stringify(bs),version:0},{key:'v2-stamm',value:'{}',version:0}]);
    await db.exec(`set app.uid='${foreman}';`);
    await save([{key:'v2-bs-b1',value:JSON.stringify({...bs,tage:{'2026-12-03':{journal:'ok'}}}),version:1}]);
    await assert.rejects(()=>save([{key:'v2-bs-b1',value:JSON.stringify({...bs,name:'anders'}),version:2}]),/FORBIDDEN/,'Kopfdaten');
    await assert.rejects(()=>save([{key:'v2-bs-b1',value:JSON.stringify({...bs,team:{}}),version:2}]),/FORBIDDEN/,'Team');
    await assert.rejects(()=>save([{key:'v2-bs-b2',value:JSON.stringify({id:'b2'}),version:0}]),/FORBIDDEN/,'Neue Baustelle');
    await assert.rejects(()=>save([{key:'v2-bs-b1',value:null,version:2}]),/FORBIDDEN/,'Löschen');
    await assert.rejects(()=>save([{key:'v2-stamm',value:'{"x":1}',version:1}]),/FORBIDDEN/,'Stammdaten');
    await assert.rejects(()=>db.query("select * from app_record_history"),/permission denied/,'Vorarbeiter sehen keine Historie direkt').catch(async()=>{
      assert.equal((await db.query("select * from app_record_history")).rows.length,0);
    });
    await db.exec(`set app.uid='${admin}';`);
    const h=(await db.query("select key,version from app_record_history order by id")).rows;
    assert.deepEqual(h.map(r=>`${r.key}@${r.version}`),['v2-bs-b1@1','v2-stamm@1','v2-bs-b1@2']);
    await assert.rejects(()=>db.exec("update app_record_history set value='x'"),/permission denied/);
    await assert.rejects(()=>db.exec("delete from app_record_history"),/permission denied/);
  } finally { await db.close(); }
});
