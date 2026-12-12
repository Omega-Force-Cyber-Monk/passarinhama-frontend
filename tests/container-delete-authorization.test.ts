// Frontend regression tests only. A mocked 204 cannot establish backend safety.
import assert from 'node:assert/strict';
import test from 'node:test';
import { canDeleteFolder, canManageForum } from '../src/redux/features/auth/resourceAuthorization';

const storage = new Map<string,string>();
globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key,value) => {storage.set(key,value);}, removeItem: key => {storage.delete(key);} } as Storage;
const {store} = await import('../src/redux/store');
const {apiSlice: api} = await import('../src/redux/features/api/apiSlice');
const auth = await import('../src/redux/features/auth/authSlice');
await import('../src/redux/features/documents/documentsApi');
await import('../src/redux/features/forum/forumApi');
const actor = (view=true, remove=true, extra={}) => ({id:'disposable-actor',status:'active',is_deleted:false,is_superuser:false,role:'membre',
  permissions:['document','forum'].map(feature=>({feature,can_view:view,can_create:false,can_edit:false,can_delete:remove})),user_permissions:[],...extra});
const json = (value:unknown,status=200) => new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const endpoint = (name:string) => (api.endpoints as any)[name];
const seed = (name:string,arg:any,value:any) => store.dispatch(api.util.upsertQueryEntries([{endpointName:name,arg,value} as any]));
const status = (name:string,arg?:any) => endpoint(name).select(arg)(store.getState()).status;
async function fixture(run:(h:any)=>Promise<void>){
  const original=globalThis.fetch;
  const h={profile:actor(),forum:{id:'forum',topic_count:0,post_count:0},writeStatus:204,writes:[] as Request[],reads:[] as string[],
    signIn(user=h.profile){store.dispatch(auth.setCredentials({access_token:'disposable-token'}));store.dispatch(auth.sessionResolved({user:user as any,sessionVersion:store.getState().auth.sessionVersion}));},
    async call(name:string,id:string){h.writes=[];h.reads=[];return store.dispatch(endpoint(name).initiate(id));}};
  store.dispatch(auth.logout());h.signIn();
  globalThis.fetch=async input=>{const request=input as Request,path=new URL(request.url).pathname;
    if(request.method==='DELETE'){h.writes.push(request.clone());return h.writeStatus===204?new Response(null,{status:204}):json({detail:'Fixture deletion denied'},h.writeStatus);}
    h.reads.push(path);
    if(path==='/user/users/me')return json(h.profile);
    if(path==='/forums/forums')return json({results:[h.forum],total:1,total_pages:1});
    throw new Error(`Unexpected read ${path}`);
  };
  try{await run(h);}finally{store.dispatch(auth.logout());globalThis.fetch=original;}
}

test('ordinary View+Delete retains folder cascade safeguards for empty, nested, document-containing and filtered trees',async()=>fixture(async h=>{
  for(const folder of [
    {id:'empty-root',parent_id:null,document_count:0,children:[]},
    {id:'nested',parent_id:'root',document_count:0,children:[]},
    {id:'documents',document_count:2,children:[]},
    {id:'restricted-branch',document_count:0,children:[{id:'visible-child',can_upload:false}]},
    // An apparently empty filtered tree cannot establish absence of hidden content.
    {id:'filtered',document_count:0,children:[],can_upload:true},
  ]){
    assert.equal(canDeleteFolder(h.profile,folder),false);
    const result=await h.call('deleteFolder',folder.id);
    assert.equal(result.error.status,403);assert.equal(h.writes.length,0);
    assert.deepEqual(h.reads,['/user/users/me']);
  }
}));

test('ordinary forum deletion accepts only an explicitly empty accessible forum and uses the real 204 contract',async()=>fixture(async h=>{
  assert.equal(canManageForum(h.profile,h.forum,'delete'),true);
  const success=await h.call('deleteForum','forum');assert.equal(success.error,undefined);assert.equal(h.writes.length,1);
  assert.equal(h.writes[0].method,'DELETE');assert.equal(new URL(h.writes[0].url).pathname,'/forums/forums/forum');
  assert.equal(await h.writes[0].text(),'');
  for(const forum of [
    {id:'forum',topic_count:1,post_count:0}, {id:'forum',topic_count:1,post_count:3},
    {id:'forum',topic_count:0,post_count:1}, {id:'forum'},
    {id:'forum',topic_count:0,post_count:0,can_write:false},
    {id:'forum',topic_count:0,post_count:0,author:{id:'other'}},
  ]){
    h.forum=forum;assert.equal(canManageForum(h.profile,forum,'delete'),false);
    assert.equal((await h.call('deleteForum','forum')).error.status,403);assert.equal(h.writes.length,0);
  }
  h.forum={id:'other',topic_count:0,post_count:0};assert.equal((await h.call('deleteForum','forum')).error.status,403);assert.equal(h.writes.length,0);
}));

