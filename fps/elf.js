// 由 生成妖精.py 生成，勿手改
window.__elfKit=T=>{
// Editable game balance, independent of the skinned mesh.
const maxHP=100;
const damage=Object.freeze({head:100,chest:45,stomach:35,arm:25,forearm:20,hand:15,thigh:30,shin:20,foot:15});
function life(shots,frame=Infinity){
 let hp=maxHP,hit=null,fatal=null,count=0,loss=0;
 for(let h of shots){
  if(h.f>frame)continue;
  const amount=damage[h.zone];if(!amount)throw Error('Unknown zone '+h.zone);
  loss=Math.min(hp,amount);hit=h;hp-=loss;count++;
  if(hp<=0){fatal=h;break}
 }
 return {hp,hit,loss,count,fatal}
}


const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion(),rad=Math.PI/180,
 rx=a=>Q().setFromAxisAngle(V(1),a*rad),ry=a=>Q().setFromAxisAngle(V(0,1),a*rad),rz=a=>Q().setFromAxisAngle(V(0,0,1),a*rad),
 rot=(p,y=0,r=0)=>ry(y).multiply(rz(r)).multiply(rx(p)),clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t,sm=x=>(x=clamp(x),x*x*(3-2*x)),ramp=(x,a,b)=>sm((x-a)/(b-a)),gauss=(x,c,w)=>Math.exp(-(((x-c)/w)**2));
const pose=(keys,f)=>{
 let i=0;while(i<keys.length-2&&keys[i+1][0]<f)i++;
 const a=keys[i],b=keys[i+1],p=keys[Math.max(i-1,0)],q=keys[Math.min(i+2,keys.length-1)],len=b[0]-a[0],t=clamp((f-a[0])/len);
 return a.slice(1).map((v,j)=>{
  j++;const d=b[j]-v,aa=v-p[j],bb=q[j]-b[j];
  const h=(d,a,s)=>d*a>0?Math.sign(d)*Math.min(2*Math.abs(d),Math.abs(d+a)*len/s):0;
  return v+sm(t)*d+t*(1-t)*((1-t)*h(d,aa,b[0]-p[0])-t*h(d,bb,q[0]-a[0]))
 })
};
const F=144,fps=30,film=[{f:57,zone:'arm',s:1,b:32,o:[.049,-.003,.018]},{f:82,zone:'chest',s:-1,b:61,o:[-.062,.057,.079]},{f:89,zone:'chest',s:1,b:61,o:[.042,.015,.081]}];
function readGLB(buffer){
 const dv=new DataView(buffer),len=dv.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,len))),bin=new Uint8Array(buffer,28+len);
 const a=i=>{let x=doc.accessors[i],v=doc.bufferViews[x.bufferView],Type={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[x.componentType];return new Type(buffer,bin.byteOffset+(v.byteOffset||0)+(x.byteOffset||0),x.count*({VEC3:3,VEC4:4,VEC2:2,SCALAR:1,MAT4:16}[x.type]))};
 const img=doc.bufferViews[doc.images[0].bufferView],imgdata=bin.subarray(img.byteOffset,img.byteOffset+img.byteLength);
 const geometry=new T.BufferGeometry();
 for(let [name,i,k] of [['position',0,3],['normal',1,3],['uv',2,2],['skinIndex',3,4],['skinWeight',4,4]])geometry.setAttribute(name,new T.BufferAttribute(a(i),k));
 geometry.setIndex(new T.BufferAttribute(a(5),1));
 geometry.setAttribute('color',new T.BufferAttribute(a(7),3));
 const controls=doc.meshes[0].primitives[0].targets.map(t=>a(t.POSITION));
 const original=geometry.attributes.position.array.slice(),indices=[];
 for(let i=0;i<original.length;i++)if(controls.some(m=>m[i]!==0))indices.push(i);
 const expression=new Array(8).fill(0);
 function deform(weights){
  if(weights.every((w,j)=>Math.abs(w-expression[j])<.004))return;
  let xyz=geometry.attributes.position.array;
  expression.splice(0,8,...weights);
  for(let i of indices){let z=original[i];for(let j=0;j<8;j++)z+=weights[j]*controls[j][i];xyz[i]=z}
  geometry.attributes.position.needsUpdate=true
 }
 const root=new T.Group(),B=doc.nodes.map((n,i)=>{
  const b=i===65?new T.SkinnedMesh(geometry,new T.MeshBasicMaterial()):i===66?root:new T.Bone();
  if(n.rotation)b.quaternion.fromArray(n.rotation);if(n.translation)b.position.fromArray(n.translation);
  b.name=n.name.split(':').pop();return b
 });
 const parent=[],bind=[],world=[],delta=[];
 doc.nodes.forEach((n,i)=>{for(let j of n.children||[]){B[i].add(B[j]);parent[j]=i}});
 root.updateMatrixWorld(true);
 const skin=doc.skins[0],inv=a(skin.inverseBindMatrices),bones=skin.joints.map(i=>B[i]),skeleton=new T.Skeleton(bones,bones.map((b,j)=>new T.Matrix4().fromArray(inv,j*16)));
 const mesh=B[65];mesh.bind(skeleton,new T.Matrix4());mesh.frustumCulled=false;
 B.forEach((b,i)=>{bind[i]=b.getWorldQuaternion(Q());world[i]=bind[i].clone();delta[i]=Q()});
 function set(i,d){
  delta[i]=d;world[i]=d.clone().multiply(bind[i]);
  B[i].quaternion.copy(world[parent[i]]).invert().multiply(world[i])
 }
 const at=i=>V().setFromMatrixPosition(B[i].matrixWorld);
 const skinned=new Float32Array(original.length),SI=geometry.attributes.skinIndex.array,SW=geometry.attributes.skinWeight.array;
 function skinAll(){                                     // 全部顶点蒙皮一次，返回最低点
  const M=skeleton.boneMatrices,p=geometry.attributes.position.array;let low=1e9;
  for(let i=0,v=0;i<p.length;i+=3,v+=4){
   const x=p[i],y=p[i+1],z=p[i+2];let X=0,Y=0,Z=0;
   for(let j=0;j<4;j++){const w=SW[v+j];if(!w)continue;const o=SI[v+j]*16;
    X+=w*(M[o]*x+M[o+4]*y+M[o+8]*z+M[o+12]);Y+=w*(M[o+1]*x+M[o+5]*y+M[o+9]*z+M[o+13]);Z+=w*(M[o+2]*x+M[o+6]*y+M[o+10]*z+M[o+14])}
   skinned[i]=X;skinned[i+1]=Y;skinned[i+2]=Z;if(Y<low)low=Y
  }
  return low
 }
 function update(){root.updateMatrixWorld(true);skeleton.update()}
 function point(i,offset){return at(i).add(V(...offset).applyQuaternion(delta[i]))}
 function rig(f,events=null,mod=null){
  const status=life(events||film,f);const p=events?withHealth(f,events,status):moviePose(f);if(mod)mod(p);
  const [x,y,z,hp,tp,tr,tw,hp2,hy,hr,base]=p.body;
  B[64].position.set(x,y,z);
  set(64,rot(hp,base,tr*.15));
  for(let [i,t] of [[63,.32],[62,.68],[61,1]])set(i,rot(mix(hp,tp,t),base+tw*t,tr*t));
  set(36,rot(mix(tp,hp2,.55),base+mix(tw,hy,.5),mix(tr,hr,.5)));
  set(35,rot(hp2,hy+base,hr).multiply(ry(42*ramp(-hp,62,88))));
  for(let s of [1,-1]){
   const L=s>0,A=L?32:59,H=A-2,upper=L?4:9;
   const [spread,swing,bend,wrist,pron,curl,shrug]=L?p.L:p.R;
   const tilt=tr*Math.cos(tp*rad),yaw=base+tw*.86;
   set(A+1,delta[61].clone().multiply(rz(s*shrug)));
   const q=ry(yaw).multiply(rz(tilt*.45)).multiply(rx(-swing)).multiply(rz(s*(spread-90)));
   set(A,q);
   const elbow=ry(yaw).multiply(rz(tilt*.45)).multiply(rx(-swing-bend)).multiply(rz(s*(spread*.79-91))).multiply(rx(s*pron*.38));
   set(A-1,elbow);
   let lay=ramp(-hp,63,86);
   if(lay>0){elbow.premultiply(ry(yaw).multiply(rx((s>0?13:9)*lay)).multiply(ry(-yaw)));set(A-1,elbow)}
   const hand=elbow.clone().multiply(ry(s*(wrist+lay*2))).multiply(rx(s*pron*.62));
   set(H,hand);
   for(let j=0;j<5;j++)for(let k=0;k<4;k++){
    let id=H-1-j*4-k,sign=j===0?1:0;
    set(id,hand.clone().multiply(rz(-s*curl*[.45,1,1.28,1.28][k]*(sign?.45:1)*(j===2?1.14:1))).multiply(ry(s*(sign?13:0))))
   }
   const [thigh,shin,foot,open,toe]=L?p.l:p.r;
   let landing=ramp(-hp,70,86);
   set(upper,ry(base+s*open).multiply(rx(-thigh)));
   set(upper-1,ry(base+s*open).multiply(rx(-shin-landing*5.6)));
   set(upper-2,ry(base+s*open*.87).multiply(rx(foot)));
   set(upper-3,ry(base+s*open*.87).multiply(rx(toe)));
   set(upper-4,delta[upper-3].clone())
  }
  update();
  const restFraction=ramp(-hp,72,85);
  if(restFraction>0){
   // Let the wrists settle independently from the wider sleeve cuffs.
   for(let s of [1,-1]){
    let H=s===1?30:57,e=at(H+1),v=at(H).sub(e),to=v.clone(),old=delta[H].clone();
    to.y=.028-e.y;
    const corr=Q().slerp(Q().setFromUnitVectors(v.normalize(),to.normalize()),restFraction);
    set(H+1,delta[H+1].clone().premultiply(corr));set(H,old)
   }
   update()
  }
  const h=status.hit,dt=h?f-h.f:999,dying=status.fatal,dead=Math.max(p.out||0,dying?ramp(dt,4,events?26:19):0);
  let gz=0,gx=0;
  const recent=(events||film).filter(h=>h.f<=f&&f-h.f<36).slice(-3);
  if(recent.length){
   let goal=delta[35].clone(),neckGoal=delta[36].clone();
   for(let h of recent){
    let age=f-h.f;
    let look=ramp(age,2,9)*(1-ramp(age,19,33))*(1-dead);
    if(dying)look*=h===dying?.35:1-ramp(dt,0,4);
    if(look<=0)continue;
   // Keep tracking the skinned triangle, even after a hand/arm has moved away.
   let target;
   if(h.idx)target=h.idx.reduce((p,k,i)=>p.addScaledVector(mesh.getVertexPosition(k,V()),h.bc[i]),V());
   else if(h.b!=null)target=point(h.b,h.o||[0,0,0]);
   else target=at(({head:35,chest:61,stomach:63,arm:h.s>0?32:59,forearm:h.s>0?31:58,hand:h.s>0?30:57,thigh:h.s>0?4:9,shin:h.s>0?3:8,foot:h.s>0?2:7})[h.zone]).add(V(h.s*.032,-.038,.055));
   let d=target.clone().sub(at(35)).applyQuaternion(ry(-base));
   let yaw=clamp(Math.atan2(d.x,Math.max(.036,d.z,.24*Math.abs(d.y)))/rad,-67,67);
   let pitch=clamp(Math.atan2(.042-d.y,Math.max(.025,Math.hypot(d.x,d.z)-.04))/rad,4,84);
   if(h.zone==='head'){yaw=h.s*32;pitch=15}
   const aim=clamp(yaw*.76,-51,51),dip=Math.min(tp+24,clamp(pitch*.70,4,54));
   let q=rot(dip,aim+base,h.s*5);
   let n=rot(mix(tp,dip,.46),base+mix(tw,aim,.39),tr*.65);
   goal.slerp(q,look);neckGoal.slerp(n,look);
    gx=mix(gx,clamp(yaw/49,-1,1),look);gz=mix(gz,clamp(pitch/67,0,.83),look)
   }
   set(36,neckGoal);set(35,goal);update();
   gx*=1-.92*ramp(dt,0,2)*(1-ramp(dt,3,6.5));gz*=1-.92*ramp(dt,0,2)*(1-ramp(dt,3,6.5));
  }
  let pain=Math.max(p.daze||0,h?1-ramp(dt,25,38):0)*(1-dead);
  const blink=ramp(dt,0,2)*(1-ramp(dt,3,6.5))*(1-dead);
  const anger=(1-dead-pain)*(.42+.58*ramp(f,6,26));
  const weights=[anger,pain-blink,dead,blink,Math.max(0,gx),Math.max(0,-gx),gz,0];
  deform(weights);
  // Evaluate skinned contact, including the soles, knees and fingers. Preserve the airborne arc.
  let floor=Math.min(2,skinAll());
  let grounded=events?(status.fatal?1-ramp(f-status.fatal.f,7,13):1):1-ramp(f,89,94);
  if(!events?.length&&events!==null)grounded=1;
  B[64].position.y+=floor<0?-floor+.0005:-(p.snap?floor:Math.min(.018,floor*.95))*Math.max(grounded||0,ramp(-hp,69,83));
  update();return p
 }
 return {skinned,skinAll,expression,deform,B,mesh,root,at,rig,point,update,doc,bin,bind,world,delta,imgdata,geometry,skin,skeleton}
}
// Absolute angles in the character's original Y-up space. Side +1 is anatomical left.
// frame, pelvis XYZ, hip pitch, spine pitch/roll/yaw, head pitch/yaw/roll, heading.
const torso=[
 [0,-.021,.248,.007,55,90,5,-4,115,-7,6,-4],
 [5,-.022,.245,.018,57,94,6,-5,119,-6,7,-4],
 [10,-.017,.261,.002,49,82,4,-5,108,-5,5,-4],
 [16,-.009,.312,-.021,39,59,3,-4,84,-8,6,-3],
 [23,.006,.353,-.032,33,48,2,-3,53,-3,7,-2],
 [30,.008,.368,-.036,32,48,4,-6,21,-5,5,-2],
 [36,.005,.364,-.038,32,49,4,-7,17,-7,3,-2],
 [43,.002,.366,-.036,32,48,3,-7,19,-7,4,-2],
 [51,-.003,.369,-.037,31,47,3,-6,17,-8,4,-3],
 [56,-.004,.372,-.038,31,46,4,-6,16,-8,4,-3],
 [57,-.004,.373,-.041,26,31,6,3,18,-6,7,-3],
 [58,-.007,.382,-.055,17,6,10,19,29,7,14,0],
 [60,-.014,.407,-.084,0,-22,-6,35,-14,22,4,5],
 [62,-.021,.421,-.117,-6,-24,-9,51,-26,35,-9,8],
 [65,-.021,.426,-.146,-2,-11,-5,39,-5,6,-6,12],
 [69,-.016,.420,-.168,2,0,0,27,4,-4,1,16],
 [74,-.006,.407,-.177,5,5,1,24,12,10,6,17],
 [80,.004,.405,-.18,7,8,1,20,20,24,7,18],
 [81,.004,.405,-.18,7,8,1,20,20,24,7,18],
 [82,.005,.406,-.185,6,3,5,8,22,19,9,16],
 [84,.009,.416,-.208,2,-12,7,-14,16,-6,12,11],
 [86,.013,.422,-.237,-3,-21,3,-30,1,-18,9,9],
 [88,.018,.417,-.263,-9,-24,2,-25,-4,-14,4,7],
 [89,.017,.418,-.277,-11,-30,-3,-17,-7,-10,-1,5],
 [91,.008,.424,-.312,-18,-41,-4,-7,-17,-3,-5,2],
 [94,-.004,.431,-.379,-23,-40,-3,3,-13,8,-2,0],
 [97,-.011,.397,-.463,-28,-39,-5,7,-9,6,0,-3],
 [100,-.028,.318,-.556,-34,-49,-7,9,-18,4,-5,-6],
 [103,-.045,.199,-.661,-47,-64,-6,7,-32,5,-6,-7],
 [105,-.055,.104,-.718,-60,-74,-4,3,-54,4,-4,-7],
 [107,-.06,.085,-.74,-68,-91,-1,1,-80,0,0,-7],
 [108,-.061,.086,-.747,-69,-92,0,1,-96,1,2,-7],
 [111,-.062,.102,-.762,-65,-86,1,1,-78,-3,2,-7],
 [115,-.063,.086,-.776,-76,-90,0,1,-88,-9,1,-7],
 [120,-.065,.083,-.783,-85,-90,0,0,-91,-4,0,-7],
 [124,-.066,.083,-.785,-88,-90,0,0,-90,-5,0,-7],
 [131,-.066,.083,-.786,-89,-91,0,0,-92,-6,0,-7],
 [144,-.066,.083,-.786,-89,-91,0,0,-92,-6,0,-7]
];
// Arm abduction, swing, elbow flexion, wrist, forearm twist, finger curl, clavicle lift.
const leftArm=[
 [0,11,-12,38,49,37,12,9],[6,9,-14,44,44,35,13,11],[12,6,-5,25,20,26,11,8],
 [21,2,2,9,5,18,13,2],[30,4,1,8,3,16,15,-2],[46,4,-2,10,3,15,19,-3],[56,5,-1,10,4,14,19,-3],
 [58,7,-1,23,14,10,22,12],[60,55,38,36,11,20,15,12],[62,73,44,23,7,24,8,5],
 [65,48,6,14,5,0,7,0],[69,33,-10,16,2,-6,6,-1],[76,19,-14,18,6,-9,10,-1],[81,16,-15,14,8,-8,13,-2],
 [83,31,-37,25,0,-5,14,4],[85,50,-47,38,-10,1,17,7],[88,64,-2,34,5,8,13,6],
 [90,65,49,41,4,14,15,8],[94,60,72,44,7,24,16,4],[99,71,95,37,4,14,15,5],
 [103,79,104,46,-9,4,12,4],[107,74,96,38,-1,4,9,2],[110,76,78,25,2,4,7,0],
 [113,69,79,18,7,8,11,0],[117,64,80,14,2,4,13,0],[124,61,81,13,1,3,17,0],[144,61,81,13,1,3,17,0]
];
const rightArm=[
 [0,14,-14,37,52,-31,15,10],[6,12,-18,49,44,-34,14,10],[12,9,-6,27,27,-24,13,7],
 [19,8,2,12,7,-15,16,3],[30,13,2,16,8,-10,23,0],[42,15,4,16,6,-12,24,0],[56,16,6,15,6,-15,20,0],
 [58,20,14,17,-6,-12,15,1],[60,60,41,23,-19,-27,13,7],[63,76,57,19,-26,-46,11,9],
 [66,53,49,38,-16,-32,13,5],[70,41,27,25,-12,-28,9,2],[76,31,3,14,0,-15,6,-1],[81,27,-4,14,5,-14,10,-2],
 [83,47,-27,25,5,-1,12,3],[87,53,-17,19,7,6,11,4],[91,56,31,37,4,-7,16,6],
 [96,68,69,51,9,-19,18,8],[100,72,84,49,9,-21,14,6],[105,66,104,43,1,-20,8,3],
 [108,57,81,38,-2,-20,7,0],[112,53,77,24,4,-17,12,-1],[115,48,84,21,7,-8,8,0],
 [119,42,81,16,5,-8,14,0],[124,41,82,13,4,-8,18,0],[144,41,82,13,4,-8,18,0]
];
// Solve the two knee chains to planted ankles until the rearward launch.
function planted(body,s,footZ,ankle=.057,opening=8,foot=0){
 let [x,y,z,hp,tp,tr,tw,_,__,___,base]=body;
 const h=V(.05465*s,-.0313,0).applyQuaternion(rot(hp,base,tr*.15));
 let dy=y+h.y-ankle,dz=footZ-z-h.z,d=clamp(Math.hypot(dy,dz),.059,.3878);
 let a=Math.atan2(dz,dy)/rad,b=Math.acos(clamp((.1837**2+d*d-.2048**2)/(.3674*d),-1,1))/rad;
 return [a+b,a+b-Math.acos(clamp((d*d-.1837**2-.2048**2)/(.3674*.2048),-1,1))/rad,foot,opening,Math.min(foot,0)]
}
const kickL=[[88,39,-17,1,12,0],[95,69,3,-6,15,-4],[100,96,25,-32,18,-29],[105,143,87,-63,16,-59],[109,160,127,-68,16,-70],[114,152,106,-59,14,-59],[119,116,62,-50,12,-49],[122,98,72,-69,14,-69],[125,102,75,-63,14,-63],[132,98,73,-67,15,-68],[144,98,73,-67,15,-68]];
const kickR=[[88,18,-12,2,10,0],[93,26,-15,6,13,5],[97,57,-19,12,9,11],[102,100,19,-24,12,-21],[106,132,74,-54,9,-51],[110,132,93,-75,6,-75],[114,123,89,-70,7,-68],[119,104,67,-58,9,-58],[122,95,76,-67,10,-66],[125,99,76,-63,10,-64],[132,95,77,-65,11,-65],[144,95,77,-65,11,-65]];
function lerpA(a,b,t){return a.map((v,i)=>mix(v,b[i],t))}
function legs(body,f){
 let t=ramp(f,5,29);
 let l=planted(body,1,.068-.032*ramp(f,61,75)-.153*ramp(f,81,94),.051+.091*gauss(f,86,4),15+10*(1-t),11*gauss(f,86,5));
 let r=planted(body,-1,-.154+.048*t-.117*ramp(f,58,67)-.047*ramp(f,82,91),.041+.041*(1-t)+.056*gauss(f,62,3),10,47*(1-t)+16*gauss(f,62,4));
 return [lerpA(l,pose(kickL,f),ramp(f,88,94)),lerpA(r,pose(kickR,f),ramp(f,90,97))]
}
function moviePose(f){
 let body=pose(torso,f),[l,r]=legs(body,f);
 return {body,L:pose(leftArm,f),R:pose(rightArm,f),l,r}
}
function idlePose(f){
 let p=moviePose(Math.min(f,56));if(f>56){
  let t=f-56,k=Math.sin(t*.116);
  p.body[1]+=.003*k;p.body[4]+=1.25*k;p.body[7]+=2.7*Math.sin(.084*t);p.body[8]+=5.5*Math.sin(.049*t);p.L[1]+=2*k;p.R[2]+=1.4*k;
  [p.l,p.r]=legs(p.body,56)
 }return p
}
const profiles={
 head:     [17,-38, -40,16, 8, 1,1.15],
 forearm:  [34,-10,-4,25,16,-2,.71],

 chest:    [20,-35, -18,19, 8, 1,1.04],
 stomach:  [33, 38,  24,13,15,-9,.79],
 arm:      [27,-29, -14,40,13, 3,1.1],
 hand:     [40,  4,  11,17,11,-5,.63],
 thigh:    [23, 21,  14,15,24,-8,.67],
 shin:     [22, 27,  18,12,27,-9,.6],
 foot:     [26, 16,  13, 9,21,-7,.55]
};
const labels={head:'头部',forearm:'前臂',chest:'胸口',stomach:'腰腹',arm:'上臂',hand:'手部',thigh:'大腿',shin:'小腿',foot:'脚部'};
const isLeg=z=>['thigh','shin','foot'].includes(z),isArm=z=>['forearm','arm','hand'].includes(z);
function livePose(f,events){
 const e=events.filter(h=>h.f<=f);if(!e.length)return idlePose(f);
 const first=e[0],u=f-first.f,s=first.s,kind=first.zone,leg=isLeg(kind),arm=isArm(kind),gut=kind==='stomach';
 let [duration,punch,nod,turn,lean,raise,power]=profiles[kind],angle=first.angle||0;
 const latency=Math.min(duration,...e.slice(1).map(h=>h.f-first.f+5));
 let start=idlePose(first.f),p=idlePose(Math.min(56,first.f+u*.7)),b=p.body;
 if(first.f>=56)p=start,b=p.body;
 let t=Math.max(0,u-latency),k=ramp(u,0,6),push=k*(1-ramp(u,9,31)),fast=ramp(u,0,3)*(1-ramp(u,4,17));
 let contact=clamp(Math.abs(first.lateral??.62),.05,1),side=s*(.5+contact*.5),force=first.force||1;
 let yaw=angle*.36;
 b[0]+=(s*(leg?.12:.044)-Math.sin(angle*rad)*.17)*k;
 b[1]+=raise*.008*push-(leg?.143:gut?.059:0)*ramp(u,2,16);
 b[2]-=power*(.072*fast+.093*k);
 b[3]-=7*push+(leg?-6:6)*fast;
 b[4]+=punch*.75*push+(.42*punch-11)*fast-17*k*(gut?0:1);
 b[5]+=side*(leg||gut||arm?-1:1)*lean*push;
 b[6]+=side*turn*(push+.58*fast)+yaw*push;
 b[7]+=nod*gauss(u,5,4)*k+(kind==='head'?-33:9)*fast;
 b[8]-=side*(kind==='head'?37:16)*fast;
 b[9]+=side*(kind==='head'?29:10)*push;
 b[10]+=k*(yaw+side*9);
 for(let a of [1,-1]){
  let m=a===1?p.L:p.R,same=a===s,hit=arm&&same;
  m[0]+=push*(hit?52:leg?(same?9:44):gut?9:same?36:47);
  m[1]+=fast*(hit?-65:leg?39:gut?28:26)+push*(same?16:6);
  m[2]+=push*(hit?36:gut?60:leg?16:5);
  m[3]+=(same?-25:16)*fast;m[5]+=push*(hit?24:5);m[6]+=fast*(hit?12:4)
 }
 const prevL=p.l,prevR=p.r;
 if(leg||gut){
  let plantedZ=leg&&s>0?-.077:.065;
  p.l=planted(b,1,plantedZ-.043*k,.058+(s===1&&leg?.087*fast:0),20+9*push);
  p.r=planted(b,-1,-.116-.075*k,.058+(s===-1&&leg?.074*fast:0),14+8*push);
  let limb=s===1?p.l:p.r;
  if(leg){limb[1]-=fast*(kind==='thigh'?12:27);limb[2]+=fast*28}
 }else [p.l,p.r]=legs(b,55+Math.min(20,u*.97));
 p.l=lerpA(prevL,p.l,ramp(u,0,5));p.r=lerpA(prevR,p.r,ramp(u,0,5));
 const fall=moviePose(89+Math.min(t*1.07,55)),phase=ramp(u,Math.max(0,latency-5),latency+8);
 const offset=side*(leg?-26:arm?26:16)+angle*.46;
 let z=fall.body[2]+.277,drift=clamp(1.1*power,.73,1.15);
 fall.body[0]=s*(leg?.115:.047)+z*Math.sin(offset*rad)*drift;
 fall.body[2]=-.15*power+z*Math.cos(offset*rad)*drift;
 fall.body[10]+=offset;fall.body[5]+=(leg?-1:1)*side*20*(1-ramp(t,5,18));
 fall.body[6]+=side*22*(1-ramp(t,6,20));
 fall.body[8]+=side*16*ramp(t,16,32);
 if(s<0){[fall.L,fall.R]=[fall.R,fall.L];[fall.l,fall.r]=[fall.r,fall.l]}
 let close=s===1?fall.L:fall.R,far=s===1?fall.R:fall.L;
 close[0]+=leg?12:arm?-22:4;far[0]+=leg?3:gut?-17:9;
 let kl=s===1?fall.l:fall.r;
 kl[0]-=(leg?30:gut?14:3)*gauss(t,17,8);kl[3]+=leg?11:1;
 if(leg){fall.body[1]-=.095*(1-ramp(t,6,16));fall.body[3]+=11*gauss(t,6,4)}
 for(let key in p)p[key]=lerpA(p[key],fall[key],phase);
 for(let hit of e.slice(1)){
  let dt=f-hit.f,w=ramp(dt,0,2)*(1-ramp(dt,3,13))*(1-ramp(t,11,19)),sg=hit.s;
  let a=profiles[hit.zone];
  p.body[4]+=a[1]*w*.42;p.body[5]+=sg*a[4]*w*.58;p.body[6]+=sg*a[3]*w*.75;
  p.body[7]+=a[2]*w*.8;
  (sg===1?p.L:p.R)[0]+=w*(isArm(hit.zone)?27:9);(sg===1?p.l:p.r)[0]+=isLeg(hit.zone)?w*22:0
 }
 return p
}



