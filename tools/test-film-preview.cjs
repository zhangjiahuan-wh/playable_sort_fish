// Visual/contact regression against the live Creator preview; no HTML export.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});try{
 const page=await browser.newPage({viewport:{width:850,height:1100}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.addInitScript(level=>{window.CustomGameData={...window.CustomGameData,level};},JSON.parse(fs.readFileSync('tests/fixtures/board-regression.json','utf8')));
 await page.goto('http://localhost:7456/');await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.session?.board.field);await page.waitForTimeout(1000);
 await page.evaluate(()=>{window.c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');cc.profiler?.hideStats();});
 if(await page.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect();return r.width>r.height;}))await page.getByRole('button',{name:'Rotate',exact:true}).click();
 fs.mkdirSync('temp/film-reference/after',{recursive:true});
 const fixture=await page.evaluate(()=>{const b=c.session.board;b.belts.forEach(v=>v.config.speed=0);const bubble=b.bubbles[1],fish=b.fishes.get(bubble.front[1]);return {from:b.slot(bubble,fish.slot),origin:bubble.center,neighbour:b.bubbles[0].center,r:bubble.radius,id:fish.id};});
 async function screen(p){const box=await page.locator('#GameCanvas').boundingBox(),s=Math.min(box.width/1080,box.height/2340);return {x:box.x+box.width/2+p.x*s,y:box.y+box.height/2-p.y*s};}
 const start=await screen(fixture.from);await page.mouse.move(start.x,start.y);await page.mouse.down();
 const states=[];
 async function move(name,point,expected){const p=await screen(point);await page.mouse.move(p.x,p.y,{steps:20});await page.waitForTimeout(60);const state=await page.evaluate(id=>{const b=c.session.board;return {phase:b.field.contactPhase(id,1),owner:b.field.contacts.get(id)?.owner,small:b.field.small.length,actors:b.field.large[1].actors.length,film:b.field.large[1].actors.map(a=>a.kind),blend:b.field.contacts.get(id)?.blend};},fixture.id);assert.equal(state.phase,expected,name);
 const gpu=await page.evaluate(()=>{const b=c.session.board,v=c.filmNodes.get(1),pass=v.material.passes[0];return {actors:pass.defines.FILM_ACTORS,neighbours:pass.defines.FILM_NEIGHBOURS,expected:b.field.large[1].actors.length,expectedNeighbours:b.field.large[1].neighbours.length,textureWidth:v.texture?.width};});assert.equal(gpu.actors,gpu.expected);assert.equal(gpu.neighbours,gpu.expectedNeighbours);if(gpu.actors)assert.ok(gpu.textureWidth>0);states.push({name,point,...state});await page.locator('#GameCanvas').screenshot({path:`temp/film-reference/after/${name}.png`});}
 const o=fixture.origin,r=fixture.r;
 await move('01-inside',{x:o.x,y:o.y-20},'inside');
 await move('02-extracting',{x:o.x,y:o.y-r-25},'extracting');
 await move('03-neck-thin',{x:o.x,y:o.y-r-80},'extracting');
 await move('04-separated',{x:o.x,y:o.y-r-120},'separate');
 await move('05-entry-compression',{x:o.x,y:o.y-r-30},'compressing');
 await move('06-reentered',{x:o.x,y:o.y-r+5},'inside');
 await move('07-extraction-again',{x:o.x,y:o.y-r-40},'extracting');
 await move('08-return-compression',{x:o.x,y:o.y-r-35},'compressing');
 await move('09-neighbour-contact',{x:(o.x+fixture.neighbour.x)/2,y:o.y},'extracting');
 await page.mouse.up();await page.waitForFunction(()=>c.session.board.stable);
 const dense=await page.evaluate(()=>{c.hostPause();const b=c.session.board,ids=b.bubbles.slice(0,3).flatMap(v=>v.front).slice(0,6);for(const id of ids){const bubble=b.bubbles.find(v=>v.front.includes(id));b.begin(id,7,b.slot(bubble,b.fishes.get(id).slot));b.cancel();b.moves.find(m=>m.fish===id).position={x:Math.cos(ids.indexOf(id))*10,y:50+Math.sin(ids.indexOf(id))*10};}b.field.update(b);c.render();return [...c.movingFilms.values()].map(v=>({actors:v.material.passes[0].defines.FILM_ACTORS,neighbours:v.material.passes[0].defines.FILM_NEIGHBOURS}));});
 console.log('Dense GPU',dense);assert.ok(dense.some(f=>f.actors>4),'GPU shader must retain more than four contacts');await page.waitForTimeout(250);await page.locator('#GameCanvas').screenshot({path:'temp/film-reference/after/10-multiple-contacts.png'});
 assert.deepEqual(errors,[]);fs.writeFileSync('temp/film-reference/after/report.json',JSON.stringify({date:new Date().toISOString(),states,dense,errors,creator:'3.8.7',pointer:'actual browser mouse',htmlExported:false},null,2));console.log('PASS',states);
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
