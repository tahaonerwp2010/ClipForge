// ClipForge: ready-made 3D objects written with the K helpers (they are also the examples the AI learns from). All stand on the ground at the origin, real size in metres.
export const BUILTIN = {
  lighthouse: `const w=cyl(1.1,1.6,9,'#f3efe6',0,0,0); const s1=cyl(1.12,1.2,1.2,'#d33a2f',0,2.2,0), s2=cyl(1.0,1.1,1.2,'#d33a2f',0,5.2,0);
    const gal=cyl(1.5,1.5,.18,'#2d2d34',0,9,0), lamp=cyl(.6,.6,1.1,'#ffe9a6',0,9.18,0,{emit:1.6}), roof=cone(1.0,.9,'#d33a2f',0,10.28,0), door=box(.5,1,.1,'#6b4426',0,0,1.5), L=light('#ffd98a',6,30,0,9.7,0);
    const g=group(w,s1,s2,gal,lamp,roof,door,L); g.userData.update=t=>{L.intensity=5+4*Math.sin(t*2.4);}; return g;`,
  ship: `const hull=box(2.6,1.0,7,'#7a4a28',0,.2,0), bow=cone(1.3,2.6,'#7a4a28',0,.2,-4.6,{rx:-Math.PI/2}), deck=box(2.3,.1,6.6,'#b98a5a',0,1.2,0);
    const m1=cyl(.1,.12,7,'#5a3a22',0,1.2,-1.2), m2=cyl(.1,.12,6,'#5a3a22',0,1.2,1.6), s1=box(2.2,3.2,.06,'#f4ead2',0,3.4,-1.15), s2=box(2,2.6,.06,'#f4ead2',0,3.2,1.65), flag=box(.9,.5,.04,'#222',0,7.8,-1.2);
    const g=group(hull,bow,deck,m1,m2,s1,s2,flag); g.userData.update=t=>{g.userData.y0??=g.position.y; g.position.y=g.userData.y0+Math.sin(t*1.1)*.14; g.rotation.z=Math.sin(t*.8)*.045; flag.rotation.y=Math.sin(t*6)*.3;}; return g;`,
  rocket: `const body=cyl(.9,.9,5.2,'#f2f2f4',0,.9,0), nose=cone(.9,1.9,'#d33a2f',0,6.1,0), win=sph(.28,'#7fc8ff',0,3.6,.86,{emit:.4});
    const fins=ring(3,(i,a)=>box(.16,1.5,1.0,'#d33a2f',Math.sin(a)*1.0,0,Math.cos(a)*1.0,{ry:a})), band=cyl(.92,.92,.4,'#2f6fe0',0,2.2,0), nozzle=cone(.5,.8,'#555',0,.1,0,{rx:Math.PI});
    return group(body,nose,win,fins,band,nozzle);`,
  house: `const b=box(5,3,4.2,'#e8d9bd',0,0,0), r=cone(3.9,2,'#a8483a',0,3,0,{seg:4,ry:Math.PI/4,sz:.82}), d=box(.9,1.8,.1,'#6b4426',0,0,2.12), w1=box(.9,.9,.1,'#8fc4e8',-1.6,1.1,2.12,{emit:.3}), w2=box(.9,.9,.1,'#8fc4e8',1.6,1.1,2.12,{emit:.3}), ch=box(.5,1.3,.5,'#8a5a4a',1.4,3.2,-.4);
    return group(b,r,d,w1,w2,ch);`,
  tower: `const b=cyl(2,2.2,8,'#a9a39a',0,0,0), top=cyl(2.6,2.6,.8,'#8e887f',0,8,0), cren=ring(8,(i,a)=>box(.7,.7,.7,'#8e887f',Math.sin(a)*2.3,8.8,Math.cos(a)*2.3)), roof=cone(2.2,2.6,'#6d6f88',0,8.8,0,{seg:12}), door=box(1,1.8,.2,'#4a3322',0,0,2.1), flag=box(.9,.5,.04,'#d33a2f',.5,11,0);
    return group(b,top,cren,roof,door,flag);`,
  castle: `const a=[]; a.push(box(12,5,3,'#a9a39a',0,0,0)); a.push(box(2.6,7,3.2,'#9a948b',-6,0,0), box(2.6,7,3.2,'#9a948b',6,0,0)); a.push(cone(1.9,2.4,'#6d6f88',-6,7,0,{seg:8}), cone(1.9,2.4,'#6d6f88',6,7,0,{seg:8}));
    for(let i=-5;i<=5;i+=1.4) a.push(box(.8,.8,.9,'#8e887f',i,5,0)); a.push(box(2.4,3.2,.3,'#3a2a1c',0,0,1.5), box(.08,.5,.5,'#222',-2.4,1,1.6)); return group(a);`,
  igloo: `const d=sph(2.2,'#eef4fa',0,0,0,{sy:.8}), t=box(1.4,1.2,1.8,'#eef4fa',0,0,1.9), e=box(.8,.9,.1,'#223',0,0,2.82); return group(d,t,e);`,
  cactus: `const t=cyl(.28,.32,2.6,'#3f8a3a',0,0,0), a1=cyl(.16,.16,.9,'#3f8a3a',.55,1.1,0), a1b=cyl(.16,.16,.7,'#3f8a3a',.7,1.1,0,{rz:0}), a2=cyl(.16,.16,.8,'#3f8a3a',-.55,.9,0), top=sph(.28,'#3f8a3a',0,2.6,0), f=sph(.1,'#f06a8e',0,2.95,0);
    return group(t,a1,a2,top,f, box(.45,.14,.14,'#3f8a3a',.35,1.1,0), box(.45,.14,.14,'#3f8a3a',-.35,.9,0));`,
  palm: `const t=cyl(.16,.26,5,'#8a6a42',0,0,0,{rz:.08}); const L=ring(8,(i,a)=>box(.28,.06,2.6,'#3e9a3a',Math.sin(a)*1.1,5,Math.cos(a)*1.1,{ry:a,rx:.5})); const c=ring(3,(i,a)=>sph(.2,'#6b4a2a',Math.sin(a)*.3,4.6,Math.cos(a)*.3));
    return group(t,L,c);`,
  tombstone: `const b=box(.9,1.2,.2,'#8d9097',0,0,0), top=cyl(.45,.45,.2,'#8d9097',0,1.2,0,{rx:Math.PI/2}), base=box(1.1,.15,.5,'#6d7077',0,0,0); return group(base,b,move(top,0,1.2,0));`,
  lamp: `const p=cyl(.07,.1,4,'#2a2d33',0,0,0), arm=box(.6,.07,.07,'#2a2d33',.25,4,0), l=sph(.22,'#fff0b8',.55,3.72,0,{emit:2}); return group(p,arm,l,light('#ffe2a0',4,14,.55,3.7,0));`,
  bench: `const s=box(1.8,.08,.5,'#8a5a32',0,.5,0), b=box(1.8,.5,.06,'#8a5a32',0,.9,-.22), l1=box(.08,.5,.5,'#2a2d33',-.8,0,0), l2=box(.08,.5,.5,'#2a2d33',.8,0,0); return group(s,b,l1,l2);`,
  fountain: `const b=cyl(2,2.2,.6,'#b9bcc4',0,0,0), w=cyl(1.8,1.8,.05,'#58b6e8',0,.55,0,{emit:.25}), p=cyl(.25,.35,1.5,'#b9bcc4',0,0,0), t=cyl(.9,.5,.3,'#b9bcc4',0,1.3,0), j=cyl(.05,.05,.9,'#9fdcff',0,1.6,0,{emit:.5}); return group(b,w,p,t,j);`,
  teepee: `const c=cone(1.8,3.8,'#d9b98a',0,0,0,{seg:10}), d=box(.7,1.3,.05,'#3a2a1c',0,0,1.5,{rx:.1}), s=cyl(.04,.04,1.2,'#6b4426',0,3.8,0); return group(c,d,s);`,
  pyramid: `const p=cone(7,6.5,'#d8b878',0,0,0,{seg:4,ry:Math.PI/4}); return group(p);`,
  snowman: `const a=sph(.6,'#ffffff',0,0,0), b=sph(.45,'#ffffff',0,1.0,0), c=sph(.32,'#ffffff',0,1.7,0), n=cone(.06,.3,'#f08a2f',0,1.95,.3,{rx:Math.PI/2}), e1=sph(.04,'#111',-.1,2.0,.28), e2=sph(.04,'#111',.1,2.0,.28), h=cyl(.25,.25,.3,'#222',0,2.15,0);
    return group(a,b,c,n,e1,e2,h);`,
  scarecrow: `const p=cyl(.06,.06,2.4,'#6b4426',0,0,0), a=box(1.5,.08,.08,'#6b4426',0,1.6,0), b=box(.5,.8,.25,'#b8452f',0,.9,0), h=sph(.22,'#d9b25a',0,2.0,0), hat=cone(.3,.4,'#4a3322',0,2.4,0); return group(p,a,b,h,hat);`,
  well: `const b=cyl(.9,.9,.9,'#9a948b',0,0,0), w=cyl(.7,.7,.04,'#1b4a6a',0,.85,0), p1=box(.1,1.6,.1,'#6b4426',-.8,0,0), p2=box(.1,1.6,.1,'#6b4426',.8,0,0), r=box(2,.1,.1,'#6b4426',0,1.6,0), roof=cone(1.5,.7,'#a8483a',0,1.7,0,{seg:4,ry:Math.PI/4}); return group(b,w,p1,p2,r,roof);`,
  stall: `const t=box(2.4,.1,1.2,'#8a5a32',0,1.0,0), l=ring(4,(i,a)=>box(.08,2.2,.08,'#6b4426',Math.sign(Math.sin(a+.78))*1.1,0,Math.sign(Math.cos(a+.78))*.5)), r=box(2.8,.12,1.7,'#d33a2f',0,2.2,0,{rx:.12}), c=box(2.0,.4,.8,'#e8c06a',0,1.1,0), a=sph(.15,'#d33a2f',-.5,1.5,0); return group(t,l,r,c,a);`,
  arch: `const a=box(.7,3.6,.7,'#a9a39a',-1.6,0,0), b=box(.7,3.6,.7,'#a9a39a',1.6,0,0), c=box(4,.7,.8,'#a9a39a',0,3.6,0), k=box(.8,.6,.9,'#8e887f',0,4.3,0); return group(a,b,c,k);`,
  crystal: `const A=ring(5,(i,a)=>cone(.35,1.6+(i%3)*.5,['#7fd8ff','#b48cff','#7fffd0'][i%3],Math.sin(a)*.6,0,Math.cos(a)*.6,{emit:.7,seg:6,rx:Math.sin(a)*.3,rz:Math.cos(a)*.3})), L=light('#9fd8ff',3,10,0,1,0); const g=group(A,L); g.userData.update=t=>{L.intensity=2.5+1.5*Math.sin(t*3);}; return g;`,
  peak: `const a=cone(9,14,'#7c7f86',0,0,0,{seg:7}), b=cone(3.6,4.5,'#f4f7fb',0,9.5,0,{seg:7}); return group(a,b);`,
  cannon: `const b=cyl(.35,.45,2,'#2d2f35',0,.7,0,{rx:Math.PI/2.4}), w1=cyl(.5,.5,.12,'#6b4426',-.55,0,0,{rz:Math.PI/2}), w2=cyl(.5,.5,.12,'#6b4426',.55,0,0,{rz:Math.PI/2}), ba=box(.9,.3,1.6,'#6b4426',0,.35,0); return group(b,w1,w2,ba);`,
  chest: `const b=box(1.1,.6,.7,'#7a4a28',0,0,0), l=cyl(.35,.35,1.1,'#7a4a28',0,.6,0,{rz:Math.PI/2}), g=box(1.14,.1,.74,'#e8b92e',0,.3,0), k=box(.14,.2,.06,'#e8b92e',0,.5,.36), co=sph(.12,'#ffd23c',.2,.58,0,{emit:.6}); return group(b,l,g,k,co);`,
  totem: `const p=cyl(.4,.45,4.5,'#8a5a32',0,0,0), f=ring(4,(i,a)=>box(.9,.5,.2,['#d33a2f','#2f6fe0','#e8b92e','#3f8a3a'][i],0,.5+i*1.0,.4)), w=box(2,.3,.15,'#d33a2f',0,3.2,0); return group(p,f,w);`,
  ferris: `const rim=tor(4,.1,'#e8e8ee',0,-4,0), sp=ring(8,(i,a)=>box(.05,8,.05,'#e8e8ee',0,-4,0,{rz:a/2})), cab=ring(8,(i,a)=>box(.7,.6,.6,['#d33a2f','#2f6fe0','#e8b92e','#3f8a3a'][i%4],Math.sin(a)*4,Math.cos(a)*4-.6,0));
    const w=group(rim,sp,cab), hub=cyl(.25,.25,.5,'#555',0,-.25,0,{rx:Math.PI/2}); w.position.y=5.2; const l1=box(.2,5.6,.2,'#555',-.9,0,0,{rz:.2}), l2=box(.2,5.6,.2,'#555',.9,0,0,{rz:-.2});
    const g=group(w,hub,l1,l2,light('#ffe2a0',3,16,0,5,2)); g.userData.update=t=>{w.rotation.z=t*.22; cab.forEach(c=>{c.rotation.z=-w.rotation.z;});}; return g;`,
  tent_big: `const t=box(5,2.2,5,'#d33a2f',0,0,0), r=cone(4.2,2.6,'#f4ead2',0,2.2,0,{seg:4,ry:Math.PI/4}), f=box(.8,.5,.04,'#e8b92e',0,5.2,0); return group(t,r,f);`,
  boat_small: `const h=box(1.1,.4,3,'#a8483a',0,0,0), b=cone(.55,1.2,'#a8483a',0,0,-2.0,{rx:-Math.PI/2}), s=box(1,.08,.4,'#b98a5a',0,.4,0); const g=group(h,b,s); g.userData.update=t=>{g.userData.y0??=g.position.y; g.position.y=g.userData.y0+Math.sin(t*1.5)*.06; g.rotation.z=Math.sin(t*1.2)*.05;}; return g;`,
  satellite: `const b=box(1,1,1.4,'#c8ccd4',0,0,0), p1=box(3,.05,1.2,'#2f4fa0',-2.2,.5,0,{emit:.2}), p2=box(3,.05,1.2,'#2f4fa0',2.2,.5,0,{emit:.2}), d=cyl(.6,.1,.3,'#e8e8ee',0,1,0); const g=group(b,p1,p2,d); g.userData.update=t=>{g.userData.y0??=g.position.y; g.rotation.y=t*.4; g.position.y=g.userData.y0+Math.sin(t*.9)*.3;}; return g;`,
  trashcan: `const c=cyl(.35,.3,.9,'#4a5560',0,0,0), l=cyl(.38,.38,.08,'#39424b',0,.9,0); return group(c,l);`,
  mailbox: `const p=box(.08,1.1,.08,'#6b4426',0,0,0), b=box(.4,.3,.6,'#2f6fe0',0,1.1,0), f=box(.04,.3,.04,'#d33a2f',.22,1.3,.1); return group(p,b,f);`,
  billboard: `const p1=box(.15,4,.15,'#555',-1.6,0,0), p2=box(.15,4,.15,'#555',1.6,0,0), b=box(5,2.4,.15,'#f4ead2',0,3.6,0), s=box(4.4,1.8,.1,'#2f6fe0',0,3.9,.1,{emit:.3}); return group(p1,p2,b,s);`,
  traffic_light: `const p=cyl(.07,.09,4,'#2a2d33',0,0,0), b=box(.35,1,.3,'#1b1d22',0,3.8,0), r=sph(.11,'#ff3b30',0,4.55,.16,{emit:2}), y=sph(.11,'#554400',0,4.25,.16), g=sph(.11,'#003b10',0,3.95,.16); return group(p,b,r,y,g);`,
  gravecross: `const a=box(.14,1.4,.14,'#8a8f98',0,0,0), b=box(.7,.14,.14,'#8a8f98',0,.9,0); return group(a,b);`,
  hut: `const b=cyl(1.6,1.7,1.8,'#c9a56a',0,0,0), r=cone(2.2,1.8,'#8a6a32',0,1.8,0), d=box(.7,1.2,.1,'#4a3322',0,0,1.65); return group(b,r,d);`,
  skyscraper: `const b=box(4,16,4,'#6f7a8c',0,0,0), w=ring(10,(i)=>box(3.4,.5,.05,'#ffe9a6',0,1.2+i*1.4,2.03,{emit:.5})), r=box(1,1.5,1,'#555',0,16,0); return group(b,w,r);`,
};
BUILTIN.ufo = `const b=cyl(2.6,1.2,.5,'#9aa3b0',0,0,0), r=cyl(2.9,2.6,.18,'#cfd6e0',0,.5,0), d=sph(1.1,'#9fe8ff',0,.6,0,{emit:.5,sy:.8}), ls=ring(8,(i,a)=>sph(.16,'#ffe27a',Math.sin(a)*2.5,.2,Math.cos(a)*2.5,{emit:1.4})), L=light('#aef0ff',6,16,0,-.5,0);
    const g=group(b,r,d,ls,L); g.userData.update=t=>{ls.forEach((m,i)=>{m.material=m.material.clone();m.material.emissiveIntensity=.2+1.6*Math.max(0,Math.sin(t*5+i));}); g.rotation.y=t*.6; g.rotation.z=Math.sin(t*1.3)*.08;}; return g;`;
export const BUILTIN_NAMES = Object.keys(BUILTIN);
