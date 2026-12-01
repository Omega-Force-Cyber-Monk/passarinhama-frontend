import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SEARCH_PERMISSION_FEATURES, getSearchResultPath, visibleSearchResults, searchResultsPath } from '../src/utils/search.ts';
import { redactLogLine } from '../src/utils/systemLogs.ts';
import { authorizeRequest } from '../src/redux/features/api/mutationAuthorization.ts';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const parse = path => ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const en = JSON.parse(read('src/i18n/locales/en.json'));
const translate = (key, params={}) => {
  const message=key.split('.').reduce((value,part)=>value?.[part],en);assert.equal(typeof message,'string',key);
  return Object.entries(params).reduce((text,[key,value])=>text.replace(`{${key}}`,String(value)),message);
};
const evaluate=(source,context)=>runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React}}).outputText,context);
function find(root,predicate){const result=[];function visit(node){if(predicate(node))result.push(node);ts.forEachChild(node,visit);}visit(root);return result;}
function all(tree,type){const result=[];function visit(node){if(Array.isArray(node))return node.forEach(visit);if(!node?.props)return;if(node.type===type)result.push(node);visit(node.props.children);}visit(tree);return result;}
const react={Fragment:'div',createElement:(type,props,...children)=>({type,props:{...props,children}})};
function markup(tree){function convert(node){if(Array.isArray(node))return node.map(convert);if(!node?.props)return node;const{children,...props}=node.props;return React.createElement(node.type,props,...[convert(children)].flat());}return renderToStaticMarkup(convert(tree));}
function harness(path,context={}){
  const sf=parse(path),code=sf.statements.filter(node=>!ts.isImportDeclaration(node)).map(node=>node.getText(sf).replace(/export default /g,'').replace(/export /g,'')).join('\n');
  const name=path.includes('SearchResults')?'SearchResults':'MemberProfileModal';
  const state=[],calls=[],query={currentData:undefined,isFetching:false,isError:false,refetch:()=>calls.push('retry')};let cursor=0,effects=[];
  const c={React:react,...Object.fromEntries(['Search','ArrowUpRight','Calendar','FileText','MessageSquare','BookOpen','Wrench','FolderOpen','Mail','Phone','MapPin','UserRound','Users'].map(name=>[name,'span'])),Link:'a',MemberProfileModal:'section',Modal:'section',AccessRestrictedNotice:'aside',URLSearchParams,Intl,
    SEARCH_PERMISSION_FEATURES,getSearchResultPath,visibleSearchResults,useI18n:()=>({translate,localeCode:'fr-FR'}),getApiErrorDisplayMessage:error=>error?.data?.detail??'Request failed',
    usePermissions:()=>({hasPermission:feature=>c.grants.includes(feature)}),grants:['article','forum','training','event','technicopro','document','user'],
    useState(initial){const i=cursor++;if(!(i in state))state[i]=initial;return[state[i],value=>state[i]=typeof value==='function'?value(state[i]):value];},
    useEffect(fn,deps){const i=cursor++,old=state[i];if(!old||deps.some((value,j)=>value!==old[j])){state[i]=deps;effects.push(fn);}},
    params:new URLSearchParams('q=été'),useSearchParams:()=>[c.params,value=>{c.params=new URLSearchParams(value);calls.push(['navigate',c.params.toString()]);}],
    useGetDashboardSearchQuery:(args,options)=>{calls.push(['search',args,options]);return query;},useGetUserByIdQuery:(id,options)=>{calls.push(['profile',id,options]);return query;},...context};
  evaluate(`${code}\ncomponent=${name};`,c);
  return{c,calls,query,render(props={}){cursor=0;effects=[];const tree=c.component(props);effects.forEach(effect=>effect());return tree;}};
}
const result=(type,id='item',extra={})=>({type,id,title:`${type} ${id}`,snippet:'Safe excerpt <script>alert(1)</script>',created_at:'2026-12-01T12:00:00Z',index:0,extra});

