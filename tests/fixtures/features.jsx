// Test-only API transport: never forward any request to a live service.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { I18nProvider } from '../../src/i18n';
import { AppToastProvider } from '../../src/components/ui/AppToastProvider';
import { store } from '../../src/redux/store';
import { setCredentials, sessionResolved } from '../../src/redux/features/auth/authSlice';
import { apiSlice } from '../../src/redux/features/api/apiSlice';
import { PERMISSION_FEATURES } from '../../src/redux/features/auth/permissionUtils';
import '../../src/index.css';
if (location.hostname !== '127.0.0.1') throw new Error('Local fixture only');
const permissions=PERMISSION_FEATURES.map(feature=>({feature,can_view:true,can_create:true,can_edit:true,can_delete:true}));
let actor={id:'fixture-admin',first_name:'Test',last_name:'Administrator',role:'fixture',status:'active',is_deleted:false,is_superuser:true,permissions,user_permissions:[]};
let logMode='lines',profileGate=false,releaseProfiles=[],update=()=>{};
const requests=[];
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const result=(type,id,extra={})=>({index:0,score:1,type,id,title:`${type==='articles'?'Architecture et façade':'Copropriété'} ${id}`,snippet:'Un extrait de recherche clair et lisible.',created_at:'2026-12-01T12:00:00Z',extra,matched_fields:['title']});
const rows=[...Array.from({length:25},(_,i)=>result('articles',`article-${i+1}`)),result('forums','forum-1'),result('forum_topics','topic-1',{forum_id:'forum-1'}),result('forum_posts','post-1',{forum_id:'forum-1',topic_id:'topic-1'}),result('documents','file-1',{folder_id:'folder-1'}),result('document_folders','folder-1'),result('agenda','event-1'),result('trainings','training-1'),result('technicopro','tech-1'),result('documents','withheld-name',{can_view:false,folder_id:'private'})];
const people={
  'member-a':{id:'member-a',first_name:'Alice',last_name:'Example',initials:'AE',avatar_url:'http://127.0.0.1:5179/logo.png',email:'alice@example.test',phone:'+33 1 23 45 67 89',city:'Paris',country:'France',is_online:true},
  'member-b':{id:'member-b',first_name:'Benoît',last_name:'Example',initials:'BE',avatar_url:null,email:null,phone:null,city:null,is_online:true},
};
window.fetch=async input=>{
  const req=input instanceof Request?input:new Request(input),url=new URL(req.url),path=url.pathname.replace(/^\/fixture-api/,'');
  if(req.method!=='GET')return json({detail:'Writes are disabled in this fixture'},403);
  requests.push(path+url.search);update();
  if(path==='/user/users/me')return json(actor);
  if(path==='/home/')return url.searchParams.get('q')==='error'?json({detail:'Test search service unavailable'},500):json({results:url.searchParams.get('q')==='empty'?[]:rows,meta:{query:url.searchParams.get('q'),limit:Number(url.searchParams.get('limit')),total_results:999,totals_by_type:{}}});
  if(path==='/user/users/online')return json({count:2,users:Object.values(people)});
  if(path.startsWith('/user/users/')&&people[path.split('/').at(-1)]){
    if(profileGate)await new Promise(resolve=>releaseProfiles.push(resolve));
    return json({...people[path.split('/').at(-1)],role:'fixture',status:'active',permissions,user_permissions:[]});
  }
  if(path==='/settings/admin/logs')return logMode==='error'?json({detail:'Test log service unavailable'},500):json({title:'Logs',lines:logMode==='empty'?[]:['Safe test log line','<script>unsafe()</script> password=secret-fixture Authorization: Bearer token-fixture'],size_bytes:180,updated_at:'2026-12-02T08:00:00Z',downloadable:false});
  if(path==='/user/users')return json({results:[],total:0,total_pages:1,counts:{all:0,active:0,pending:0,suspended:0,archived:0}});
  if(path==='/user/roles')return json([]);
  if(path==='/events/events/calendar-stats')return json({events_this_year:26});
  return json({results:[],total:0,total_pages:1,page:1,page_size:20});
};
store.dispatch(setCredentials({access_token:'local-test-token'}));
store.dispatch(sessionResolved({user:actor,sessionVersion:store.getState().auth.sessionVersion}));
const {router}=await import('../../src/routes');
function Controls(){const[,render]=useState(0);update=()=>render(value=>value+1);return <details className="fixed bottom-2 right-2 z-[100] max-w-md rounded-xl border bg-white p-2 text-xs shadow"><summary>Local QA controls — test API only</summary><div className="flex flex-wrap gap-3 p-2">{['lines','empty','error'].map(mode=><button key={mode} onClick={()=>{logMode=mode;store.dispatch(apiSlice.util.invalidateTags([{type:'Admin',id:'SYSTEM_LOGS'}]));}}>Logs {mode}</button>)}<button onClick={()=>{actor={...actor,is_superuser:false,permissions:permissions.filter(row=>row.feature==='article')};store.dispatch(sessionResolved({user:actor,sessionVersion:store.getState().auth.sessionVersion}));}}>Articles only</button><button onClick={()=>{actor={...actor,is_superuser:true,permissions};store.dispatch(sessionResolved({user:actor,sessionVersion:store.getState().auth.sessionVersion}));}}>Restore admin</button><button onClick={()=>{profileGate=true;}}>Hold profiles</button><button onClick={()=>{profileGate=false;releaseProfiles.splice(0).forEach(resolve=>resolve());}}>Release profiles</button></div><pre className="max-h-24 overflow-auto">{requests.join('\n')}</pre></details>;}
createRoot(document.getElementById('root')).render(<Provider store={store}><I18nProvider><AppToastProvider><RouterProvider router={router}/><Controls/></AppToastProvider></I18nProvider></Provider>);
