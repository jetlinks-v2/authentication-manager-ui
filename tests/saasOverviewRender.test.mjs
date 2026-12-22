import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
const require = createRequire(import.meta.url)
const vue = require('vue')
const { renderToString } = require('vue/server-renderer')
const { parse, compileScript } = require('vue/compiler-sfc')
const { build } = require('esbuild')
const root = fileURLToPath(new URL('../', import.meta.url))
const base = path.join(root, 'visDashboard/Base')
const bundle = await build({ stdin: { contents: `export { default as Summary } from ${JSON.stringify(path.join(base,'Saas/components/ProjectSummary.vue'))}; export { default as Quota } from ${JSON.stringify(path.join(base,'Saas/components/QuotaOverview.vue'))}; export { default as Resource } from ${JSON.stringify(path.join(base,'Saas/components/ResourceOverview.vue'))}; export { default as Today } from ${JSON.stringify(path.join(base,'Saas/components/TodayOverview.vue'))}; export { default as Applications } from ${JSON.stringify(path.join(base,'Applications/ProjectHomeApplications.vue'))}; export { default as AppView } from ${JSON.stringify(path.join(base,'Applications/components/HomeView.vue'))}`, resolveDir: root, loader: 'ts' }, bundle:true, write:false, platform:'node', format:'cjs', packages:'external', external:['vue'], plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/\.vue$/}, args => {
    if (/HomeIcon\.vue|CloudEmpty\/index\.vue|shared\/HomeWidget\.vue|CardAvatar\.vue/.test(args.path)) return {path:args.path,namespace:'stub-vue'}
    return {path:path.resolve(args.resolveDir,args.path),namespace:'vue'}
  })
  b.onLoad({filter:/.*/,namespace:'vue'}, args => {const {descriptor,errors}=parse(readFileSync(args.path,'utf8'),{filename:args.path}); if(errors.length)throw errors[0]; const script=compileScript(descriptor,{id:args.path,inlineTemplate:true}); return {contents:script.content,loader:'ts',resolveDir:path.dirname(args.path)}})
  b.onLoad({filter:/.*/,namespace:'stub-vue'}, args => ({contents:args.path.includes('HomeWidget') ? `import {h} from 'vue'; export default { setup(_, {slots}) { return ()=>h('section', slots.empty?.()) } }` : `import {h} from 'vue'; export default {setup(_, {slots}) { return ()=>h('span',[slots.description?.(),slots.default?.()]) }}`,loader:'js'}))
  b.onResolve({filter:/^(vue-i18n|@ant-design\/icons-vue|@jetlinks-web-core\/store\/menu|.*useApplicationOpenGuard|.*useHomeApplications)$/},args=>({path:args.path,namespace:'stub-js'}))
  b.onLoad({filter:/.*/,namespace:'stub-js'}, args=>({contents:args.path==='vue-i18n' ? `import {ref} from 'vue'; export const useI18n=()=>({t:k=>k.split('.').pop(),locale:ref('zh-CN')})` : args.path.includes('icons-vue') ? `export const RightOutlined={render:()=>null}` : args.path.includes('useHomeApplications') ? `import {ref} from 'vue'; export const useHomeApplications=()=>({openingApplicationIds:ref([]),canOpenApp:()=>true,canCreateApp:ref(true),handleOpenApp:()=>{},handleCreateApp:()=>{}})` : args.path.includes('store/menu') ? `export const useMenuStore=()=>({getMenu:()=>false})` : `import {ref} from 'vue'; export const useApplicationOpenGuard=()=>({openingApplicationIds:ref([]),openApplication:()=>{}})`,loader:'js'}))
}}]})
const module={exports:{}}; Function('module','exports','require',bundle.outputFiles[0].text)(module,module.exports,require)
const {Resource,Today,Applications,AppView,Quota,Summary}=module.exports
async function render(component,props){const app=vue.createSSRApp({render:()=>vue.h(component,props)}); app.component('a-card',{render(){return vue.h('section',this.$slots.default?.())}}); app.component('a-progress',require('ant-design-vue').Progress); app.component('a-badge',{render:()=>null}); app.component('a-tooltip',{render(){return this.$slots.default?.()}});app.component('j-ellipsis',{render(){return vue.h('span',this.$slots.default?.())}}); app.component('a-button',{render(){return vue.h('button',this.$slots.default?.())}});return renderToString(app)}

