
// Paste an image anywhere on the Materials page (Ctrl/Cmd+V) -> same upload + OCR flow as picking a file.
document.addEventListener('paste', function(e){
  var tab = document.getElementById('content-upload');
  if (!tab || tab.offsetParent === null) return;
  var items = (e.clipboardData && e.clipboardData.items) || [], files = [], stamp = Date.now();
  for (var i = 0; i < items.length; i++){
    if (items[i].kind === 'file' && items[i].type.indexOf('image/') === 0){
      var f = items[i].getAsFile(); if (!f) continue;
      var ext = (f.type.split('/')[1] || 'png').replace('jpeg','jpg');
      files.push(new File([f], 'Pasted image ' + stamp + (files.length ? '-' + (files.length+1) : '') + '.' + ext, { type: f.type }));
    }
  }
  if (!files.length) return;           // plain text pastes behave normally
  e.preventDefault();
  if (typeof handleGeneralMaterialUpload === 'function') handleGeneralMaterialUpload({ target: { files: files, value: '' } });
});
