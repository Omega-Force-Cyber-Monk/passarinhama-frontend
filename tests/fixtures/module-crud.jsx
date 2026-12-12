import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {Provider} from 'react-redux';
import {BrowserRouter,Routes,Route,Link} from 'react-router-dom';
import {I18nProvider,useI18n} from '../../src/i18n';
import {AppToastProvider} from '../../src/components/ui/AppToastProvider';
import PermissionRoute from '../../src/components/PermissionRoute';
import Articles from '../../src/pages/Articles';
import Trainings from '../../src/pages/Trainings';
import TechnicoPro from '../../src/pages/TechnicoPro';
import Agenda from '../../src/pages/Agenda/Agenda';
import Forums from '../../src/pages/Forums';
import DocumentLibrary from '../../src/pages/DocumentLibrary';
import {store} from '../../src/redux/store';
import {apiSlice} from '../../src/redux/features/api/apiSlice';
import {setCredentials,sessionResolved} from '../../src/redux/features/auth/authSlice';
import {canAccessAdminPanel} from '../../src/redux/features/auth/permissionUtils';
import '../../src/index.css';

if(!['127.0.0.1','localhost'].includes(location.hostname))throw new Error('Local fixture only');
const features=['article','training','technicopro','event','forum','document'];
// Port 5182 is a focused deletion regression. This mock is not backend evidence.
const deletionFixture=location.port==='5182';
const dataKey=deletionFixture?'container-delete-fixture-data':'crud-fixture-data';
const scenarios={A:[1,0,0,0],B:[1,1,0,0],C:[1,0,1,0],D:[1,0,0,1],E:[1,1,1,1],F:[0,1,1,1],G:[1,1,1,1],H:[1,1,1,1],J:[1,1,1,1]};
let scenario=sessionStorage.getItem(deletionFixture?'delete-scenario':'crud-scenario')||(deletionFixture?'D':'E');
const profile=()=>({id:'fixture-member',first_name:'Disposable',last_name:'Ordinary member',role:'membre',status:scenario==='H'?'suspended':'active',is_deleted:scenario==='J',is_superuser:scenario==='G',
  permissions:features.map(feature=>Object.fromEntries([['feature',feature],...['can_view','can_create','can_edit','can_delete'].map((action,i)=>[action,!!scenarios[scenario][i]])])),user_permissions:[]});
const folder=(id,name,parent_id=null,can_upload=true)=>({id,name,parent_id,can_upload,color_code:'#F2C41E',document_count:0,children:[],created_at:'2026-12-12T00:00:00Z'});
const emptyForum=(id,name,count=0)=>({id,name,slug:id,description:'Disposable forum',forum_type:'general',author_name:null,thumbnail_url:null,topic_count:count,post_count:0,can_post:true,created_at:'2026-12-12T00:00:00Z'});
const initial={categories:Object.fromEntries(['article','training','technicopro','event'].map(feature=>[feature,[{id:`${feature}-category`,name:`${feature} fixture category`,description:'Disposable',color_code:'#F2C41E'}]])),
  forums:[emptyForum('forum-empty','Empty disposable forum'),emptyForum('forum-protected','Forum with protected topics',1)],
  folders:[{...folder('folder-root','Writable fixture folder'),children:[folder('folder-nested','Nested fixture folder','folder-root'),folder('folder-denied','Read only fixture folder','folder-root',false)]}],writes:[],counter:0};
