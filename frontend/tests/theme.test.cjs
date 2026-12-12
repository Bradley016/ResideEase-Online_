const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/../public/theme.js','utf8');
function browser({saved=null,dark=false,blocked=false}={}){
 const events={},mediaEvents={},root={dataset:{},style:{}},meta={setAttribute(_,value){this.content=value;}};
 let stored=saved;
 const system={matches:dark,addEventListener(type,handler){mediaEvents[type]=handler;}};
 const window={localStorage:{getItem(){if(blocked)throw new Error('denied');return stored;},setItem(_,value){if(blocked)throw new Error('denied');stored=value;}},matchMedia:()=>system,addEventListener(type,handler){events[type]=handler;}};
 vm.runInNewContext(source,{window,document:{documentElement:root,querySelector:()=>meta}});
 return {root,meta,window,system,controller:window.resideEaseTheme,saved:()=>stored,os(value){system.matches=value;mediaEvents.change();},storage(value,key='resideease_theme'){events.storage({key,newValue:value});}};
}
test('initial render respects saved preference and updates browser chrome',()=>{
 const b=browser({saved:'dark'});assert.equal(b.root.dataset.theme,'dark');assert.equal(b.root.style.colorScheme,'dark');assert.equal(b.meta.content,'#101513');
});
test('system changes are followed until the user makes a choice',()=>{
 const b=browser();assert.equal(b.controller.getSnapshot(),'light');assert.equal(b.saved(),null);
 b.os(true);assert.equal(b.controller.getSnapshot(),'dark');
 b.controller.setTheme('light');assert.equal(b.saved(),'light');b.os(true);assert.equal(b.controller.getSnapshot(),'light');
});
test('cross-tab preference changes and reset follow the system',()=>{
 const b=browser({saved:'light',dark:true});b.storage('dark');assert.equal(b.controller.getSnapshot(),'dark');
 b.storage('light');assert.equal(b.controller.getSnapshot(),'light');b.storage(null);assert.equal(b.controller.getSnapshot(),'dark');
});
test('blocked storage still permits switching themes',()=>{
 const b=browser({blocked:true,dark:true});assert.equal(b.controller.getSnapshot(),'dark');b.controller.setTheme('light');assert.equal(b.root.dataset.theme,'light');
});
test('invalid values are ignored and subscriptions clean up',()=>{
 const b=browser({saved:'invalid'});let calls=0;const unsubscribe=b.controller.subscribe(()=>calls++);
 b.controller.setTheme('invalid');assert.equal(calls,0);b.controller.setTheme('dark');assert.equal(calls,1);b.controller.setTheme('dark');assert.equal(calls,1);unsubscribe();b.controller.setTheme('light');assert.equal(calls,1);
});

