// Offline browser regression; no Firebase credentials, real files or network are required.
// QA_PLAYWRIGHT optionally points to playwright-core, QA_CHROME to a local Chromium browser.
// QA_SOURCE_ROOT can point to the full checkout while testing a partial staging tree.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const staged = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(process.env.QA_SOURCE_ROOT || staged);
const require = createRequire(join(root, 'package.json'));
const { build } = require('esbuild');
const { chromium } = require(process.env.QA_PLAYWRIGHT || 'playwright-core');
const mock = `
const docs=[
  {id:'a',title:'Sábanas Luz',category:'Productos',pageCount:2},
  {id:'b',title:'Sábanas Luz',category:'Distribuidores',pageCount:5},
  {id:'c',title:'Cobijas',category:'Productos',pageCount:3},
  {id:'d',title:'Especial',category:'',pageCount:1},
  {id:'e',title:'Zafiro',category:'Productos',pageCount:6},
  {id:'f',title:'Edredones Zafiro',category:'Productos',pageCount:7},
  {id:'g',title:'Zafiro Deluxe',category:'Productos',pageCount:4}
].map(d=>({...d,description:'Contenido exclusivo del documento antiguo',tags:['secreto'],visibility:'public',isActive:true}));
export const useStore=()=>({categories:[{id:'p',name:'Productos'},{id:'d',name:'Distribuidores'}],documents:docs,isLoadingDocs:false,addDocument(){},async fetchDocuments(){}});
useStore.getState=useStore;
export const listDriveCatalogFiles=async()=>[{ fileId:'incoming',fileName:'Revisión.pdf',size:300,fileUrl:'unused',downloadUrl:'unused' }];
export const downloadFileFromDrive=async(_id,name)=>new File(['dummy'],name,{type:'application/pdf'});
export const uploadFileToDrive=async(file)=>({fileId:'backup-test',downloadUrl:'unused'});
export const deleteFileFromDrive=async()=>{};
export const deleteDriveFilesReliably=async()=>({pending:[]});
export const preparePdfCatalog=async(file)=>({pageCount:1,searchablePages:1,viewerFile:file,indexItems:[],viewerOptimization:{mode:'original'}});
export const publishPreparedFirebasePdf=async(id,_prepared,value)=>{window.results.push([id,value.category]);return {};};
`;
const bundle = await build({
  stdin: { contents: `
    import React from 'react';import { createRoot } from 'react-dom/client';
    import FirebaseUploadPanel from './src/components/admin/FirebaseUploadPanel';
    import DriveCatalogSyncPanel from './src/components/admin/DriveCatalogSyncPanel';
    window.results=[];const root=createRoot(document.getElementById('root'));
    const query=new URLSearchParams(location.search);
    root.render(query.has('drive')?<DriveCatalogSyncPanel/>:<FirebaseUploadPanel initialReplaceDocId={query.get('target')||undefined}/>);
  `, resolveDir: staged, loader:'tsx' },
  bundle:true, write:false, jsx:'automatic', nodePaths:[join(root,'node_modules')], define:{'process.env.NODE_ENV':'"production"'},
  plugins:[{name:'isolated-fixtures',setup(build){
    build.onResolve({filter:/\/(useStore|firebaseCatalog|firebaseCatalogPublication|catalogSearchIndex)$/}, args=>({path:args.path.split('/').pop(),namespace:'qa'}));
    build.onLoad({filter:/.*/,namespace:'qa'},()=>({contents:mock}));
    build.onResolve({filter:/^\./},args=>{
      const ownedRoot=[staged,root].find(dir=>args.resolveDir===dir||args.resolveDir.startsWith(dir+sep));
      if(!ownedRoot||args.resolveDir.includes('node_modules'))return;
      const subdir=relative(ownedRoot,args.resolveDir);
      for(const base of [resolve(staged,subdir),resolve(root,subdir)]){
        for(const ext of ['.tsx','.ts','.js']){const path=resolve(base,args.path)+ext;if(existsSync(path))return {path};}
      }
    });
  }}]
});
const browser=await chromium.launch({executablePath:process.env.QA_CHROME || undefined,headless:true,args:['--disable-background-networking']});
let testPage;
try {
  const mobile=process.env.QA_MOBILE==='1';
  const page=await browser.newPage(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{});
  testPage=page;
  const errors=[], unexpected=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='https://catalog-test.invalid'){unexpected.push(url.origin);return route.abort();}
    if(url.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><div id="root"></div><script src="/app.js"></script>'});
    return route.abort();
  });
  page.setDefaultTimeout(5000);
  const tag=(text)=>page.getByLabel(text,{exact:true});
  const category=()=>page.locator('select').filter({has:page.locator('option').filter({hasText:/^Sin categoría$/})}).first();
  const search=()=>tag('Buscar por nombre');
  const opts=()=>page.getByRole('option').and(page.locator('[role=option]'));
  const mode=tag('Elegir entre subir un PDF nuevo o reemplazar uno existente');
  const pdf=page.locator('input[type=file][accept*="application/pdf"]');
  const start='https://catalog-test.invalid/';
  await page.goto(start);
  assert.equal(await mode.inputValue(),'new');
  assert.ok(await pdf.isEnabled(),'New upload still enabled');
  await mode.selectOption('replace');
  assert.equal(await category().inputValue(),'');
  assert.ok(await search().isVisible(),'Search must be visible immediately without opening a second control');
  assert.ok(await search().isDisabled(),'Category must be chosen before target search');
  assert.ok(await pdf.isDisabled(),'Cannot add file without a target');
  await category().selectOption({label:'Productos'});
  await search().focus();
  await opts().first().waitFor();
  await search().fill('za');
  await opts().filter({hasText:'Edredones Zafiro'}).waitFor();
  await search().pressSequentially('firo');
  assert.equal(await search().inputValue(),'zafiro');
  assert.match(await opts().first().innerText(),/^Zafiro\s*6 pág/,'An exact title precedes longer and partial matches while typing');
  await search().fill('zafrio');
  await opts().filter({hasText:'Edredones Zafiro'}).waitFor();
  assert.ok(await pdf.isDisabled(),'A fuzzy suggestion is not a replacement decision');
  await search().fill('sabANas');
  await opts().first().waitFor();
  assert.equal(await opts().count(),1,'Only products in the selected category and accent-insensitive names');
  await search().fill('exclusivo');
  await opts().waitFor({state:'hidden'});
  await search().fill('secreto');
  assert.equal(await opts().count(),0,'No matches from description or tags');
  await search().fill('sbanas');
  await opts().first().click();
  assert.ok(await pdf.isEnabled());
  await search().fill('cojibas');
  assert.ok(await pdf.isDisabled(),'Editing a confirmed title immediately unsets its target');
  await search().fill('cobij');
  await opts().first().click();
  assert.ok(await pdf.isEnabled());
  await category().selectOption({label:'Distribuidores'});
  assert.ok(await pdf.isDisabled(),'Changing category invalidates the old target');
  await search().fill('Sábanas Luz');await opts().first().click();
  const attach=async()=>pdf.setInputFiles({name:'simulado.pdf',mimeType:'application/pdf',buffer:Buffer.from('simulado')});
  await attach();
  await page.locator('form button[type=submit]').click();
  await page.getByRole('button',{name:'Iniciar cola'}).click();
  await page.waitForFunction(()=>window.results.length===1);
  assert.deepEqual(await page.evaluate(()=>window.results),[['b','Distribuidores']],'Replaced the right ID among matching titles');
  await page.goto(start+'?target=a');
  await page.waitForFunction(()=>!document.querySelector('input[accept*="application/pdf"]')?.disabled);
  assert.equal(await category().inputValue(),'Productos','Document-table shortcut preserves category and ID');
  await category().selectOption({label:'Sin categoría'});
  await search().focus();
  await opts().first().waitFor();
  assert.equal(await opts().count(),1);
  assert.match(await opts().first().innerText(),/Especial/);
  await search().press('ArrowDown');await search().press('Enter');
  assert.ok(await pdf.isEnabled());
  await mode.selectOption('new');assert.ok(await pdf.isEnabled());assert.equal(await search().count(),0);
  console.log('PASS upload: visible typeahead, mandatory category, exact ranking, partial words, transposition and missing letter, title-only, editing clears target, keyboard, correct replacement ID');

  await page.goto(start+'?drive');
  await page.getByRole('button',{name:'Sincronizar Drive'}).click();
  const op=tag('Operación para Revisión.pdf');
  await op.selectOption('replace');
  assert.equal(await category().inputValue(),'');
  assert.ok(await search().isVisible() && await search().isDisabled());
  await tag('Seleccionar Revisión.pdf').check();
  const run=page.getByRole('button',{name:/Procesar 1 decisi/});
  assert.ok(await run.isDisabled(),'No processing without deliberate classification and target');
  await category().selectOption({label:'Productos'});
  await search().fill('cobias');await opts().first().click();
  assert.ok(await run.isEnabled());
  await search().fill('cob');
  assert.ok(await run.isDisabled(),'Drive must not use the old ID if the operator edits the search');
  await opts().first().click();assert.ok(await run.isEnabled());
  await page.reload();
  await page.getByRole('button',{name:'Sincronizar Drive'}).click();
  await op.waitFor();assert.equal(await category().inputValue(),'Productos');
  assert.ok(await run.isEnabled(),'Explicit Drive plan persists');
  await run.click();
  await page.waitForFunction(()=>window.results.length===1);
  assert.deepEqual(await page.evaluate(()=>window.results),[['c','Productos']]);
  console.log('PASS Drive: disabled until complete, category/name selection, persisted plan, correct replacement ID');
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('PASS '+(mobile?'mobile viewport':'desktop viewport')+'; no uncaught browser errors and no external service requests');
} catch(error) {
  if(testPage) console.error('Fixture UI at failure:',(await testPage.locator('body').innerText()).slice(-1600));
  throw error;
} finally {await browser.close();}
