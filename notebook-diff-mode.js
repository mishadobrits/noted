/**
 * Diff display modes (full, filtered, additions, off) inlined into generated
 * notebook HTML when the page is a diff.
 * Edit this as normal JavaScript. The wrapper publishes the script text
 * and does not run it.
 */
(function (root, factory) {
  var source = "(" + factory.toString() + ")();";
  if (typeof module === "object" && module.exports) module.exports = source;
  else root.NotebookDiffModeSource = source;
})(typeof globalThis !== "undefined" ? globalThis : this, function(){
  var buttons=Array.prototype.slice.call(document.querySelectorAll('button[data-diff-mode]'));
  if(!buttons.length)return;
  var state=window.__IPYNB_TO_HTML__||{};
  var modeKey='ipynb_to_html_diff_mode::'+String(state.noteStorageKey||state.sourceName||'notebook');
  function validMode(value){return /^(full|filtered|additions|off)$/.test(value||'');}
  function readStack(){var value=null;try{value=localStorage.getItem(modeKey);}catch(e){}if(value==null){try{value=sessionStorage.getItem(modeKey);}catch(e){}}if(!value)return [];try{var parsed=JSON.parse(value);if(Array.isArray(parsed))return parsed.filter(validMode);}catch(e){}return validMode(value)?[value]:[];}
  function writeStack(value){var encoded=JSON.stringify(value);try{localStorage.setItem(modeKey,encoded);}catch(e){}try{sessionStorage.setItem(modeKey,encoded);}catch(e){}}
  var exportedMode=validMode(state.diffExportMode)?state.diffExportMode:null;
  var modeStack=exportedMode?[exportedMode]:readStack();if(!modeStack.length)modeStack=[state.diffInitialMode||'filtered'];
  var mode=modeStack[modeStack.length-1];
  var refreshGeneration=0;
  var navigationGeneration=0;
  var sourceViews={full:'.diff-full-source',filtered:'.diff-filtered-source',additions:'.diff-additions-source',off:'.diff-right-source'};
  function decorate(){var decorated=Array.prototype.slice.call(document.querySelectorAll('section[data-diff-status],section[data-diff-decoration-status]'));decorated.forEach(function(section){var status=section.getAttribute('data-diff-status')||section.getAttribute('data-diff-decoration-status');if(status==='del'){var row=section.closest('.cell-row');if(row)row.classList.add('diff-removed-row');}});}
  function syncSourceViews(){Object.keys(sourceViews).forEach(function(name){var visible=name===mode;Array.prototype.slice.call(document.querySelectorAll(sourceViews[name])).forEach(function(view){view.hidden=!visible;view.style.display=visible?'block':'none';view.setAttribute('aria-hidden',visible?'false':'true');});});}
  function scheduleNavigationRefresh(){var generation=++navigationGeneration;function run(){if(generation!==navigationGeneration)return;if(state.updateDiffNav)state.updateDiffNav();}if(typeof requestAnimationFrame==='function')requestAnimationFrame(run);else setTimeout(run,0);}
  function scheduleHighlightRefresh(){
    if(!state.applyClientHighlights||!state.notes||!state.notes.length)return;
    var generation=++refreshGeneration;
    function run(){if(generation!==refreshGeneration)return;state.applyClientHighlights({diffModeOnly:true});scheduleNavigationRefresh();}
    if(typeof requestAnimationFrame==='function')requestAnimationFrame(function(){setTimeout(run,0);});
    else setTimeout(run,0);
  }
  function patternText(value){return Array.isArray(value)?value.join('\n'):'';}
  function patternList(value){return String(value||'').split(/\r?\n/).filter(function(line){return line.trim()!=='';});}
  function closeRegexDialog(dialog){if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}
  function ensureRegexDialog(){
    var dialog=document.getElementById('diff-regex-dialog');
    if(!dialog){dialog=document.createElement('dialog');dialog.id='diff-regex-dialog';dialog.className='diff-regex-dialog';dialog.innerHTML='<form method="dialog"><h2>Diff filters</h2><label for="diff-ignore-deletions">Hide deleted lines or inline removals matching these regular expressions</label><textarea id="diff-ignore-deletions" spellcheck="false"></textarea><p class="diff-regex-hint">One JavaScript regular expression per line.</p><label for="diff-ignore-additions">Hide added lines or inline additions matching these regular expressions</label><textarea id="diff-ignore-additions" spellcheck="false"></textarea><p class="diff-regex-hint">One JavaScript regular expression per line.</p><p class="diff-regex-error" role="alert" hidden></p><div class="diff-regex-actions"><button type="button" data-regex-cancel>Cancel</button><button type="button" class="primary" data-regex-apply>Apply</button></div></form>';document.body.appendChild(dialog);}
    if(dialog.__diffRegexWired)return dialog;dialog.__diffRegexWired=true;
    dialog.querySelector('[data-regex-cancel]').addEventListener('click',function(){closeRegexDialog(dialog);});
    dialog.querySelector('[data-regex-apply]').addEventListener('click',function(){var error=dialog.querySelector('.diff-regex-error');error.hidden=true;try{var deletions=patternList(dialog.querySelector('#diff-ignore-deletions').value);var additions=patternList(dialog.querySelector('#diff-ignore-additions').value);if(!state.applyDiffFilterPatterns)throw new Error('This HTML does not contain the standalone diff filter runtime.');state.applyDiffFilterPatterns(deletions,additions);state.diffIgnoreDeletionPatterns=deletions;state.diffIgnoreAdditionPatterns=additions;if(state.setDiffMode)state.setDiffMode('filtered');closeRegexDialog(dialog);}catch(e){error.textContent=e&&e.message?e.message:String(e);error.hidden=false;}});
    return dialog;
  }
  function openRegexDialog(){var dialog=ensureRegexDialog();dialog.querySelector('#diff-ignore-deletions').value=patternText(state.diffIgnoreDeletionPatterns);dialog.querySelector('#diff-ignore-additions').value=patternText(state.diffIgnoreAdditionPatterns);dialog.querySelector('.diff-regex-error').hidden=true;if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');dialog.querySelector('#diff-ignore-deletions').focus();}
  function apply(next,refresh){
    mode=next||mode;
    decorate();
    document.body.setAttribute('data-diff-mode',mode);
    ['full','filtered','additions','off'].forEach(function(name){document.body.classList.toggle('diff-mode-'+name,mode===name);});
    syncSourceViews();
    buttons.forEach(function(button){var active=button.getAttribute('data-diff-mode')===mode;button.setAttribute('aria-pressed',active?'true':'false');button.classList.toggle('diff-mode-active',active);});
    writeStack(modeStack);
    scheduleNavigationRefresh();
    if(refresh!==false)scheduleHighlightRefresh();
  }
  buttons.forEach(function(button){button.addEventListener('click',function(){var next=button.getAttribute('data-diff-mode');if(next===mode&&modeStack.length>1)modeStack.pop();else if(next!==mode)modeStack.push(next);apply(modeStack[modeStack.length-1]);});});
  var filtered=document.querySelector('button[data-diff-mode=filtered]');
  if(filtered&&!state.diffHasFilteredVariant){filtered.disabled=true;filtered.title='No diff filters were embedded in this HTML';if(mode==='filtered'){modeStack=['full'];mode='full';}}
  if(filtered)filtered.addEventListener('contextmenu',function(event){event.preventDefault();if(window.parent!==window)window.parent.postMessage({type:'notebook-diff-open-regex'},'*');else openRegexDialog();});
  state.setDiffMode=function(next){if(validMode(next)){if(next!==mode)modeStack.push(next);apply(next);}};
  state.refreshDiffMode=function(){apply(mode,false);};
  apply(mode,false);
});
