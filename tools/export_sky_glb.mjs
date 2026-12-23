// Saves the garden within the 60 m square of the sky bake as a GLB for bake_sky.py: ground and planters as base_*,
// what stands on them as occ_*. usage: THREE_DIR=<three@0.170.0> node tools/export_sky_glb.mjs out.glb
import {serve,offline,chromium} from '../test/mobile/harness.mjs';
const s=await serve(),b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const c=await b.newContext({viewport:{width:600,height:500},acceptDownloads:true});await offline(c,true);const p=await c.newPage();p.on('pageerror',e=>{console.log('PE',e.message);process.exit(1)});
await p.goto(s.url+'?life=0');await p.waitForFunction(()=>window.__app?.garden?.life,null,{timeout:90000});
const dl=p.waitForEvent('download',{timeout:60000});
const info=await p.evaluate(async()=>{const T=await import('three'),{GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');window.requestAnimationFrame=()=>0;
 const g=__app.garden,out=new T.Scene(),W=g.whole;const near=W.items.filter(i=>Math.abs(i.c.x)<30+i.r&&Math.abs(i.c.z)<30+i.r);
 for(const i of near)for(let k=0;k<3;k++)W.update(i.c,true);
 const plain=new T.MeshStandardMaterial({color:0x888888,side:2}),leaf=new T.MeshStandardMaterial({alphaTest:.36,side:2,map:null});let n=0;
 const put=(m,occ)=>{const ge=new T.BufferGeometry(),a=m.geometry;ge.setAttribute('position',a.attributes.position.clone());const alpha=m.material.alphaTest>0;
  if(alpha){ge.setAttribute('uv',a.attributes.uv.clone());leaf.map=m.material.name==='art'?leaf.map:(m.material.map||leaf.map)}ge.setIndex(a.index?a.index.clone():null);
  m.updateWorldMatrix(true,false);const o=new T.Mesh(ge,alpha?leaf:plain);o.applyMatrix4(m.matrixWorld);o.name=(occ?'occ_':'base_')+n++;out.add(o)};
 const grp=(G)=>G.children.forEach((c,i)=>c.traverse(m=>{if(!m.isMesh||m.material.transparent)return;put(m,i>0)}));
 for(const k in g.items)grp(g.items[k].grp);
 for(const i of near)if(i.near)grp(i.near.grp);
 W.group.children.forEach(m=>{if(m.isMesh&&!m.geometry.attributes.aPl)put(m,true)});
 g.scene.traverse(m=>{if(m.isMesh&&/^sculpture-/.test(m.name)&&!/art|paint/.test(m.name))put(m,true)});
 const gr=new T.Mesh(new T.PlaneGeometry(200,200).rotateX(-Math.PI/2),plain);gr.name='base_ground';out.add(gr);
 const buf=await new GLTFExporter().parseAsync(out,{binary:true,maxTextureSize:1024});
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([buf]));a.download='x.glb';a.click();return [out.children.length,near.filter(i=>i.near).map(i=>i.id),buf.byteLength]});
console.log(JSON.stringify(info));await (await dl).saveAs(process.argv[2]);await b.close();await s.close();