const reaction={
 head:[-11,6,7,6,2,8,19,.016],chest:[-23,4,12,17,9,8,9,.017],
 stomach:[22,6,5,-2,21,44,6,.065],arm:[-8,9,23,41,-34,30,5,.01],
 forearm:[-3,5,10,21,19,43,4,.005],hand:[-1,3,4,8,12,36,3,.002],
 thigh:[5,12,7,18,8,8,7,.067],shin:[4,9,5,14,10,10,5,.058],foot:[2,5,3,8,8,6,3,.028]
};

// Restore the same breathing and foot targets once the pulse has dissipated.
function recover(f,all){
 let p=idlePose(f),b=p.body;
 for(let e of all){
  const dt=f-e.f;if(dt<=0||dt>=36)continue;
  const z=e.zone,s=e.s,leg=isLeg(z),arm=isArm(z),hand=z==='hand',gut=z==='stomach';
  const [pitch,bend,twist,lift,swing,flex,neck,drop]=reaction[z];
  const fast=ramp(dt,0,2.6)*(1-ramp(dt,3,12)),drag=ramp(dt,.5,5)*(1-ramp(dt,6,26)),h=fast*.62+drag*.38;
  const w=clamp(Math.abs(e.lateral??.7),.22,1),rise=.62+.38*ramp(f,5,22);
  b[0]+=s*(leg?.036:arm?.009:.005)*drag;
  b[1]-=drop*drag*rise;
  b[2]-=(z==='chest'?.044:arm?.012:.007)*h;
  b[3]+=(gut?8:leg?5:-2)*drag;
  b[4]+=pitch*h;b[5]+=s*bend*drag*(leg?-1:1);b[6]+=twist*s*h*w;
  b[7]-=neck*fast;b[8]+=s*(z==='head'?16:4)*fast;b[9]+=s*neck*.55*h;
  for(let side of [1,-1]){
   const a=side===1?p.L:p.R,same=side===s;
   const local=arm?(same?1:.09):leg?(same?1:1.3):1;
   a[0]+=lift*drag*local;
   a[1]+=swing*h*local;
   a[2]+=flex*drag*local;
   a[3]+=local*(hand?-33:arm?-14:4)*fast;a[4]+=local*(arm?-17:5)*fast;
   a[5]+=local*(hand?30:13)*h;a[6]+=local*(arm?9:3)*h
  }
  if(leg){
   let q=s===1?p.l:p.r,other=s===1?p.r:p.l;
   q[0]+=(z==='thigh'?30:19)*drag;q[1]-=(z==='shin'?33:14)*fast;
   q[2]+=(z==='foot'?32:17)*fast;q[3]+=9*h;
   other[0]+=11*drag;other[1]-=11*drag
  }
 }
 const q=idlePose(f);
 for(let k of ['body','L','R','l','r'])p[k]=p[k].map((v,i)=>{
  const a=k==='body'?[.055,.088,.065,17,30,21,38,29,32,23,15][i]:[49,52,63,48,42,33,16][i];
  return q[k][i]+clamp(v-q[k][i],-a,a)
 });
 if(f>56&&!all.some(e=>isLeg(e.zone)&&f-e.f>=0&&f-e.f<36))[p.l,p.r]=legs(b,56);
 return p
}
function withHealth(f,events,status){
 const u=status.fatal;
 if(!u)return recover(f,events);
 const t=f-u.f,low=isLeg(u.zone)||u.zone==='stomach',blend=low?ramp(t,profiles[u.zone][0]-6,profiles[u.zone][0]+18):ramp(t,0,6);
 const from=recover(low?Math.min(f,u.f+4):f,events),to=livePose(f,[u]);
 for(let k in to)to[k]=lerpA(from[k],to[k],blend);
 return to
}