if(deletionFixture){
  initial.folders=[folder('delete-empty','Empty deletion fixture'),{...folder('delete-root','Cascade deletion fixture'),children:[
    folder('delete-nested','Nested empty deletion fixture','delete-root'),
    {...folder('delete-documents','Folder with document','delete-root'),document_count:1},
    {...folder('delete-hidden','Restricted hidden descendant','delete-root',false),document_count:1},
  ]}];
  initial.forums=[emptyForum('forum-empty','Empty deletion forum'),{...emptyForum('forum-protected','Forum with topics and replies',1),post_count:2}];
  initial.documents=Object.fromEntries(['delete-documents','delete-hidden'].map(id=>[id,[{id:`file-${id}`,folder_id:id,original_name:`${id}.pdf`,mime_type:'application/pdf',file_type:'pdf',file_size:10,file_size_display:'10 B',created_at:'2026-12-12T00:00:00Z',uploaded_by:{id:'other-member',first_name:'Other',last_name:'Fixture'}}]]));
}
let data=JSON.parse(sessionStorage.getItem(dataKey)||'null')||initial;
let failNext=false,hold=false,releases=[],notify=()=>{},inspection='';
const errors=[];const originalError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' ').slice(0,200));originalError(...args);};
const persist=()=>sessionStorage.setItem(dataKey,JSON.stringify(data));
const paged=results=>({results,total:results.length,total_pages:1,page:1,page_size:100});
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const findFolder=(rows,id)=>{for(const row of rows){if(row.id===id)return row;const child=findFolder(row.children||[],id);if(child)return child;}return null;};
const visibleFolders=(rows,actor)=>rows.filter(row=>actor.is_superuser||row.id!=='delete-hidden').map(row=>({...row,children:visibleFolders(row.children||[],actor)}));
const removeFolder=(rows,id)=>rows.filter(row=>row.id!==id).map(row=>({...row,children:removeFolder(row.children||[],id)}));
const categories={'/articles/article-categories':'article','/trainings/training-categories':'training','/technicopro/technicopro-categories':'technicopro','/events/event-categories':'event'};
window.fetch=async input=>{
  const request=input instanceof Request?input:new Request(input),url=new URL(request.url),path=url.pathname.replace(/^\/fixture-api/,''),actor=profile();
  if(path==='/user/users/me')return json(actor);
  if(request.method==='GET'){
    if(hold)await new Promise(resolve=>releases.push(resolve));
    for(const [base,feature] of Object.entries(categories))if(path===base)return json(paged(data.categories[feature]));
    if(path==='/forums/forums')return json(paged(data.forums));
    if(path.endsWith('/pinned'))return json([]);
    if(path.match(/^\/forums\/forums\/[^/]+\/topics$/))return json(paged([]));
    if(path.startsWith('/forums/forums/')){const target=data.forums.find(row=>row.id===path.split('/')[3]);return target?json(target):json({detail:'Missing fixture forum'},404);}
    if(path==='/documents/documents/folders')return json(visibleFolders(data.folders,actor));
    if(path==='/documents/documents'){
      const target=findFolder(data.folders,url.searchParams.get('folder_id'));
      if(target?.id==='delete-hidden'&&!actor.is_superuser)return json({detail:'Restricted fixture folder'},403);
      const documents=data.documents?.[target?.id]||[];
      return target?json({folder:target,documents,total:documents.length}):json({detail:'Restricted fixture folder'},403);
    }
    if(path==='/events/events'||path==='/events/events/upcoming')return json([]);
    if(path==='/events/events/calendar-stats')return json({events_this_year:0});
    if(path==='/settings/admin/logs')return json({lines:[],size_bytes:0});
    return json(paged([]));
  }
  let body={};
  if(request.headers.get('Content-Type')?.includes('application/json'))body=await request.json();
  else if(request.headers.get('Content-Type')?.includes('multipart/form-data'))body=Object.fromEntries(await request.formData());
  else if(request.headers.get('Content-Type')?.includes('x-www-form-urlencoded'))body=Object.fromEntries(new URLSearchParams(await request.text()));
  const write={method:request.method,path,query:Object.fromEntries(url.searchParams),body,rejected:failNext};data.writes.push(write);persist();notify();
  if(failNext){failNext=false;return json({detail:'Disposable fixture rejection'},403);}
  if(!actor.is_superuser&&(!actor.permissions[0].can_view||actor.status!=='active'||actor.is_deleted))return json({detail:'Forbidden fixture actor'},403);
  const action=request.method==='POST'?'can_create':request.method==='DELETE'?'can_delete':'can_edit';
  if(!actor.is_superuser&&!actor.permissions[0][action])return json({detail:'Missing fixture action'},403);
  let result={};
  for(const [base,feature] of Object.entries(categories))if(path===base||path.startsWith(base+'/')){
    const rows=data.categories[feature],id=path.slice(base.length+1);
    if(request.method==='POST'){result={id:`${feature}-new-${++data.counter}`,...body};rows.push(result);}
    if(request.method==='PATCH'){result=rows.find(row=>row.id===id);Object.assign(result,body);}
    if(request.method==='DELETE')data.categories[feature]=rows.filter(row=>row.id!==id);
    persist();return json(result);
  }
  if(path==='/forums/forums'&&request.method==='POST'){result={...emptyForum(`forum-new-${++data.counter}`,url.searchParams.get('name')),...write.query};data.forums.push(result);}
  else if(path.startsWith('/forums/forums/')){
    const id=path.split('/')[3],target=data.forums.find(row=>row.id===id);
    if(request.method==='PATCH'){Object.assign(target,write.query);result=target;}
    if(request.method==='DELETE'){
      if(!actor.is_superuser&&(target.topic_count!==0||target.post_count!==0))return json({detail:'Protected descendants'},403);
      data.forums=data.forums.filter(row=>row.id!==id);
    }
  }else if(path==='/documents/documents/folders'&&request.method==='POST'){
    const parent=body.parent_id&&findFolder(data.folders,body.parent_id);
    if(parent&&!actor.is_superuser&&!parent.can_upload)return json({detail:'Parent upload denied'},403);
    result=folder(`folder-new-${++data.counter}`,body.name,body.parent_id||null);(parent?parent.children:data.folders).push(result);
  }else if(path.startsWith('/documents/documents/folders/')&&request.method==='PATCH'){
    result=findFolder(data.folders,path.split('/')[4]);Object.assign(result,body);
  }else if(deletionFixture&&path.startsWith('/documents/documents/folders/')&&request.method==='DELETE'){
    if(!actor.is_superuser)return json({detail:'Fixture cascade deletion requires verified backend policy'},403);
    const id=path.split('/')[4],target=findFolder(data.folders,id);
    const descendants=rows=>rows.flatMap(row=>[row.id,...descendants(row.children||[])]);
    for(const childId of target?descendants([target]):[])delete data.documents[childId];
    data.folders=removeFolder(data.folders,id);
  }else return json({detail:'Unsupported fixture write'},400);
  persist();return deletionFixture&&request.method==='DELETE'?new Response(null,{status:204}):json(result);
};
store.dispatch(setCredentials({access_token:'local-crud-fixture-token'}));
const publish=()=>{sessionStorage.setItem(deletionFixture?'delete-scenario':'crud-scenario',scenario);store.dispatch(sessionResolved({user:profile(),sessionVersion:store.getState().auth.sessionVersion}));};publish();
const refresh=()=>store.dispatch(apiSlice.util.invalidateTags(['ArticleCategory','TrainingCategory','TechnicoProCategory','EventCategory','Forum','Folder','Article']));