test('quota rows report bandwidth limits without showing limiter usage or a progress bar', async () => {
  const html = await render(Quota, { canOpen: () => true, rows: [
    { id: 'upstream', label: '全局上行带宽', value: 85, limit: null, bandwidthLimit: 4096 },
    { id: 'downstream', label: '全局下行带宽', value: 74, limit: null, bandwidthLimit: -1 },
    { id: 'unknown', label: '旧接口', value: 0, limit: null, bandwidthLimit: null },
    { id: 'blocked', label: '零限速', value: 0, limit: null, bandwidthLimit: 0 },
  ] })
  assert.match(html, /全局上行带宽[\s\S]*?bandwidthLimit[\s\S]*?<strong>4 KiB\/s<\/strong>/)
  assert.match(html, /全局下行带宽[\s\S]*?<strong>unlimitedBandwidth<\/strong>/)
  assert.match(html, /旧接口[\s\S]*?quotaUnknown/)
  assert.match(html, /零限速[\s\S]*?<strong>0 B\/s<\/strong>/)
  assert.doesNotMatch(html, /ant-progress|<strong>(85|74)<\/strong>/)
})

test('new project renders genuine resource zero and unknown distinctly',async()=>{
 const html=await render(Resource,{canOpen:()=>true,rows:[{id:'devices',label:'设备',value:0,unit:'台',statuses:[{labelKey:'online',value:0}]},{id:'video',label:'视频',value:0,failed:true}]})
 assert.match(html,/设备/);assert.match(html,/<strong>0<\/strong>/);assert.doesNotMatch(html,/saasOpenResource/);assert.match(html,/online 0/);assert.doesNotMatch(html,/metricUnknown/)
 assert.match(html,/视频[\s\S]*?<strong>—<\/strong>/)
})
test('single device and video render health and source breakdown; multiple resources retain cards',async()=>{
 const make=(id, kinds)=>({id,labelKey:id==='devices'?'saasResourceDevices':'saasVideo',value:3,unitKey:id==='devices'?'saasUnitDevices':'saasUnitChannels',target:{menus:[id]},statuses:[{labelKey:'saasOnline',value:2},{labelKey:'saasOffline',value:1}],breakdown:kinds.map((kind,index)=>({id:kind,labelKey:`privateOverview.${id==='devices'?'deviceType':'videoProvider'}.${kind}`,value:index===0?3:0}))})
 const device=make('devices',['device','gateway','childrenDevice']),video=make('video',['gb28181-2016','onvif','agent-media-device-gateway','fixed-media'])
 for(const [row,count] of [[device,3],[video,4]]) {
  const html=await render(Resource,{canOpen:()=>true,rows:[row]})
  assert.match(html,/private-health-bar/);assert.match(html,/is-online/);assert.match(html,/is-offline/)
  assert.equal((html.match(/class="private-asset-breakdown"/g)||[]).length,count)
  assert.match(html,/private-asset-count[^>]*>0 /);assert.doesNotMatch(html,/saas-resource-grid/)
 }
 const html=await render(Resource,{canOpen:()=>true,rows:[device,video]})
 assert.match(html,/saas-resource-grid/);assert.equal((html.match(/class="saas-resource"/g)||[]).length,2);assert.doesNotMatch(html,/private-health-bar/)
})
test('new project today renders zero, existing messages and failed metric distinctly',async()=>{
 const html=await render(Today,{canOpen:()=>true,rows:[{id:'alarm',label:'告警',value:0,yesterday:0,unit:'条'},{id:'message',label:'消息',value:1248,yesterday:2031,unit:'条'},{id:'failed',label:'失败',value:0,yesterday:0,failed:true}]})
 assert.match(html,/告警[\s\S]*?<strong>0<\/strong>/);assert.match(html,/消息[\s\S]*?<strong>1,248<\/strong>/);assert.match(html,/失败[\s\S]*?<strong>—<\/strong>/)
})
test('new project applications empty slot presents an actionable empty state',async()=>{
 const html=await render(Applications,{});assert.match(html,/ApplicationsEmpty/);assert.match(html,/ApplicationsEmptyDesc/);assert.match(html,/ApplicationsCreate/)
})

