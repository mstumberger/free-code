/**
 * WebView Frontend
 *
 * Self-contained HTML/CSS/JS for the web UI.
 * Features: Chat, Command palette, Settings, Autocomplete, Image paste.
 * No build tools, no external dependencies.
 */

export const FRONTEND_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Free Code</title>
<style>
:root{--bg:#1a1a2e;--surface:#16213e;--surface2:#1c2951;--border:#0f3460;--text:#e0e0e0;--dim:#888;--accent:#4fc3f7;--user:#7c4dff;--assistant:#00bfa5;--tool:#ff9800;--error:#ef5350;--success:#66bb6a;--radius:6px}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'SF Mono','Fira Code','Cascadia Code',monospace;background:var(--bg);color:var(--text);height:100vh;display:flex;flex-direction:column}

/* Header */
.header{background:var(--surface);border-bottom:1px solid var(--border);padding:8px 16px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0}
.header h1{font-size:14px;font-weight:600;color:var(--accent)}

/* Markdown styles in messages */
.msg-body h1{font-size:15px;font-weight:600;margin:8px 0 4px;color:var(--accent)}
.msg-body h2{font-size:14px;font-weight:600;margin:6px 0 3px;color:var(--accent)}
.msg-body h3{font-size:13px;font-weight:600;margin:4px 0 2px;color:var(--text)}
.msg-body ul{margin:4px 0;padding-left:20px;list-style:disc}
.msg-body ol{margin:4px 0;padding-left:20px;list-style:decimal}
.msg-body li{margin:2px 0}
.msg-body code{background:rgba(0,0,0,.3);border-radius:3px;padding:2px 4px;font-family:inherit;font-size:11px;color:#ff9800}
.msg-body pre{background:rgba(0,0,0,.3);border-radius:4px;padding:8px;margin:4px 0;overflow-x:auto;font-size:11px;white-space:pre}
.msg-body pre code{background:transparent;padding:0;color:inherit}
.msg-body em{font-style:italic;color:var(--dim)}
.msg-body strong{font-weight:600;color:var(--text)}
.msg-body a{color:var(--accent);text-decoration:underline}
.msg-body a:hover{color:#fff}
.status-bar{display:flex;gap:12px;font-size:11px;color:var(--dim);align-items:center}
.dot{width:6px;height:6px;border-radius:50%;display:inline-block;margin-right:4px}
.dot.on{background:var(--success)}.dot.off{background:var(--error)}

/* Tabs */
.tabs{background:var(--surface);border-bottom:1px solid var(--border);display:flex;flex-shrink:0}
.tab{padding:8px 16px;font-size:12px;cursor:pointer;border-bottom:2px solid transparent;color:var(--dim);user-select:none}
.tab.active{color:var(--accent);border-bottom-color:var(--accent)}
.tab:hover{color:var(--text)}

/* Panels */
.panel{display:none;flex:1;overflow:hidden}.panel.active{display:flex;flex-direction:column}

/* Chat */
.messages{flex:1;overflow-y:auto;padding:12px 16px;display:flex;flex-direction:column;gap:8px}
.msg{padding:8px 12px;border-radius:var(--radius);font-size:13px;line-height:1.5;max-width:90%;word-wrap:break-word}
.msg.user{background:#2a1f4e;border-left:3px solid var(--user);align-self:flex-end}
.msg.assistant{background:#1a2e2a;border-left:3px solid var(--assistant);align-self:flex-start}
.msg.tool{background:#2e2a1a;border-left:3px solid var(--tool);font-size:12px;color:var(--dim);align-self:flex-start;max-width:95%}
.msg.system{background:var(--surface);border-left:3px solid var(--dim);font-size:12px;color:var(--dim);align-self:center;max-width:90%}
.msg .role{font-weight:600;font-size:11px;text-transform:uppercase;margin-bottom:6px}
.msg.user .role{color:var(--user)}.msg.assistant .role{color:var(--assistant)}.msg.tool .role{color:var(--tool)}
.msg-body{white-space:pre-wrap}
.msg-body pre{background:rgba(0,0,0,.3);border-radius:4px;padding:8px;margin:4px 0;overflow-x:auto;font-size:11px;white-space:pre}
.msg-text{margin:2px 0}
.msg-thinking{background:rgba(76,175,80,.15);border-left:2px solid #4caf50;padding:6px 8px;margin:4px 0;border-radius:4px}
.msg-thinking strong{color:#4caf50;font-size:11px}
.msg-thinking pre{margin-top:4px;background:transparent}
.msg-tool-use{background:rgba(255,152,0,.15);border-left:2px solid #ff9800;padding:6px 8px;margin:4px 0;border-radius:4px}
.msg-tool-result{background:rgba(158,158,158,.15);border-left:2px solid #9e9e9e;padding:6px 8px;margin:4px 0;border-radius:4px}
.msg-subtype{color:var(--dim);font-size:10px;font-style:italic}
.msg-cost{color:var(--accent);font-size:10px}
.msg-error{color:var(--error);font-size:11px}
.tool-input{max-height:200px;overflow-y:auto;font-size:10px}
.result-text{margin:2px 0}

/* Input area */
.input-wrap{background:var(--surface);border-top:1px solid var(--border);padding:8px 16px;flex-shrink:0;position:relative}
.input-row{display:flex;gap:8px;align-items:flex-end}
#msgInput{flex:1;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);padding:8px 12px;font-family:inherit;font-size:13px;outline:none;resize:none;min-height:36px;max-height:144px;line-height:1.4}
#msgInput:focus{border-color:var(--accent)}
.send-btn{background:var(--accent);color:#000;border:none;border-radius:4px;padding:8px 16px;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap}
.send-btn:hover{opacity:.9}
.cancel-btn{background:var(--error);color:#fff;border:none;border-radius:4px;padding:8px 12px;font-family:inherit;font-size:16px;font-weight:600;cursor:pointer;white-space:nowrap;min-width:40px}
.cancel-btn:hover{opacity:.8}
.img-preview{max-height:60px;border-radius:4px;margin-top:4px;display:none}

/* Autocomplete */
.autocomplete{position:absolute;bottom:100%;left:16px;right:16px;background:var(--surface2);border:1px solid var(--border);border-radius:var(--radius);max-height:240px;overflow-y:auto;display:none;z-index:10}
.ac-item{padding:6px 12px;cursor:pointer;font-size:12px;display:flex;gap:8px}
.ac-item:hover,.ac-item.sel{background:var(--border)}
.ac-item .ac-name{color:var(--accent);white-space:nowrap}
.ac-item .ac-desc{color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* Commands panel */
.cmd-panel{flex:1;overflow-y:auto;padding:12px 16px}
.cmd-search{width:100%;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);padding:8px 12px;font-family:inherit;font-size:13px;outline:none;margin-bottom:12px}
.cmd-search:focus{border-color:var(--accent)}
.cmd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:8px}
.cmd-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:10px 12px;cursor:pointer;transition:border-color .15s}
.cmd-card:hover{border-color:var(--accent)}
.cmd-card .cmd-name{color:var(--accent);font-size:13px;font-weight:600}
.cmd-card .cmd-desc{color:var(--dim);font-size:11px;margin-top:2px}
.cmd-empty{color:var(--dim);text-align:center;padding:20px;font-size:13px}
.cmd-card .cmd-hint{color:var(--dim);font-size:10px;margin-top:4px;font-style:italic}

/* Settings panel */
.settings{flex:1;overflow-y:auto;padding:16px}
.settings h3{color:var(--accent);font-size:13px;margin:16px 0 8px;font-weight:600}
.settings h3:first-child{margin-top:0}
.s-row{display:flex;align-items:center;gap:12px;padding:6px 0;font-size:13px}
.s-row label{color:var(--dim);min-width:100px}
.s-row select,.s-row input[type=text]{background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);padding:6px 10px;font-family:inherit;font-size:12px;outline:none;flex:1;max-width:300px}
.s-row select:focus,.s-row input:focus{border-color:var(--accent)}
.s-row select option{padding:4px 8px}
.s-row select optgroup{font-weight:600;color:var(--accent);background:var(--surface2)}
.s-btn{background:var(--accent);color:#000;border:none;border-radius:4px;padding:6px 14px;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}
.s-btn:hover{opacity:.9}
.role-grid{display:grid;grid-template-columns:auto 1fr auto;gap:6px 8px;align-items:center;font-size:12px;padding:8px 0}
.role-grid .role-name{color:var(--dim)}.role-grid .role-model{color:var(--text)}

@media(max-width:600px){.msg{max-width:95%}.status-bar{gap:6px;font-size:10px}.cmd-grid{grid-template-columns:1fr}}
</style>
</head>
<body>
<div class="header">
  <h1>Free Code</h1>
  <div class="status-bar">
    <span><span class="dot" id="wsDot"></span><span id="wsStatus">connecting</span></span>
    <span id="modelInfo">-</span>
    <span id="providerInfo">-</span>
  </div>
</div>
<div class="tabs">
  <div class="tab active" data-tab="chat">Chat</div>
  <div class="tab" data-tab="commands">Commands</div>
  <div class="tab" data-tab="settings">Settings</div>
</div>

<!-- Chat panel -->
<div class="panel active" id="panelChat">
  <div class="messages" id="messages"></div>
</div>

<!-- Commands panel -->
<div class="panel" id="panelCommands">
  <div class="cmd-panel">
    <input class="cmd-search" id="cmdSearch" placeholder="Search commands..." autocomplete="off" />
    <div class="cmd-grid" id="cmdGrid"></div>
  </div>
</div>

<!-- Settings panel -->
<div class="panel" id="panelSettings">
  <div class="settings" id="settingsContent">
    <h3>Model</h3>
    <div class="s-row"><label>Search</label><input type="text" id="modelSearch" placeholder="Filter models..." oninput="filterModels()"></div>
    <div class="s-row"><label>Model</label><select id="setModel"></select><button class="s-btn" onclick="applyModel()">Apply</button></div>
    <h3>Provider</h3>
    <div class="s-row"><label>Provider</label><select id="setProvider"></select><button class="s-btn" onclick="applyProvider()">Apply</button></div>
    <h3>Role Model Map</h3>
    <div class="role-grid" id="roleGrid"></div>
    <h3>System Prompt</h3>
    <div class="s-row"><label>Mode</label><select id="promptMode"><option value="append">Append</option><option value="replace">Replace</option></select></div>
    <textarea id="promptText" style="width:100%;min-height:120px;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);padding:8px;font-family:inherit;font-size:12px;outline:none;margin-top:4px" placeholder="Custom system prompt..."></textarea>
    <div style="margin-top:6px"><button class="s-btn" onclick="savePrompt()">Save Prompt</button></div>
    <h3>Global Prompts</h3>
    <div class="s-row"><label>Select</label><select id="promptFile" onchange="loadPromptFile()"></select></div>
    <textarea id="promptFileContent" style="width:100%;min-height:200px;max-height:400px;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);padding:8px;font-family:inherit;font-size:11px;outline:none;margin-top:4px;resize:vertical" placeholder="Select a prompt file to edit..."></textarea>
    <div style="margin-top:6px"><button class="s-btn" onclick="savePromptFile()">Save File</button></div>
  </div>
</div>

<!-- Input area -->
<div class="input-wrap">
  <div class="autocomplete" id="autocomplete"></div>
  <div class="input-row">
    <img class="img-preview" id="imgPreview" />
    <textarea id="msgInput" rows="1" placeholder="Send a message... (Shift+Enter for newline)" autocomplete="off"></textarea>
    <button class="cancel-btn" id="cancelBtn" onclick="cancelQuery()" style="display:none">✕</button>
    <button class="send-btn" onclick="sendMessage()">Send</button>
  </div>
</div>

<script>
const $=id=>document.getElementById(id);
const msgs=$('messages'),input=$('msgInput'),ac=$('autocomplete'),imgPrev=$('imgPreview');
let ws,reconnectTimer,commands=[],models=[],providers=[],config={},pendingImage=null;
let acIndex=-1,acItems=[],allModels=[];

// ── WebSocket ──────────────────────────────────────────────────────
function connect(){
  const p=location.protocol==='https:'?'wss:':'ws:';
  ws=new WebSocket(p+'//'+location.host+'/ws');
  ws.onopen=()=>{updStatus(true);clearTimeout(reconnectTimer);loadData()};
  ws.onclose=()=>{updStatus(false);reconnectTimer=setTimeout(connect,3000)};
  ws.onmessage=e=>{try{handleEvent(JSON.parse(e.data))}catch(err){console.error(err)}};
  ws.onerror=()=>ws.close();
}
function updStatus(ok){
  $('wsDot').className='dot '+(ok?'on':'off');
  $('wsStatus').textContent=ok?'connected':'reconnecting';
}
function handleEvent(ev){
  switch(ev.type){
    case 'init':
      if(ev.data){
        $('modelInfo').textContent=ev.data.model||'-';
        $('providerInfo').textContent=ev.data.provider||'-';
        if(ev.data.status)updateCancelBtn(ev.data.status==='busy');
        if(ev.data.messages) ev.data.messages.forEach(m=>appendMsg(m));
      }break;
    case 'state':
      if(ev.data){
        if(ev.data.model)$('modelInfo').textContent=ev.data.model;
        if(ev.data.provider)$('providerInfo').textContent=ev.data.provider;
        if(ev.data.status)updateCancelBtn(ev.data.status==='busy');
      }break;
    case 'message':if(ev.data)appendMsg(ev.data);break;
    case 'history':if(Array.isArray(ev.data)){msgs.innerHTML='';seenMessageIds.clear();ev.data.forEach(m=>appendMsg(m))}break;
    case 'message_sent':break; // Skip - already handled locally
    case 'command_sent':appendMsg({type:'system',content:'Command: /'+ev.command+' executed'});break;
    case 'system_prompt_updated':appendMsg({type:'system',content:'System prompt updated'});break;
    case 'streaming_text':updateStreamingText(ev.data);break;
    case 'streaming_tool_uses':updateStreamingToolUses(ev.data);break;
    case 'streaming_thinking':updateStreamingThinking(ev.data);break;
  }
}

// ── Messages ───────────────────────────────────────────────────────
const MAX_MESSAGES=100;
// Track message IDs to prevent duplicates
const seenMessageIds=new Set();

// Filter out internal technical info from skill responses
function filterInternalInfo(text){
  if(!text)return'';
  // Remove "Base directory for this skill: ..." lines
  return text.replace(/^Base directory for this skill: .*\\n\\n?/gm,'');
}

// Simple markdown parser - handles basic formatting
function parseMarkdown(text){
  if(!text)return'';
  var html=''+text;
  // Escape HTML first
  html=html.replace(/&/g,'&amp;');
  html=html.replace(/</g,'&lt;');
  html=html.replace(/>/g,'&gt;');
  // Bold **text** - use split/join
  var parts=html.split('**');
  for(var i=1;i<parts.length;i+=2){
    parts[i]='<strong>'+parts[i]+'</strong>';
  }
  html=parts.join('');
  // Italic *text*
  parts=html.split('*');
  for(i=1;i<parts.length;i+=2){
    parts[i]='<em>'+parts[i]+'</em>';
  }
  html=parts.join('');
  // Inline code - use character code 96 (backtick)
  parts=html.split(String.fromCharCode(96));
  for(i=1;i<parts.length;i+=2){
    parts[i]='<code>'+parts[i]+'</code>';
  }
  html=parts.join('');
  // Links [text](url) - manual parsing
  var linkStart=html.indexOf('[');
  while(linkStart>=0){
    var linkEnd=html.indexOf(']',linkStart);
    if(linkEnd<0)break;
    var urlStart=html.indexOf('(',linkEnd);
    if(urlStart<0)break;
    var urlEnd=html.indexOf(')',urlStart);
    if(urlEnd<0)break;
    var linkText=html.substring(linkStart+1,linkEnd);
    var url=html.substring(urlStart+1,urlEnd);
    html=html.substring(0,linkStart)+'<a href="'+url+'" target="_blank">'+linkText+'</a>'+html.substring(urlEnd+1);
    linkStart=html.indexOf('[',linkStart);
  }
  // Line breaks to br
  html=html.replace(/\\n/g,'<br>');
  return html;
}

function appendMsg(m){
  // Skip duplicate messages by ID
  if(m.id){
    const idStr=String(m.id);
    if(seenMessageIds.has(idStr))return;
    seenMessageIds.add(idStr);
  }

  // Remove temporary streaming message when a real assistant message arrives
  if(m.type==='assistant'&&streamingMsgId){
    const el=document.getElementById(streamingMsgId);
    if(el)el.remove();
    streamingMsgId=null;
  }

  // Cap history to prevent browser freeze
  while(msgs.childElementCount>MAX_MESSAGES)msgs.removeChild(msgs.firstChild);

  // Handle broadcast format: raw Message objects with .type
  const msgType=m.type;
  const content=m.message?.content??m.content;
  let cls='system',role='system',html='';

  if(msgType==='user'){
    cls='user';role='you';
    html=formatContent(content);
  }else if(msgType==='assistant'){
    cls='assistant';role='assistant';
    html=formatContent(content);
  }else if(msgType==='system'){
    cls='system';role='system';
    const subtext=m.subtype?'<span class="msg-subtype">['+esc(m.subtype)+']</span> ':'';
    const textContent=m.message?.text??m.text??content;
    const filteredContent=typeof textContent==='string'?filterInternalInfo(textContent):textContent;
    html=subtext+'<span>'+(typeof filteredContent==='string'?esc(filteredContent):esc(JSON.stringify(filteredContent)))+'</span>';
  }else if(msgType==='result'){
    cls='system';role='result';
    html=esc(m.result??'');if(m.total_cost_usd)html+=' <span class="msg-cost">(cost: $'+m.total_cost_usd.toFixed(4)+')</span>';
  }else if(msgType==='tool_use'){
    cls='tool';role='tool_use';
    html=formatToolUse(m);
  }else if(msgType==='tool_result'){
    cls='tool';role='tool_result';
    html=formatToolResult(m);
  }else{
    cls='tool';role=msgType||'unknown';
    html=formatContent(content)||'<pre>'+esc(safeStringify(m).slice(0,1000))+'</pre>';
  }

  if(!html.trim())return;
  const d=document.createElement('div');
  d.className='msg '+cls;
  d.innerHTML='<div class="role">'+esc(role)+'</div><div class="msg-body">'+html+'</div>';
  msgs.appendChild(d);msgs.scrollTop=msgs.scrollHeight;
}

function formatContent(c){
  if(!c)return'';
  if(typeof c==='string')return parseMarkdown(filterInternalInfo(c));
  if(!Array.isArray(c))return'';
  let html='';
  for(const block of c){
    if(block.type==='text'){
      html+='<div class="msg-text">'+parseMarkdown(filterInternalInfo(block.text))+'</div>';
    }else if(block.type==='thinking'){
      html+='<div class="msg-thinking"><strong>💭 Thinking:</strong><pre>'+esc(block.thinking)+'</pre></div>';
    }else if(block.type==='tool_use'){
      html+='<div class="msg-tool-use">🔧 <strong>'+esc(block.name)+'</strong>';
      if(block.input)html+='<pre class="tool-input">'+formatPretty(block.input)+'</pre>';
      html+='</div>';
    }else if(block.type==='tool_result'){
      html+='<div class="msg-tool-result">📋 Result';
      if(block.content!==undefined)html+='<pre>'+esc(typeof block.content==='string'?block.content:formatPretty(block.content))+'</pre>';
      if(block.is_error)html+=' <span class="msg-error">(error)</span>';
      html+='</div>';
    }
  }
  return html;
}

function formatToolUse(m){
  let html='🔧 <strong>'+esc(m.name)+'</strong>';
  if(m.input)html+='<pre class="tool-input">'+formatPretty(m.input)+'</pre>';
  return html;
}

function formatToolResult(m){
  let html='📋 <strong>Result</strong>';
  if(m.tool_use_id)html+=' for '+esc(m.tool_use_id.slice(0,8));
  if(m.content!==undefined){
    const content=m.content;
    if(typeof content==='string')html+='<pre>'+esc(content)+'</pre>';
    else if(Array.isArray(content)){
      html+=content.map(c=>c.type==='text'?'<div class="result-text">'+esc(c.text)+'</div>':'<pre>'+formatPretty(c)+'</pre>').join('');
    }else html+='<pre>'+formatPretty(content)+'</pre>';
  }
  if(m.is_error)html+=' <span class="msg-error">⚠️ Error</span>';
  return html;
}
function esc(s){if(!s)return'';const d=document.createElement('div');d.textContent=String(s);return d.innerHTML}
function safeStringify(obj,maxLen=1000){
  try{return JSON.stringify(obj,null,2)}catch{return'[Circular]'}
}
// Format data for pretty key-value display (not JSON)
function formatPretty(obj){
  if(obj===null||obj===undefined)return String(obj);
  if(typeof obj!=='object')return String(obj);
  if(Array.isArray(obj)){
    if(obj.length===0)return'(empty)';
    return obj.map((v,i)=>(i+1)+'. '+formatPretty(v)).join('\\n');
  }
  const keys=Object.keys(obj);
  if(keys.length===0)return'(empty)';
  return keys.map(k=>{
    const val=obj[k];
    const valStr=typeof val==='object'?formatPretty(val):String(val);
    return k+': '+valStr;
  }).join('\\n');
}

// ── Send ───────────────────────────────────────────────────────────
function sendMessage(){
  const text=input.value.trim();
  if(!text&&!pendingImage)return;
  if(pendingImage){
    // Send image
    fetch('/api/image',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:pendingImage})});
    pendingImage=null;imgPrev.style.display='none';imgPrev.src='';
  }
  if(text){
    ws?.send(JSON.stringify({type:'send_message',text}));
    // Don't append locally - server will broadcast back
  }
  input.value='';input.style.height='auto';hideAC();
}

// ── Cancel/Abort ─────────────────────────────────────────────────────
async function cancelQuery(){
  try{
    const r=await fetch('/api/abort',{method:'POST',headers:{'Content-Type':'application/json'}});
    if(r.ok){
      appendMsg({type:'system',content:'Query cancelled'});
    }else{
      appendMsg({type:'system',content:'Failed to cancel query'});
    }
  }catch(err){
    appendMsg({type:'system',content:'Error cancelling: '+err});
  }
}

function updateCancelBtn(show){
  const btn=$('cancelBtn');
  if(btn)btn.style.display=show?'inline-block':'none';
}

// ── Input: Enter/Shift+Enter, autocomplete ─────────────────────────
input.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.shiftKey){
    if(ac.style.display==='block'&&acIndex>=0){
      e.preventDefault();applyAC();return;
    }
    e.preventDefault();sendMessage();return;
  }
  if(e.key==='Tab'&&ac.style.display==='block'&&acIndex>=0){
    e.preventDefault();applyAC();return;
  }
  if(e.key==='ArrowDown'&&ac.style.display==='block'){e.preventDefault();moveAC(1);return}
  if(e.key==='ArrowUp'&&ac.style.display==='block'){e.preventDefault();moveAC(-1);return}
  if(e.key==='Escape'){
    if(ac.style.display==='block'){
      hideAC();
    } else {
      // Return to chat panel when ESC is pressed in other panels
      const chatTab=document.querySelector('.tab[data-tab="chat"]');
      if(chatTab)chatTab.click();
    }
  }
});
input.addEventListener('input',()=>{autoResize(input);updateAC()});
input.addEventListener('paste',handlePaste);

function autoResize(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,144)+'px'}

// ── Image paste ────────────────────────────────────────────────────
function handlePaste(e){
  const items=e.clipboardData?.items;if(!items)return;
  for(const item of items){
    if(item.type.startsWith('image/')){
      e.preventDefault();
      const blob=item.getAsFile();const reader=new FileReader();
      reader.onload=()=>{pendingImage=reader.result.split(',')[1];imgPrev.src=reader.result;imgPrev.style.display='block'};
      reader.readAsDataURL(blob);return;
    }
  }
}

// ── Autocomplete ───────────────────────────────────────────────────
function updateAC(){
  const v=input.value;
  if(!v.startsWith('/')){hideAC();return}
  const query=v.slice(1).toLowerCase();
  const spaceIdx=v.indexOf(' ');
  if(spaceIdx>0){hideAC();return} // already typing args
  acItems=commands.filter(c=>c.name.toLowerCase().includes(query)).slice(0,10);
  if(!acItems.length){hideAC();return}
  acIndex=0;
  ac.innerHTML=acItems.map((c,i)=>'<div class="ac-item'+(i===0?' sel':'')+'" data-idx="'+i+'"><span class="ac-name">/'+esc(c.name)+'</span><span class="ac-desc">'+esc(c.description)+'</span></div>').join('');
  ac.style.display='block';
  ac.querySelectorAll('.ac-item').forEach(el=>{
    el.onmousedown=e=>{e.preventDefault();acIndex=+el.dataset.idx;applyAC()}
  });
}
function moveAC(dir){acIndex=Math.max(0,Math.min(acItems.length-1,acIndex+dir));updACSel()}
function updACSel(){ac.querySelectorAll('.ac-item').forEach((el,i)=>el.className='ac-item'+(i===acIndex?' sel':''))}
function applyAC(){
  if(!acItems[acIndex])return;
  input.value='/'+acItems[acIndex].name+' ';input.focus();autoResize(input);hideAC();
}
function hideAC(){ac.style.display='none';acIndex=-1;acItems=[]}

// ── Tabs ───────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(t=>{
  t.onclick=()=>{
    document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(x=>x.classList.remove('active'));
    t.classList.add('active');
    $('panel'+t.dataset.tab.charAt(0).toUpperCase()+t.dataset.tab.slice(1)).classList.add('active');
    if(t.dataset.tab==='settings'){loadSettings();initPromptsDropdown();}
    if(t.dataset.tab==='commands')renderCommands();
  };
});

// ── Load data from API ─────────────────────────────────────────────

// ── Streaming updates ───────────────────────────────────────────────
let streamingMsgId=null;

function updateStreamingText(text){
  if(!text){
    if(streamingMsgId){
      const el=document.getElementById(streamingMsgId);
      if(el)el.remove();
      streamingMsgId=null;
    }
    return;
  }
  if(!streamingMsgId){
    streamingMsgId='streaming-'+Date.now();
    const d=document.createElement('div');
    d.id=streamingMsgId;
    d.className='msg assistant streaming';
    d.innerHTML='<div class="role">assistant</div><div class="msg-body"><div class="msg-text streaming-text">'+parseMarkdown(esc(text))+'</div></div>';
    msgs.appendChild(d);
  }else{
    const el=document.getElementById(streamingMsgId);
    if(el){
      const body=el.querySelector('.msg-body');
      if(body)body.innerHTML='<div class="msg-text streaming-text">'+parseMarkdown(esc(text))+'</div>';
    }
  }
  msgs.scrollTop=msgs.scrollHeight;
}

function updateStreamingToolUses(toolUses){
  // Find or create streaming message
  let el=streamingMsgId?document.getElementById(streamingMsgId):null;
  if(!el){
    streamingMsgId='streaming-'+Date.now();
    el=document.createElement('div');
    el.id=streamingMsgId;
    el.className='msg assistant streaming';
    msgs.appendChild(el);
  }
  let html='<div class="role">assistant</div><div class="msg-body">';
  toolUses.forEach(tu=>{
    html+='<div class="msg-tool-use">🔧 <strong>'+esc(tu.name)+'</strong>';
    if(tu.unparsedToolInput)html+='<pre class="tool-input">'+esc(tu.unparsedToolInput)+'</pre>';
    html+='</div>';
  });
  html+='</div>';
  el.innerHTML=html;
  msgs.scrollTop=msgs.scrollHeight;
}

function updateStreamingThinking(thinking){
  if(!thinking){
    // Remove thinking display
    if(streamingMsgId){
      const el=document.getElementById(streamingMsgId);
      if(el){
        const thinkingEl=el.querySelector('.msg-thinking');
        if(thinkingEl)thinkingEl.remove();
        // If message body is empty, remove the whole message
        const body=el.querySelector('.msg-body');
        if(body&&!body.children.length)el.remove();
      }
    }
    return;
  }
  let el=streamingMsgId?document.getElementById(streamingMsgId):null;
  if(!el){
    streamingMsgId='streaming-'+Date.now();
    el=document.createElement('div');
    el.id=streamingMsgId;
    el.className='msg assistant streaming';
    msgs.appendChild(el);
  }
  // Add/update thinking block
  let html='<div class="role">assistant</div><div class="msg-body">';
  html+='<div class="msg-thinking"><strong>💭 Thinking:</strong><pre>'+esc(thinking.thinking)+'</pre></div>';
  html+='</div>';
  el.innerHTML=html;
  msgs.scrollTop=msgs.scrollHeight;
}

async function loadData(){
  try{const r=await fetch('/api/commands');commands=await r.json();renderCommands()}catch{}
  try{const r=await fetch('/api/models');models=await r.json()}catch{}
  try{const r=await fetch('/api/providers');const d=await r.json();providers=d.providers||[];$('providerInfo').textContent=d.current||'-'}catch{}
  try{const r=await fetch('/api/config');config=await r.json()}catch{}
}

// ── Commands tab ───────────────────────────────────────────────────
function renderCommands(filter=''){
  const f=filter.toLowerCase();
  const filtered=f?commands.filter(c=>c.name.includes(f)||c.description.toLowerCase().includes(f)):commands;
  if(filtered.length===0){
    $('cmdGrid').innerHTML='<div class="cmd-empty">No commands found</div>';
  }else{
    $('cmdGrid').innerHTML=filtered.map(c=>
      '<div class="cmd-card" onclick="runCommand(\\''+c.name+'\\')"><div class="cmd-name">/'+esc(c.name)+'</div><div class="cmd-desc">'+esc(c.description)+'</div>'+(c.argumentHint?'<div class="cmd-hint">'+esc(c.argumentHint)+'</div>':'')+'</div>'
    ).join('');
  }
}
$('cmdSearch').addEventListener('input',e=>renderCommands(e.target.value));
function runCommand(name){ws?.send(JSON.stringify({type:'execute_command',command:name}));appendMsg({type:'system',content:'Executed: /'+name})}

// ── Settings ───────────────────────────────────────────────────────
async function loadSettings(){
  // Models dropdown
  const ms=$('setModel');
  ms.innerHTML='<option value="">Loading...</option>';
  try{const r=await fetch('/api/models');const m=await r.json();
    allModels=m;models=m;
    const cur=$('modelInfo').textContent;
    renderModelDropdown(cur);
    $('modelInfo').textContent=''+m.length+' models';
  }catch{ms.innerHTML='<option value="">Failed to load</option>'}

  // Providers dropdown
  const ps=$('setProvider');
  try{const r=await fetch('/api/providers');const d=await r.json();
    const cur=d.current;
    ps.innerHTML=d.providers.map(p=>'<option value="'+esc(p)+'"'+(p===cur?' selected':'')+'>'+esc(p)+'</option>').join('');
  }catch{}

  // Role model map
  try{const r=await fetch('/api/config');const c=await r.json();
    const map=c.skillModelMap||{};
    const roles=Object.keys(map);
    $('roleGrid').innerHTML=roles.map(r=>'<span class="role-name">'+esc(r)+'</span><span class="role-model">'+esc(map[r]||'default')+'</span><button class="s-btn" onclick="clearRole(\\''+r+'\\')">Reset</button>').join('');
  }catch{}

  // System prompt
  try{const r=await fetch('/api/system-prompt');const d=await r.json();
    $('promptText').value=d.content||'';$('promptMode').value=d.mode||'append';
  }catch{}
}
async function applyModel(){
  const m=$('setModel').value;if(!m)return;
  await fetch('/api/model',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:m})});
  $('modelInfo').textContent=m;appendMsg({type:'system',content:'Model set to '+m});
}
async function applyProvider(){
  const p=$('setProvider').value;if(!p)return;
  await fetch('/api/provider',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:p})});
  $('providerInfo').textContent=p;appendMsg({type:'system',content:'Provider set to '+p});
  // Reload models for new provider
  const r=await fetch('/api/models');
  const m=await r.json();
  allModels=m;models=m;
  renderModelDropdown();
  $('modelInfo').textContent=''+m.length+' models';
}
function clearRole(role){
  fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clearRole:role})});
  appendMsg({type:'system',content:'Role '+role+' reset to default'});loadSettings();
}
async function savePrompt(){
  await fetch('/api/system-prompt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:$('promptText').value,mode:$('promptMode').value})});
  appendMsg({type:'system',content:'System prompt saved'});
}

function renderModelDropdown(curModel){
  const ms=$('setModel');
  const m=models||allModels;
  const cur=curModel||$('modelInfo').textContent;
  // Group by base model name for better organization
  const grouped={};
  for(const x of m){
    const base=x.id.split('-')[0]+'-'+x.id.split('-')[1]||x.id.split('/')[0]||'other';
    if(!grouped[base])grouped[base]=[];
    grouped[base].push(x);
  }
  // Create optgroups for each base model
  let html='<option value="">Select model...</option>';
  for(const base of Object.keys(grouped).sort()){
    html+='<optgroup label="'+esc(base)+' ('+grouped[base].length+')">';
    for(const x of grouped[base]){
      html+='<option value="'+esc(x.id)+'"'+(x.id===cur?' selected':'')+'>'+esc(x.name||x.id)+'</option>';
    }
    html+='</optgroup>';
  }
  ms.innerHTML=html;
}

function filterModels(){
  const search=$('modelSearch').value.toLowerCase();
  if(!search){models=allModels;renderModelDropdown();return}
  models=allModels.filter(m=>
    (m.name||m.id).toLowerCase().includes(search)||
    (m.description||'').toLowerCase().includes(search)
  );
  renderModelDropdown();
}

// ── Global Prompts ───────────────────────────────────────────────────
let promptsList=[];

async function initPromptsDropdown(){
  try{
    const r=await fetch('/api/prompts');
    promptsList=await r.json();
    const sel=$('promptFile');
    sel.innerHTML='<option value="">Select a prompt...</option>'+promptsList.map(p=>'<option value="'+esc(p.filename)+'">'+esc(p.name)+'</option>').join('');
  }catch(err){
    console.error('Failed to load prompts:',err);
  }
}

async function loadPromptFile(){
  const filename=$('promptFile').value;
  if(!filename){$('promptFileContent').value='';return}
  try{
    const r=await fetch('/api/prompts/'+filename);
    if(!r.ok){appendMsg({type:'system',content:'Failed to load prompt'});return}
    const data=await r.json();
    $('promptFileContent').value=data.content||'';
  }catch(err){
    appendMsg({type:'system',content:'Error loading prompt: '+err});
  }
}

async function savePromptFile(){
  const filename=$('promptFile').value;
  const content=$('promptFileContent').value;
  if(!filename){appendMsg({type:'system',content:'No prompt selected'});return}
  try{
    const r=await fetch('/api/prompts/'+filename,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content})});
    if(!r.ok){appendMsg({type:'system',content:'Failed to save prompt'});return}
    appendMsg({type:'system',content:'Saved '+filename});
  }catch(err){
    appendMsg({type:'system',content:'Error saving prompt: '+err});
  }
}

// ── Init ───────────────────────────────────────────────────────────
connect();
initPromptsDropdown();
</script>
</body></html>`
