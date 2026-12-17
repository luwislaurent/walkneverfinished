// Day index (Monday = 0), time, original media-library folder and photo number.
// Times within walks are provisional placements in the existing V12 timetable.
const photoEvent=(day,time,folder,prefix,number,text)=>({day,t:minute(time),path:`fotos/${folder}/foto-${prefix}${number} groot.jpeg`,label:`${prefix} / ${String(number).padStart(2,'0')}`,text});
const PHOTOS=[
 photoEvent(0,'08:54','20201203','20201203',1,'Broken glass brings good luck.'),
 photoEvent(0,'16:05','Freddie Gibbs - Outside','Freddie Gibbs - Outside',1,'A pat on the back.'),
 photoEvent(0,'16:20','Freddie Gibbs - Outside','Freddie Gibbs - Outside',5,'The jacket is also waiting for the end of the shift.'),
 photoEvent(1,'08:54','20201203','20201203',1,'Broken glass brings good luck.'),
 photoEvent(1,'16:03',"It Ain't No Use","It Ain't No Use",8,'Even abandoned buildings seem to have their own security.'),
 photoEvent(2,'10:52',"It Ain't No Use","It Ain't No Use",9,'Only one is being used.'),
 photoEvent(2,'13:05','All Falls Down','All Falls Down',9,'Some people take everything.'),
 photoEvent(2,'16:07',"It Ain't No Use","It Ain't No Use",10,'Ugly creature.'),
 photoEvent(3,'13:04','All Falls Down','All Falls Down',4,'Misplaced.'),
 photoEvent(3,'17:05','All Falls Down','All Falls Down',5,"I'm lost too."),
 photoEvent(3,'17:35','All Falls Down','All Falls Down',3,'Smile for the picture.'),
 photoEvent(4,'08:57','20201203','20201203',3,'A little bit blurry because I was in a hurry.'),
 photoEvent(4,'18:37','drive slow','Drive Slow',2,'Something reflective.'),
 photoEvent(4,'19:50',"It Ain't No Use","It Ain't No Use",11,'Better a hole in your head than a hat in your hole.')
];
function photoAt(day,time){return PHOTOS.find(p=>p.day===day&&Math.abs(time-p.t)<1e-7)||null;}
function crossedPhoto(day,from,to){const forward=to>from;const list=PHOTOS.filter(p=>p.day===day&&(forward?p.t>from&&p.t<=to:p.t<from&&p.t>=to));return forward?list[0]:list.at(-1);} 
