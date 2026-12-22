import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from '../../open-agentic-web-2027/node_modules/playwright/index.mjs';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--strictPort'],{windowsHide:true,env:{...process.env,PORT:'3497',SIMULATION_MODE:'true',LLM_PROVIDER:'mock'}});
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:.55}),errors=[];
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await page.goto('http://127.0.0.1:4173/',{waitUntil:'networkidle'});
  await page.getByText('AUTO-STEP',{exact:true}).click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('.packet')]);
  const packet=await (await import('node:fs/promises')).readFile(await download.path(),'utf8');
  assert.match(packet,/Locked: None/);
  assert.equal(packet.match(/## Line /g).length,3);
  assert.equal(packet.match(/\(#line-/g).length,3);
  assert.ok([...packet].every(c=>c.charCodeAt(0)<128));
  assert.match(packet,/Flex-pick information value/);
  console.log('PASS stage packet with 3 linked principal variations');
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:'.v3-temp/view.png'});
  assert.deepEqual(errors,[]);
} finally {server.kill();await browser.close()}
