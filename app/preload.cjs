// Narrow bridge: the renderer can only call these functions. No Node, no raw ipcRenderer.
const { contextBridge, ipcRenderer } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);
const listen = (ch) => (fn) => {
  const h = (_e, payload) => fn(payload);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld('api', {
  app: { info: call('app:info'), setScreen: call('app:setScreen'), about: call('app:about') },
  strategy: {
    meta: call('strategy:meta'), saveClient: call('strategy:saveClient'), loadClient: call('strategy:loadClient'), deleteClient: call('strategy:deleteClient'),
    importGsc: call('strategy:importGsc'), estimate: call('strategy:estimate'), start: call('strategy:start'), cancel: call('strategy:cancel'),
  },
  settings: {
    get: call('settings:get'), set: call('settings:set'), chooseFolder: call('settings:chooseFolder'),
    setKey: call('settings:setKey'), clearKey: call('settings:clearKey'), testKey: call('settings:testKey'),
  },
  audit: { start: call('audit:start'), cancel: call('audit:cancel') },
  offsite: { get: call('offsite:get'), save: call('offsite:save'), listings: call('offsite:listings'), pack: call('offsite:pack') },
  reports: {
    list: call('reports:list'), view: call('reports:view'), openExternal: call('reports:openExternal'),
    showInFolder: call('reports:showInFolder'), openFolder: call('reports:openFolder'), delete: call('reports:delete'),
  },
  lead: {
    parse: call('lead:parse'), generate: call('lead:generate'), save: call('lead:save'),
    list: call('lead:list'), setStatus: call('lead:setStatus'), logFile: call('lead:logFile'),
  },
  geo: { check: call('geo:check'), checkFile: call('geo:checkFile'), export: call('geo:export') },
  tools: {
    meta: call('tools:meta'), robots: call('tools:robots'), aiBots: call('tools:aiBots'), serp: call('tools:serp'), serpFromUrl: call('tools:serpFromUrl'),
    schemaTemplate: call('tools:schemaTemplate'), schema: call('tools:schema'), reviewLink: call('tools:reviewLink'),
    sitemap: call('tools:sitemap'), openCsv: call('tools:openCsv'), hreflang: call('tools:hreflang'), compare: call('tools:compare'),
    rss: call('tools:rss'), kg: call('tools:kg'), keywordIdeas: call('tools:keywordIdeas'), trending: call('tools:trending'),
    wikiDemand: call('tools:wikiDemand'), wikiTop: call('tools:wikiTop'), domainStrength: call('tools:domainStrength'), serpCheck: call('tools:serpCheck'),
  },
  visibility: {
    meta: call('visibility:meta'), start: call('visibility:start'), cancel: call('visibility:cancel'), configs: call('visibility:configs'),
    saveConfig: call('visibility:saveConfig'), loadConfig: call('visibility:loadConfig'), deleteConfig: call('visibility:deleteConfig'),
  },
  content: {
    meta: call('content:meta'), serp: call('content:serp'), build: call('content:build'), cancel: call('content:cancel'), score: call('content:score'),
    fanout: call('content:fanout'), aiFacts: call('content:aiFacts'), aiFanout: call('content:aiFanout'), import: call('content:import'),
    save: call('content:save'), list: call('content:list'), load: call('content:load'), exportHtml: call('content:exportHtml'),
  },
  geolab: { meta: call('geolab:meta'), estimate: call('geolab:estimate'), start: call('geolab:start'), cancel: call('geolab:cancel') },
  clients: { list: call('clients:list'), setActive: call('clients:setActive'), context: call('clients:context'), saveExtra: call('clients:saveExtra') },
  home: { overview: call('home:overview'), setPageStatus: call('home:setPageStatus'), summary: call('home:summary') },
  sync: { status: call('sync:status'), chooseFolder: call('sync:chooseFolder'), openFolder: call('sync:openFolder'), pickFile: call('sync:pickFile'), preview: call('sync:preview'), import: call('sync:import') },
  gsc: { status: call('gsc:status'), connect: call('gsc:connect'), cancel: call('gsc:cancel'), disconnect: call('gsc:disconnect'), sites: call('gsc:sites'), overview: call('gsc:overview'), toStrategy: call('gsc:toStrategy') },
  files: { saveText: call('files:saveText') },
  shell: { openWhatsApp: call('shell:openWhatsApp'), openExternal: call('shell:openExternal') },
  on: { progress: listen('job:progress'), done: listen('job:done'), weekly: listen('gsc:weekly') },
});
