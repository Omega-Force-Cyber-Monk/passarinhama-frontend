import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { canManageForum, canEditFolder } from '../src/redux/features/auth/resourceAuthorization.ts';

const source = file => ts.createSourceFile(file, readFileSync(new URL(`../${file}`, import.meta.url),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function find(root,predicate){const rows=[];function visit(n){if(predicate(n))rows.push(n);ts.forEachChild(n,visit);}visit(root);return rows;}
const init=(sf,name)=>find(sf,n=>ts.isVariableDeclaration(n)&&n.name.getText(sf)===name)[0].initializer.getText(sf);
function evaluate(code,c){runInNewContext(ts.transpileModule(`result=(${code});`,{compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React}}).outputText,c);return c.result;}
const React={createElement:(type,props,...children)=>({type,props:{...props,children}}),Fragment:'Fragment'};
function all(tree,type){const rows=[];function visit(n){if(Array.isArray(n))return n.forEach(visit);if(!n?.props)return;if(n.type===type)rows.push(n);visit(n.props.children);visit(n.props.headerAction);}visit(tree);return rows;}
const pages=[
  ['src/pages/Articles.tsx','article','canViewArticle','canCreateArticle','canEditArticle','canDeleteArticle'],
  ['src/pages/Trainings.tsx','training','canViewTraining','canCreateTraining','canEditTraining','canDeleteTraining'],
  ['src/pages/TechnicoPro.tsx','technicopro','canView','canCreate','canEdit','canDelete'],
  ['src/pages/Agenda/Agenda.tsx','event','canViewEvent','canCreateEvent','canEditEvent','canDeleteEvent'],
];
const matrix=[[true,false,false,false],[true,true,false,false],[true,false,true,false],[true,false,false,true],[true,true,true,true],[false,true,true,true]];
for(const [file,feature,view,create,edit,remove] of pages){
  test(`${feature} category controls and actual handlers honor independent A-F actions and reject failed saves`,async()=>{
    const sf=source(file),dialog=find(sf,n=>ts.isJsxSelfClosingElement(n)&&n.tagName.getText(sf)==='CategoryManagerDialog')[0];
    for(const flags of matrix){
      const c={React,CategoryManagerDialog:'CategoryManagerDialog',isCategoryModalOpen:true,translate:k=>k,categoryId:null,navigate(){},formData:{},eventCategories:[],setFormData(){},setIsCategoryModalOpen(){},categoriesData:[],categories:[],isLoadingCategories:false,categoriesError:undefined,refetchCategories(){},toast:{success(){},error:assert.fail},setShowSuccess(){},setTimeout(){},notifySuccess(){}};
      [view,create,edit,remove].forEach((key,i)=>c[key]=flags[i]);
      for(const operation of ['Create','Update','Delete']) c[`handle${operation}Category`]=evaluate(init(sf,`handle${operation}Category`),c);
      c.canManageCategories=evaluate(init(sf,'canManageCategories'),c);
      const tree=evaluate(dialog.getText(sf),c);
      assert.equal(tree.props.isOpen,flags[0]&&flags.slice(1).some(Boolean));
      assert.deepEqual([tree.props.canCreate,tree.props.canEdit,tree.props.canDelete],flags.slice(1).map(flag=>flags[0]&&flag));
      for(const [operation,index] of [['Create',1],['Update',2],['Delete',3]]){
        let calls=0,success=0;
        for(const name of ['createCategory','updateCategory','deleteCategory','createEventCategory','updateEventCategory','deleteEventCategory']) c[name]=()=>({unwrap:async()=>{calls++;return {id:'category'};}});
        c.setShowSuccess=()=>success++;c.toast.success=()=>success++;c.notifySuccess=()=>success++;
        const handler=evaluate(init(sf,`handle${operation}Category`),c),args=operation==='Create'?[{name:'New',description:null}]:operation==='Update'?['category',{name:'Renamed',description:null}]:['category'];
        if(flags[0]&&flags[index]){await handler(...args);assert.equal(calls,1);assert.equal(success,1);
          for(const name of ['createCategory','updateCategory','deleteCategory','createEventCategory','updateEventCategory','deleteEventCategory']) c[name]=()=>({unwrap:async()=>{throw new Error('Rejected');}});
          await assert.rejects(handler(...args),/Rejected/);assert.equal(success,1);
        }else{await assert.rejects(handler(...args));assert.equal(calls,0);assert.equal(success,0);}
      }
    }
  });
}

test('shared category dialog renders only permitted actions and retains a rejected child form',async()=>{
  const sf=source('src/components/ui/CategoryManagerDialog.tsx');
  const component=find(sf,n=>ts.isFunctionDeclaration(n)&&n.name?.text==='CategoryManagerDialog')[0].getText(sf).replace('export default ','');
  for(const [canCreate,canEdit,canDelete] of [[true,false,false],[false,true,false],[false,false,true],[true,true,true]]){
    let operation=null,message='',calls=0;
    const c={React,CategoryDialog:'CategoryDialog',Plus:'Plus',Edit2:'Edit2',Trash2:'Trash2',useI18n:()=>({translate:k=>k}),useEffect(){},useRef:v=>({current:v}),useId:()=> 'field',collectValidationMessages:()=>[],getApiErrorDetail:e=>e.message};
    const props={isOpen:true,onClose(){},categories:[{id:'category',name:'Disposable'}],isLoading:false,onRetry(){},canCreate,canEdit,canDelete,
      onCreate:async()=>{calls++;throw new Error('Rejected category save');},onUpdate:async()=>{calls++;throw new Error('Rejected category save');},onDelete:async()=>{calls++;throw new Error('Rejected category save');}};
    const render=()=>{let index=0;c.useState=initial=>{
      const i=index++,values=[operation,{name:'Unsaved',description:'',color_code:'#123456'},message,false,[]];
      return [values[i]??initial,value=>{if(i===0)operation=value;if(i===2)message=value;}];
    };return evaluate(component,c)(props);};
    const tree=render(),buttons=all(tree,'button');
    assert.equal(buttons.some(b=>b.props.children.flat().includes('categoryManager.add')),canCreate);
    assert.equal(buttons.some(b=>b.props['aria-label']==='categoryManager.editNamed'),canEdit);
    assert.equal(buttons.some(b=>b.props['aria-label']==='categoryManager.deleteNamed'),canDelete);
    const kind=canCreate?'add':canEdit?'edit':'delete';operation=kind==='add'?{kind}:{kind,category:props.categories[0]};
    all(render(),'form')[0].props.onSubmit({preventDefault(){}});await new Promise(resolve=>setImmediate(resolve));
    assert.equal(calls,1);assert.equal(operation.kind,kind);assert.equal(message,'Rejected category save');
  }
});

test('rendered forum row actions use the same resource policy as handlers and mutation preflight',()=>{
  const sf=source('src/pages/Forums.tsx');
  const row=find(sf,n=>ts.isJsxElement(n)&&n.openingElement.attributes.properties.some(p=>ts.isJsxAttribute(p)&&p.name.text==='className'&&p.initializer?.getText(sf)==='"forum-row-actions"'))[0];
  for(const [view,create,edit,remove] of matrix)for(const count of [0,1]){
    const user={id:'member',status:'active',is_deleted:false,is_superuser:false,permissions:[{feature:'forum',can_view:view,can_create:create,can_edit:edit,can_delete:remove}]};
    const forum={id:'forum',topic_count:count,post_count:0};
    const c={React,forum,Edit2:'Edit2',Trash2:'Trash2',translate:k=>k,canEditForum:()=>canManageForum(user,forum,'edit'),canDeleteForum:()=>canManageForum(user,forum,'delete'),handleOpenEditForum(){},confirmDeleteForum(){}};
    const buttons=all(evaluate(row.getText(sf),c),'button');
    assert.equal(buttons.some(b=>b.props['aria-label']==='forumsPage.editForum'),view&&edit);
    assert.equal(buttons.some(b=>b.props['aria-label']==='forumsPage.deleteForum'),view&&remove&&count===0);
    const context={...c,user,canManageForum,forumData:{results:[forum]}};
    context.canEditForum=evaluate(init(sf,'canEditForum'),context);context.canDeleteForum=evaluate(init(sf,'canDeleteForum'),context);
    assert.equal(context.canEditForum('forum'),view&&edit);assert.equal(context.canDeleteForum('forum'),view&&remove&&count===0);
  }
});

test('folder rename uses accessible-tree identity and Edit independently of upload capability',()=>{
  const sf=source('src/pages/DocumentLibrary.tsx'),folder={id:'folder',can_upload:false};
  for(const [view,create,edit,remove] of matrix){
    const user={id:'member',status:'active',is_deleted:false,is_superuser:false,permissions:[{feature:'document',can_view:view,can_create:create,can_edit:edit,can_delete:remove}]};
    const c={user,allFolders:[folder],findFolderInTree:(rows,id)=>rows.find(row=>row.id===id),canEditFolder,canDeleteFolder:()=>false,canModify:()=>false,files:[]};
    const allowed=evaluate(init(sf,'canChangeTarget'),c);
    assert.equal(allowed({type:'folder',id:'folder'},'edit'),view&&edit);
    assert.equal(allowed({type:'folder',id:'hidden'},'edit'),false);
    assert.equal(allowed({type:'folder',id:'folder'},'delete'),false);
  }
});

test('actual forum and folder submit handlers preserve drafts after rejection and report success only after acknowledgment',async()=>{
  for(const file of ['src/pages/Forums.tsx','src/pages/DocumentLibrary.tsx']){
    const sf=source(file),forum=file.includes('Forums'),handler=forum?'handleUpdateForum':'handleRename';
    let allowed=true,rejected=true,writes=0,success=0,errors=0,closed=0;
    const c={canEditForum:()=>allowed,canChangeTarget:()=>allowed,editForumData:{id:'forum',name:'Unsaved forum',description:'',forum_type:'general',thumbnail:null},renameInfo:{id:'folder',type:'folder'},renamingName:'Unsaved folder',translate:k=>k,
      trimOrUndefined:v=>v?.trim()||undefined,normalizeRichText:v=>v,showRequiredFieldError:assert.fail,notify:assert.fail,getApiErrorDisplayMessage:()=> 'Rejected',
      toast:{success:()=>success++,error:()=>errors++},notifySuccess:()=>success++,notifyError:()=>errors++,setIsRenameModalOpen:()=>closed++,setRenameInfo(){},setIsEditForumModalOpen:()=>closed++,setEditForumData(){},getDefaultForumFormData:()=>({})};
    c[forum?'updateForum':'updateFolderMutation']=()=>({unwrap:async()=>{writes++;if(rejected)throw new Error('Rejected');}});
    const submit=evaluate(init(sf,handler),c);await submit({preventDefault(){}});
    assert.equal(writes,1);assert.equal(errors,1);assert.equal(success,0);assert.equal(closed,0);
    assert.equal(forum?c.editForumData.name:c.renamingName,forum?'Unsaved forum':'Unsaved folder');
    rejected=false;await submit({preventDefault(){}});assert.equal(writes,2);assert.equal(success,1);assert.equal(closed,1);
    allowed=false;await submit({preventDefault(){}});assert.equal(writes,2);assert.equal(success,1);
  }
});

test('article edit form and Save stay available with matching usable detail during background refetch',async()=>{
  const sf=source('src/pages/Articles.tsx');
  const loading=find(sf,n=>ts.isConditionalExpression(n)&&n.whenTrue.getText(sf).includes('<ArticleModalSkeleton'))[0].condition.getText(sf);
  const footer=find(sf,n=>ts.isJsxAttribute(n)&&n.name.text==='footer'&&n.initializer.getText(sf).includes('isFetchingDetail'))[0].initializer.expression.condition.getText(sf);
  for(const detail of [{id:'article'},undefined,{id:'other'}]){
    const c={isFetchingDetail:true,articleDetail:detail,editingArticle:{id:'article'}};
    assert.equal(evaluate(loading,c),detail?.id!=='article');assert.equal(evaluate(footer,c),detail?.id==='article');
  }
  let writes=0;const c={isFetchingDetail:true,isDetailError:false,articleDetail:{id:'article'},editingArticle:{id:'article'},canModify:()=>true,canCreateArticle:false,
    formData:{title:'Edited',category_id:'category',body:'Content',thumbnail_url:'existing.png',structured_fields:{}},stripRichText:v=>v,selectedFiles:[],updateArticle:()=>({unwrap:async()=>writes++}),
    toast:{success(){},error:assert.fail},translate:k=>k,setIsModalOpen(){},setSelectedArticleId(){},setSelectedFiles(){},setFormData(){},getDefaultArticleFormData:()=>({}),defaultArticleAuthor:'Member',categoriesData:[],showRequiredFieldError:assert.fail};
  const submit=evaluate(init(sf,'handleSubmit'),c);await submit({preventDefault(){}});assert.equal(writes,1);
  c.articleDetail=undefined;await submit({preventDefault(){}});assert.equal(writes,1);
});
