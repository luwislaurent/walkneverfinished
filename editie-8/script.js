'use strict';
const $=id=>document.getElementById(id);
const base='https://raw.githubusercontent.com/luwislaurent/walkneverfinished/main/';
const imageURL=path=>base+path.split('/').map(encodeURIComponent).join('/');
const byMinute=new Map();
for(const p of PHOTO_ARCHIVE){if(!byMinute.has(p.time))byMinute.set(p.time,[]);byMinute.get(p.time).push(p);}
// Optional fixed time for local testing; normal page always uses the device clock.
const test=new URLSearchParams(location.search).get('time');
const fixed=/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(test||'')?test:null;
let lastMinute=null;
function update(){
 const now=new Date();const time=fixed||`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
 if(time===lastMinute)return;lastMinute=time;
 $('clock').textContent=time;$('clock').dateTime=time;
 const candidates=byMinute.get(time)||[];
 const p=candidates.length?candidates[Math.floor(Math.random()*candidates.length)]:null;
 $('view').className=p?'filled':'empty';$('photo').hidden=!p;
 $('message').textContent=p?'FOTO DIE ROND DEZE TIJD GETROKKEN WERD':'ER WERD NOG GEEN FOTO GETROKKEN DEZE TIJD';
 $('error').hidden=true;
 if(p){$('location').textContent='LOCATIE: '+p.location.toUpperCase();$('image').alt='Foto uit het wandelarchief — '+p.location;$('image').src=imageURL(p.path);}
 else{$('image').removeAttribute('src');$('location').textContent='';}
}
$('image').addEventListener('error',()=>{if(!$('photo').hidden)$('error').hidden=false;});
$('image').addEventListener('load',()=>{$('error').hidden=true;});
update();setInterval(update,250);document.addEventListener('visibilitychange',update);window.addEventListener('focus',update);
