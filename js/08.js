
 function useTranscriptForMindMapV092(){
   const ta = document.getElementById('mindMapTranscriptInputV092');
   const st = document.getElementById('mindMapTranscriptStatusV092');
   const text = (ta?.value || '').trim();
   if(!text){ if(st) st.textContent = 'Paste the transcript first.'; return; }
   const topicEl = document.getElementById('mindMapTopic');
   if(topicEl) topicEl.value = text.slice(0, 2000);
   if(st) st.textContent = 'Transcript set as mind map source (' + text.length + ' chars). Click Generate Mind Map.';
   if(typeof materials !== 'undefined'){ try{ materials.push({name: 'Transcript (Mind Map)', content: text, type: 'transcript'}); }catch(e){} }
 }
 function useTranscriptForNoteMakerV092(){
   const ta = document.getElementById('noteMakerTranscriptInputV092');
   const st = document.getElementById('noteMakerTranscriptStatusV092');
   const text = (ta?.value || '').trim();
   if(!text){ if(st) st.textContent = 'Paste the transcript first.'; return; }
   if(typeof noteMakerSourceText !== 'undefined') noteMakerSourceText = text; else window.noteMakerSourceText = text;
   const status = document.getElementById('noteMakerFileStatus');
   if(status){ status.classList.remove('hidden'); status.textContent = 'Ready from transcript (' + text.length + ' chars)'; status.classList.add('text-emerald-500'); }
   if(st) st.textContent = 'Transcript set as notes source. Click Generate Notes.';
   if(typeof materials !== 'undefined'){ try{ materials.push({name: 'Transcript (Note Maker)', content: text, type: 'transcript'}); }catch(e){} }
 }
 