test('search route mappings retain all nine existing destinations, including document folder versus file',()=>{
  for(const[type,extra,path]of[['agenda',{},'/agenda/item'],['articles',{},'/articles/item'],['technicopro',{},'/technicopro/item'],['trainings',{},'/trainings/item'],['forums',{},'/forums/item'],['forum_topics',{forum_id:'forum'},'/forums/forum/topics/item'],['forum_posts',{forum_id:'forum',topic_id:'topic'},'/forums/forum/topics/topic'],['documents',{folder_id:'folder'},'/documents/folder/folder/file/item'],['document_folders',{},'/documents/folder/item']])assert.equal(getSearchResultPath(result(type,'item',extra)),path);
  assert.equal(getSearchResultPath(result('documents')),null);assert.equal(getSearchResultPath(result('forum_topics')),null);
  assert.equal(getSearchResultPath(result('articles','a/b')),'/articles/a%2Fb');
  const url=new URL(searchResultsPath('  été & façade?  '),'https://test.invalid');assert.equal(url.searchParams.get('q'),'été & façade?');
});
test('full search skips empty/unauthorized queries and renders loading/error/retry separately from successful emptiness',()=>{
  const h=harness('src/pages/SearchResults.tsx');h.c.params=new URLSearchParams();assert.match(markup(h.render()),/Enter a search term/);assert.equal(h.calls.at(-1)[2].skip,true);
  h.c.params=new URLSearchParams('q=été');assert.match(markup(h.render()),/Loading results/);assert.equal(h.calls.at(-1)[2].skip,false);
  h.query.isError=true;h.query.error={data:{detail:'Search unavailable'}};let tree=h.render();assert.match(markup(tree),/Search unavailable/);assert.doesNotMatch(markup(tree),/No results found/);all(tree,'button').find(button=>button.props.children.includes('Retry')).props.onClick();assert.equal(h.calls.at(-1),'retry');
  h.query.isError=false;h.query.currentData={results:[]};assert.match(markup(h.render()),/No results found/);
  h.c.grants=[];tree=h.render();assert.equal(all(tree,'aside').length,1);assert.equal(h.calls.at(-1)[2].skip,true);
});
test('search page filters restricted rows and metadata, paginates only returned results, and keeps category/page in URL',()=>{
  const h=harness('src/pages/SearchResults.tsx');h.c.grants=['article'];h.query.currentData={results:[...Array.from({length:25},(_,i)=>result('articles',String(i))),result('documents','private',{folder_id:'secret'}),result('articles','denied',{can_view:false}),result('unknown','unknown')],meta:{total_results:999}};
  let tree=h.render();assert.equal(all(tree,'li').length,20);assert.doesNotMatch(markup(tree),/private|secret|denied|unknown|999/);assert.match(markup(tree),/25 results in this response/);
  all(tree,'button').find(button=>button.props.children.includes('Next')).props.onClick();tree=h.render();assert.equal(h.c.params.get('page'),'2');assert.equal(all(tree,'li').length,5);
  h.c.params=new URLSearchParams('q=été&category=article');assert.equal(all(h.render(),'li').length,20);assert.doesNotMatch(markup(h.render()),/>Members</);
  h.c.params=new URLSearchParams('q=été&category=document');assert.equal(all(h.render(),'li').length,20,'denied category falls back to allowed results');
  assert.doesNotMatch(markup(tree),/<script>/);assert.match(markup(tree),/&lt;script&gt;/);
});
test('member details query is on demand, authorized, and keyed to the selected member with safe fallbacks',()=>{
  const h=harness('src/components/MemberProfileModal.tsx');h.render({memberId:null});assert.equal(h.calls.at(-1)[2].skip,true);
  h.c.grants=[];assert.equal(h.render({memberId:'b'}),null);assert.equal(h.calls.at(-1)[2].skip,true);
  h.c.grants=['user'];h.query.currentData={id:'a',first_name:'Private A',email:'private@example.test'};let tree=h.render({memberId:'b'});assert.equal(h.calls.at(-1)[1],'b');assert.doesNotMatch(markup(tree),/Private A|private@example/);assert.match(markup(tree),/Loading/);
  h.query.currentData={id:'b',first_name:'Alice',last_name:'Example',email:'alice@example.test',phone:'+33 1 23 45',city:'Paris',country:'France',is_online:true,avatar_url:'javascript:bad'};
  tree=h.render({memberId:'b'});const html=markup(tree);assert.match(html,/Alice Example|Paris, France/);assert.match(html,/mailto:alice%40example.test/);assert.match(html,/tel:\+3312345/);assert.doesNotMatch(html,/Not provided|javascript:|undefined|null/);
  h.query.isError=true;h.query.error={data:{detail:'Profile unavailable'}};tree=h.render({memberId:'b'});assert.match(markup(tree),/Profile unavailable/);assert.doesNotMatch(markup(tree),/alice@example/);all(tree,'button')[0].props.onClick();assert.equal(h.calls.at(-1),'retry');
});
test('Username combines available first/last names in English and French while preserving other profile fields',()=>{
  for(const locale of ['en','fr']){
    const dictionary=JSON.parse(read(`src/i18n/locales/${locale}.json`));
    const localized=key=>key.split('.').reduce((value,part)=>value?.[part],dictionary);
    for(const[first_name,last_name,expected]of[['Alice','Example','Alice Example'],['Alice',null,'Alice'],[null,'Example','Example'],['  Alice','Example  ','Alice Example'],['','',null],[null,null,null],[undefined,undefined,null]]){
      const h=harness('src/components/MemberProfileModal.tsx',{useI18n:()=>({translate:localized,localeCode:locale})});
      h.query.currentData={id:'member',first_name,last_name,username:'ignored-separate-property',email:'alice@example.test',phone:'+33 1 23 45',city:'Paris',country:'France',is_online:true,avatar_url:'https://example.test/avatar.webp'};
      const tree=h.render({memberId:'member'}),fields=all(tree,'dl')[0].props.children[0];
      const usernameField=fields.find(field=>field.props.key==='memberProfile.username');
      assert.equal(all(usernameField,'dt')[0].props.children[0],localized('memberProfile.username'));
      assert.equal(all(usernameField,'dd')[0].props.children[0],expected??localized('memberProfile.notProvided'));
      const html=markup(tree);assert.doesNotMatch(html,/ignored-separate-property/);assert.match(html,/mailto:alice%40example.test/);assert.match(html,/tel:\+3312345/);assert.match(html,/Paris, France/);
      assert.equal(all(tree,'img')[0].props.src,'https://example.test/avatar.webp');assert.ok(html.includes(localized('memberProfile.online')));
    }
  }
});
test('Members search opens the shared authorized profile modal without exposing contact snippets',()=>{
  const h=harness('src/pages/SearchResults.tsx');h.query.currentData={results:[{...result('members','member-a',{email:'hidden@example.test',city:'hidden-location'}),snippet:'hidden@example.test hidden-location'}]};
  let tree=h.render();assert.equal(all(tree,'li').length,1);assert.doesNotMatch(markup(tree),/hidden@example|hidden-location/);
  all(all(tree,'li')[0],'button')[0].props.onClick();tree=h.render();assert.equal(all(tree,'section').find(node=>node.props.memberId)?.props.memberId,'member-a');
  h.c.grants=['article'];tree=h.render();assert.equal(all(tree,'li').length,0);assert.doesNotMatch(markup(tree),/members member-a/);
});
test('logs query is enabled on every visible Administration tab and errors never become empty logs',()=>{
  const sf=parse('src/pages/AdminPanel.tsx');const call=find(sf,node=>ts.isCallExpression(node)&&node.expression.getText(sf)==='useGetAdminSystemLogsQuery')[0];
  for(const canAccessAdminPanel of [true,false])for(const activeTab of ['members','articles','settingsBackups']){
    const c={canAccessAdminPanel,activeTab};evaluate(`options=${call.arguments[1].getText(sf)};`,c);assert.equal(c.options.skip,!canAccessAdminPanel);
  }
  const panel=find(sf,node=>ts.isJsxElement(node)&&node.openingElement.attributes.getText(sf).includes('className="admin-log-panel'))[0];
  const c={React:react,translate,redactLogLine,getApiErrorDisplayMessage:()=> 'Logs unavailable',formatBytes:()=>'',formatLocalizedDate:()=>'',FileIcon:'span',AlertCircle:'span',systemLogs:undefined,systemLogsError:{status:500},systemLogLines:[],systemLogSearchTerm:'',isFetchingSystemLogs:false,isSystemLogsError:false,systemLogsInvalid:false,isInitialSystemLogsLoading:true,isLoadingMoreSystemLogs:false,canLoadMoreSystemLogs:false,isDownloadingSystemLogs:false,isClearingSystemLogs:false,setSystemLogSearchTerm(){},handleDownloadSystemLogs(){},handleClearSystemLogs(){},refetchSystemLogs(){c.retries++;},retries:0};
  const render=()=>{evaluate(`tree=${panel.getText(sf)};`,c);return c.tree;};
  assert.doesNotMatch(markup(render()),/No log lines found/);
  c.isSystemLogsError=true;let tree=render();assert.match(markup(tree),/Logs unavailable/);assert.doesNotMatch(markup(tree),/No log lines found/);all(tree,'button').find(button=>button.props.children.includes('Retry')).props.onClick();assert.equal(c.retries,1);
  c.isSystemLogsError=false;c.isInitialSystemLogsLoading=false;c.systemLogs={lines:[]};assert.match(markup(render()),/No log lines found/);
  c.systemLogLines=[redactLogLine('<script>bad()</script> password=secret123 Authorization: Bearer abc.def')];tree=render();assert.doesNotMatch(markup(tree),/<script>|secret123|abc.def/);assert.match(markup(tree),/&lt;script&gt;|redacted/);
  c.systemLogsInvalid=true;assert.match(markup(render()),/incompatible response/);
});
test('ordinary, inactive, and deleted users cannot retrieve administrative logs; member profile requires View',async()=>{
  const user={id:'ordinary',status:'active',is_deleted:false,is_superuser:false,permissions:[]};const read=()=>{throw Error('Unexpected authorization read');};
  for(const actor of [user,{...user,is_superuser:true,status:'suspended'},{...user,is_superuser:true,is_deleted:true}])assert.equal((await authorizeRequest('getAdminSystemLogs',{url:'/settings/admin/logs'},actor,read)).error.status,403);
  assert.equal((await authorizeRequest('getUserById',{url:'/user/users/member'},user,read)).error.status,403);
  assert.ok((await authorizeRequest('getUserById',{url:'/user/users/member'},{...user,permissions:[{feature:'user',can_view:true}]},read)).request);
});
test('all new translations exist in English and French',()=>{
  for(const language of ['en','fr']){const messages=JSON.parse(read(`src/i18n/locales/${language}.json`));for(const group of ['searchPage','memberProfile','adminLogs'])for(const key of Object.keys(en[group]))assert.equal(typeof messages[group][key],'string',`${language}:${group}.${key}`);}
});