function Fixture(){
  const [,render]=useState(0),[target,setTarget]=useState(null);const {language,setLanguage}=useI18n();notify=()=>render(value=>value+1);
  useEffect(()=>{const update=()=>{const native=[...document.querySelectorAll('dialog[open]')].at(-1);setTarget(native||document.querySelector('[role="dialog"] .shared-modal-body'));};const observer=new MutationObserver(update);observer.observe(document.body,{childList:true,subtree:true});update();return()=>observer.disconnect();},[]);
  const controls=<aside style={{padding:8,background:'#fffbe6',border:'1px solid #555',fontSize:12}}><b>LOCAL DISPOSABLE API — ordinary actor ({scenario})</b>
    <div style={{display:'flex',flexWrap:'wrap',gap:12}}>{[['Articles','articles'],['Training','trainings'],['TechnicoPro','technicopro'],['Agenda','agenda'],['Forums','forums'],['Documents','documents']].map(([label,path])=><Link key={path} to={`/${path}`}>{label} fixture</Link>)}
    <label>Permission scenario <select aria-label="Permission scenario" value={scenario} onChange={event=>{scenario=event.target.value;publish();refresh();render(value=>value+1);}}>{Object.keys(scenarios).map(key=><option key={key}>{key}</option>)}</select></label>
    <button type="button" onClick={()=>setLanguage(language==='en'?'fr':'en')}>EN / FR</button><button type="button" onClick={()=>{failNext=true;}}>Reject next write</button>
    <button type="button" onClick={()=>{hold=true;refresh();}}>Hold refetch</button><button type="button" onClick={()=>{hold=false;releases.splice(0).forEach(resolve=>resolve());}}>Release refetch</button>
    <button type="button" onClick={()=>{inspection=JSON.stringify({scenario,viewport:{width:innerWidth,height:innerHeight},dialogs:[...document.querySelectorAll('dialog[open],[role="dialog"]')].map(dialog=>({title:dialog.querySelector('h2,h3')?.textContent,buttons:[...dialog.querySelectorAll('button')].map(button=>({label:button.getAttribute('aria-label')||button.textContent,disabled:button.matches(':disabled')})),inputs:[...dialog.querySelectorAll('input,textarea')].map(input=>({value:input.value,disabled:input.matches(':disabled')}))})),writes:data.writes,categories:data.categories,forums:data.forums,folders:data.folders,pending:releases.length,errors});render(value=>value+1);}}>Inspect DOM and requests</button></div>
    <pre style={{maxHeight:65,overflow:'auto',whiteSpace:'pre-wrap'}} aria-label="Fixture inspection">{inspection||`Writes ${data.writes.length}; latest ${JSON.stringify(data.writes.at(-1)||{})}`}</pre></aside>;
  const guarded=(feature,element)=><PermissionRoute feature={feature}>{element}</PermissionRoute>;
  return <>{target?createPortal(controls,target):controls}<Routes>
    <Route path="/articles" element={guarded('article',<Articles/>)} /><Route path="/trainings" element={guarded('training',<Trainings/>)} /><Route path="/technicopro" element={guarded('technicopro',<TechnicoPro/>)} /><Route path="/agenda" element={guarded('event',<Agenda/>)} />
    {['/forums','/forums/:forumId','/forums/:forumId/topics/:topicId'].map(path=><Route key={path} path={path} element={guarded('forum',<Forums/>)} />)}
    {['/documents','/documents/folder/:folderId'].map(path=><Route key={path} path={path} element={guarded('document',<DocumentLibrary/>)} />)}
    <Route path="/admin" element={<PermissionRoute allow={canAccessAdminPanel}><p>Fixture admin only</p></PermissionRoute>} /><Route path="*" element={<p>Select a fixture module</p>}/>
  </Routes></>;
}
createRoot(document.getElementById('root')).render(<Provider store={store}><I18nProvider><AppToastProvider><BrowserRouter><Fixture/></BrowserRouter></AppToastProvider></I18nProvider></Provider>);