test('resource view renders all eight authorized rows', async () => {
 const rows=Array.from({length:8},(_,i)=>({id:`resource-${i}`,label:`resource-${i}`,value:i}))
 const html=await render(Resource,{canOpen:()=>true,rows})
 for(const row of rows) assert.match(html,new RegExp(row.label))
})

test('overview catalog leaves resources and today uncapped and removes unauthorized blocks before layout', async () => {
 const entry=path.join(root,'views/project/Overview/useSaasOverviewDashboard.ts')
 const built=await build({entryPoints:[entry],bundle:true,write:false,platform:'node',format:'cjs',packages:'external',external:['vue'],plugins:[{name:'catalog-test',setup(b){
  b.onResolve({filter:/\.vue$/},args=>({path:args.path,namespace:'empty'}))
  b.onLoad({filter:/.*/,namespace:'empty'},()=>({contents:'export default {}',loader:'js'}))
  const stubs={useQuickGuideSteps:`export const useQuickGuideSteps=()=>({showGuide:context.showGuide})`,user:`export const useUserStore=()=>({isAdmin:context.isAdmin ?? false})`,vueuse:`import {ref} from 'vue'; export const useElementSize=()=>({width:context.width ?? ref(0)})`,useResourceCapabilities:`import {ref} from 'vue'; export const useResourceCapabilities=()=>({scope:context.scope ?? ref('scope'),loading:ref(false),errors:ref([]),reload:()=>{}})`,access:`export const getSaasGrantedMenus=()=>context.menus; export const getSaasOverviewAccess=()=>context.access; export const getSaasProjectEntries=()=>[]; export const hasSaasTarget=(menus,target)=>target.menus.some(code=>menus.has(code))`,navigation:`export const HOME_TARGETS={usage:{menus:['usage']},applications:{menus:['apps']}}`,config:`export const createDefaults=()=>({chart:{}})`,useHomeRuntime:`import {ref} from 'vue'; export const useHomeRuntime=(feature,edit,refresh,unused,polling,enabled)=>{ context.calls.push({feature,polling,enabled}); return {rows:ref(Array.from({length:feature==='SaasResources'?8:4},()=>({}))),loading:ref(false)} }`,useSaasUtilities:`export const saasApplicationEntryKey=Symbol()`,usePrivateApplicationEntry:`import {ref} from 'vue'; export const usePrivateApplicationEntry=()=>({mode:ref('normal')})`}
  b.onResolve({filter:/(useResourceCapabilities|@vueuse\/core|store\/user|useQuickGuideSteps|services\/access|shared\/navigation|shared\/config|shared\/useHomeRuntime|useSaasUtilities|usePrivateApplicationEntry)$/},args=>({path:args.path === '@vueuse/core' ? 'vueuse' : args.path.split('/').pop(),namespace:'bound'}))
  b.onLoad({filter:/.*/,namespace:'bound'},args=>({contents:stubs[args.path],loader:'js',resolveDir:root}))
 }}]})
 const context={calls:[],showGuide:vue.ref(false),menus:new Set(['usage','apps']),access:vue.reactive({showResources:true,showToday:true,resourceIds:['devices','video','gateway','screen'],todayIds:['deviceAlarm','visionAlarm','message','aiEvent']})}, module={exports:{}}; Function('module','exports','require','context',built.outputFiles[0].text)(module,module.exports,require,context)
 const state=module.exports.useSaasOverviewDashboard(vue.ref(undefined))
 const chart=feature=>state.catalog.components[`projectHome${feature}`].defaultConfig.componentProps[`projectHome${feature}`].chart
 assert.equal(chart('SaasResources').maxItems,undefined);assert.equal(chart('SaasToday').maxItems,undefined)
 assert.equal(chart('Applications').maxItems,3);assert.equal(chart('Announcements').maxItems,4);assert.equal(chart('SaasQuotas').maxItems,5)
 assert.equal(state.dashboard.value.components.length,8)
 assert.deepEqual(state.catalog.components.projectHomeSaasSummary.configs,[])
 assert.equal(state.dashboard.value.components[0].type,'projectHomeSaasSummary')
 const hasGuide=()=>state.dashboard.value.components.some(item=>item.type==='projectHomeQuickGuide')
 assert.equal(hasGuide(),false);context.showGuide.value=true;assert.equal(hasGuide(),true)
 context.showGuide.value=false;assert.equal(hasGuide(),false)
 context.menus.clear()
 const operations=module.exports.useSaasOverviewDashboard(vue.ref(undefined));assert.ok(operations.dashboard.value.components.some(x=>x.type==='projectHomeSaasAccount'))
 context.isAdmin=true
 const admin=module.exports.useSaasOverviewDashboard(vue.ref(undefined));assert.ok(!admin.dashboard.value.components.some(x=>x.type==='projectHomeSaasAccount'))
 context.isAdmin=false
 context.access.showResources=false; context.access.showToday=false; context.menus.clear()
 const reduced=module.exports.useSaasOverviewDashboard(vue.ref(undefined)); assert.deepEqual(reduced.dashboard.value.components.map(x=>x.type),['projectHomeSaasSummary','projectHomeSaasRecent','projectHomeAnnouncements','projectHomeSaasHelp'])
 assert.equal(context.calls.length,0)
 const original=globalThis.localStorage, map=new Map(), storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
 globalThis.localStorage=storage
 try {
  context.scope=vue.ref('scope-a');context.width=vue.ref(1400)
  const oldFeatures=['SaasRecent','Announcements','SaasHelp']
  const oldKey=scope=>`project-overview:saas:canvas:v1:${scope}:wide:${oldFeatures.join(',')}`
  const old=oldFeatures.map((feature,i)=>({i:`projectHome${feature}`,x:0,y:i*10,w:24,h:7}))
  map.set(oldKey('scope-a'),JSON.stringify(old));map.set(oldKey('scope-b'),JSON.stringify(old))
  const effect=vue.effectScope(), migrated=effect.run(()=>module.exports.useSaasOverviewDashboard(vue.ref(undefined)))
  assert.equal(migrated.loading.value,false)
  assert.equal(JSON.parse(map.get(migrated.storageKey.value))[1].y,4)
  context.scope.value='scope-b'
  assert.equal(JSON.parse(map.get(migrated.storageKey.value))[1].y,4)
  assert.ok(map.has(oldKey('scope-a')) && map.has(oldKey('scope-b')))
  effect.stop()
 } finally {if(original===undefined)delete globalThis.localStorage;else globalThis.localStorage=original}
})