const paints=[['曳光',0xffc574,1],['亮芯',0xfff8de,1],['飞沫',0xf3fafb,.86],['水珠',0xd7e5ee,.57],['裂纹',0x493634,.91],['光晕',0xffca71,.26]];
const sphere=new T.IcosahedronGeometry(1,1);
const axis=V(0,1,0);
const align=d=>Q().setFromUnitVectors(axis,d.clone().normalize());
const rng=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
// Return the surface triangle under the cursor, interpolating all twelve skin weights.
function pick(rig,ray){
 const {mesh,geometry,skin,at,delta}=rig;
 mesh.boundingSphere=new T.Sphere(at(64),1.35);mesh.boundingBox=null;
 const hits=ray.intersectObject(mesh,false);if(!hits.length)return null;
 const hit=hits[0],idx=[hit.face.a,hit.face.b,hit.face.c],pts=idx.map(i=>mesh.getVertexPosition(i,V()));
 const bc=T.Triangle.getBarycoord(hit.point,...pts,V()).toArray(),sums={};
 for(let j=0;j<3;j++)for(let i=0;i<4;i++){
  let b=skin.joints[geometry.attributes.skinIndex.getComponent(idx[j],i)];
  sums[b]=(sums[b]||0)+bc[j]*geometry.attributes.skinWeight.getComponent(idx[j],i)
 }
 const b=+Object.keys(sums).sort((u,v)=>sums[v]-sums[u])[0],pt=hit.point,
  local=pt.clone().sub(at(61)).applyQuaternion(delta[61].clone().invert()),lx=local.x;
 let s=lx>=0?1:-1,zone='chest';
 if(b<=9){
  s=b<=4?1:-1;const top=s===1?4:9;
  zone=b%5===4?'thigh':b%5===3?'shin':'foot';
  if(pt.y<at(top-2).y+.005&&pt.distanceTo(at(top-2))<.148)zone='foot'
 }
 else if(b>=34&&b<=36)zone='head';
 else if(b===64||b===63||b===62)zone='stomach';
 else if(b<61){
  s=b<=33?1:-1;let a=b<=33?32:59;
  zone=b>=a?'arm':b===a-1?'forearm':'hand'
 }else if(b===61&&Math.abs(lx)>.072&&local.y>.033)zone='arm';
 let dir=ray.ray.direction.clone(),angle=Math.atan2(-dir.x,-dir.z)/rad;
 if(Math.abs(angle)>90)angle=Math.sign(angle)*(180-Math.abs(angle));
 return {s,b,zone,idx,bc,pt:pt.clone(),dir,angle,lateral:lx/.121}
}
function match(rig,e){
 const ideal=rig.point(e.b,e.o),d=V(.23,.052,-.97).normalize();
 let h=pick(rig,new T.Raycaster(ideal.clone().addScaledVector(d,-.24),d));
 if(!h)return {...e,pt:ideal,dir:d};
 return {...h,...e,dir:d}
}
function surface(rig,h){
 if(!h.idx)return {pt:rig.point(h.b,h.o),n:V(0,0,1)};
 let vs=h.idx.map(i=>rig.mesh.getVertexPosition(i,V())),pt=V();
 vs.forEach((v,i)=>pt.addScaledVector(v,h.bc[i]));
 let n=new T.Triangle(...vs).getNormal(V());if(n.dot(pt.clone().sub(rig.at(h.b)))<0)n.negate();
 return {pt:pt.addScaledVector(n,.0017),n}
}
function burst(h,id=1){
 let r=rng(355+id*91),{pt,dir:d,s,zone}=h,ops=[];
 function add(paint,name,lo,hi,fn){ops.push({paint,name,lo:lo+h.f,hi:hi+h.f,fn:(f,rig)=>fn(f-h.f,rig)})}
 const size=zone==='hand'||zone==='foot'?.66:zone==='head'?.84:1;
 for(let j of [0,1,2]){
  add([5,0,1][j],'弹道',-1,2.5,t=>{
   const center=t<0?-.39+t*1.18:mix(-.39,.92,t/2.5),length=.58*(1-.27*Math.abs(t)),w=[.007,.0024,.0012][j]*(1-ramp(t,1,2.5));
   return [pt.clone().addScaledVector(d,center),align(d),V(w,length,w)]
  })
 }
 for(let j of [1,5]){
  add(j,'命中',0,3,t=>{
   let v=(j===1?.022:.043)*size*(1-ramp(t,.05,2));
   return [pt.clone().addScaledVector(d,-.014),Q(),V(v,v,v)]
  })
 }
 for(let j=0;j<12;j++){
  const a=r()*Math.PI*2,dir=V(Math.cos(a),Math.sin(a),r()*.8-.4).addScaledVector(d,r()*1.8).normalize(),spd=(.34+r()*.88)*size,
   len=.024+r()*.038,w=.0018+r()*.005,span=2.5+r()*3;
  add(j%3?1:2,'飞溅',0,span,t=>{
   let R=1-ramp(t,.28,span),l=len*(.48+sm(t))*R;
   return [pt.clone().addScaledVector(dir,.017+spd*t*.039+l),align(dir),V(w*R,l,w*R)]
  })
 }
 for(let j=0;j<50;j++){
  const a=r()*Math.PI*2,spd=(.023+r()*.044)*size,jump=r()*.048,dir=V(Math.cos(a),Math.sin(a)*.76+.42,r()-.5).normalize().multiplyScalar(spd);
  dir.addScaledVector(d,j<21?.067+r()*.03:-.007+r()*.012);
  const v=(.002+r()**2*.010)*size,delay=r()*.8,span=14+r()*39,tail=j%4===0;
  add(j%4===0?2:3,'水珠',delay,span,t=>{
   let a=t-delay,dist=tail?(.5*a+2*(1-Math.exp(-a*.2))):5.8*(1-Math.exp(-a*.19));
   let p=pt.clone().addScaledVector(dir,dist);p.y+=.003*a-.00024*a*a;
   let w=v*(.58+.42*sm(t/3))*(1-ramp(t,.52*span,span))*ramp(p.y,0,.03);
   return [p,Q(),V(w,w*(1+.95*(1-sm(t/4))),w)]
  })
 }
 if(zone!=='head'&&zone!=='hand'&&zone!=='foot'){
  for(let j=0;j<5;j++){
   let a=j*2*Math.PI/5+.2,w=j===0?.004:.0013;
   add(4,'布面破口',1,999,(t,rig)=>{
    let {pt:p,n}=surface(rig,h);
    const D=V().crossVectors(n,Math.abs(n.y)>.9?V(1):V(0,1)).normalize().applyAxisAngle(n,a);
    return [p.addScaledVector(D,j===0?0:.006),align(D),V(w,j===0?.004:.005,w)]
   })
  }
 }
 return ops
}
function state(op,f,rig){
 if(f<op.lo||f>=op.hi)return null;
 return op.fn(f,rig)
}

return {maxHP,damage,life,moviePose,livePose,readGLB,labels,profiles,paints,sphere,pick,burst,state,V}};