test('real RTK search subscribers share one normalized full-page request and retain URL-safe queries',async()=>{
  globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
  const {store}=await import('../src/redux/store.ts');const auth=await import('../src/redux/features/auth/authSlice.ts');
  const {dashboardApi}=await import('../src/redux/features/dashboard/dashboardApi.ts');
  const original=globalThis.fetch;const requests=[];
  const actor={id:'test',status:'active',is_deleted:false,is_superuser:false,permissions:[{feature:'article',can_view:true}],user_permissions:[]};
  globalThis.fetch=async req=>{const url=new URL(req.url);requests.push(url);return new Response(JSON.stringify(url.pathname==='/user/users/me'?actor:{results:[],meta:{query:url.searchParams.get('q'),limit:100,total_results:0}}),{headers:{'Content-Type':'application/json'}});};
  store.dispatch(auth.setCredentials({access_token:'test-only'}));store.dispatch(auth.sessionResolved({user:actor,sessionVersion:store.getState().auth.sessionVersion}));
  const args={q:'été & façade',limit:100};const endpoint=dashboardApi.endpoints.getDashboardSearch;
  const a=store.dispatch(endpoint.initiate(args)),b=store.dispatch(endpoint.initiate({...args,q:'  été & façade  '}));
  try{await Promise.all([a,b]);const searches=requests.filter(url=>url.pathname==='/home/');assert.equal(searches.length,1);assert.equal(searches[0].searchParams.get('q'),args.q);assert.equal(searches[0].searchParams.get('limit'),'100');assert.deepEqual([...searches[0].searchParams.keys()],['q','limit']);
    const reopened=store.dispatch(endpoint.initiate(args));try{await reopened;assert.equal(requests.filter(url=>url.pathname==='/home/').length,1);}finally{reopened.unsubscribe();}
  }finally{a.unsubscribe();b.unsubscribe();store.dispatch(auth.logout());globalThis.fetch=original;}
});