test('SaaS application list hides routine status but retains disabled status', async () => {
 const html=await render(AppView,{chart:{displayStyle:'saas',showDescription:true},canOpen:row=>row.application.status!=='disabled',rows:[{id:'one',label:'正常应用',application:{status:'enabled',statusText:'运行中'}},{id:'two',label:'停用应用',application:{status:'disabled',statusText:'已停用'}}]})
 assert.match(html,/正常应用/);assert.doesNotMatch(html,/运行中/);assert.match(html,/已停用/);assert.match(html,/disabled/)
})

test('SaaS application list caps at three even if an older saved config allows more', async () => {
 const rows=Array.from({length:5},(_,i)=>({id:String(i),label:`应用${i}`,application:{status:'enabled'}}))
 const html=await render(AppView,{chart:{displayStyle:'saas',maxItems:5,showDescription:true},canOpen:()=>true,rows})
 for(const i of [0,1,2]) assert.match(html,new RegExp(`应用${i}`))
 for(const i of [3,4]) assert.doesNotMatch(html,new RegExp(`应用${i}`))
})

test('application cards display the description or a no-description placeholder', async () => {
 const html=await render(AppView,{chart:{displayStyle:'saas',showDescription:true},canOpen:()=>true,rows:[
  {id:'with-description',label:'有描述',description:'现场设备工作台',application:{status:'enabled'}},
  {id:'without-description',label:'无描述',application:{status:'enabled'}},
 ]})
 assert.match(html,/现场设备工作台/);assert.match(html,/appNoDescription/)
})

