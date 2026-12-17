/* MENU.JS — Startscherm & Home/Menu interactie (existing logic) */
class MenuExperience {
  constructor(onSelectEdition) {
    this.onSelectEdition=onSelectEdition;
    this.menuView=document.getElementById('menu-view');this.menuRight=document.getElementById('menu-right');this.rows=Array.from(this.menuView.querySelectorAll('.edition-row'));
    this.shoes=[document.getElementById('menu-shoe-left'),document.getElementById('menu-shoe-right')];
    this.gap=5;this.currentSide='right';this.crossState='walking';this.isStepping=false;this.stepStartTime=0;this.stepDuration=120;this.frontShoeIdx=1;this.expandedEdition=0;this.lastEditionsTopY=null;
    this.prevBox=document.getElementById('preview-auto-walk');this.prevShoes=[document.getElementById('prev-shoe-left'),document.getElementById('prev-shoe-right')];
    this.prevFrontIdx=1;this.prevIsStepping=false;this.prevStepStart=0;this.prevStepDuration=340;this.prevGroundX=[0,0];this.prevInitialized=false;
    this.prevCorridorCanvas=document.getElementById('preview-corridor-canvas');this.prevCorridorCtx=this.prevCorridorCanvas.getContext('2d');this.prevWalkZ=0;
    this.resetPositions();this.bindEvents();this.tick(performance.now());
  }
  isActive(){return this.menuView.classList.contains('open');}
  getDividerX(){return window.innerWidth*0.465;}
  getEditionsTopY(){if(this.rows[0]){const rect=this.rows[0].getBoundingClientRect();if(rect.top>0)return rect.top;}return window.innerHeight*0.68;}
  getRightFloorCenterY(editionsTopY=this.getEditionsTopY()){return Math.max(this.wordHeight*0.55+4,editionsTopY-this.wordHeight*0.5-2);}
  resetPositions(){
    const rect=this.shoes[0].getBoundingClientRect();this.wordWidth=rect.width||66;this.wordHeight=rect.height||24;this.minStride=this.wordWidth+this.gap;
    const startX=window.innerWidth*0.74,startY=window.innerHeight*0.28;
    this.mouse={x:startX+this.minStride*0.85,y:startY+this.wordHeight*1.1};this.currentSide='right';this.crossState='walking';this.isStepping=false;this.lastEditionsTopY=this.getEditionsTopY();
    this.groundPos=[{x:startX,y:startY},{x:startX+this.minStride*0.85,y:startY+this.wordHeight*1.1}];
    this.renderShoe(this.shoes[0],this.groundPos[0].x,this.groundPos[0].y,0);this.renderShoe(this.shoes[1],this.groundPos[1].x,this.groundPos[1].y,0);
  }
  renderShoe(el,tipX,tipY,tiltDeg=0,wordW=this.wordWidth){const rad=tiltDeg*(Math.PI/180);const lift=Math.abs(Math.sin(rad))*(wordW*0.5)*0.85;el.style.transform=`translate3d(${tipX}px, ${tipY-lift}px, 0) translate(-100%, -50%) rotate(${tiltDeg}deg)`;}
  getFootRollAngle(t){if(t<0.25)return Math.sin((t/0.25)*(Math.PI/2))*16;if(t<0.78){const p=(t-0.25)/0.53;return 16-(p*p*(3-2*p))*30;}const p=(t-0.78)/0.22;return -14*(1-(1-Math.pow(1-p,2)));}
  syncFeetWithEditionFloor(editionsTopY){
    const maxRightY=this.getRightFloorCenterY(editionsTopY);
    if(this.lastEditionsTopY!==null&&Math.abs(editionsTopY-this.lastEditionsTopY)>0.05){
      const prevFloorY=this.getRightFloorCenterY(this.lastEditionsTopY),deltaFloorY=maxRightY-prevFloorY;
      if(this.currentSide==='right'){
        for(let i=0;i<2;i++){const wasStandingOnEdge=Math.abs(this.groundPos[i].y-prevFloorY)<18;if(wasStandingOnEdge||this.groundPos[i].y>maxRightY)this.groundPos[i].y=Math.min(maxRightY,Math.max(this.wordHeight*0.55+4,this.groundPos[i].y+deltaFloorY));}
        if(this.isStepping&&this.stepTargetPos){this.stepTargetPos.y=Math.min(maxRightY,this.stepTargetPos.y);this.stepStartPos.y=Math.min(maxRightY,this.stepStartPos.y);}
        if(!this.isStepping){this.renderShoe(this.shoes[0],this.groundPos[0].x,this.groundPos[0].y,0);this.renderShoe(this.shoes[1],this.groundPos[1].x,this.groundPos[1].y,0);}
      }
    }
    this.lastEditionsTopY=editionsTopY;return maxRightY;
  }
  updateMainWalker(now){
    if(!this.isActive()||window.innerWidth<=768)return;
    const dividerX=this.getDividerX(),editionsTopY=this.getEditionsTopY(),maxRightY=this.syncFeetWithEditionFloor(editionsTopY),mouseSide=this.mouse.x<dividerX?'left':'right';
    if(this.crossState==='walking'&&mouseSide!==this.currentSide)this.crossState='gathering';else if(this.crossState==='gathering'&&mouseSide===this.currentSide)this.crossState='walking';
    if(!this.isStepping){
      if(this.crossState==='gathering'){
        const standOffset=this.currentSide==='right'?(this.wordWidth+10):-10,lineX=dividerX+standOffset,rowGap=this.wordHeight*0.68;
        const maxY=Math.min(window.innerHeight-36,maxRightY-rowGap),gatherY=Math.max(36,Math.min(maxY,this.mouse.y));
        const targets=[{x:lineX,y:gatherY-rowGap},{x:lineX,y:gatherY+rowGap}];
        const d0=Math.hypot(targets[0].x-this.groundPos[0].x,targets[0].y-this.groundPos[0].y),d1=Math.hypot(targets[1].x-this.groundPos[1].x,targets[1].y-this.groundPos[1].y);
        if(d0<5&&d1<5){this.groundPos[0]={...targets[0]};this.groundPos[1]={...targets[1]};this.crossState='jumping';this.isStepping=true;this.stepStartTime=now;this.stepDuration=235;this.jumpStart=[{...targets[0]},{...targets[1]}];const landOffset=this.currentSide==='right'?-10:(this.wordWidth+10),landX=dividerX+landOffset;this.jumpTarget=[{x:landX,y:gatherY-rowGap},{x:landX,y:gatherY+rowGap}];return;}
        const movingIdx=d0>=d1?0:1,target=targets[movingIdx],dist=movingIdx===0?d0:d1,stepDist=Math.min(dist,this.minStride*1.1),ratio=stepDist/Math.max(1,dist);
        this.frontShoeIdx=1-movingIdx;this.stepStartPos={...this.groundPos[movingIdx]};this.stepTargetPos={x:this.stepStartPos.x+(target.x-this.stepStartPos.x)*ratio,y:this.stepStartPos.y+(target.y-this.stepStartPos.y)*ratio};this.stepDuration=115;this.isStepping=true;this.stepStartTime=now;this.shoes[movingIdx].classList.add('in-air');this.shoes[1-movingIdx].classList.remove('in-air');return;
      }
      const targetMouseX=this.currentSide==='right'?Math.max(dividerX+this.wordWidth+8,this.mouse.x):Math.min(dividerX-8,this.mouse.x);
      const targetMouseY=this.currentSide==='right'?Math.max(this.wordHeight*0.55+4,Math.min(maxRightY,this.mouse.y)):Math.max(30,Math.min(window.innerHeight-30,this.mouse.y));
      const frontPos=this.groundPos[this.frontShoeIdx],dx=targetMouseX-frontPos.x,dy=targetMouseY-frontPos.y,dist=Math.hypot(dx,dy);
      if(dist<this.minStride)return;
      const backIdx=1-this.frontShoeIdx;this.shoes[backIdx].classList.add('in-air');this.shoes[this.frontShoeIdx].classList.remove('in-air');this.stepStartPos={...this.groundPos[backIdx]};const stepDist=Math.min(dist,this.minStride*1.12),ratio=stepDist/dist;let targetX=frontPos.x+dx*ratio,targetY=frontPos.y+dy*ratio;
      if(Math.abs(targetX-frontPos.x)<this.minStride&&Math.abs(targetY-frontPos.y)<this.wordHeight+this.gap){const altDir=(this.currentSide==='right'&&frontPos.y+this.wordHeight+this.gap>maxRightY)?-1:(dy>=0?1:-1);targetY=frontPos.y+altDir*(this.wordHeight+this.gap);}
      if(this.currentSide==='right')targetY=Math.max(this.wordHeight*0.55+4,Math.min(maxRightY,targetY));
      this.stepTargetPos={x:targetX,y:targetY};this.stepDuration=115;this.isStepping=true;this.stepStartTime=now;
    }else{
      const elapsed=now-this.stepStartTime,t=Math.min(1,elapsed/this.stepDuration);
      if(this.crossState==='jumping'){
        const ease=t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2,hopHeight=24,liftY=Math.sin(t*Math.PI)*hopHeight,dir=this.currentSide==='right'?-1:1,hopTilt=Math.sin(t*Math.PI)*11*dir;
        for(let i=0;i<2;i++){const cx=this.jumpStart[i].x+(this.jumpTarget[i].x-this.jumpStart[i].x)*ease,cy=this.jumpStart[i].y+(this.jumpTarget[i].y-this.jumpStart[i].y)*ease;this.renderShoe(this.shoes[i],cx,cy-liftY,hopTilt);}
        if(t>=1){this.groundPos[0]={...this.jumpTarget[0]};this.groundPos[1]={...this.jumpTarget[1]};this.renderShoe(this.shoes[0],this.groundPos[0].x,this.groundPos[0].y,0);this.renderShoe(this.shoes[1],this.groundPos[1].x,this.groundPos[1].y,0);soundEngine.playJumpLanding();this.currentSide=this.currentSide==='right'?'left':'right';this.crossState='walking';this.isStepping=false;}
      }else{
        const backIdx=1-this.frontShoeIdx,movingShoe=this.shoes[backIdx],movePhase=Math.min(1,t/0.82),easedMove=1-Math.pow(1-movePhase,2.5),curX=this.stepStartPos.x+(this.stepTargetPos.x-this.stepStartPos.x)*easedMove,curY=this.stepStartPos.y+(this.stepTargetPos.y-this.stepStartPos.y)*easedMove,liftY=Math.sin(movePhase*Math.PI)*Math.max(22,this.wordHeight*0.78),rollDeg=this.getFootRollAngle(t);
        this.renderShoe(movingShoe,curX,curY-liftY,rollDeg);
        if(t>=1){this.groundPos[backIdx]={...this.stepTargetPos};this.renderShoe(movingShoe,this.stepTargetPos.x,this.stepTargetPos.y,0);soundEngine.playDryStep(backIdx===0,0.35);this.frontShoeIdx=backIdx;this.isStepping=false;}
      }
    }
  }
  initEdition1Preview(){const pW=this.prevShoes[0].offsetWidth||140,stride=pW+10;this.prevGroundX=[0,stride];this.prevFrontIdx=1;this.prevIsStepping=false;this.prevInitialized=true;}
  updateEdition1Preview(now){
    if(!this.isActive()||this.expandedEdition!==1)return;
    const boxW=this.prevBox.clientWidth,boxH=this.prevBox.clientHeight;if(boxW<40||boxH<40)return;
    const pW=this.prevShoes[0].offsetWidth||140,pH=this.prevShoes[0].offsetHeight||56,stride=pW+10,midY=boxH*0.54;
    if(!this.prevInitialized)this.initEdition1Preview();
    if(!this.prevIsStepping){
      if(this.prevGroundX[0]>boxW+pW+16&&this.prevGroundX[1]>boxW+pW+16){this.prevGroundX=[-12,stride-12];this.prevFrontIdx=1;}
      const backIdx=1-this.prevFrontIdx,frontX=this.prevGroundX[this.prevFrontIdx];
      this.prevShoes[backIdx].classList.remove('on-ground');this.prevShoes[backIdx].classList.add('in-air');this.prevShoes[this.prevFrontIdx].classList.remove('in-air');this.prevShoes[this.prevFrontIdx].classList.add('on-ground');
      this.prevStartX=this.prevGroundX[backIdx];this.prevTargetX=frontX+stride;this.prevIsStepping=true;this.prevStepStart=now;this.renderShoe(this.prevShoes[this.prevFrontIdx],frontX,midY,0,pW);
    }else{
      const backIdx=1-this.prevFrontIdx,frontX=this.prevGroundX[this.prevFrontIdx],t=Math.min(1,(now-this.prevStepStart)/this.prevStepDuration),movePhase=Math.min(1,t/0.82),easedMove=1-Math.pow(1-movePhase,2.4),curX=this.prevStartX+(this.prevTargetX-this.prevStartX)*easedMove,liftY=Math.sin(movePhase*Math.PI)*(pH*0.68),roll=this.getFootRollAngle(t);
      this.renderShoe(this.prevShoes[this.prevFrontIdx],frontX,midY,0,pW);this.renderShoe(this.prevShoes[backIdx],curX,midY-liftY,roll,pW);
      if(t>=1){this.prevGroundX[backIdx]=this.prevTargetX;this.renderShoe(this.prevShoes[backIdx],this.prevTargetX,midY,0,pW);this.prevFrontIdx=backIdx;this.prevIsStepping=false;}
    }
  }
  updateEdition4Preview(){
    if(!this.isActive()||this.expandedEdition!==4)return;
    const c=this.prevCorridorCanvas,ctx=this.prevCorridorCtx,w=c.clientWidth,h=c.clientHeight;if(w<20||h<20)return;
    if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
    this.prevWalkZ=(this.prevWalkZ+0.008)%0.9;const cx=w*0.5,cy=h*0.5,halfW=cx*0.92;ctx.fillStyle='#000000';ctx.fillRect(0,0,w,h);
    for(let i=0;i<14;i++){const z0=1.0+i*0.9-this.prevWalkZ,z1=z0+0.82,x0=halfW/z0,x1=halfW/z1,y0=cy/z0,y1=cy/z1,alpha=Math.max(0,Math.min(0.75,(1/z0)*0.72));ctx.strokeStyle=`rgba(255, 255, 255, ${alpha.toFixed(2)})`;ctx.lineWidth=1;[-1,1].forEach(sign=>{ctx.beginPath();ctx.moveTo(cx+sign*x0,cy-y0);ctx.lineTo(cx+sign*x1,cy-y1);ctx.lineTo(cx+sign*x1,cy+y1);ctx.lineTo(cx+sign*x0,cy+y0);ctx.closePath();ctx.stroke();});}
  }
  setExpandedEdition(index){if(index===6&&this.expandedEdition!==6){this.placeStart=performance.now();this.placePattern=-1;}if(index===8&&this.expandedEdition!==8)this.clock8Start=performance.now();this.expandedEdition=index;this.menuRight.classList.toggle('has-expanded',index>0);if(index===1)this.prevInitialized=false;this.rows.forEach((row,idx)=>{const rowNum=idx+1;row.classList.toggle('is-expanded',rowNum===index);row.classList.toggle('is-prev-of-expanded',index>1&&rowNum===(index===8&&this.rows[6].classList.contains("has-escaped")?6:index-1));});}
  escapeEdition7(row){
    if(row.classList.contains('has-escaped'))return;
    row.classList.add('has-escaped');row.setAttribute('aria-hidden','true');
    if(this.expandedEdition===8){row.classList.remove('is-prev-of-expanded');this.rows[5].classList.add('is-prev-of-expanded');}
  }
  updateEdition8Preview(now){
    if(this.expandedEdition!==8)return;
    const elapsed=Math.max(0,now-this.clock8Start), step=Math.floor(elapsed/480);
    const minute=(12*60+24+step)%1440;
    const el=document.getElementById('preview-eight-time');
    const value=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
    if(el.getAttribute('aria-label')!==value||!el.firstChild){
      el.setAttribute('aria-label',value);
      const segments=['15,4 47,4 53,10 47,16 15,16 9,10', '49,24 55,18 61,24 61,50 55,56 49,50', '49,78 55,72 61,78 61,104 55,110 49,104', '15,112 47,112 53,118 47,124 15,124 9,118', '1,78 7,72 13,78 13,104 7,110 1,104', '1,24 7,18 13,24 13,50 7,56 1,50', '15,58 47,58 53,64 47,70 15,70 9,64'];
      const digits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
      // All seven segments occupy fixed, equal-width digit cells.
      // The colon stays exactly at x=168, independent of the displayed time.
      const x=[10,86,182,258];
      // Equal 16-unit interdigit gaps and 20-unit gaps around the colon.
      x[1]=82; x[0]=6; x[2]=192; x[3]=268;
      el.innerHTML=[...value.replace(':','')].map((d,i)=>`<g transform="translate(${x[i]} 0)">${segments.map((points,k)=>`<polygon points="${points}" class="${digits[Number(d)].includes(String.fromCharCode(97+k))?'segment-on':'segment-off'}"/>`).join('')}</g>`).join('')+'<rect class="segment-on" x="163" y="42" width="10" height="10"/><rect class="segment-on" x="163" y="76" width="10" height="10"/>';
    }
    el.classList.toggle('is-flickering',elapsed%480<100);
  }
  updateEdition6Preview(now){
    if(this.expandedEdition!==6)return;
    const pattern=Math.floor(Math.max(0,now-this.placeStart)/500)%4;
    if(pattern===this.placePattern)return;
    this.placePattern=pattern;
    const svg=document.querySelector('.preview-place-wire');
    const pts=[...svg.querySelectorAll('rect')].map(r=>[+r.getAttribute('x')+ +r.getAttribute('width')/2,+r.getAttribute('y')+ +r.getAttribute('height')/2]);
    const patterns=[[[0,1,3,4,6,7,8,9,2,5]],[[0,3,2,9],[1,4,5],[6,7,8]],[[0,5,8,4,2,7,1,9,3,6]],[[5,1,0,2,3,9,6,4,7,8]]];
    svg.querySelectorAll('line').forEach(l=>l.remove());
    for(const group of patterns[pattern])for(let i=1;i<group.length;i++){
      const a=pts[group[i-1]],b=pts[group[i]],l=document.createElementNS('http://www.w3.org/2000/svg','line');
      for(const [k,v] of Object.entries({x1:a[0],y1:a[1],x2:b[0],y2:b[1]}))l.setAttribute(k,v);
      svg.insertBefore(l,svg.querySelector('rect'));
    }
  }
  tick(now){this.updateMainWalker(now);this.updateEdition1Preview(now);this.updateEdition4Preview();this.updateEdition6Preview(now);this.updateEdition8Preview(now);requestAnimationFrame(nextNow=>this.tick(nextNow));}
  bindEvents(){
    window.addEventListener('resize',()=>{if(this.isActive())this.resetPositions();});
    window.addEventListener('mousemove',e=>{if(!this.isActive())return;this.mouse.x=e.clientX;this.mouse.y=e.clientY;});
    this.rows.forEach(row=>{const idx=Number(row.dataset.index);row.addEventListener('click',e=>{e.stopPropagation();soundEngine.unlock();if(idx===7){this.escapeEdition7(row);return;}if(this.expandedEdition===idx)this.onSelectEdition(idx);else this.setExpandedEdition(idx);});});
    this.menuView.addEventListener('click',()=>{if(this.expandedEdition!==0)this.setExpandedEdition(0);});
    window.addEventListener('keydown',e=>{if(this.isActive()&&e.key==='Escape'&&this.expandedEdition!==0)this.setExpandedEdition(0);});
  }
}
const landingScreen=document.getElementById('landing-screen'),enterBtn=document.getElementById('enter-site-btn'),menuView=document.getElementById('menu-view');
const menuExperience=new MenuExperience(index=>{window.location.href=`editie-${index}/index.html`;});
function showMenuDirectly(){if(landingScreen)landingScreen.remove();menuView.classList.add('open');menuExperience.setExpandedEdition(0);menuExperience.resetPositions();}
enterBtn.addEventListener('click',()=>{soundEngine.unlock();menuView.classList.add('open');menuExperience.setExpandedEdition(0);menuExperience.resetPositions();landingScreen.classList.add('is-exiting');setTimeout(()=>{landingScreen.remove();},460);});
const params=new URLSearchParams(window.location.search);if(params.get('menu')==='open')showMenuDirectly();
