import {launch,wait} from './cdp.mjs';
const S=process.argv[2]; const only=process.argv.slice(3);
const slugs=only.length?only:['ronin','abyss','clause','obsidian','marionette','surface','terra','stride','vista','architect','unwritten','cartographia','solitude','hive'];
const b=await launch();
for(const s of slugs){ try{
  const t=await b.tab(`http://localhost:4100/${s}/`); await wait(13000);
  await t.mouse('mouseMoved',800,500);await wait(2500);await t.shot(`${S}/shots/${s}-0.jpg`);
  if(['ronin','surface','marionette'].includes(s)){
    await t.mouse('mousePressed',s==='surface'?800:500,500,{button:'left',clickCount:1,buttons:1});
    for(let i=0;i<40;i++){await t.mouse('mouseMoved',(s==='surface'?800:500)+i*(s==='surface'?14:16),500-(s==='ronin'?i*6-120:0),{button:'left',buttons:1});await wait(25)}
    await wait(400);await t.shot(`${S}/shots/${s}-1.jpg`);await wait(1500);await t.shot(`${S}/shots/${s}-2.jpg`);
    await t.mouse('mouseReleased',1100,500,{button:'left'});await wait(2500);await t.shot(`${S}/shots/${s}-3.jpg`);
  } else {
    if(['architect','clause','abyss','obsidian'].includes(s)){await t.click(800,480);await wait(5000);await t.shot(`${S}/shots/${s}-1.jpg`);}
    const H=await t.ev('document.documentElement.scrollHeight');
    const n=['abyss','obsidian','architect','clause'].includes(s)?2:5;
    const step=H>1400?(H-1000)/n/10:150;
    for(let k=0;k<n;k++){for(let i=0;i<10;i++){await t.wheel(step);await wait(60)}await wait(3500);await t.shot(`${S}/shots/${s}-${k+2}.jpg`)}
  }
  await t.close();console.log(s);
}catch(e){console.log(s,'ERR',e.message)} }
b.kill();process.exit();