test('application creation requires live menu add permission, navigation and non-preview', async () => {
 const entry=path.join(base,'Applications/useHomeApplications.ts')
 const built=await build({entryPoints:[entry],bundle:true,write:false,platform:'node',format:'cjs',packages:'external',external:['vue'],plugins:[{name:'app-access',setup(b){
  const stubs={auth:`export const useAuthStore=()=>({hasPermission:()=>context.allowed})`,menu:`export const useMenuStore=()=>({getMenu:()=>context.menu, jumpPage:(...args)=>context.calls.push(args)})`,config:`export const getHomeConfig=()=>({chart:{navigation:context.navigation}})`,navigation:`export const HOME_TARGETS={createApplication:{menus:['apps'],query:{action:'create'}}}`,useApplicationOpenGuard:`import {ref} from 'vue';export const useApplicationOpenGuard=()=>({openingApplicationIds:ref([]),openApplication:async()=>{}})`}
  b.onResolve({filter:/(store\/auth|store\/menu|shared\/config|shared\/navigation|useApplicationOpenGuard)$/},args=>({path:args.path.split('/').pop(),namespace:'bound'}))
  b.onLoad({filter:/.*/,namespace:'bound'},args=>({contents:stubs[args.path],loader:'js',resolveDir:root}))
 }}]})
 const context={allowed:true,menu:true,navigation:true,calls:[]}, module={exports:{}};Function('module','exports','require','context',built.outputFiles[0].text)(module,module.exports,require,context)
 for(const [allowed,menu,navigation,edit,expected] of [[true,true,true,false,true],[false,true,true,false,false],[true,false,true,false,false],[true,true,false,false,false],[true,true,true,true,false]]) {
  Object.assign(context,{allowed,menu,navigation}); const state=module.exports.useHomeApplications({isEdit:()=>edit,info:()=>undefined})
  assert.equal(state.canCreateApp.value,expected);const before=context.calls.length;state.handleCreateApp();assert.equal(context.calls.length-before,Number(expected))
 }
})

test('read-only today metric retains value and is disabled without an arrow', async () => {
 const html=await render(Today,{canOpen:target=>Boolean(target),rows:[{id:'event',label:'识别事件',value:7,yesterday:2,unit:'条'}]})
 assert.match(html,/<button[^>]*disabled/);assert.match(html,/<strong>7<\/strong>/);assert.doesNotMatch(html,/anticon-right/)
})

