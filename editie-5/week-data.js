// Public-area anchors, not private address pins. Street waypoints are resolved by the geocoder on request.
const names={kot:'GRUUTHUUSESTRAAT',smoke:'GRUUTHUUSESTRAAT',school:'LUCA / SINT-LUCAS',middle:'MIDDENPLAATS',shop:'ALBERT HEIJN'};
const P={kot:[51.0558,3.7195],smoke:[51.0558,3.7195],school:[51.0511,3.7188],middle:[51.0511,3.7188],shop:[51.0535,3.7230]};
const queries={kot:'Gruuthuusestraat, Gent, Belgium',school:'Alexianenplein, Gent, Belgium',shop:'Albert Heijn Korenmarkt, Gent, Belgium'};
const via=['Drabstraat','Poel','Sint-Michielsstraat','Watergraafstraat','Ingelandgat'];
const minute=s=>{const [h,m]=s.split(':').map(Number);return h*60+m};
const S=(t,loc,reason)=>({t:minute(t),loc,reason}),W=(t,loc,to,back=false)=>({t:minute(t),loc,to,reason:back?'FORGOT TO LOOK AROUND':'TOO RUSHED TO LOOK AROUND',purpose:to==='school'?'GOING TO SCHOOL':to==='shop'?'BUYING FOOD':'GOING BACK TO KOT'});
const DAY=[S('00:00','kot','SLEEPING'),S('07:00','kot','GETTING READY'),S('07:30','smoke','SMOKING A CIGARETTE'),S('07:35','kot','GETTING READY'),W('08:50','kot','school'),S('09:00','school','IN CLASS'),S('11:00','middle','SMOKING A CIGARETTE'),S('11:05','school','IN CLASS'),W('13:00','school','kot',true),S('13:10','kot','HAVING LUNCH'),W('13:50','kot','school'),S('14:00','school','IN CLASS'),W('16:00','school','shop'),S('16:10','shop','BUYING FOOD'),W('16:20','shop','kot',true),S('16:30','kot','WORKING FOR SCHOOL'),S('18:00','smoke','SMOKING A CIGARETTE'),S('18:05','kot','COOKING'),S('18:30','kot','EATING'),S('19:00','smoke','SMOKING A CIGARETTE'),S('19:05','kot','WORKING FOR SCHOOL'),S('23:00','kot','SLEEPING')];
// Reconstructed schedule, not live tracking. Public-area endpoints only.
Object.assign(names,{gentstop:'OUDE HOUTLEI',gentstation:'GENT-SINT-PIETERS',coaststation:'BLANKENBERGE STATION',coasthome:'HUGO VERRIESTLAAN',coaststop:'WENDUINE KONIJNENPAD',work:'CENTER PARCS DE HAAN'});
Object.assign(P,{gentstop:[51.052,3.719],gentstation:[51.035,3.710],coaststation:[51.313,3.132],coasthome:[51.311,3.137],coaststop:[51.297,3.069],work:[51.287,3.057]});
Object.assign(queries,{gentstop:'Gent Oude Houtlei tram stop, Gent, Belgium',gentstation:'Gent-Sint-Pieters station, Gent, Belgium',coaststation:'Station Blankenberge, Belgium',coasthome:'Hugo Verriestlaan, Blankenberge, Belgium',coaststop:'Wenduine Konijnenpad tram stop, Belgium',work:'Center Parcs Park De Haan, Belgium'});
const M=(t,loc,to,mode,purpose)=>({...W(t,loc,to,false),mode,purpose});
const base=DAY.filter(x=>x.t<960);
const wed=[S('00:00','kot','SLEEPING'),S('09:00','kot','GETTING READY'),S('09:30','smoke','SMOKING A CIGARETTE'),S('09:35','kot','GETTING READY'),W('10:50','kot','school'),S('11:00','school','IN CLASS'),...base.filter(x=>x.t>=780),W('16:00','school','kot',true),S('16:10','kot','ENJOYING FREE TIME'),S('18:00','kot','COOKING'),S('18:30','kot','EATING'),S('19:00','smoke','SMOKING A CIGARETTE'),S('19:05','kot','WORKING FOR SCHOOL'),S('23:00','kot','SLEEPING')];
const thu=[...base,S('16:00','school','IN CLASS'),W('17:00','school','shop'),S('17:10','shop','BUYING FOOD'),W('17:30','shop','kot',true),S('17:40','smoke','SMOKING A CIGARETTE'),S('17:45','kot','GETTING READY'),S('18:00','kot','COOKING'),S('18:30','kot','EATING'),S('18:45','smoke','SMOKING A CIGARETTE'),S('19:00','kot','WORKING FOR SCHOOL'),S('23:00','kot','SLEEPING')];
const fri=[...base,S('16:00','school','IN CLASS'),W('18:00','school','kot',true),S('18:10','kot','GETTING READY TO GO HOME'),W('18:30','kot','gentstop'),M('18:37','gentstop','gentstation','tram','GOING TO THE STATION'),S('18:55','gentstation','WAITING FOR THE TRAIN'),M('19:00','gentstation','coaststation','train','GOING HOME'),W('19:50','coaststation','coasthome',true),S('20:10','coasthome','AT HOME'),S('23:00','coasthome','SLEEPING')];
const weekend=[S('00:00','coasthome','SLEEPING'),S('09:00','coasthome','GETTING READY'),W('10:50','coasthome','coaststation'),M('11:05','coaststation','coaststop','tram','GOING TO WORK'),W('11:20','coaststop','work'),S('11:35','work','GETTING READY FOR WORK'),S('12:00','work','WORKING'),W('20:30','work','coaststop',true),M('21:00','coaststop','coaststation','tram','GOING HOME'),W('21:15','coaststation','coasthome',true),S('21:35','coasthome','AT HOME')];
const sun=[...weekend.slice(0,-1),S('21:35','coasthome','PACKING MY BAGS'),W('22:00','coasthome','coaststation'),M('22:15','coaststation','gentstation','train','GOING BACK TO KOT'),M('23:00','gentstation','gentstop','tram','GOING BACK TO KOT'),W('23:18','gentstop','kot',true),S('23:25','kot','SLEEPING')];
const WEEK=[DAY,DAY,wed,thu,fri,[...weekend,S('23:00','coasthome','SLEEPING')],sun];
const DAYS=['MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY'];
// Correct trip purpose separately from the walking statement.
for(const day of WEEK)for(const s of day){if(!s.to||s.mode)continue;const purposes={school:'GOING TO SCHOOL',shop:'GETTING GROCERIES',kot:'GOING BACK TO KOT',gentstop:'GOING TO THE TRAM',gentstation:'GOING TO THE STATION',coaststation:'GOING TO THE STATION',coasthome:'GOING HOME',coaststop:s.loc==='work'?'GOING HOME':'GOING TO WORK',work:'GOING TO WORK'};s.purpose=purposes[s.to]||s.purpose;}

// Final English activity labels: intention is separate from movement mode.
for(const day of WEEK)for(const step of day){
 if(step.mode){step.reason=step.mode==='train'?'I WAS ON THE TRAIN':'I WAS ON THE TRAM';continue;}
 if(step.to){const returning=step.to==='kot'||step.to==='coasthome'||step.loc==='work';step.reason=returning?'FORGOT TO LOOK AROUND':'I WAS IN A RUSH';}
 else if(step.loc==='school'){step.reason='IN CLASS';}
 else if(step.reason==='WORKING FOR SCHOOL'){step.reason='WORKING ON SCHOOL PROJECTS';}
}
