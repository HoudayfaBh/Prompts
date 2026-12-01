import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function launch(w=1600,h=1000){
  const c = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new','--use-angle=metal','--hide-scrollbars','--no-first-run','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0',`--user-data-dir=${mkdtempSync(join(tmpdir(),'sh-'))}`,`--window-size=${w},${h}`,'about:blank']);
  const ep = await new Promise((ok,f)=>{let l='';c.stderr.on('data',d=>{l+=d;const m=l.match(/ws:\/\/(127\.0\.0\.1:\d+)\//);if(m)ok(m[1])});c.on('close',()=>f(new Error(l)))});
  return { kill:()=>c.kill(), async tab(url,{w:tw=w,h:th=h,dpr=1,mobile=false,media}={}){
    const t = await (await fetch(`http://${ep}/json/new`,{method:'PUT'})).json(); const ws=new WebSocket(t.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
    let id=0;const p=new Map();const logs=[];
    ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.method==='Runtime.exceptionThrown')logs.push('EXC '+(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text));if(m.method==='Runtime.consoleAPICalled'&&['error','warning','log'].includes(m.params.type))logs.push(m.params.type+' '+m.params.args.map(a=>a.value??a.description).join(' ').slice(0,1500));if(m.method==='Network.responseReceived'&&m.params.response.status>=400)logs.push(m.params.response.status+' '+m.params.response.url);const q=p.get(m.id);if(m.error)q?.f(new Error(m.error.message));else q?.ok(m.result)};
    const send=(method,params={})=>new Promise((ok,f)=>{p.set(++id,{ok,f});ws.send(JSON.stringify({id,method,params}))});
    await send('Runtime.enable');await send('Network.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:tw,height:th,deviceScaleFactor:dpr,mobile});
    if(media)await send('Emulation.setEmulatedMedia',{features:media});
    if(mobile)await send('Emulation.setTouchEmulationEnabled',{enabled:true});
    await send('Page.navigate',{url});
    const mouse=(type,x,y,o={})=>send('Input.dispatchMouseEvent',{type,x,y,button:'none',...o});
    return {send,logs,mouse,wheel:(dy,x=tw/2,y=th/2)=>send('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaX:0,deltaY:dy}),
      click:async(x,y)=>{await mouse('mouseMoved',x,y);await mouse('mousePressed',x,y,{button:'left',clickCount:1});await mouse('mouseReleased',x,y,{button:'left',clickCount:1})},
      ev:async(e)=>{const r=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description);return r.result.value},
      shot:async(f,q=90)=>{const{data}=await send('Page.captureScreenshot',{format:f.endsWith('png')?'png':'jpeg',...(f.endsWith('png')?{}:{quality:q})});(await import('node:fs')).writeFileSync(f,Buffer.from(data,'base64'))},
      close:async()=>{ws.close();await fetch(`http://${ep}/json/close/${t.id}`)}};
  }};
}