test('real HomeWidget hides partial-failure alerts and preserves full-error retry', async () => {
 const entry=path.join(base,'shared/HomeWidget.vue')
 const built=await build({entryPoints:[entry],bundle:true,write:false,platform:'node',format:'cjs',packages:'external',external:['vue'],plugins:[{name:'real-home-widget',setup(b){
  b.onResolve({filter:/\.vue$/},args=>args.path===entry?{path:entry,namespace:'real'}:{path:args.path,namespace:'stub'})
  b.onLoad({filter:/.*/,namespace:'real'},args=>{const {descriptor}=parse(readFileSync(args.path,'utf8'),{filename:args.path});return {contents:compileScript(descriptor,{id:'home',inlineTemplate:true}).content,loader:'ts',resolveDir:path.dirname(args.path)}})
  b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:`import {h} from 'vue'; export default {props:['description'],render(){return h('div',{class:'full-error'},[this.description,this.$slots.default?.()])}}`,loader:'js'}))
  const stubs={ 'vue-i18n':`export const useI18n=()=>({t:k=>k,te:()=>false})`, 'ant-design-vue':`import {ref} from 'vue';export const theme={useToken:()=>({token:ref({})})}`, config:`export const getHomeConfig=()=>({chart:{displayStyle:'saas',navigation:false}})`,useHomeRuntime:`import {ref} from 'vue';export const useHomeRuntime=()=>({rows:ref(context.error?[]:[{label:'failure',failed:true}]),loading:ref(false),error:ref(context.error),retry:()=>{},available:ref(true),titleKey:ref('title'),updatedAt:ref(0)})`,useHomeNavigation:`export const useHomeNavigation=()=>({canOpen:()=>false,open:()=>{}})`,navigation:`export const HOME_MORE_TARGETS={}`,presentation:`export const failedMetricLabels=()=> 'failure'`}
  b.onResolve({filter:/^(vue-i18n|ant-design-vue|\.\/config|\.\/useHomeRuntime|\.\/useHomeNavigation|\.\/navigation|\.\.\/Saas\/services\/presentation)$/},args=>({path:args.path.split('/').pop(),namespace:'stub-js'}))
  b.onLoad({filter:/.*/,namespace:'stub-js'},args=>({contents:stubs[args.path],loader:'js'}))
 }}]})
 const context={error:false},mod={exports:{}};Function('module','exports','require','context',built.outputFiles[0].text)(mod,mod.exports,require,context)
 for(const [feature,alert] of [['SaasResources',false],['SaasToday',false],['Announcements',false]]) {
  const app=vue.createSSRApp({render:()=>vue.h(mod.exports.default,{feature,isEdit:false},{default:()=>vue.h('span','metric-content')})})
  app.component('a-card',{render(){return vue.h('section',this.$slots.default?.())}})
  app.component('a-alert',{render(){return vue.h('aside',{class:'warning'},this.$slots.action?.())}})
  app.component('a-button',{render(){return vue.h('button',this.$slots.default?.())}})
  const html=await renderToString(app)
  assert.match(html,/metric-content/);assert.equal(html.includes('class="warning"'),alert,feature)
 }
 context.error=true
 const app=vue.createSSRApp({render:()=>vue.h(mod.exports.default,{feature:'SaasQuotas',isEdit:false})})
 app.component('a-card',{render(){return vue.h('section',this.$slots.default?.())}})
 app.component('a-button',{render(){return vue.h('button',this.$slots.default?.())}})
 const html=await renderToString(app)
 assert.match(html,/full-error/);assert.match(html,/loadError/);assert.match(html,/<button>.*alarmRetry.*<\/button>/)
})


test('quota rendering preserves unlimited, finite, excess, unknown and failed states', async () => {
 const html = await render(Quota, { canOpen: () => true, rows: [
  { id: 'unlimited', label: '不限量项', value: 932, limit: -1 },
  { id: 'finite', label: '有限项', value: 5, limit: 10 },
  { id: 'excess', label: '超额项', value: 12, limit: 10 },
  { id: 'unknown', label: '未知额度', value: 7, limit: null },
  { id: 'failed', label: '失败项', value: 0, limit: 10, failed: true },
 ] })
 const rows = html.split('<button').slice(1)
 assert.equal(rows.length, 5)
 assert.match(rows[0], /ant-progress/); assert.match(rows[0], /unlimited/); assert.doesNotMatch(rows[0], /saas-quota-percent/)
 assert.match(rows[1], /50%/); assert.match(rows[1], /ant-progress-status-normal/)
 assert.match(rows[2], /120%/); assert.match(rows[2], /ant-progress-status-exception/)
 assert.match(rows[3], /quotaUnknown/); assert.doesNotMatch(rows[3], /ant-progress/)
 assert.match(rows[4], /—/); assert.doesNotMatch(rows[4], /ant-progress|0%/)
})


test('summary displays only supplied metadata and no billing controls', async () => {
 const html=await render(Summary,{summary:{welcome:'晚上好，用户',details:['根组织','最近登录：2026-10-30 20:58（重庆）'],updatedAt:'2026-10-30 22:00'}})
 assert.match(html,/晚上好，用户/);assert.match(html,/根组织/);assert.match(html,/最近登录/);assert.match(html,/saasUpdatedAt/)
 assert.doesNotMatch(html,/<button|续费|升级|dialog/i)
 const empty=await render(Summary,{summary:{welcome:'你好',details:[]}})
 assert.doesNotMatch(empty,/saas-user-details|·|<button|dialog/i)
})
