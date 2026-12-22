import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from '../../open-agentic-web-2027/node_modules/playwright/index.mjs';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--strictPort'],{windowsHide:true,env:{...process.env,PORT:'3497',SIMULATION_MODE:'true',LLM_PROVIDER:'mock'}});
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try {
  const page=await browser.newPage(),errors=[];
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await page.goto('http://127.0.0.1:4173/',{waitUntil:'networkidle'});
  assert.equal(await page.locator('.draft-slot').count(),20);
  for(const side of ['Blue','Red'])assert.equal(await page.getByLabel(side+' team').locator('option').count(),6);
  await page.locator('.pv summary').first().click();
  assert.equal(await page.locator('.pv[open] li').count(),3);
  assert.equal(await page.locator('.heat meter').count(),5);
  await page.locator('.compare').nth(0).click();
  await page.locator('.compare').nth(1).click();
  await page.locator('.compare-panel').waitFor();
  assert.equal(await page.locator('.terms').count(),5);
  for(const [side,id] of [['Blue','tl'],['Red','g2'],['Blue','c9'],['Red','fq']])await page.getByLabel(side+' team').selectOption(id);
  await page.locator('header select').nth(1).selectOption('5');
  for(let game=1;game<=5;game++){
    await page.getByText('AUTO-PLAY FULL DRAFT').click();
    await page.getByText('DRAFT COMPLETE').waitFor();
    if(game>1)assert.equal((await page.locator('.burned span').innerText()).split(' / ').length,(game-1)*10);
    if(game===4){
      await page.getByText('EXACT SCORE STATE: 2-1 / FIRST TO 3').waitFor();
      await page.locator('.role-cliff-alert').waitFor();
      await page.getByText('RUN EXACT FEARLESS ORACLE').click();
      console.log('Oracle',await page.locator('.oracle output').innerText());
    }
    await page.getByText(game%2?'BLUE WIN':'RED WIN',{exact:true}).click();
  }
  await page.locator('.series-over').waitFor();
  console.log('PASS PV, comparison, heatmap, cliff, Bo5 through Game 5, 40 locked picks');
  assert.deepEqual(errors,[]);
} finally {server.kill();await browser.close()}