test('View and Delete remain independent; revoked, inactive, deleted and forged-Superuser sessions cannot send DELETE',async()=>fixture(async h=>{
  for(const profile of [actor(true,false),actor(false,true),actor(true,true,{status:'suspended'}),actor(true,true,{is_deleted:true}),
    actor(true,true,{is_superuser:true,status:'pending'}),actor(true,true,{is_superuser:true,is_deleted:true})]){
    h.profile=profile;h.signIn();
    for(const [name,id] of [['deleteFolder','root'],['deleteForum','forum']]){assert.equal((await h.call(name,id)).error.status,403);assert.equal(h.writes.length,0);}
  }
  // Resolved stale UI privileges must not win against the fresh profile.
  h.profile=actor(true,false);h.signIn(actor(true,true,{is_superuser:true}));
  assert.equal((await h.call('deleteFolder','root')).error.status,403);assert.equal(h.writes.length,0);
  h.signIn(actor(true,true));assert.equal((await h.call('deleteForum','forum')).error.status,403);assert.equal(h.writes.length,0);
}));

test('active Superuser 204 folder deletion invalidates known nested contents and downloads without changing unrelated folders',async()=>fixture(async h=>{
  h.profile=actor(false,false,{is_superuser:true});h.signIn();
  seed('getDocumentFolders',undefined,[{id:'root',children:[{id:'child',children:[]}]},{id:'other',children:[]}]);
  for(const id of ['root','child','other'])seed('getDocuments',{folder_id:id},{folder:{id,name:id,can_upload:true},documents:[{id:`doc-${id}`,folder_id:id}]});
  seed('downloadDocument','doc-child',{download_url:'https://test.invalid/child'});
  const result=await h.call('deleteFolder','root');assert.equal(result.error,undefined);assert.equal(h.writes.length,1);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(status('getDocuments',{folder_id:'root'}),'uninitialized');assert.equal(status('getDocuments',{folder_id:'child'}),'uninitialized');
  assert.equal(status('downloadDocument','doc-child'),'uninitialized');assert.equal(status('getDocuments',{folder_id:'other'}),'fulfilled');
}));

test('active Superuser nonempty-forum 204 invalidates descendant topic/post and pinned caches',async()=>fixture(async h=>{
  h.profile=actor(false,false,{is_superuser:true});h.signIn();h.forum={id:'forum',topic_count:1,post_count:2};
  assert.equal(canManageForum(h.profile,h.forum,'delete'),true);
  seed('getForumTopics',{forumId:'forum'},{results:[{id:'topic'}]});seed('getTopicPosts',{topicId:'topic'},{results:[{id:'reply'}]});
  seed('getPinnedTopics',undefined,[{id:'topic',forum:{id:'forum'}}]);
  const result=await h.call('deleteForum','forum');assert.equal(result.error,undefined);assert.equal(h.writes.length,1);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(status('getForumTopics',{forumId:'forum'}),'uninitialized');assert.equal(status('getTopicPosts',{topicId:'topic'}),'uninitialized');
  assert.equal(status('getPinnedTopics'),'uninitialized');
}));

test('server 403 rejection is returned without treating cached container data as successfully deleted',async()=>fixture(async h=>{
  h.profile=actor(false,false,{is_superuser:true});h.signIn();h.writeStatus=403;
  seed('getDocumentFolders',undefined,[{id:'root',children:[]}]);seed('getDocuments',{folder_id:'root'},{folder:{id:'root'},documents:[]});
  assert.equal((await h.call('deleteFolder','root')).error.status,403);assert.equal(h.writes.length,1);
  assert.equal(status('getDocuments',{folder_id:'root'}),'fulfilled');
  assert.equal((await h.call('deleteForum','forum')).error.status,403);assert.equal(h.writes.length,1);
}));
