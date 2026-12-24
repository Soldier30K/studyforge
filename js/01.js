
        // App version: V. 1.63 - number after the decimal is the total GitHub commit count. V1.63 adds gradient mind map colors. Endless Shapes uses assets/images/Pattern.png.
        // Rule: every 0.100 = 1 full version (e.g. 73 commits = V. 0.73, 100 commits = V. 1.00, 173 commits = V. 1.73).
        // Update this number and the navbar label whenever the commit count changes.
        try {
            localStorage.setItem('storage_test', '1');
            localStorage.removeItem('storage_test');
        } catch (e) {
            console.warn("Storage warning: Local storage access restricted.");
        }

        const db = new Dexie("StudyForgeAI_DB");
        
        db.version(1).stores({
            profiles: "username",
            materials: "++id, username, name",
            decks: "++id, username, title",
            settings: "username"
        });

        db.version(10).stores({
            profiles: "username",
            materials: "++id, username, name",
            decks: "++id, username, title",
            settings: "username"
        }).upgrade(tx => {
            return tx.table("profiles").toCollection().modify(profile => {
                if (!profile.equippedTitle) {
                    profile.equippedTitle = '🌱 Novice Scholar';
                }
                if (!profile.unlockedItems) {
                    profile.unlockedItems = { color: false, bg: false, gif: false, customSfx: false, customFont: false, coloredMindMap: false, animatedWallpaper: false };
                } else if (profile.unlockedItems.font !== undefined && profile.unlockedItems.gif === undefined) {
                    profile.unlockedItems.gif = profile.unlockedItems.font;
                }
            });
        });

        let currentUser = localStorage.getItem('studyforge_session') || (function(){ try { return sessionStorage.getItem('sf_guest_session'); } catch (e) { return null; } })() || null;
        let currentUserPlainPass = ''; try{ localStorage.removeItem('studyforge_plain_pass'); }catch(e){}
        let authMode = 'login';
        let userProfile = {};
        let materials = [];
        let decks = [];
        let apiKey = '';
        let openAiKey = '';
        let groqKey = '';
        let claudeKey = '';
        let deepseekKey = '';
        // V1.26: Any OpenAI-compatible endpoint (custom base URL + key + model).
        let customAiKey = ''; let customAiBaseUrl = ''; let customAiModel = '';
        function sfSettingsRecordV126(extra){ return Object.assign({ username: currentUser, apiKey: apiKey, openAiKey: openAiKey, groqKey: groqKey, claudeKey: claudeKey, deepseekKey: deepseekKey, customAiKey: customAiKey, customAiBaseUrl: customAiBaseUrl, customAiModel: customAiModel }, extra || {}); }
        // V1.60: API keys are encrypted at rest. AES-GCM with a random, NON-EXTRACTABLE device key kept in its own
        // tiny IndexedDB ('studyforge_keystore'). IndexedDB 'settings' now holds only ciphertext (keysEnc); the plain
        // key fields are blanked. Keys are decrypted into memory only when the account loads, then used for AI calls.
        const SF_KS_SECRET_FIELDS_V160 = ['apiKey','openAiKey','groqKey','claudeKey','deepseekKey','customAiKey'];
        let _sfKsPromiseV160 = null;
        function sfKsOpenV160(){ return new Promise((res, rej) => { const r = indexedDB.open('studyforge_keystore', 1); r.onupgradeneeded = () => { r.result.createObjectStore('k'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
        function sfKsReqV160(req){ return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
        async function sfKsLoadV160(){
            const d = await sfKsOpenV160();
            try {
                const found = await sfKsReqV160(d.transaction('k').objectStore('k').get('device-key-v1'));
                if (found) return found;
                const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
                const tx = d.transaction('k', 'readwrite'); const st = tx.objectStore('k');
                const again = await sfKsReqV160(st.get('device-key-v1')); // another tab may have created it meanwhile
                if (again) return again;
                st.put(fresh, 'device-key-v1');
                await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
                return fresh;
            } finally { d.close(); }
        }
        function sfKsKeyV160(){ if (!_sfKsPromiseV160) _sfKsPromiseV160 = sfKsLoadV160().catch(e => { _sfKsPromiseV160 = null; throw e; }); return _sfKsPromiseV160; }
        async function sfEncryptKeysV160(obj){
            const key = await sfKsKeyV160(); const iv = crypto.getRandomValues(new Uint8Array(12));
            const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
            return { v: 1, iv: sfB64V117(iv), ct: sfB64V117(ct) };
        }
        async function sfDecryptKeysV160(blob){
            const key = await sfKsKeyV160();
            const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sfUnB64V117(blob.iv) }, key, sfUnB64V117(blob.ct));
            return JSON.parse(new TextDecoder().decode(pt));
        }
        async function sfPutSettingsV126(extra){
            const rec = sfSettingsRecordV126(extra);
            try {
                const secrets = {}; let any = false;
                SF_KS_SECRET_FIELDS_V160.forEach(f => { secrets[f] = rec[f] || ''; if (rec[f]) any = true; });
                if (any) { rec.keysEnc = await sfEncryptKeysV160(secrets); SF_KS_SECRET_FIELDS_V160.forEach(f => { rec[f] = ''; }); }
                else { rec.keysEnc = null; }
            } catch (e) {
                // Fail closed: never write a new or changed key unencrypted. Keep whatever was already stored.
                const old = await db.settings.get(rec.username);
                SF_KS_SECRET_FIELDS_V160.forEach(f => { rec[f] = (old && old[f] && old[f] === rec[f]) ? old[f] : ''; });
                rec.keysEnc = (old && old.keysEnc) || null;
                console.warn('API key encryption unavailable; key changes were not saved.');
                try { showToastV092('Your API key could not be stored securely, so it was not saved.', 'warn'); } catch (_) {}
            }
            if (!rec.keysEnc && window._sfKeysLocked && window._sfKeysLocked[rec.username] && !SF_KS_SECRET_FIELDS_V160.some(f => rec[f])) rec.keysEnc = window._sfKeysLocked[rec.username];
            return db.settings.put(rec);
        }
        // Reads the settings record and decrypts the keys back into it (in memory only).
        async function sfGetSettingsV160(name){
            const doc = await db.settings.get(name);
            if (!doc) return doc;
            if (doc.keysEnc) {
                try { return Object.assign({}, doc, await sfDecryptKeysV160(doc.keysEnc)); }
                catch (e) { (window._sfKeysLocked = window._sfKeysLocked || {})[name] = doc.keysEnc; console.warn('Saved API keys could not be decrypted on this device. Re-enter them or unlock the synced copy in Settings.', e); return doc; }
            }
            if (SF_KS_SECRET_FIELDS_V160.some(f => doc[f])) return Object.assign({}, doc, { __plainV160: true }); // old plaintext record: migrate it
            return doc;
        }
        // Only replaces a record after the ciphertext decrypts back correctly and the record has not changed meanwhile.
        async function sfMigratePlainKeysV161(){
            const all = await db.settings.toArray();
            for (const doc of all) {
                try {
                    if (!SF_KS_SECRET_FIELDS_V160.some(f => doc[f])) continue;
                    const secrets = doc.keysEnc ? await sfDecryptKeysV160(doc.keysEnc) : {};
                    SF_KS_SECRET_FIELDS_V160.forEach(f => { secrets[f] = doc[f] || secrets[f] || ''; });
                    const enc = await sfEncryptKeysV160(secrets);
                    const back = await sfDecryptKeysV160(enc);
                    if (SF_KS_SECRET_FIELDS_V160.some(f => back[f] !== secrets[f])) continue;
                    await db.transaction('rw', db.settings, async () => {
                        const now = await db.settings.get(doc.username);
                        if (!now || JSON.stringify(now) !== JSON.stringify(doc)) return;
                        const next = Object.assign({}, now, { keysEnc: enc });
                        SF_KS_SECRET_FIELDS_V160.forEach(f => { next[f] = ''; });
                        await db.settings.put(next);
                    });
                } catch (e) { console.warn('A saved key record could not be encrypted yet; it was left unchanged.'); }
            }
        }
        window.addEventListener('load', () => { sfMigratePlainKeysV161().catch(() => {}); });
        function sfHasAnyAiKeyV126(){ return !!(apiKey || openAiKey || groqKey || claudeKey || deepseekKey || customAiKey || (customAiBaseUrl && customAiModel)); }
        function sfLastModelNameV126(){ try{ var tt=window._sfLastAiTrace; if(tt){ var order=['custom','gemini','openai','groq','deepseek','claude']; for(var i=0;i<order.length;i++){ var v=tt[order[i]]; if(typeof v==='string' && v.indexOf('OK')===0) return v.slice(2).trim(); } } }catch(e){} return 'the AI'; }
        function sfNextModelLabelV126(){ if(apiKey) return 'Gemini'; if(openAiKey) return 'OpenAI'; if(groqKey) return 'Groq'; if(deepseekKey) return 'DeepSeek'; if(customAiModel) return customAiModel; if(claudeKey) return 'Claude'; return 'the AI'; }
        // Plain http is kept only for this computer, or for a private-network server when no key is sent.
        function sfCustomChatUrlV126(){
            var u=String(customAiBaseUrl||'').trim(); if(!u) return '';
            if(!/^https?:\/\//i.test(u)) u='https://'+u;
            var p; try{ p=new URL(u); }catch(e){ return ''; }
            if(p.username||p.password) return '';
            var h=p.hostname;
            var local=h==='localhost'||h==='[::1]'||/^127(\.\d+){3}$/.test(h);
            var lan=/^(10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})$/.test(h);
            if(p.protocol==='http:'&&!local&&!(lan&&!customAiKey)) p.protocol='https:';
            u=p.href.replace(/\/+$/,'');
            if(/\/chat\/completions$/i.test(u)) return u;
            return u+'/chat/completions';
        }


        let activeReviewDeck = null;
        let currentCardIndex = 0;
        let cardMasteredCount = 0;
        let isCardFlipped = false;
        let cardFlipLocked = false;
        let currentQuizQuestionIndex = 0;
        let quizScore = 0;
        let activeQuizQuestions = [];
        let quizUserAnswers = [];

        let pendingPreGenType = null;
        let hwUploadedText = "";
        let hwParsedQuestions = [];
        let hwActiveQuestion = "";
        let hwActiveQuestionIndex = -1;
        let hwSocraticStepCount = 0;
        let hwCompletedIndices = new Set();
        let hwCurrentSteps = [];
        let hwCurrentStepIndex = 0;


        let wordGameMode = 'easy';
        let wordGameCurrent = { word: '', clue: '' };
        let wordGameGuessed = [];
        let wordGameAttemptsLeft = 6;

        let currentResultAudio = null;

        const coinsSfxBase64 = "SUQzBAAAAAADc1RYWFgAAAATAAADbWlub3JfdmVyc2lvbgA1MTIAVFhYWAAAABIAAANtYWpvcl9icmFuZABpc29tAFRYWFgAAAAoAAADY29tcGF0aWJsZV9icmFuZHMAaXNvbWlzbzZpc28yYXZjMW1wNDEAVFhYWAAAAAYAAANIdwAwAFRYWFgAAAF4AAADTHZNZZRhSW5mbwB7ImRhdGEiOnsiYXBwVmVyc2lvbiI6IjE1LjQuMCIsImNoMSI6IlNFTyIsImNoMiI6Imdvb2dsZSIsImRpdFR5cGUiOiJlZGl0IiwiZXhwb3J0VHlwZSI6ImV4cG9ydCIsIm9yaWdpbmFsX2VkaXR0eXBlIjoiZWRpdCIsIm9zIjoid2ViIiwicHJvZHVjdCI6InZpY3V0d2ViIiwidmlkZW9JZCI6ImNoV0J6TENqR3dGYVpMQkJGNzcwOFNDTVVwazdDMzk4MThybEQzNiJ9LCJzb3VyY2VfdHlwZSI6InZpY3V0d2ViIn0AVFhYWAAAABEAAANiaXRyYXRlADYwMDAwMDAAVFhYWAAAABIAAANtYXhyYXRlADYwMDAwMDAwAFRYWFgAAAASAAADdGVfaXNfcmVlbmNvZGUAMQBUU1NFAAAADwAAAExhdmY2MC4xNi4xMDAAAAAAAAAAAAAAAP/7UGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABYaW5nAAAADwAAAFkAAIYPAAIDAwQFBgYHCAgJCgoLDA0NDg4PEBEREhMUFBQVFhcYGBkaGxsbHB0eHx8gISEnLzc+RkxSV1dbYWVqb3N4fHyBhouPk5ecoKCkqa6ytrq/xMTHzNDV2d7j5+fq7/L3+/7//wAAAABMYXZjNjAuMzEAAAAAAAAAAAAAAAAkBkAAAAAAAACGD9/MpScAAAAAAAAAAAAAAAAAAAAA//sQZAAP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAETEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xBkIg/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EGRED/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQZGYP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xBkiA/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EGSqD/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQZMwP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xBk3Y/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EGTdj/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQZN2P8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xBk3Y/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EGTdj/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQZN2P8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xBk3Y/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV";

        function playCoinsSfx() {
            try {
                const coinsAudio = sfReadyAudio("data:audio/mp3;base64," + coinsSfxBase64);
                coinsAudio.volume = 0.5;
                coinsAudio.play().catch(e => console.log("Coins SFX play blocked:", e));
            } catch (err) {
                console.error("Coins SFX error:", err);
            }
        }

        // Embedded copy from test.txt, used only if assets/audio/purchase-sound.m4a cannot load
        const purchaseSfxBase64 = "SUQzBAAAAAADc1RYWFgAAAATAAADbWlub3JfdmVyc2lvbgA1MTIAVFhYWAAAABIAAANtYWpvcl9icmFuZABpc29tAFRYWFgAAAAoAAADY29tcGF0aWJsZV9icmFuZHMAaXNvbWlzbzZpc28yYXZjMW1wNDEAVFhYWAAAAAYAAANIdwAwAFRYWFgAAAF4AAADTHZNZXRhSW5mbwB7ImRhdGEiOnsiYXBwVmVyc2lvbiI6IjE1LjQuMCIsImNoMSI6IlNFTyIsImNoMiI6Imdvb2dsZSIsImRpdFR5cGUiOiJlZGl0IiwiZXhwb3J0VHlwZSI6ImV4cG9ydCIsIm9yaWdpbmFsX2VkaXR0eXBlIjoiZWRpdCIsIm9zIjoid2ViIiwicHJvZHVjdCI6InZpY3V0d2ViIiwidmlkZW9JZCI6ImNoV0J6TENqR3dGYVpMQkJGNzcwOFNDTVVwazdDMzk4MThybEQzNiJ9LCJzb3VyY2VfdHlwZSI6InZpY3V0d2ViIn0AVFhYWAAAABEAAANiaXRyYXRlADYwMDAwMDAAVFhYWAAAABIAAANtYXhyYXRlADYwMDAwMDAwAFRYWFgAAAASAAADdGVfaXNfcmVlbmNvZGUAMQBUU1NFAAAADwAAAExhdmY2MC4xNi4xMDAAAAAAAAAAAAAAAP/7UGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABYaW5nAAAADwAAAFkAAIYPAAIDAwQFBgYHCAgJCgoLDA0NDg4PEBEREhMUFBQVFhcYGBkaGxsbHB0eHx8gISEnLzc+RkxSV1dbYWVqb3N4fHyBhouPk5ecoKCkqa6ytrq/xMTHzNDV2d7j5+fq7/L3+/7//wAAAABMYXZjNjAuMzEAAAAAAAAAAAAAAAAkBkAAAAAAAACGD9/MpScAAAAAAAAAAAAAAAAAAAAA//sQZAAP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAETEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xBkIg/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EGRED/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQZGYP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xBkiA/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EGSqD/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQZMwP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xBk3Y/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EGTdj/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQZN2P8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xBk3Y/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EGTdj/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQZN2P8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xBk3Y/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV";
        // Purchase SFX - preloaded so it is not late. Loading bar (sfShowPurchaseLoading) preloads it before every purchase.
        let _sfPurchaseAudioCached = null;
        function sfPreloadPurchaseSfx() {
            try {
                if (!_sfPurchaseAudioCached) {
                    _sfPurchaseAudioCached = new Audio("assets/audio/purchase-sound.m4a");
                    _sfPurchaseAudioCached.preload = "auto";
                    _sfPurchaseAudioCached.volume = 0.5;
                    _sfPurchaseAudioCached.load();
                }
                return _sfPurchaseAudioCached;
            } catch (e) { return null; }
        }
        function playPurchaseSfx() {
            try {
                const purchaseAudio = sfPreloadPurchaseSfx() || new Audio("assets/audio/purchase-sound.m4a");
                purchaseAudio.volume = 0.5;
                try { purchaseAudio.currentTime = 0; } catch (e) {}
                const _pr = purchaseAudio.play();
                if (_pr && _pr.catch) _pr.catch(e => { try { const fb = new Audio("data:audio/mp3;base64," + purchaseSfxBase64); fb.volume = 0.5; _sfPurchaseAudioCached = fb; fb.play().catch(() => console.log("Purchase SFX play blocked:", e)); } catch (e2) { console.log("Purchase SFX play blocked:", e); } });
            } catch (err) {
                console.error("Purchase SFX error:", err);
            }
        }
        // Page-flip SFX - plays on every page/tab switch via switchTab()
        let _sfPageFlipAudioCached = null;
        function sfPreloadPageFlipSfx() {
            try {
                if (!_sfPageFlipAudioCached) {
                    _sfPageFlipAudioCached = new Audio("assets/audio/page-flip.mp3");
                    _sfPageFlipAudioCached.preload = "auto";
                    _sfPageFlipAudioCached.volume = 0.4;
                    _sfPageFlipAudioCached.load();
                }
                return _sfPageFlipAudioCached;
            } catch (e) { return null; }
        }
        function playPageFlipSfx() {
            try {
                const flipAudio = sfPreloadPageFlipSfx() || new Audio("assets/audio/page-flip.mp3");
                flipAudio.volume = 0.4;
                try { flipAudio.currentTime = 0; } catch (e) {}
                const _pr = flipAudio.play();
                if (_pr && _pr.catch) _pr.catch(e => console.log("Page-flip SFX play blocked:", e));
            } catch (err) {
                console.error("Page-flip SFX error:", err);
            }
        }
        // Light-switch SFX - plays when the light/dark theme icon is clicked
        let _sfLightSwitchAudioCached = null;
        function sfPreloadLightSwitchSfx() {
            try {
                if (!_sfLightSwitchAudioCached) {
                    _sfLightSwitchAudioCached = new Audio("assets/audio/light-switch.mp3");
                    _sfLightSwitchAudioCached.preload = "auto";
                    _sfLightSwitchAudioCached.volume = 0.5;
                    _sfLightSwitchAudioCached.load();
                }
                return _sfLightSwitchAudioCached;
            } catch (e) { return null; }
        }
        function playLightSwitchSfx() {
            try {
                const a = sfPreloadLightSwitchSfx() || new Audio("assets/audio/light-switch.mp3");
                a.volume = 0.5;
                try { a.currentTime = 0; } catch (e) {}
                const _pr = a.play();
                if (_pr && _pr.catch) _pr.catch(e => console.log("Light-switch SFX play blocked:", e));
            } catch (err) {
                console.error("Light-switch SFX error:", err);
            }
        }
        setTimeout(sfPreloadLightSwitchSfx, 800);
        // Gear SFX - plays when the settings (gear) icon is clicked
        let _sfGearAudioCached = null;
        function sfPreloadGearSfx() {
            try {
                if (!_sfGearAudioCached) {
                    _sfGearAudioCached = new Audio("assets/audio/gear-sound.m4a");
                    _sfGearAudioCached.preload = "auto";
                    _sfGearAudioCached.volume = 0.5;
                    _sfGearAudioCached.load();
                }
                return _sfGearAudioCached;
            } catch (e) { return null; }
        }
        function playGearSfx() {
            try {
                const a = sfPreloadGearSfx() || new Audio("assets/audio/gear-sound.m4a");
                a.volume = 0.5;
                try { a.currentTime = 0; } catch (e) {}
                const _pr = a.play();
                if (_pr && _pr.catch) _pr.catch(e => console.log("Gear SFX play blocked:", e));
            } catch (err) {
                console.error("Gear SFX error:", err);
            }
        }
        setTimeout(sfPreloadGearSfx, 800);
        // Ice-crack SFX - plays when the Freeze Streak scene shows (freeze protected the streak)
        let _sfIceCrackAudioCached = null;
        function sfPreloadIceCrackSfx() {
            try {
                if (!_sfIceCrackAudioCached) {
                    _sfIceCrackAudioCached = new Audio("assets/audio/ice-crack.m4a");
                    _sfIceCrackAudioCached.preload = "auto";
                    _sfIceCrackAudioCached.volume = 0.5;
                    _sfIceCrackAudioCached.load();
                }
                return _sfIceCrackAudioCached;
            } catch (e) { return null; }
        }
        function playIceCrackSfx() {
            try {
                const a = sfPreloadIceCrackSfx() || new Audio("assets/audio/ice-crack.m4a");
                a.volume = 0.5;
                try { a.currentTime = 0; } catch (e) {}
                const _pr = a.play();
                if (_pr && _pr.catch) _pr.catch(e => console.log("Ice-crack SFX play blocked:", e));
            } catch (err) {
                console.error("Ice-crack SFX error:", err);
            }
        }
        setTimeout(sfPreloadIceCrackSfx, 800);
        // Purchase loading bar - shows + preloads purchase sound BEFORE the purchase completes. Spin purchases also pass a promise for tick/win sounds.
        let _sfPurchaseLoadingRunning = false;
        function sfShowPurchaseLoading(extraReadyPromise) {
            return new Promise(function(resolve) {
                try {
                    const overlay = document.getElementById("sfPurchaseLoadingOverlay");
                    const bar = document.getElementById("sfPurchaseLoadingBar");
                    const pct = document.getElementById("sfPurchaseLoadingPct");
                    if (!overlay || !bar) { resolve(); return; }
                    if (_sfPurchaseLoadingRunning) { resolve(); return; }
                    _sfPurchaseLoadingRunning = true;
                    // Loading PREPARES the audio: bar runs 0->90%, then HOLDS at 90% until the sound can play through
                    // (or a timeout), then snaps to 100%. When it resolves, playPurchaseSfx() can fire instantly.
                    const _audio = (function(){ try { return sfPreloadPurchaseSfx(); } catch (e) { return null; } })();
                    let _audioReady = !_audio;
                    if (_audio && _audio.readyState >= 3) _audioReady = true;
                    if (_audio && !_audioReady) {
                        const _onReady = function(){ _audioReady = true; };
                        try { _audio.addEventListener('canplaythrough', _onReady, { once: true }); } catch (e) {}
                        try { _audio.addEventListener('canplay', _onReady, { once: true }); } catch (e) {}
                        try { _audio.load(); } catch (e) {}
                    }
                    let _extraReady = !extraReadyPromise;
                    if (extraReadyPromise && typeof extraReadyPromise.then === 'function') {
                        extraReadyPromise.then(function(){ _extraReady = true; }, function(){ _extraReady = true; });
                    } else if (extraReadyPromise) { _extraReady = true; }
                    const _loadingText = extraReadyPromise ? "Loading purchase + spin sounds..." : "Loading purchase sound...";
                    const _preparingText = extraReadyPromise ? "Preparing purchase + spin sounds..." : "Preparing purchase sound...";
                    overlay.classList.remove("hidden");
                    bar.style.width = "0%";
                    if (pct) pct.textContent = "0%";
                    const _label = document.getElementById("sfPurchaseLoadingText");
                    if (_label) _label.textContent = _loadingText;
                    const start = Date.now();
                    const MIN_DURATION = 700;
                    const MAX_WAIT = extraReadyPromise ? 5000 : 1800;
                    const timer = setInterval(function() {
                        const elapsed = Date.now() - start;
                        let p;
                        if (elapsed < MIN_DURATION) { p = Math.floor((elapsed / MIN_DURATION) * 90); }
                        else if ((!_audioReady || !_extraReady) && elapsed < MAX_WAIT) { p = 90; if (_label) _label.textContent = _preparingText; }
                        else { p = 100; if (_label) _label.textContent = "Ready!"; }
                        bar.style.width = p + "%";
                        if (pct) pct.textContent = p + "%";
                        if (p >= 100) {
                            clearInterval(timer);
                            try { if (_audio) _audio.currentTime = 0; } catch (e) {}
                            setTimeout(function() {
                                overlay.classList.add("hidden");
                                bar.style.width = "0%";
                                if (pct) pct.textContent = "0%";
                                if (_label) _label.textContent = _loadingText;
                                _sfPurchaseLoadingRunning = false;
                                resolve();
                            }, 120);
                        }
                    }, 30);
                } catch (e) { _sfPurchaseLoadingRunning = false; resolve(); }
            });
        }
        // Preload both sounds early so the first purchase / first page switch is not late either
        try { sfPreloadPurchaseSfx(); } catch (e) {}
        try { sfPreloadPageFlipSfx(); } catch (e) {}
        document.addEventListener("DOMContentLoaded", function() { try { sfPreloadPurchaseSfx(); } catch (e) {} try { sfPreloadPageFlipSfx(); } catch (e) {} });

        const availableBadges = [
            { id: 'novice', name: '🌱 Novice Scholar', reqXp: 0, reqQuizzes: 0 },
            { id: 'brainiac', name: '🧠 Brainiac', reqXp: 100, reqQuizzes: 1 },
            { id: 'cognitive', name: '⚡ Cognitive Titan', reqXp: 500, reqQuizzes: 5 },
            { id: 'grandmaster', name: '👑 StudyForge Grandmaster', reqXp: 1500, reqQuizzes: 15 }
        ];




        // ===== V1.17 SECURITY HELPERS =====
        const SF_SECRET_KEY_RE_V117 = /(pass|pwd|secret|token|vault|api[_-]?key|(openai|groq|claude|gemini|deepseek)[_-]?key|auth(?!or))/i;
        function sfIsSecretKeyV117(k){ return SF_SECRET_KEY_RE_V117.test(String(k||'')); }
        /* V1.28: Firebase refuses keys containing . # $ / [ ] — a subject like "Math/Physics" would make the whole cloud save fail silently.
   Only the copy sent to / read from the cloud is sanitized; the local analytics keys are left as they are. */
function sfCloudKeysV128(m){
  if (!m || typeof m !== 'object' || Array.isArray(m)) return m;
  const out = {};
  Object.keys(m).forEach(k => {
    let nk = String(k).replace(/[.#$\/\[\]]/g, '-') || 'General';
    while (Object.prototype.hasOwnProperty.call(out, nk)) nk += '_';
    out[nk] = m[k];
  });
  return out;
}
function sfPublicProfileV117(p){ const o = Object.assign({}, p || {}); ['password','passwordHash','passwordSalt','plainPass'].forEach(k => delete o[k]); try { if (o.subjectStats) o.subjectStats = sfCloudKeysV128(o.subjectStats); if (o.prevPeriod) o.prevPeriod = sfCloudKeysV128(o.prevPeriod); } catch (e) {} return o; }
        function sfB64V117(buf){ return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
        function sfUnB64V117(t){ return Uint8Array.from(atob(t), c => c.charCodeAt(0)); }
        async function sfPbkdf2V117(pass, salt, iter){
            const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
            return crypto.subtle.deriveBits({ name:'PBKDF2', hash:'SHA-256', salt: salt, iterations: iter }, km, 256);
        }
        async function sfHashPasswordV117(pass){
            const salt = crypto.getRandomValues(new Uint8Array(16)); const iter = 210000;
            const bits = await sfPbkdf2V117(pass, salt, iter);
            return 'pbkdf2$' + iter + '$' + sfB64V117(salt) + '$' + sfB64V117(bits);
        }
        function sfConstEqV117(a, b){ a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
        // Verifies a password against a profile record. Silently upgrades legacy (plaintext / unsalted SHA-256) records.
        async function sfVerifyPasswordV117(pass, rec){
            if (!rec) return false;
            const h = rec.passwordHash;
            if (h && String(h).indexOf('pbkdf2$') === 0) {
                const p = h.split('$'); const bits = await sfPbkdf2V117(pass, sfUnB64V117(p[2]), parseInt(p[1], 10));
                return sfConstEqV117(sfB64V117(bits), p[3]);
            }
            let ok = false;
            if (h) ok = sfConstEqV117(await hashPassword(pass), h);
            else if (typeof rec.password === 'string') ok = sfConstEqV117(rec.password, pass);
            if (ok) { rec.passwordHash = await sfHashPasswordV117(pass); delete rec.password; try { await db.profiles.put(rec); } catch(e) {} }
            return ok;
        }
        // Firebase ID token cache so page-close saves can be authenticated (rules require auth.uid === uid)
        window._sfIdTokenV117 = '';
        async function sfRefreshIdTokenV117(){ try { const u = window._sfAuth && window._sfAuth.currentUser; window._sfIdTokenV117 = u ? await u.getIdToken() : ''; } catch(e) {} }
        (function(){ let n = 0; const t = setInterval(function(){ sfRefreshIdTokenV117(); if (++n > 12) clearInterval(t); }, 5000); setInterval(sfRefreshIdTokenV117, 300000); })();
        function sfCloudOwnerOkV(uid){ return !!(currentUser && window._sfLoadedUser === currentUser && userProfile && userProfile.cloudUid === uid); }
        // ===== Multi-device conflict guard =====
        const sfRevKeyV = uid => 'sfrev_' + uid;   // revision this device last loaded or saved
        const sfRevV = uid => +localStorage.getItem(sfRevKeyV(uid)) || 0;
        let _sfAskingV = null;
        // true = safe to upload, false = paused (never overwrites newer work)
        // Fingerprint of everything that matters, identical for this device, a cloud record and an upload
        async function sfSigV(d){
            const prune = v => { if (Array.isArray(v)) { const a = v.map(prune).filter(x => x !== undefined); return a.length ? a : undefined; }
                if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach(k => { const x = prune(v[k]); if (x !== undefined) o[k] = x; }); return Object.keys(o).length ? o : undefined; }
                return (v === null || v === '') ? undefined : v; };
            const items = x => Object.values(x || {}).filter(Boolean).map(i => { const c = { ...i }; delete c.id; delete c.username; return JSON.stringify(prune(c)); }).sort();
            const profile = { ...(d.profile || {}) }; ['username','cloudUid','googleEmail','isGuest','statsDevice','statsUpdatedAt','lastUpdated'].forEach(k => delete profile[k]);
            const prefs = {}; Object.entries(d.localStorageData || {}).forEach(([k, v]) => { if (/^studyforge_(theme|passmark|grade|gender|birthday$|country|quests|custom_quests|claimed_rewards|srs|custom_font|longest_streak|deck_)/.test(k)) prefs[k] = v; });
            return computeChecksumV092(prune({ profile, materials: items(d.materials), decks: items(d.decks), prefs }) || {});
        }
        function sfSnapshotV(){
            const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('studyforge_') && !sfIsSecretKeyV117(k)) ls[k] = localStorage.getItem(k); }
            return { profile: sfPublicProfileV117(userProfile), materials, decks, localStorageData: ls };
        }
        function sfHasPrefsV(ls){
            return ls.studyforge_theme === 'light' || ['passmark','gender','birthday','country','custom_font','custom_quests_v095','srs_v092'].some(k => !['', '[]', '{}', undefined, null].includes(ls['studyforge_' + k]));
        }
        function sfSummaryV(d){
            const p = d.profile || {}, n = x => Object.values(x || {}).filter(Boolean).length;
            return 'Level ' + (p.level || 1) + ' \u00b7 ' + (p.xp || 0) + ' XP \u00b7 ' + (p.coins || 0) + ' coins \u00b7 ' + n(d.decks) + ' decks \u00b7 ' + n(d.materials) + ' materials';
        }
        function sfHasWorkV(d){
            const p = d.profile || {}, n = x => Object.keys(x || {}).length;
            return !!(n(d.materials) || n(d.decks) || p.xp > 0 || p.level > 1 || (p.coins !== undefined && p.coins !== 50) || p.streak > 1 || (p.lifetime && p.lifetime.count) || n(p.subjectStats) || n(p.quizHistoryRecords) || n(p.activityRecords) || n(p.themeOwned) || n(p.fontOwned) || d.localStorageData.studyforge_claimed_rewards || sfHasPrefsV(d.localStorageData));
        }
        async function sfMarkV(uid, d, rev){ localStorage.setItem(sfRevKeyV(uid), rev || 0); localStorage.setItem('sfsig_' + uid, await sfSigV(d)); }
        async function sfSyncGateV(uid, m, dbx){
            const at = k => m.get(m.ref(dbx, 'users/' + uid + (k ? '/' + k : ''))).then(x => x.val());
            if (localStorage.getItem('sfsig_' + uid) && ((await at('rev')) || 0) === sfRevV(uid)) return true;
            return sfReconcileV(uid, await at(''));
        }
        // true = this device may upload. Never replaces unsynced work without asking.
        async function sfReconcileV(uid, val){
            if (!val) return true;
            if (!sfCloudOwnerOkV(uid)) return false;
            const local = sfSnapshotV(), mine = await sfSigV(local), theirs = await sfSigV(val), stored = localStorage.getItem('sfsig_' + uid);
            if (mine === theirs) { await sfMarkV(uid, val, val.rev); return true; }
            if (stored && ((val.rev || 0) === sfRevV(uid) || val.writer === sfDeviceIdV131())) return true;   // only this device changed
            if (stored ? mine === stored : !sfHasWorkV(local)) { await sfStoreCloudV(uid, val); return false; }   // nothing unsynced here
            if (window._sfPausedV === uid) return false;
            if (!_sfAskingV) _sfAskingV = sfResolveV(uid, val).finally(() => { _sfAskingV = null; });
            return _sfAskingV;
        }
        function sfConflictDialogV(when, confirmDevice, detail){
            return new Promise(res => {
                const w = document.createElement('div'); w.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:16px';
                const box = document.createElement('div'); box.style.cssText = 'background:#0f172a;color:#e2e8f0;border-radius:16px;padding:20px;max-width:420px;display:grid;gap:10px';
                const add = (tag, text) => { const e = document.createElement(tag); e.textContent = text; box.appendChild(e); return e; };
                add('h3', 'This account was changed on another device').style.fontWeight = '800';
                add('p', 'Last saved ' + when + '. Choose which copy to keep. A backup of the other copy will be downloaded.');
                add('p', detail).style.cssText = 'white-space:pre-line;font-size:13px';
                [['cloud','Use the newer cloud copy'],['device','Keep this device\u2019s copy (password needed)'],['later','Decide later (cloud sync pauses)']].forEach(x => {
                    const b = add('button', x[1]); b.style.cssText = 'padding:10px;border-radius:10px;background:#4f46e5;color:#fff;font-weight:700';
                    b.onclick = async () => {
                        w.style.display = 'none';
                        if (x[0] === 'device' && !(await confirmDevice())) { w.style.display = 'flex'; return; }
                        w.remove(); res(x[0]);
                    };
                });
                w.appendChild(box); document.body.appendChild(w);
            });
        }
        async function sfConfirmOwnerV(uid){
            try {
                if (userProfile.passwordHash || userProfile.password) {
                    const pw = await sfAskSecretV117('Enter your StudyForge password:');
                    if (pw && await sfVerifyPasswordV117(pw, userProfile)) return true;
                    if (pw) alert('Incorrect password.');
                    return false;
                }
                // Google-only account: a fresh click is needed so the popup is not blocked
                if (!confirm('Confirm with your Google account to continue.')) return false;
                const r = await window._sfFB.signInWithPopup(window._sfAuth, window._sfGoogleProvider);
                if (r.user.uid === uid) return true;
                await window._sfFB.signOut(window._sfAuth); alert('That is a different Google account.'); return false;
            } catch (e) { alert('Could not confirm: ' + e.message); return false; }
        }
        async function sfStoreCloudV(uid, val){
            const list = x => Object.values(x || {}).filter(Boolean);
            const name = currentUser, old = (await db.profiles.get(name)) || {};
            window._sfLoadedUser = null;   // stop autosave writing the old copy back
            await db.transaction('rw', db.profiles, db.materials, db.decks, async () => {
                await db.profiles.put({ ...old, ...sfPublicProfileV117(val.profile), username: name, cloudUid: uid });
                for (const [table, items] of [[db.materials, list(val.materials)], [db.decks, list(val.decks)]]) {
                    await table.where('username').equals(name).delete();
                    for (const item of items) { const copy = { ...item, username: name }; if (copy.id !== undefined && await table.get(copy.id)) delete copy.id; await table.add(copy); }
                }
            });
            localStorage.removeItem('sf_analytics_mirror_' + name);
            Object.entries(val.localStorageData || {}).forEach(([k, v]) => { if (k.startsWith('studyforge_') && k !== 'studyforge_session' && !sfIsSecretKeyV117(k)) localStorage.setItem(k, v); });
            if (val.apiVault && val.apiVault.ct) localStorage.setItem('studyforge_vault', JSON.stringify(val.apiVault));
            await sfMarkV(uid, val, val.rev); location.reload();
        }
        async function sfResolveV(uid, val){
            const pick = await sfConflictDialogV(val.lastUpdated ? new Date(val.lastUpdated).toLocaleString() : 'recently', () => sfConfirmOwnerV(uid),
                'Cloud: ' + sfSummaryV(val) + '\nThis device: ' + sfSummaryV(sfSnapshotV()) + '\nMatching counts can still differ inside (edits, scores or settings).');
            if (!sfCloudOwnerOkV(uid)) return false;
            if (pick === 'later') { window._sfPausedV = uid; return false; }
            if (pick === 'device') { await sfSaveBackupV(val, 'cloud'); await sfMarkV(uid, val, val.rev); window._sfPausedV = null; return true; }
            await sfSaveBackupV(null, 'device'); await sfStoreCloudV(uid, val); return false;
        }
        // The newest tab takes over; older tabs stop saving until reloaded
        function sfTakeTabV(){ try { localStorage.setItem('sftab', Date.now() + ':' + Math.random()); } catch (e) {} }
        window.addEventListener('storage', e => {
            if (e.key !== 'sftab' || !window._sfLoadedUser) return;
            window._sfLoadedUser = null;
            const w = document.createElement('div'); w.style.cssText = 'position:fixed;inset:0;z-index:100002;background:#020617;color:#e2e8f0;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;padding:24px;text-align:center';
            const t = document.createElement('p'); t.textContent = 'StudyForge was opened in another tab, so this tab has stopped saving.';
            const b = document.createElement('button'); b.textContent = 'Use it here instead'; b.style.cssText = 'padding:10px 18px;border-radius:10px;background:#4f46e5;color:#fff;font-weight:700'; b.onclick = () => location.reload();
            w.append(t, b); document.body.appendChild(w);
        });
        function sfKeepaliveSaveV117(uid, payload){
            const t = window._sfIdTokenV117; if (!t || !uid || window._sfNameBlockedV118) return;
            try { fetch('https://studyforge-d79bc-default-rtdb.asia-southeast1.firebasedatabase.app/users/' + encodeURIComponent(uid) + '.json?auth=' + encodeURIComponent(t), { method:'PATCH', body: JSON.stringify(Object.assign({ materials:null, decks:null, localStorageData:null }, payload, window._sfVaultDeletedV===currentUser && !payload.apiVault ? { apiVault:null } : {})), headers:{ 'Content-Type':'application/json' }, keepalive:true }).then(function(r){ if(r.ok && payload.rev) return sfMarkV(uid, payload, payload.rev); }).catch(function(){}); } catch(e) {}
        }
        function sfEscV117(v){ return String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
        function sfIdV117(v){ return String(v == null ? '' : v).replace(/[^A-Za-z0-9_-]/g,''); }
        function sfSafeImgV117(u){ u = String(u || ''); return /^(data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,[A-Za-z0-9+\/=]+|https:\/\/[^\s"'()<>\\]+)$/.test(u) ? u : ''; }
        // Escapes text but keeps simple attribute-free formatting tags and HTML entities.
        function sfRichV(v){ return String(v == null ? '' : v).replace(/&(?!(?:[a-z][a-z0-9]{1,30}|#\d{1,7}|#x[0-9a-f]{1,6});)/gi,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/&lt;(\/?)(b|i|em|strong|u|sub|sup|code|br)\s*\/?&gt;/gi,'<$1$2>'); }
        // ===== END V1.17 SECURITY HELPERS =====

        async function hashPassword(password) {
            const encoder = new TextEncoder();
            const data = encoder.encode(password);
            const hashBuffer = await crypto.subtle.digest('SHA-256', data);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        }

        function togglePasswordVisibility() {
            const passInput = document.getElementById('loginPass');
            const eyeIcon = document.getElementById('passwordEyeIcon');
            if (passInput.type === 'password') {
                passInput.type = 'text';
                eyeIcon.className = 'fa-solid fa-eye-slash';
            } else {
                passInput.type = 'password';
                eyeIcon.className = 'fa-solid fa-eye';
            }
        }

        // Loading-screen Bible verse (NIV) — 1 verse shown, reference underneath
// NO API KEY: pick 1 of exactly 3 hardcoded NIV verses below.
// HAS API KEY (Gemini or OpenAI saved in Settings): fetch a random NIV verse with that key — nothing hardcoded.
const _sfBibleVersesFallback = [
  { text: 'I can do all this through him who gives me strength.', ref: 'Philippians 4:13' },
  { text: 'For I know the plans I have for you," declares the LORD, "plans to prosper you and not to harm you, plans to give you hope and a future.', ref: 'Jeremiah 29:11' },
  { text: 'So do not fear, for I am with you; do not be dismayed, for I am your God. I will strengthen you and help you; I will uphold you with my righteous right hand.', ref: 'Isaiah 41:10' }
];
function _sfShowVerse(v) {
  const verseEl = document.getElementById('startupVerse');
  const refEl = document.getElementById('startupVerseRef');
  if (verseEl) verseEl.textContent = '"' + v.text + '"';
  if (refEl) refEl.textContent = v.ref;
}
async function showRandomBibleVerse() {
  // Show 1 of the 3 hardcoded verses instantly, so the loader is never blank.
  _sfShowVerse(_sfBibleVersesFallback[Math.floor(Math.random() * _sfBibleVersesFallback.length)]);
  // Has an API key? Read the saved keys (Gemini apiKey / OpenAI openAiKey).
  let gKey = (typeof apiKey !== 'undefined' ? apiKey : '') || '';
  let oKey = (typeof openAiKey !== 'undefined' ? openAiKey : '') || '';
  let grKey = (typeof groqKey !== 'undefined' ? groqKey : '') || '';
  let clKey = (typeof claudeKey !== 'undefined' ? claudeKey : '') || '';
  let dsKey = (typeof deepseekKey !== 'undefined' ? deepseekKey : '') || '';
  try { if (typeof db !== 'undefined' && typeof currentUser !== 'undefined' && currentUser) { const doc = await sfGetSettingsV160(currentUser); if (doc) { gKey = doc.apiKey || gKey; oKey = doc.openAiKey || oKey; grKey = doc.groqKey || grKey; clKey = doc.claudeKey || clKey; dsKey = doc.deepseekKey || dsKey; } } } catch (e) {}
  if (!String(gKey || '').trim() && !String(oKey || '').trim() && !String(grKey || '').trim() && !String(clKey || '').trim() && !String(dsKey || '').trim()) return; // no key -> keep the 1-of-3 hardcoded verse
  // With a key: ask the AI for ONE random NIV verse — not from any hardcoded list.
  const prompt = 'Return ONLY valid JSON, no markdown, no extra text: {"text":"...","ref":"Book Chapter:Verse"}. Pick ONE random Bible verse in the New International Version (NIV), from any book of the Bible. It must NOT be Philippians 4:13, Jeremiah 29:11, or Isaiah 41:10. Quote the NIV wording exactly.';
  try {
    let raw = '';
    if (String(gKey || '').trim()) {
      for (const modelName of ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash']) {
        try {
          const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelName + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': gKey }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }) });
          const data = await res.json();
          raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (raw) break;
        } catch (e) {}
      }
    }
    if (!raw && String(oKey || '').trim()) {
      for (const oaiModel of ['gpt-4o-mini', 'gpt-4o', 'gpt-3.5-turbo']) {
        try {
          const res = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + oKey }, body: JSON.stringify({ model: oaiModel, messages: [{ role: 'user', content: prompt }] }) });
          const data = await res.json();
          raw = data?.choices?.[0]?.message?.content || '';
          if (raw) break;
        } catch (e) {}
      }
    }
    if (!raw && String(grKey || '').trim()) {
      for (const groqModel of ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b']) {
        try {
          const res = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + grKey }, body: JSON.stringify({ model: groqModel, messages: [{ role: 'user', content: prompt }] }) });
          const data = await res.json();
          raw = data?.choices?.[0]?.message?.content || '';
          if (raw) break;
        } catch (e) {}
      }
    }
    const v = JSON.parse(String(raw).replace(/```json|```/g, '').trim());
    if (v && v.text && v.ref) _sfShowVerse({ text: String(v.text).trim(), ref: String(v.ref).trim() });
  } catch (e) { /* AI fetch failed -> keep the 1-of-3 hardcoded verse */ }
}
window.onload = async function() {
            showRandomBibleVerse();
            loadSavedTheme();

            setTimeout(async () => {
                document.getElementById('startupLoader').classList.add('opacity-0');
                setTimeout(() => document.getElementById('startupLoader').classList.add('hidden'), 500);

                await sfGuestStartupV2();
                setupAuthPrompt();
                if (currentUser) {
                    try {
                        await loadAccountData();
                        checkAndVerifyStreak();
                        showApp();
                    } catch (err) {
                        console.error("Database connection error:", err);
                    }
                }
            }, 2500);
        };

        function setAuthMode(mode) {
            authMode = mode;
            const tabLogin = document.getElementById('authTabLogin');
            const tabSignup = document.getElementById('authTabSignup');
            const tabImport = document.getElementById('authTabImport');
            const credentialsForm = document.getElementById('authCredentialsForm');
            const importContainer = document.getElementById('authImportContainer');

            tabLogin.className = "py-2.5 rounded-xl text-xs font-bold transition-all text-slate-500 hover:text-slate-200";
            tabSignup.className = "py-2.5 rounded-xl text-xs font-bold transition-all text-slate-500 hover:text-slate-200";
            tabImport.className = "py-2.5 rounded-xl text-xs font-bold transition-all text-slate-500 hover:text-slate-200";

            const hint = document.getElementById('authModeHint');
            if (hint) hint.textContent = ({
                login: 'Login: open an account you already have.',
                signup: 'Sign Up: create a new account with a username and password.',
                import: 'Import: restore an account from a backup (.json) file.'
            })[mode] || '';
            if (mode === 'login') {
                tabLogin.className = "py-2.5 rounded-xl text-xs font-bold transition-all bg-brand-500 text-white shadow-md";
                credentialsForm.classList.remove('hidden');
                importContainer.classList.add('hidden');
                document.getElementById('authSubmitBtn').textContent = "Login to Dashboard";
            } else if (mode === 'signup') {
                tabSignup.className = "py-2.5 rounded-xl text-xs font-bold transition-all bg-brand-500 text-white shadow-md";
                credentialsForm.classList.remove('hidden');
                importContainer.classList.add('hidden');
                document.getElementById('authSubmitBtn').textContent = "Create Account";
            } else if (mode === 'import') {
                tabImport.className = "py-2.5 rounded-xl text-xs font-bold transition-all bg-brand-500 text-white shadow-md";
                credentialsForm.classList.add('hidden');
                importContainer.classList.remove('hidden');
            }
        }

        async function handleAuthSubmit(event) {
            event.preventDefault();
            const user = document.getElementById('loginUser').value.trim();
            const pass = document.getElementById('loginPass').value.trim();
            if (!user || !pass) return;

            try {
                
                let existing = await db.profiles.get(user);

                if (authMode === 'signup') {
                    if (pass.length < 8) { alert('Password must be at least 8 characters.'); return; }
                    if (existing) {
                        alert('Username already exists in IndexedDB.');
                        return;
                    }
                    // V1.18: when signed in with Google, the username must be free worldwide ("A" taken -> use "As")
                    if (window._sfAuth && window._sfAuth.currentUser) {
                        const _c = await sfUsernameClaimV118(user);
                        if (!_c.ok) { alert(sfNameClaimMessageV118(user, _c)); return; }
                    }
                    await db.profiles.put({
                        username: user,
                        passwordHash: await sfHashPasswordV117(pass),
                        level: 1,
                        xp: 0,
                        coins: 50,
                        quizzesCompleted: 0,
                        streak: 0,
                        lastGameDate: null,
                        pfp: null,
                        customBg: null,
                        customColor: null,
                        unlockedItems: { color: false, bg: false, gif: false, customSfx: false, customFont: false, coloredMindMap: false, animatedWallpaper: false },
                        customWinAudio: null,
                        customLoseAudio: null,
                        customWinAudioName: null,
                        customLoseAudioName: null,
                        quizHistoryRecords: [],
                        activityRecords: [],
                        userGrade: '9',
                                                equippedTitle: '🌱 Novice Scholar'
                    });
                    await db.settings.put({ username: user, apiKey: '' });
                    
                    await db.decks.add({
                        username: user,
                        title: 'Introduction to Study Habits',
                        desc: 'Core fundamentals of active recall and spaced repetition.',
                        cards: [
                            { q: 'What is active recall?', a: 'A principle of learning that forces the brain to retrieve information actively.' },
                            { q: 'Why is spaced repetition effective?', a: 'It combats the forgetting curve by reviewing concepts at increasing intervals.' }
                        ]
                    });

                    loginUserSession(user, pass);
                } else {
                    if (!existing) {
                        alert('Account not found in IndexedDB.');
                        return;
                    }
                    if (!(await sfVerifyPasswordV117(pass, existing))) {
                        alert('Incorrect password.');
                        return;
                    }

                    loginUserSession(user, pass);
                }
            } catch (err) {
                alert("Database Authentication Error: " + err.message);
            }
        }

        // V1.18 global usernames: usernames/{lowercase name} -> { uid }. The first account to claim a name keeps it, so "A" cannot be reused ("As" is a different name).
        // Needs the "usernames" database rules from the setup notes; without them every claim fails and the app says so.
        const SF_DB_MOD_V118 = 'https://www.gstatic.com/firebasejs/13.2.0/firebase-database.js';
        function sfNameKeyV118(name) { return String(name || '').trim().toLowerCase().replace(/[.$#\[\]\/\s]+/g, '_').slice(0, 60); }
        async function sfUsernameClaimV118(name) {
            // returns { ok:true } or { ok:false, reason:'taken' | 'signin' | 'error', message }
            try {
                const user = window._sfAuth && window._sfAuth.currentUser, rdb = window._sfDB, key = sfNameKeyV118(name);
                if (!user || !rdb) return { ok: false, reason: 'signin' };
                if (!key) return { ok: false, reason: 'error', message: 'empty username' };
                const m = await import(SF_DB_MOD_V118);
                const r = m.ref(rdb, 'usernames/' + key);
                const snap = await m.get(r);
                if (snap.exists()) { const v = snap.val(); return (v && v.uid === user.uid) ? { ok: true } : { ok: false, reason: 'taken' }; }
                try { await m.set(r, { uid: user.uid, name: String(name).trim(), claimedAt: Date.now() }); }
                catch (e) {
                    try { const s2 = await m.get(r); if (s2.exists() && s2.val() && s2.val().uid !== user.uid) return { ok: false, reason: 'taken' }; } catch (_) {}
                    return { ok: false, reason: 'error', message: e.message };
                }
                return { ok: true };
            } catch (e) { return { ok: false, reason: 'error', message: e.message }; }
        }
        async function sfUsernameReleaseV118(name) {
            try {
                const user = window._sfAuth && window._sfAuth.currentUser, rdb = window._sfDB, key = sfNameKeyV118(name);
                if (!user || !rdb || !key) return;
                const m = await import(SF_DB_MOD_V118);
                const r = m.ref(rdb, 'usernames/' + key);
                const snap = await m.get(r);
                if (snap.exists() && snap.val() && snap.val().uid === user.uid) await m.remove(r);
            } catch (_) {}
        }
        function sfNameClaimMessageV118(name, c) {
            if (c.reason === 'taken') return 'The username "' + name + '" is already used by another account. Please choose a different one (for example "' + name + 's").';
            if (c.reason === 'signin') return 'Sign in with Google first so the username can be checked.';
            return 'Could not check the username right now' + (c.message ? ' (' + c.message + ')' : '') + '. Make sure the database rules for "usernames" are published, then try again.';
        }
        // Cloud profile of the signed-in user: object, null (no cloud save yet) or undefined (could not be read)
        async function sfCloudProfileV118(uid) {
            try {
                const m = await import(SF_DB_MOD_V118);
                const snap = await m.get(m.ref(window._sfDB, 'users/' + uid + '/profile'));
                return snap.exists() ? snap.val() : null;
            } catch (_) { return undefined; }
        }

        // V1.18 import check: a backup that is linked to a Gmail must match the account found by its username
        // and the signed-in Google account. It runs BEFORE anything is imported, so a blocked import leaves no data behind.
        async function sfImportMismatchV118(username, local, reason) {
            // Choice 1: pick the correct backup file. Choice 2: delete the existing account with this username and start a new one.
            if (confirm(reason + '\n\nNothing was imported.\n\nPress OK to choose the correct backup file, or Cancel to see other options.')) return;
            if (local) {
                if (!confirm('Delete the existing account "' + username + '" on this device and create a new one?\n\nThis permanently deletes its decks, materials and progress on this device. Cloud data of a Google-linked account is not touched.')) return;
                if (local.passwordHash || local.password) {
                    const pw = await sfAskSecretV117('Enter the current password for "' + username + '" to confirm deleting it:');
                    if (!pw || !(await sfVerifyPasswordV117(pw, local))) { alert('Incorrect password - nothing was deleted.'); return; }
                } else if (local.googleEmail) {
                    // linked account without a local password: only its own Google account may delete it
                    const cu = window._sfAuth && window._sfAuth.currentUser;
                    if (!cu || String(window.sfGmailOf(cu)).toLowerCase().trim() !== String(local.googleEmail).toLowerCase().trim()) { alert('This account is linked to ' + local.googleEmail + '. Sign in with that Google account first, then try again. Nothing was deleted.'); return; }
                }
                if (prompt('Type DELETE in capital letters to permanently delete "' + username + '" from this device:') !== 'DELETE') { alert('Cancelled - nothing was deleted.'); return; }
                try {
                    await db.materials.where('username').equals(username).delete();
                    await db.decks.where('username').equals(username).delete();
                    await db.profiles.delete(username);
                    await db.settings.delete(username);
                    if (localStorage.getItem('studyforge_session') === username) localStorage.removeItem('studyforge_session');
                } catch (e) { alert('Could not delete the account: ' + e.message); return; }
                alert('Account "' + username + '" was deleted from this device. You can now create a new one.');
            } else if (!confirm('Create a new account instead?')) return;
            try { setAuthMode('signup'); const u = document.getElementById('loginUser'); if (u) u.value = username; } catch (_) {}
        }

        // Returns { ok:true } to continue the import, or { ok:false } to stop (nothing has been written).
        async function sfImportGmailGateV118(data) {
            const norm = s => String(s || '').toLowerCase().trim();
            const username = data.profile && data.profile.username;
            const fileGmail = norm(data.gmail || data.googleEmail || (data.profile && data.profile.googleEmail));
            let local = null;
            try { local = await db.profiles.get(username); } catch (_) {}
            // 0) Edited file (for example changed coins): the checksum written at export no longer matches. Files without a checksum (older exports) pass.
            let intact = true;
            try { intact = await window.verifyExportDataV092(data); } catch (_) { intact = true; }
            if (!intact) {
                await sfImportMismatchV118(username, local, 'This backup file looks edited (its checksum does not match), for example its coins or other values were changed.');
                return { ok: false };
            }
            if (!fileGmail) return { ok: true }; // local-only backup: nothing to match, normal password flow continues
            // 1) The account found by this username must not be linked to a different Gmail than the file
            const localGmail = norm(local && local.googleEmail);
            if (localGmail && localGmail !== fileGmail) {
                await sfImportMismatchV118(username, local, 'The account "' + username + '" on this device is linked to ' + localGmail + ', but this backup is linked to ' + fileGmail + '.');
                return { ok: false };
            }
            // 2) The signed-in Google account must match the file's Gmail
            const auth = window._sfAuth;
            if (!auth) { alert('Firebase is not ready, so this Gmail-linked backup cannot be verified yet. Try again in a moment.'); return { ok: false }; }
            let fb, user = auth.currentUser, signedInHere = false;
            try { fb = await import('https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js'); } catch (e) { alert('Could not load Google sign-in: ' + e.message); return { ok: false }; }
            if (!user || norm(window.sfGmailOf(user)) !== fileGmail) {
                if (!confirm('This backup is linked to ' + fileGmail + '.\n\nSign in with that Google account to import it?')) return { ok: false };
                try {
                    const res = await fb.signInWithPopup(auth, window._sfGoogleProvider || new fb.GoogleAuthProvider());
                    user = res.user; signedInHere = true;
                } catch (e) { alert('Google sign-in failed: ' + e.message); return { ok: false }; }
            }
            if (norm(window.sfGmailOf(user)) !== fileGmail) {
                if (signedInHere) { try { await fb.signOut(auth); } catch (_) {} } // do not leave the wrong Google account signed in
                await sfImportMismatchV118(username, local, 'This backup belongs to ' + fileGmail + ', but you signed in as ' + (window.sfGmailOf(user) || 'a different account') + '.');
                return { ok: false };
            }
            // 3) The file may not claim more than the cloud save has (coins, xp and level). No cloud save yet = nothing to compare.
            const cp = await sfCloudProfileV118(user.uid);
            if (cp === undefined) { alert('Could not read your cloud save to verify this backup. Nothing was imported. Try again later.'); return { ok: false }; }
            if (cp && norm(cp.username) === norm(username)) {
                const fp = data.profile || {}, over = [];
                ['coins', 'xp', 'level'].forEach(k => {
                    const a = Number(fp[k]), b = Number(cp[k]);
                    if (fp[k] != null && cp[k] != null && Number.isFinite(a) && Number.isFinite(b) && a > b) over.push(k + ' (' + a + ' in the file, ' + b + ' in the cloud)');
                });
                if (over.length) {
                    await sfImportMismatchV118(username, local, 'This backup claims more than your cloud save has: ' + over.join(', ') + '.\n\nIf you played offline since your last sync, open StudyForge signed in so it syncs, then export again.');
                    return { ok: false };
                }
            }
            // 4) The username must be free or already owned by this Google account
            const claim = await sfUsernameClaimV118(username);
            if (!claim.ok) { alert(sfNameClaimMessageV118(username, claim) + '\n\nNothing was imported.'); return { ok: false }; }
            return { ok: true };
        }

        async function handleAccountImport(event) {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async function(e) {
                try {
                    const importedData = JSON.parse(e.target.result);
                    if (!importedData.profile || !importedData.profile.username) {
                        throw new Error("Invalid account backup file structure.");
                    }

                    // V1.18: Gmail-linked backups must match the signed-in Google account before anything is written
                    const _gate = await sfImportGmailGateV118(importedData);
                    if (!_gate.ok) {
                        try { event.target.value = ''; } catch (_) {}
                        return;
                    }

                    const profile = sfPublicProfileV117(importedData.profile);
                    const localExisting = await db.profiles.get(profile.username);
                    if (localExisting && (localExisting.passwordHash || localExisting.password)) {
                        const pw = await sfAskSecretV117('Enter the current password for "' + profile.username + '" to import this backup:');
                        if (!pw || !(await sfVerifyPasswordV117(pw, localExisting))) throw new Error('Incorrect password - import cancelled.');
                        profile.passwordHash = localExisting.passwordHash;
                    } else {
                        const np = await sfAskSecretV117('Create a password (min 8 characters) for this account on this device:');
                        if (!np || np.length < 8) throw new Error('A password of at least 8 characters is required - import cancelled.');
                        profile.passwordHash = await sfHashPasswordV117(np);
                    }
                    await db.profiles.put(profile);
                    if (importedData.apiVault && importedData.apiVault.ct) { try { localStorage.setItem('studyforge_vault', JSON.stringify(importedData.apiVault)); } catch(e) {} }
                    // plaintext API keys are never imported; only the encrypted vault is

                    // All or nothing: a bad record rolls back instead of leaving the account half-empty
                    await db.transaction('rw', db.materials, db.decks, async () => {
                        for (const [table, items] of [[db.materials, importedData.materials], [db.decks, importedData.decks]]) {
                            if (!Array.isArray(items)) continue;
                            await table.where('username').equals(profile.username).delete();
                            for (const item of items) { const copy = { ...item, username: profile.username }; delete copy.id; await table.add(copy); }
                        }
                    });
                    if (Array.isArray(importedData.stickyNotes)) {
                        const d = await sfStickyDbV();
                        try { await d.transaction('rw', d.notes, async () => {
                            await d.notes.where('username').equals(profile.username).delete();
                            for (const n of importedData.stickyNotes) { const copy = { ...n, username: profile.username }; delete copy.id; await d.notes.add(copy); }
                        }); } finally { d.close(); }
                    }

                    alert(`Successfully imported account for "${profile.username}"! Automatically logging in...`);
                    loginUserSession(profile.username, "(Imported Account Password)");
                } catch (err) {
                    alert("Failed to import account data: " + err.message);
                }
            };
            reader.readAsText(file);
        }

        // ===== Ephemeral Guest mode =====
        // A guest is a temporary local account (IndexedDB only, never Firebase). It lives for this browser tab and is deleted on logout,
        // or swept on the next visit once the tab that owned it has been closed (heartbeat stops).
        const SF_GUEST_KEY = 'sf_guest_session';          // sessionStorage: which guest belongs to THIS tab
        const SF_GUEST_ALIVE = 'sfguest_alive_';          // localStorage heartbeat per guest (not "studyforge_" prefixed, so never cloud-synced)
        const SF_GUEST_STALE_MS = 3 * 60 * 1000;

        function sfIsGuestV2() {
            try { return !!currentUser && sessionStorage.getItem(SF_GUEST_KEY) === currentUser; } catch (e) { return false; }
        }
        async function sfDeleteGuestDataV2(name) {
            if (!name) return;
            try {
                const prof = await db.profiles.get(name);
                if (!prof || !prof.isGuest) return;   // safety: never delete a real account
                try { await db.materials.where('username').equals(name).delete(); } catch (e) {}
                try { await db.decks.where('username').equals(name).delete(); } catch (e) {}
                try { await db.settings.delete(name); } catch (e) {}
                await db.profiles.delete(name);
                try {
                    const sd = new Dexie('StudyForgeAI_Sticky'); sd.version(1).stores({ notes: '++id, username, status' });
                    await sd.notes.where('username').equals(name).delete(); sd.close();
                } catch (e) {}
            } catch (e) {}
            try { localStorage.removeItem(SF_GUEST_ALIVE + name); } catch (e) {}
        }
        // Run once at startup, before the login screen decision: drop guests whose tab is gone.
        async function sfGuestStartupV2() {
            try {
                const mine = sessionStorage.getItem(SF_GUEST_KEY) || '';
                const all = await db.profiles.toArray();
                for (const pr of all) {
                    if (!pr.isGuest || pr.username === mine) continue;
                    const hb = parseInt(localStorage.getItem(SF_GUEST_ALIVE + pr.username) || '0', 10);
                    if (!hb || Date.now() - hb > SF_GUEST_STALE_MS) await sfDeleteGuestDataV2(pr.username);
                }
                // this tab's guest vanished (or a leftover guest session was saved as a normal session): fall back to the login screen
                const cur = currentUser ? await db.profiles.get(currentUser) : null;
                if (currentUser && ((cur && cur.isGuest && currentUser !== mine) || (currentUser === mine && !cur))) {
                    if (cur && cur.isGuest) await sfDeleteGuestDataV2(currentUser);
                    try { sessionStorage.removeItem(SF_GUEST_KEY); localStorage.removeItem('studyforge_session'); } catch (e) {}
                    currentUser = null;
                }
            } catch (e) { console.warn('guest cleanup failed', e); }
        }
        setInterval(function () {
            try { if (sfIsGuestV2()) localStorage.setItem(SF_GUEST_ALIVE + currentUser, String(Date.now())); } catch (e) {}
        }, 5000);

        function sfUpdateGuestBadgeV2() {
            const el = document.getElementById('guestModeBadge');
            if (el) el.classList.toggle('hidden', !sfIsGuestV2());
        }
        function guestBadgeSignUp() { logout().then(function () { try { setAuthMode('signup'); } catch (e) {} }); }

        // Step 1: the button only opens the warning
        function startAsGuest() { document.getElementById('guestWarnModal').classList.remove('hidden'); }
        function cancelGuestWarn() { document.getElementById('guestWarnModal').classList.add('hidden'); }

        // Step 2: Continue in the warning creates the temporary guest
        async function confirmStartGuest() {
            const btn = document.getElementById('guestContinueBtn');
            if (btn) btn.disabled = true;
            try {
                // make sure no Google/Firebase session can sync this guest anywhere
                try { if (window._sfAuth && window._sfAuth.currentUser && window._sfFB) await window._sfFB.signOut(window._sfAuth); } catch (e) {}
                try { localStorage.removeItem('studyforge_local_gmail'); localStorage.removeItem('studyforge_google_linked'); } catch (e) {}

                let name = 'Guest', n = 1;
                while (await db.profiles.get(name)) { n++; name = 'Guest' + n; }   // never reuse or take over another profile
                const rnd = new Uint32Array(8); crypto.getRandomValues(rnd);
                await db.profiles.put({
                    username: name,
                    isGuest: true,
                    passwordHash: await sfHashPasswordV117(Array.from(rnd).join('-')),   // random: no password can ever log in to it
                    level: 1, xp: 0, coins: 50, quizzesCompleted: 0, streak: 0, lastGameDate: null,
                    pfp: null, customBg: null, customColor: null,
                    unlockedItems: { color: false, bg: false, gif: false, customSfx: false, customFont: false, coloredMindMap: false, animatedWallpaper: false },
                    customWinAudio: null, customLoseAudio: null, customWinAudioName: null, customLoseAudioName: null,
                    quizHistoryRecords: [], activityRecords: [], userGrade: '9',
                    equippedTitle: '🌱 Novice Scholar'
                });
                await db.settings.put({ username: name, apiKey: '' });
                await db.decks.add({
                    username: name,
                    title: 'Introduction to Study Habits',
                    desc: 'Core fundamentals of active recall and spaced repetition.',
                    cards: [
                        { q: 'What is active recall?', a: 'A principle of learning that forces the brain to retrieve information actively.' },
                        { q: 'Why is spaced repetition effective?', a: 'It combats the forgetting curve by reviewing concepts at increasing intervals.' }
                    ]
                });
                try { sessionStorage.setItem(SF_GUEST_KEY, name); localStorage.setItem(SF_GUEST_ALIVE + name, String(Date.now())); } catch (e) {}
                await loginUserSession(name, '');
                try { localStorage.removeItem('studyforge_session'); } catch (e) {}   // the guest belongs to this tab only
                document.getElementById('guestWarnModal').classList.add('hidden');
                sfUpdateGuestBadgeV2();
            } catch (err) {
                alert('Could not start guest session: ' + err.message);
            } finally {
                if (btn) btn.disabled = false;
            }
        }

        async function loginUserSession(username, plainPass) {
            currentUser = username;
            currentUserPlainPass = "";
            localStorage.setItem('studyforge_session', currentUser);
            try{ localStorage.removeItem('studyforge_plain_pass'); }catch(e){}
            await loadAccountData();
            try{ if(plainPass && window.sfUnlockVaultSilentV117) await window.sfUnlockVaultSilentV117(plainPass); }catch(e){}
            checkAndVerifyStreak();
            document.getElementById('authModal').classList.add('hidden');
            showApp();
        }

        // Wipes everything secret or private that belongs to the previous account from memory and the page.
        function sfClearSecretsV(){
            apiKey = ''; openAiKey = ''; groqKey = ''; claudeKey = ''; deepseekKey = ''; customAiKey = ''; customAiBaseUrl = ''; customAiModel = '';
            window._sfVaultV117 = null; window._sfSecretsOwnerV = null; window._sfChatHistoryV092 = [];
            ['settingsApiKey','settingsOpenAiKey','settingsGroqKey','settingsClaudeKey','settingsDeepseekKey','settingsCustomAiKey','settingsCustomAiBaseUrl','settingsCustomAiModel','geminiChatMessagesV092'].forEach(id => {
                const el = document.getElementById(id); if (!el) return;
                if (id === 'geminiChatMessagesV092') el.textContent = ''; else el.value = '';
            });
        }

        async function loadAccountData() {
            if (window._sfSecretsOwnerV !== currentUser) { sfClearSecretsV(); window._sfSecretsOwnerV = currentUser; }
            window._sfLoadedUser = null;   // profile not loaded yet: nothing may be saved until it is
            if (!currentUser) return;
            userProfile = await db.profiles.get(currentUser) || { level: 1, xp: 0, coins: 50, streak: 0, unlockedItems: { color: false, bg: false, gif: false, customSfx: false, customFont: false, coloredMindMap: false, animatedWallpaper: false }, equippedTitle: '🌱 Novice Scholar', quizHistoryRecords: [] };
            if (!userProfile.unlockedItems) userProfile.unlockedItems = { color: false, bg: false, gif: false, customSfx: false, customFont: false, coloredMindMap: false, animatedWallpaper: false };
            if (userProfile.unlockedItems.font !== undefined && userProfile.unlockedItems.gif === undefined) {
                userProfile.unlockedItems.gif = userProfile.unlockedItems.font;
            }
            if (!userProfile.quizHistoryRecords) userProfile.quizHistoryRecords = [];
            if (!userProfile.activityRecords) userProfile.activityRecords = [];
            window._sfLoadedUser = currentUser;   // profile is loaded: saving is safe now
            sfTakeTabV();
            try { const pk = 'studyforge_vault_parked_' + (userProfile.cloudUid || currentUser), v = localStorage.getItem(pk); if (v) { localStorage.setItem('studyforge_vault', v); localStorage.removeItem(pk); } } catch (e) {}
            let _sfRestored = false;
            try { _sfRestored = sfRestoreAnalyticsMirror(); } catch (e) {}   // a refresh may have killed the last database write
            try { pruneStudyHistoryV122(); } catch (e) {}
            if (_sfRestored) { try { saveAccountData(); } catch (e) {} }

            materials = await db.materials.where('username').equals(currentUser).toArray();
            decks = await db.decks.where('username').equals(currentUser).toArray();
            const setDoc = await sfGetSettingsV160(currentUser);
            apiKey = setDoc ? setDoc.apiKey || '' : '';
            openAiKey = setDoc ? setDoc.openAiKey || '' : '';
            groqKey = setDoc ? setDoc.groqKey || '' : '';
            claudeKey = setDoc ? setDoc.claudeKey || '' : '';
            deepseekKey = setDoc ? setDoc.deepseekKey || '' : '';
            customAiKey = setDoc ? setDoc.customAiKey || '' : '';
            customAiBaseUrl = setDoc ? setDoc.customAiBaseUrl || '' : '';
            customAiModel = setDoc ? setDoc.customAiModel || '' : '';
            // V1.60: one-time migration of old plaintext keys to the encrypted form
            try { if (setDoc && setDoc.__plainV160) await sfPutSettingsV126(); } catch (e) {}
             // FIX: fill Gender + Birthday inputs from saved profile, otherwise they show Select/empty and wipe each other on next save
             try{ const _g = (userProfile && userProfile.gender) || localStorage.getItem('studyforge_gender') || ''; const _ge = document.getElementById('profileGender'); if(_ge && _g) _ge.value = _g; }catch(e){}
             try{ const _b = (userProfile && userProfile.birthday) || localStorage.getItem('studyforge_birthday') || ''; const _be = document.getElementById('profileBirthday'); if(_be && _b) _be.value = _b; }catch(e){}

            if (userProfile.customBg) document.getElementById('bodyRoot').style.backgroundImage = `url(${userProfile.customBg})`;
            if (typeof loadNotifications === 'function') loadNotifications();
            try { if (typeof sfThemeBoot === 'function') sfThemeBoot(); } catch (e) {}
            try { if (typeof sfFontBoot === 'function') sfFontBoot(); } catch (e) {}
            if (apiKey) document.getElementById('settingsApiKey').value = apiKey;
            if (openAiKey) { var _oai = document.getElementById('settingsOpenAiKey'); if(_oai) _oai.value = openAiKey; }
            if (groqKey) { var _g = document.getElementById('settingsGroqKey'); if(_g) _g.value = groqKey; }
            if (claudeKey) { var _cl = document.getElementById('settingsClaudeKey'); if(_cl) _cl.value = claudeKey; }
            if (deepseekKey) { var _ds = document.getElementById('settingsDeepseekKey'); if(_ds) _ds.value = deepseekKey; }
            if (customAiKey) { var _cak = document.getElementById('settingsCustomAiKey'); if(_cak) _cak.value = customAiKey; }
            if (customAiBaseUrl) { var _cab = document.getElementById('settingsCustomAiBaseUrl'); if(_cab) _cab.value = customAiBaseUrl; }
            if (customAiModel) { var _cam = document.getElementById('settingsCustomAiModel'); if(_cam) _cam.value = customAiModel; }
            applyUserPfp();
            renderSubjectBarChart();
            updateAudioDisplays();
            // Profile just loaded from Dexie - re-apply the token restock state (was Buy Token before login).
            try { if (typeof updateUsernameChangerShopUI === 'function') updateUsernameChangerShopUI(); } catch (e) {}
        }

        // Soft game-style save sounds, loaded from assets/audio
        window.sfSaveSfx = (function(){
            let loop = null, chime = null, timer = null, last = 0, startAt = 0, armed = false, primed = false;
            function load() {
                if (loop) return;
                loop = new Audio('assets/audio/saving.wav'); loop.loop = true; loop.volume = 0.25; loop.preload = 'auto';
                chime = new Audio('assets/audio/saved.wav'); chime.volume = 0.25; chime.preload = 'auto';
            }
            const play = a => { const p = a.play(); if (p && p.catch) p.catch(() => {}); };
            // some browsers only allow sound after the first click or key press
            function prime() {
                if (primed) return; primed = true; load();
                [loop, chime].forEach(a => { a.muted = true; const p = a.play(); if (p && p.then) p.then(() => { if (!armed) { a.pause(); a.currentTime = 0; } a.muted = false; }).catch(() => { a.muted = false; primed = false; }); });
            }
            ['pointerdown','keydown'].forEach(ev => document.addEventListener(ev, prime, true));
            const on = () => { try { return localStorage.getItem('studyforge_save_sfx') !== 'off'; } catch (e) { return true; } };
            function stop() { clearTimeout(timer); armed = false; if (loop) { loop.pause(); loop.currentTime = 0; } }
            return {
                saving() {
                    // only after real edits, at most once every 2 minutes
                    if (armed || !on() || !window._sfDirty || document.hidden || Date.now() - last < 120000) return;
                    load(); last = startAt = Date.now(); armed = true;
                    loop.muted = false; loop.currentTime = 0; play(loop);
                    timer = setTimeout(stop, 8000);   // safety: never loop forever
                },
                saved() {
                    if (!armed) return;
                    clearTimeout(timer);
                    // loop for at least 1.35s so it can be heard, then chime
                    timer = setTimeout(() => { stop(); chime.muted = false; chime.currentTime = 0; play(chime); }, Math.max(0, 1350 - (Date.now() - startAt)));
                },
                cancel() { stop(); }
            };
        })();

        async function saveAccountData() {
            if (!currentUser) return;
            if (window._sfLoadedUser !== currentUser) return false;   // profile not loaded yet: saving now would overwrite real data with a blank copy
            window.sfSaveSfx.saving();
            const _sfDirtyAtStart = window._sfDirtyAt || 0;
            if (typeof showAutoSaveIndicatorV092 === 'function') showAutoSaveIndicatorV092();
            try {
                try { pruneStudyHistoryV122(); } catch (e) {}
                try { sfMirrorAnalytics(); } catch (e) {}   // synchronous backup first, in case the page closes mid-write
                const existingProfile = await db.profiles.get(currentUser);
                const _merged = { ...existingProfile, ...userProfile, username: currentUser };
                try {
                    // never let an empty copy replace saved study analytics (a deliberate reset sets statsResetAt and is allowed)
                    const _cnt = (pr) => { let n = 0; try { Object.values((pr && pr.subjectStats) || {}).forEach(x => { n += (x && x.count) || 0; }); n = Math.max(n, (pr && pr.lifetime && pr.lifetime.count) || 0); } catch (e) {} return n; };
                    const _reset = !!(userProfile.statsResetAt && userProfile.statsResetAt > ((existingProfile && existingProfile.statsResetAt) || 0));
                    if (existingProfile && _cnt(existingProfile) > 0 && _cnt(userProfile) === 0 && !_reset) {
                        SF_ANALYTICS_FIELDS.forEach(k => { if (existingProfile[k] !== undefined) { _merged[k] = existingProfile[k]; userProfile[k] = existingProfile[k]; } });
                    }
                } catch (e) {}
                try {
                    // collected themes / fonts only ever grow: an empty or shorter list in memory must never replace the saved collection
                    ['themeOwned', 'fontOwned'].forEach(k => {
                        const a = Array.isArray(existingProfile && existingProfile[k]) ? existingProfile[k] : [];
                        const b = Array.isArray(userProfile[k]) ? userProfile[k] : [];
                        if (a.length || b.length) {
                            const u = Array.from(new Set(a.concat(b)));
                            _merged[k] = u;
                            if (u.length > b.length) userProfile[k] = u;
                        }
                    });
                } catch (e) {}
                await db.profiles.put(_merged);
                window.sfSaveSfx.saved();
                // Saved: clear the leave warning, unless something changed while saving
                if ((window._sfDirtyAt || 0) === _sfDirtyAtStart) {
                    window._sfDirty = false;
                    window._sfLastSaveAt = Date.now();
                }
            } catch (err) {
                window.sfSaveSfx.cancel();
                console.error('saveAccountData failed (analytics are still backed up locally):', err);
                return false;
            } finally {
                if (typeof hideAutoSaveIndicatorV092 === 'function') setTimeout(hideAutoSaveIndicatorV092, 300);
            }
        }

        async function saveApiKey(keyVal) { 
            if (typeof showAutoSaveIndicatorV092 === 'function') showAutoSaveIndicatorV092();
            try {
                apiKey = keyVal.trim(); 
                await sfPutSettingsV126(); 
                try{ if(window.sfSyncVaultV117) await window.sfSyncVaultV117(); }catch(e){} try{ if(typeof saveUserToServerV092 === 'function') await saveUserToServerV092(); }catch(e){} 
            } finally {
                if (typeof hideAutoSaveIndicatorV092 === 'function') setTimeout(hideAutoSaveIndicatorV092, 300);
            }
        }

        async function saveOpenAiKey(keyVal) {
            if (typeof showAutoSaveIndicatorV092 === 'function') showAutoSaveIndicatorV092();
            try {
                openAiKey = keyVal.trim();
                await sfPutSettingsV126();
                try{ if(window.sfSyncVaultV117) await window.sfSyncVaultV117(); }catch(e){} try{ if(typeof saveUserToServerV092 === 'function') await saveUserToServerV092(); }catch(e){}
            } finally {
                if (typeof hideAutoSaveIndicatorV092 === 'function') setTimeout(hideAutoSaveIndicatorV092, 300);
            }
        }
        async function saveGroqKey(keyVal) {
            if (typeof showAutoSaveIndicatorV092 === 'function') showAutoSaveIndicatorV092();
            try {
                groqKey = keyVal.trim();
                await sfPutSettingsV126();
                try{ if(window.sfSyncVaultV117) await window.sfSyncVaultV117(); }catch(e){} try{ if(typeof saveUserToServerV092 === 'function') await saveUserToServerV092(); }catch(e){}
            } finally {
                if (typeof hideAutoSaveIndicatorV092 === 'function') setTimeout(hideAutoSaveIndicatorV092, 300);
            }
        }
        async function saveClaudeKey(keyVal) {
            if (typeof showAutoSaveIndicatorV092 === 'function') showAutoSaveIndicatorV092();
            try {
                claudeKey = (keyVal || '').trim();
                await sfPutSettingsV126();
                try{ if(window.sfSyncVaultV117) await window.sfSyncVaultV117(); }catch(e){} try{ if(typeof saveUserToServerV092 === 'function') await saveUserToServerV092(); }catch(e){}
            } finally {
                if (typeof hideAutoSaveIndicatorV092 === 'function') setTimeout(hideAutoSaveIndicatorV092, 300);
            }
        }
        async function saveDeepseekKey(keyVal) {
            if (typeof showAutoSaveIndicatorV092 === 'function') showAutoSaveIndicatorV092();
            try {
                deepseekKey = (keyVal || '').trim();
                await sfPutSettingsV126();
                try{ if(window.sfSyncVaultV117) await window.sfSyncVaultV117(); }catch(e){} try{ if(typeof saveUserToServerV092 === 'function') await saveUserToServerV092(); }catch(e){}
            } finally {
                if (typeof hideAutoSaveIndicatorV092 === 'function') setTimeout(hideAutoSaveIndicatorV092, 300);
            }
        }
        async function saveCustomAiConfigV126(){
            if (typeof showAutoSaveIndicatorV092 === 'function') showAutoSaveIndicatorV092();
            try{ var kEl=document.getElementById('settingsCustomAiKey'); var bEl=document.getElementById('settingsCustomAiBaseUrl'); var mEl=document.getElementById('settingsCustomAiModel');
                var prevUrl=customAiBaseUrl; if(kEl) customAiKey=(kEl.value||'').trim(); if(bEl) customAiBaseUrl=(bEl.value||'').trim(); if(mEl) customAiModel=(mEl.value||'').trim(); if(customAiBaseUrl!==prevUrl){ var used=sfCustomChatUrlV126(); if(/^http:/i.test(used)){ var h=new URL(used).hostname; if(!(h==='localhost'||h==='[::1]'||/^127(\.\d+){3}$/.test(h)) && !confirm('This address uses HTTP, which is not encrypted. Others on your network could read your questions, study material and the replies.\n\nUse it anyway?')){ customAiBaseUrl=prevUrl; if(bEl) bEl.value=prevUrl; } } else if(/^http:/i.test(customAiBaseUrl)){ try{ showToastV092('For safety, HTTPS will be used for this address instead of HTTP.','warn'); }catch(e){} } }
                await sfPutSettingsV126(); try{ if(window.sfSyncVaultV117) await window.sfSyncVaultV117(); }catch(e){} try{ if(typeof saveUserToServerV092 === 'function') await saveUserToServerV092(); }catch(e){}
            } finally{ if(typeof hideAutoSaveIndicatorV092 === 'function') setTimeout(hideAutoSaveIndicatorV092,300); }
        }
        function applyTheme(theme) {
            const html = document.getElementById('htmlRoot');
            const sun = document.getElementById('themeSunIcon');
            const moon = document.getElementById('themeMoonIcon');
            if (theme === 'light') {
                html.classList.remove('dark');
                if (sun) sun.classList.remove('hidden');
                if (moon) moon.classList.add('hidden');
            } else {
                html.classList.add('dark');
                if (sun) sun.classList.add('hidden');
                if (moon) moon.classList.remove('hidden');
            }
            localStorage.setItem('studyforge_theme', theme);
            try { if (window.monaco && window.monaco.editor) window.monaco.editor.setTheme(theme === 'dark' ? 'vs-dark' : 'vs'); } catch (e) {}
        }

        
        // ========== NOTIFICATIONS SYSTEM ==========
        // V101: Categories + Claimed lock (no infinite rewards)
        // Categories: Event | Quest | System
        const SF_NOTIF_CATEGORIES = {
          'Event':   { label: 'Event',   emoji: '🎃', color: 'bg-purple-500/15 text-purple-500 border-purple-500/30' },
          'Quest':   { label: 'Quest',   emoji: '⏰', color: 'bg-amber-500/15 text-amber-500 border-amber-500/30' },
          'System':  { label: 'System',  emoji: '🔔', color: 'bg-slate-500/15 text-slate-400 border-slate-500/30' }
        };
        function sfGetClaimedRewards() {
          try { return JSON.parse(localStorage.getItem('studyforge_claimed_rewards') || '[]'); } catch(e) { return []; }
        }
        function sfIsRewardClaimed(id) {
          if (sfGetClaimedRewards().includes(id)) return true;
          // Second lock: profile flag survives even if notifications are cleared
          if (id === 'halloween-thanks' && userProfile && userProfile.halloween && userProfile.halloween.claimed) return true;
          return false;
        }
        function sfMarkRewardClaimed(id) {
          const list = sfGetClaimedRewards();
          if (!list.includes(id)) { list.push(id); try { localStorage.setItem('studyforge_claimed_rewards', JSON.stringify(list)); } catch(e) {} }
          // Persist on profile too (syncs to server via saveAccountData)
          if (id === 'halloween-thanks') {
            if (!userProfile.halloween) userProfile.halloween = {};
            userProfile.halloween.claimed = true;
            userProfile.halloween.claimedAt = Date.now();
          }
        }
        let notifications = []; window._sfNotifShowAll = false; window._sfNotifFilter = 'All';

        function loadNotifications() {
            try {
                const saved = localStorage.getItem('studyforge_notifications');
                notifications = saved ? JSON.parse(saved) : [];
            } catch (e) { notifications = []; }
            // V102: immediate migration for already-saved Halloween notification
            try { notifications.forEach(n => { if (n && n.id === 'halloween-thanks') n.category = 'Event'; }); } catch(e) {}
            try { pruneNotifications(); } catch(e) {}

            // V101: Halloween = Event category. If already claimed -> unload/disappear, NEVER re-add.
            // This is the infinite-reward fix: claimed state lives in localStorage + profile, not in the notification itself.
            if (sfIsRewardClaimed('halloween-thanks')) {
              notifications = notifications.filter(n => n.id !== 'halloween-thanks');
            } else {
              const participated = !!(userProfile && userProfile.halloween && userProfile.halloween.shopItems && userProfile.halloween.shopItems.candle);
              const hasHalloween = notifications.some(n => n.id === 'halloween-thanks');
              if (!hasHalloween && participated) {
                notifications.push({
                  id: 'halloween-thanks',
                  category: 'Event',
                  emoji: '🎃',
                  title: 'Thank You for Participating',
                  description: 'Click to claim +1000 Coins & +1000 EXP',
                  date: '1/11/2026',
                  read: false,
                  claimed: false,
                  at: Date.now()
                });
                saveNotifications();
              }
            }
            renderNotifications();
        }

        // ===== V098: Lightweight Notifications - cap, dedupe, auto-prune =====
        const SF_NOTIF_MAX = 50; // hard cap - never store more than this
        const SF_NOTIF_KEEP_READ_DAYS = 7; // auto-delete read notifs older than 7 days
        function pruneNotifications() {
            if (!Array.isArray(notifications)) notifications = [];
            const now = Date.now();
            const seen = new Set();
            const cleaned = [];
            for (const n of notifications) {
                if (!n || !n.id) continue;
                if (seen.has(n.id)) continue; // dedupe - same quest can't spam
                seen.add(n.id);
                // V101: Claimed Event reward = unload immediately, never keep it
                if (n.claimed && n.category === 'Event') continue;
                if (n.id === 'halloween-thanks' && sfIsRewardClaimed(n.id)) continue;
                // V102 FIX: migrate old saved notifications - halloween was saved without category, defaulted to System
                if (n.id === 'halloween-thanks') n.category = 'Event';
                else if (!n.category || n.category === 'System') {
                  // Only re-tag if it looks like a quest / event
                  if (n.id && n.id.startsWith('cq_')) n.category = 'Quest';
                  else if (!n.category) n.category = 'System';
                  // If it was wrongly tagged System but title matches Halloween, fix it
                  if ((n.title || '').toLowerCase().includes('participating') || (n.title || '').toLowerCase().includes('halloween')) n.category = 'Event';
                }
                // Drop old read notifications - they are the weight
                const ts = n.at || n.createdAt || Date.parse(n.date || '') || now;
                if (n.read && (now - ts) > SF_NOTIF_KEEP_READ_DAYS * 86400000) continue;
                cleaned.push(n);
            }
            // Keep unread first, then newest read - then cut to cap
            cleaned.sort((a,b) => (a.read - b.read) || ((b.at||0)-(a.at||0)));
            notifications = cleaned.slice(0, SF_NOTIF_MAX);
        }
        function saveNotifications() {
            try { pruneNotifications(); } catch(e) {}
            try { localStorage.setItem('studyforge_notifications', JSON.stringify(notifications)); } catch(e) {
                // If storage full/quota - keep only 20 unread/newest and retry once
                try { notifications = notifications.slice(0, 20); localStorage.setItem('studyforge_notifications', JSON.stringify(notifications)); } catch(e2) {}
            }
        }
        function addNotification(n) {
            if (!n || !n.id) return false;
            if (notifications.some(x => x && x.id === n.id)) return false; // already exists - don't duplicate
            n.at = n.at || Date.now();
            notifications.unshift(n);
            saveNotifications();
            return true;
        }
        function clearAllNotifications() {
            if (notifications.length === 0) return;
            if (!confirm('Clear all notifications?')) return;
            // V101: Keep only unclaimed Event rewards - claimed ones are already gone via prune
            notifications = notifications.filter(n => n.category === 'Event' && !n.claimed && !sfIsRewardClaimed(n.id));
            saveNotifications(); renderNotifications();
        }


        function renderNotifications() {
            const list = document.getElementById('notificationsList');
            const dot = document.getElementById('notifDot');
            if (!list) return;

            const unread = notifications.filter(n => !n.read);
            if (dot) dot.classList.toggle('hidden', unread.length === 0);

            if (notifications.length === 0) {
                list.innerHTML = '<p class="text-slate-400 text-center py-4">No notifications yet</p>';
                return;
            }
            // V098: render only first 20 - DOM stays light even if 50 stored
            // V101: category filter
            const filtered = window._sfNotifFilter === 'All' ? notifications : notifications.filter(n => (n.category || 'System') === window._sfNotifFilter);
            const visible = filtered.slice(0, window._sfNotifShowAll ? 50 : 20);
            // Filter pills - inserted before list
            const filterBar = document.getElementById('notifFilterBar');
            if (filterBar) {
              const cats = ['All','Event','Quest','System'];
              filterBar.innerHTML = cats.map(c => `<button onclick="window._sfNotifFilter='${c}';window._sfNotifShowAll=false;renderNotifications()" class="px-2.5 py-1 rounded-full text-[10px] font-bold border ${window._sfNotifFilter===c ? 'bg-brand-500 text-white border-brand-500' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'}">${c==='All' ? 'All' : (SF_NOTIF_CATEGORIES[c]?.emoji||'')+' '+c} (${c==='All' ? notifications.length : notifications.filter(n=>(n.category||'System')===c).length})</button>`).join('');
            }
            if (filtered.length === 0) {
              list.innerHTML = '<p class="text-slate-400 text-center py-4">No ' + (window._sfNotifFilter==='All' ? '' : window._sfNotifFilter + ' ') + 'notifications</p>';
              return;
            }
            list.innerHTML = visible.map(n => `
                <div onclick="openNotification('${sfIdV117(n.id)}')" title="Tap to dismiss" class="group relative flex items-start gap-3 p-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/50 cursor-pointer transition-all ${n.read ? 'opacity-60' : ''}">
                    <div class="text-2xl flex-shrink-0">${sfEscV117(n.emoji || '🔔')}</div>
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-1.5 flex-wrap"><p class="font-bold text-xs">${sfEscV117(n.title)}</p><span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold border ${SF_NOTIF_CATEGORIES[n.category||'System']?.color || ''}">${SF_NOTIF_CATEGORIES[n.category||'System']?.emoji || ''} ${sfEscV117(n.category || 'System')}</span>${n.category==='Event' && !n.claimed ? '<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-green-500/15 text-green-500 border border-green-500/30">+1000 🪙 +1000 EXP</span>' : ''}</div>
                        <p class="text-[10px] text-slate-400 truncate">${sfEscV117(n.description)}</p>
                        <p class="text-[9px] text-slate-500 mt-0.5">${sfEscV117(n.date || '')} • Tap to dismiss</p>
                    </div>
                    ${n.category==='Event' && !n.claimed ? '' : `<button onclick="dismissNotification('${sfIdV117(n.id)}', event)" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] leading-none opacity-0 group-hover:opacity-100 hover:bg-red-500 hover:text-white transition-all" title="Dismiss">✕</button>`}
                </div>
            `).join('') + (filtered.length > visible.length ? `<button onclick="window._sfNotifShowAll=true;renderNotifications()" class="w-full py-2 text-[11px] font-bold text-brand-500">Show all (${filtered.length})</button>` : '') + `<button onclick="clearAllNotifications()" class="w-full py-2 mt-1 rounded-lg bg-red-500/10 text-red-500 text-[11px] font-bold">Clear all</button>`;
        }

        function openNotification(id) {
            const n = notifications.find(x => x.id === id);
            if (!n) return;

            // V101: Halloween claim - check lock FIRST. If already claimed, give NOTHING.
            if (id === 'halloween-thanks') {
              if (sfIsRewardClaimed(id) || n.claimed) {
                alert('Already claimed! This reward can only be claimed once.');
              } else {
                sfMarkRewardClaimed(id);
                userProfile.coins = (userProfile.coins || 0) + 1000;
                userProfile.xp = (userProfile.xp || 0) + 1000;
                try { saveAccountData(); } catch(e) {}
                try { updateStats(); } catch(e) {}
                if (typeof playCoinsSfx === 'function') playCoinsSfx();
                alert('🎃 Claimed +1000 Coins & +1000 EXP! Thank you for participating in the Halloween event.');
              }
            }

            // V099: Click = Gone. Remove it immediately, don't just mark read.
            notifications = notifications.filter(x => x.id !== id);
            saveNotifications();
            renderNotifications();

            // Close panel
            const panel = document.getElementById('notificationsPanel');
            if (panel) panel.classList.add('hidden');
        }
        // Also allow swipe / X to dismiss without opening - used by the X button
        function dismissNotification(id, ev) {
            if (ev) ev.stopPropagation();
            // V101: Event rewards can't be X-dismissed - must tap to claim (or it would be lost). Safety.
            const n = notifications.find(x => x.id === id);
            if (n && n.category === 'Event' && !n.claimed) { openNotification(id); return; }
            notifications = notifications.filter(x => x.id !== id);
            saveNotifications();
            renderNotifications();
        }

        function toggleNotifications() {
            const panel = document.getElementById('notificationsPanel');
            if (panel) panel.classList.toggle('hidden');
        }

        // Load on startup (after DOM)
        setTimeout(loadNotifications, 600);


        function toggleTheme() {
            try { playLightSwitchSfx(); } catch (e) {}
            const html = document.getElementById('htmlRoot');
            const newTheme = html.classList.contains('dark') ? 'light' : 'dark';
            applyTheme(newTheme);
        }

        function loadSavedTheme() {
            const saved = localStorage.getItem('studyforge_theme');
            if (saved === 'light' || saved === 'dark') {
                applyTheme(saved);
            } else {
                // Default to dark if nothing saved
                applyTheme('dark');
            }
        }

        function handlePfpUpload(event) {
            const file = event.target.files[0];
            if (!file) return;

            const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
            if (isGif && (!userProfile.unlockedItems || !userProfile.unlockedItems.gif)) {
                alert("🔒 Animated GIF PFP requires unlock in the Reward Shop (200 Coins)! You can only use non-animated images until unlocked.");
                event.target.value = "";
                return;
            }

            const reader = new FileReader();
            reader.onload = async function(e) {
                userProfile.pfp = e.target.result;
                await saveAccountData();
                applyUserPfp();
            };
            reader.readAsDataURL(file);
        }

        function applyUserPfp() {
            const container = document.getElementById('profileAvatarContainer');
            const icon = document.getElementById('profileDefaultIcon');
            if (userProfile.pfp) {
                container.style.backgroundImage = `url(${sfSafeImgV117(userProfile.pfp)})`;
                icon.classList.add('hidden');
            } else {
                container.style.backgroundImage = '';
                icon.classList.remove('hidden');
            }
        }

        function openSocialsModal() { document.getElementById('socialsModal').classList.remove('hidden'); }
        function closeSocialsModal() { document.getElementById('socialsModal').classList.add('hidden'); }
        function openSettingsModal() { 
            document.getElementById('settingsModal').classList.remove('hidden'); 
            const notifPanel = document.getElementById('notificationsPanel');
            if (notifPanel) notifPanel.classList.add('hidden');
            checkRewardsUnlock(); 
        }
        function closeSettingsModal() { document.getElementById('settingsModal').classList.add('hidden'); }

        async function buyShopItem(itemType, cost) {
            if (userProfile.unlockedItems[itemType]) return alert("Already unlocked!");
            if (userProfile.coins < cost) return alert(`Insufficient coins! Need ${cost} coins.`);

            try { await sfShowPurchaseLoading(); } catch (e) {}
            userProfile.coins -= cost;
            userProfile.unlockedItems[itemType] = true;
            // Audio fires WITH the purchase, not after the save - loading already prepared it.
            try { playPurchaseSfx(); } catch (e) {}
            updateStats();
            checkRewardsUnlock();
            if (typeof updateShopUnlockUI === 'function') updateShopUnlockUI();
            await saveAccountData();
            alert("🎉 Success! Item successfully unlocked.");
        }

        // V1.53 BETA: Rename Token - 25 Coins, 1 per day, restocks tomorrow.
        // Shop stock is separate from owned tokens: buying gives you 1 token, shop then shows Sold Out until tomorrow.
        function sfUsernameChangerTodayKeyV153(){ const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
        function sfUsernameChangerOwnedV153(){ return (userProfile && userProfile.usernameChangers) || 0; }
        function sfUsernameChangerCanBuyV153(){ var _today = sfUsernameChangerTodayKeyV153(); if ((userProfile && userProfile.usernameChangerLastBuy) === _today) return false; if (sfTokenRestockMirrorV158() === _today) return false; return true; }
        // Restock mirror: synchronous localStorage copy of the buy date, per account. It survives a refresh even if the
        // Dexie / cloud save was still in flight, so the button still says Restocks Tomorrow after reload.
        function sfTokenRestockStorageKeyV158(){ try { var u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : ''; return 'studyforge_token_restock_' + u; } catch (e) { return 'studyforge_token_restock_'; } }
        function sfTokenRestockMirrorV158(){ try { return localStorage.getItem(sfTokenRestockStorageKeyV158()) || ''; } catch (e) { return ''; } }
        function sfTokenRestockMarkTodayV158(){ try { localStorage.setItem(sfTokenRestockStorageKeyV158(), sfUsernameChangerTodayKeyV153()); } catch (e) {} }
        function updateUsernameChangerShopUI(){
          // Sync mirror <-> profile: if the profile has today, mirror it; if the profile lost today (cloud overwrite /
          // interrupted save), restore it from the mirror so refresh never flips the button back to Buy Token.
          try {
            var _today = sfUsernameChangerTodayKeyV153();
            if (userProfile && userProfile.usernameChangerLastBuy === _today) { sfTokenRestockMarkTodayV158(); }
            else if (sfTokenRestockMirrorV158() === _today && userProfile && userProfile.usernameChangerLastBuy !== _today) {
              userProfile.usernameChangerLastBuy = _today;
              if (!userProfile.usernameChangersAt) userProfile.usernameChangersAt = Date.now();
              try { if (window._sfLoadedUser === currentUser && typeof saveAccountData === 'function') saveAccountData(); } catch (e) {}
            }
          } catch (e) {}
          const owned = sfUsernameChangerOwnedV153();
          const canBuy = sfUsernameChangerCanBuyV153();
          const ownedEl = document.getElementById('usernameChangerOwned'); if (ownedEl) ownedEl.textContent = 'You own: ' + owned + ' Token(s)';
          const stEl = document.getElementById('usernameChangerStatus');
          if (stEl) stEl.textContent = canBuy ? 'In stock - buy 1 per day' : 'Sold out - restocks tomorrow';
          const btn = document.getElementById('shopBtn-usernameChanger');
          if (btn){ btn.disabled = !canBuy; btn.textContent = canBuy ? 'Buy Token' : 'Restocks Tomorrow'; btn.className = canBuy ? 'w-full py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-xs transition-all shadow-md' : 'w-full py-2 bg-slate-300 dark:bg-slate-700 text-slate-500 font-bold rounded-xl text-xs cursor-not-allowed shadow-md'; }
          const hintOwned = document.getElementById('editProfileChangerOwned'); if (hintOwned) hintOwned.textContent = owned > 0 ? ('You own ' + owned + ' Rename Token(s) - renaming will use 1.') : 'You own 0 Rename Tokens - buy one in the Reward Shop to rename a cloud account.';
          const coinsEl = document.getElementById('shopCoinsBalance'); if (coinsEl && userProfile) coinsEl.textContent = (userProfile.coins || 0) + ' Coins';
        }
        async function buyUsernameChangerV153(){
          if (!sfUsernameChangerCanBuyV153()){ alert('Sold out - restocks tomorrow. You can buy 1 Rename Token per day.'); return; }
          if ((userProfile.coins || 0) < 25){ alert('Insufficient coins! Need 25 coins.'); return; }
          try { await sfShowPurchaseLoading(); } catch (e) {}
          userProfile.coins -= 25;
          userProfile.usernameChangers = sfUsernameChangerOwnedV153() + 1;
          userProfile.usernameChangerLastBuy = sfUsernameChangerTodayKeyV153();
          userProfile.usernameChangersAt = Date.now();
          try { sfTokenRestockMarkTodayV158(); } catch (e) {}
          // Audio + UI fire TOGETHER, right now - NOT after the saves. Loading already prepared the audio.
          try { playPurchaseSfx(); } catch (e) {}
          try{ updateStats(); }catch(e){}
          try{ checkRewardsUnlock(); }catch(e){}
          if (typeof updateShopUnlockUI === 'function') updateShopUnlockUI();
          updateUsernameChangerShopUI();
          // Saves run AFTER audio + UI already fired, so a slow cloud save can never delay the sound.
          try{ await saveAccountData(); }catch(e){}
          try{ if (typeof saveUserToServerV092 === 'function') await saveUserToServerV092(); }catch(e){}
          alert('🎉 Rename Token bought! You now own ' + userProfile.usernameChangers + ' Token(s). Go to Edit Profile to rename. Shop restocks tomorrow.');
        }
        // V1.53 BETA: Rename - old username is OVERWRITTEN / freed.
        // - New name must not already belong to another local account.
        // - Cloud: claim new global name, release old global name, so old name becomes free for others.
        // - Local Dexie: copy profile to new key, move materials/decks/settings to new username, delete old profile row.
        // - Cloud accounts need 1 Rename Token (consumed). Local-only accounts rename for free.
        async function sfRenameUserV153(oldName, newName){
          newName = String(newName || '').trim();
          oldName = String(oldName || '').trim();
          if (!newName) return { ok:false, message:'Username required' };
          if (newName === oldName) return { ok:true, changed:false };
          if (newName.length < 2 || newName.length > 40) return { ok:false, message:'Username must be 2-40 characters.' };
          if (/[.$#\[\]\/]/.test(newName)) return { ok:false, message:'Username cannot contain . $ # [ ] /' };
          let existing = null;
          try{ existing = await db.profiles.get(newName); }catch(e){}
          if (existing) return { ok:false, message:'"' + newName + '" is already taken on this device. Choose another.' };
          const isCloud = !!(userProfile && userProfile.cloudUid);
          if (isCloud){
            if (sfUsernameChangerOwnedV153() <= 0) return { ok:false, needChanger:true, message:'Cloud accounts need a Rename Token from the Reward Shop (25 Coins). Buy one, then try again.' };
            try{
              if (typeof sfUsernameClaimV118 === 'function'){
                const c = await sfUsernameClaimV118(newName);
                if (!c.ok && c.reason === 'taken') return { ok:false, message:'"' + newName + '" is already used by another account. Choose another.' };
                if (!c.ok && c.reason !== 'taken') return { ok:false, message:'Could not check username globally. Try again in a moment.' };
              }
            }catch(e){ return { ok:false, message:'Could not check username globally: ' + e.message }; }
          }
          // Migrate local data: profile -> new key, materials/decks/settings -> new username, then delete old profile.
          try{
            const oldRec = await db.profiles.get(oldName);
            const newRec = Object.assign({}, oldRec || userProfile || {}, { username: newName });
            // Keep Token bookkeeping on the new record
            if (isCloud){ newRec.usernameChangers = Math.max(0, sfUsernameChangerOwnedV153() - 1); newRec.usernameChangersAt = Date.now(); }
            await db.profiles.put(newRec);
            for (const tbl of ['materials','decks']){
              try{ const items = await db[tbl].where('username').equals(oldName).toArray(); for (const it of items){ const copy = Object.assign({}, it, { username: newName }); delete copy.id; await db[tbl].delete(it.id); await db[tbl].add(copy); } }catch(e){}
            }
            try{ const st = await db.settings.get(oldName); if (st){ await db.settings.put(Object.assign({}, st, { username: newName })); await db.settings.delete(oldName); } }catch(e){}
            await db.profiles.delete(oldName);
            // Release old global name so it is freed / overwritten
            if (isCloud && typeof sfUsernameReleaseV118 === 'function'){ try{ await sfUsernameReleaseV118(oldName); }catch(e){} }
            // Update in-memory + session - old name is now gone
            currentUser = newName;
            window._sfLoadedUser = newName;   // same loaded profile, new name
            try{ localStorage.setItem('studyforge_session', newName); }catch(e){}
            try{ userProfile.username = newName; if (isCloud){ userProfile.usernameChangers = newRec.usernameChangers; userProfile.usernameChangersAt = newRec.usernameChangersAt; } }catch(e){}
            const d = document.getElementById('profileUsernameDisplay'); if (d) d.textContent = newName;
            updateUsernameChangerShopUI();
            return { ok:true, changed:true, newName: newName };
          }catch(e){ return { ok:false, message:'Rename failed: ' + e.message }; }
        }

        async function buyCustomAudioFeature() {
            if (userProfile.unlockedItems.customSfx) return alert("You already unlocked custom music!");
            if (userProfile.coins < 60) return alert("You need 60 coins to unlock this feature! Keep studying!");

            try { await sfShowPurchaseLoading(); } catch (e) {}
            userProfile.coins -= 60;
            userProfile.unlockedItems.customSfx = true;
            // Audio fires WITH the purchase, not after the save - loading already prepared it.
            try { playPurchaseSfx(); } catch (e) {}

            updateStats();
            updateCustomAudioShopUI();
            await saveAccountData();
            alert("🎉 Unlocked Custom Audio! You can now upload your own Win and Lose music tracks.");
        }

        

// ===== V1.09 New Features =====
var _sfFontSyncTimer = null;
function applyCustomFont(fontFamily, persist) {
    if (typeof sfFontBoot === 'function') return sfFontBoot();  // V1.55: fonts come from the Font Spinner
    if (!userProfile.unlockedItems || !userProfile.unlockedItems.customFont) return;
    document.documentElement.style.setProperty('--app-font', fontFamily);
    // Apply to titles specifically
    document.querySelectorAll('h1, h2, h3, h4, .font-black, .font-extrabold, #loggedInUserDisplay, #profileUsernameDisplay').forEach(el => {
        el.style.fontFamily = fontFamily;
    });
    localStorage.setItem('studyforge_custom_font', fontFamily);
    // V1.24: font is saved in the profile (follows the account) and synced to the signed-in account (Gmail/Google login)
    if (persist) {
        userProfile.customFont = fontFamily;
        clearTimeout(_sfFontSyncTimer);
        _sfFontSyncTimer = setTimeout(async () => {
            try { await saveAccountData(); } catch (e) {}
            try { if (typeof saveUserToServerV092 === 'function') await saveUserToServerV092(); } catch (e) {}
        }, 800);
    }
    // font applied silently
}

function handleVideoWallpaperUpload(event) {
    if (!userProfile.unlockedItems || !userProfile.unlockedItems.animatedWallpaper) {
        alert('Unlock Animated Wallpaper in the shop first!');
        return;
    }
    const file = event.target.files[0];
    if (!file) return;
    const nameEl = document.getElementById('videoWallpaperFileName');
    if (nameEl) nameEl.textContent = file.name;
    const url = URL.createObjectURL(file);
    setVideoWallpaper(url);
    localStorage.setItem('studyforge_video_wallpaper_name', file.name);
    // Note: object URL is temporary; for persistence would need IndexedDB, but for demo it's session
    alert('Video wallpaper applied! (Session only for large files)');
}

function setVideoWallpaper(url) {
    let video = document.getElementById('bgVideoWallpaper');
    if (!video) {
        video = document.createElement('video');
        video.id = 'bgVideoWallpaper';
        video.autoplay = true;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;object-fit:cover;z-index:-10;pointer-events:none;';
        document.body.prepend(video);
    }
    video.src = url;
    video.play().catch(()=>{});
    // Hide static bg if any
    document.body.style.backgroundImage = 'none';
}

function removeVideoWallpaper() {
    const video = document.getElementById('bgVideoWallpaper');
    if (video) {
        video.pause();
        video.src = '';
        video.remove();
    }
    localStorage.removeItem('studyforge_video_wallpaper_name');
    const nameEl = document.getElementById('videoWallpaperFileName');
    if (nameEl) nameEl.textContent = 'No video chosen';
}

function updateShopUnlockUI() {
    try{ if (typeof updateUsernameChangerShopUI === 'function') updateUsernameChangerShopUI(); }catch(e){}
    // Show boxes if unlocked
    const fontBox = document.getElementById('customFontBox');
    if (fontBox && userProfile.unlockedItems && userProfile.unlockedItems.customFont) fontBox.classList.remove('hidden');
    const videoBox = document.getElementById('animatedWallpaperBox');
    if (videoBox && userProfile.unlockedItems && userProfile.unlockedItems.animatedWallpaper) videoBox.classList.remove('hidden');
    // V1.55: fonts come from the Font Spinner
    try { if (typeof sfFontBoot === 'function') sfFontBoot(); } catch (e) {}
}

// Call on load / after buy
setTimeout(updateShopUnlockUI, 1500);
setTimeout(function(){ try{ if (typeof sfUpdateDownloadLabelV153 === 'function') sfUpdateDownloadLabelV153(); }catch(e){} }, 1600);
setTimeout(function(){ try{ if (typeof updateUsernameChangerShopUI === 'function') updateUsernameChangerShopUI(); }catch(e){} }, 1600);
// Refresh-proof: check the restock mirror as soon as the DOM is ready, before Dexie/cloud finish loading.
document.addEventListener('DOMContentLoaded', function(){ try { if (typeof updateUsernameChangerShopUI === 'function') updateUsernameChangerShopUI(); } catch (e) {} });

// Tooltips for icon-only (collapsed) sidebar buttons
document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('aside.sticky .sidebar-scroll button').forEach(function (b) {
        var l = b.querySelector('span:not(#questBadge)');
        if (l && !b.title) b.title = l.textContent.trim();
    });
});

// Sidebar toggle for desktop V1.09
function toggleDesktopSidebar() {
    const aside = document.querySelector('aside.sticky');
    if (!aside) return;
    aside.classList.toggle('sidebar-collapsed');
    const collapsed = aside.classList.contains('sidebar-collapsed');
    document.body.classList.toggle('sidebar-is-collapsed', collapsed);
    localStorage.setItem('studyforge_sidebar_collapsed', collapsed ? '1' : '0');
}

function sfMindMapToggleGradRows() {
    const nr = document.getElementById('mindMapNodeGradRow');
    const br = document.getElementById('mindMapBgGradRow');
    if (nr) nr.classList.toggle('hidden', !document.getElementById('mindMapNodeGrad')?.checked);
    if (br) br.classList.toggle('hidden', !document.getElementById('mindMapBgGrad')?.checked);
}
function sfMindMapColorPrefs() {
    const g = id => document.getElementById(id);
    return {
        node: g('mindMapNodeColor')?.value || localStorage.getItem('studyforge_mindmap_node_color') || '#10b981',
        node2: g('mindMapNodeColor2')?.value || localStorage.getItem('studyforge_mindmap_node_color2') || '#059669',
        nodeGrad: !!(g('mindMapNodeGrad')?.checked || (!g('mindMapNodeGrad') && localStorage.getItem('studyforge_mindmap_node_grad') === '1')),
        nodeDir: g('mindMapNodeGradDir')?.value || localStorage.getItem('studyforge_mindmap_node_grad_dir') || 'to-right',
        bg: g('mindMapBgColor')?.value || localStorage.getItem('studyforge_mindmap_bg_color') || '#0f172a',
        bg2: g('mindMapBgColor2')?.value || localStorage.getItem('studyforge_mindmap_bg_color2') || '#1e3a8a',
        bgGrad: !!(g('mindMapBgGrad')?.checked || (!g('mindMapBgGrad') && localStorage.getItem('studyforge_mindmap_bg_grad') === '1')),
        bgDir: g('mindMapBgGradDir')?.value || localStorage.getItem('studyforge_mindmap_bg_grad_dir') || '135'
    };
}
function sfApplyMindMapNodeStyle(cy, prefs) {
    if (!cy || !prefs) return;
    const sel = 'node, node[type="root"], node[type="main"], node[type="sub"], node[type="detail"]';
    if (prefs.nodeGrad) {
        cy.style().selector(sel).style({
            'background-fill': 'linear-gradient',
            'background-gradient-direction': prefs.nodeDir,
            'background-gradient-stop-colors': [prefs.node, prefs.node2],
            'background-gradient-stop-positions': [0, 100],
            'border-color': prefs.node,
            'color': '#fff'
        }).update();
    } else {
        cy.style().selector(sel).style({
            'background-fill': 'solid',
            'background-color': prefs.node,
            'border-color': prefs.node,
            'color': '#fff'
        }).update();
    }
}
function sfMindMapBgCss(prefs) {
    if (!prefs) return '#0f172a';
    return prefs.bgGrad ? ('linear-gradient(' + prefs.bgDir + 'deg,' + prefs.bg + ',' + prefs.bg2 + ')') : prefs.bg;
}
function applyMindMapColors() {
    if (!userProfile.unlockedItems || !userProfile.unlockedItems.coloredMindMap) return;
    const prefs = sfMindMapColorPrefs();
    localStorage.setItem('studyforge_mindmap_node_color', prefs.node);
    localStorage.setItem('studyforge_mindmap_node_color2', prefs.node2);
    localStorage.setItem('studyforge_mindmap_node_grad', prefs.nodeGrad ? '1' : '0');
    localStorage.setItem('studyforge_mindmap_node_grad_dir', prefs.nodeDir);
    localStorage.setItem('studyforge_mindmap_bg_color', prefs.bg);
    localStorage.setItem('studyforge_mindmap_bg_color2', prefs.bg2);
    localStorage.setItem('studyforge_mindmap_bg_grad', prefs.bgGrad ? '1' : '0');
    localStorage.setItem('studyforge_mindmap_bg_grad_dir', prefs.bgDir);
    const pv = document.getElementById('mindMapGradPreview');
    if (pv) pv.style.background = prefs.nodeGrad ? ('linear-gradient(' + (prefs.nodeDir === 'to-bottom' ? '180' : prefs.nodeDir === 'to-bottom-right' ? '135' : prefs.nodeDir === 'to-top-right' ? '45' : '90') + 'deg,' + prefs.node + ',' + prefs.node2 + ')') : prefs.node;
    const activeCy = window._sfCy || window._cyInstance;
    if (activeCy) sfApplyMindMapNodeStyle(activeCy, prefs);
    applyMindMapPattern();
}

function applyMindMapPattern() {
    const pattern = document.getElementById('mindMapBgPattern')?.value || localStorage.getItem('studyforge_mindmap_bg_pattern') || 'pattern-png';
    localStorage.setItem('studyforge_mindmap_bg_pattern', pattern);
    const _prefs = (typeof sfMindMapColorPrefs === 'function') ? sfMindMapColorPrefs() : null;
    const bgColor = (typeof userProfile !== 'undefined' && userProfile.unlockedItems && userProfile.unlockedItems.coloredMindMap && _prefs)
        ? _prefs.bg
        : '#1d63b8';
    const bgFill = (typeof userProfile !== 'undefined' && userProfile.unlockedItems && userProfile.unlockedItems.coloredMindMap && _prefs && _prefs.bgGrad)
        ? sfMindMapBgCss(_prefs)
        : bgColor;

    const wrapper = document.getElementById('cyWrapper');
    const cyEl = document.getElementById('cy');
    if (!wrapper || !cyEl) return;

    // Clear previous pattern styles & native grid
    // NOTE: .cy-wrapper in generateMindMap() has assets/images/Pattern.png in a STYLESHEET rule.
    // Clearing inline backgroundImage ('') does NOT beat that rule, so 'none'/'cy-grid'
    // used to fall through and still show assets/images/Pattern.png. They must set inline 'none'.
    wrapper.classList.remove('cy-pattern-png', 'cy-pattern-blueprint', 'cy-pattern-dots', 'cy-pattern-cy-grid', 'cy-pattern-none');
    wrapper.style.backgroundImage = '';
    wrapper.style.backgroundRepeat = '';
    wrapper.style.backgroundSize = '';
    wrapper.style.backgroundPosition = '';
    wrapper.style.backgroundBlendMode = '';
    wrapper.style.backgroundColor = bgColor;
    cyEl.style.backgroundColor = 'transparent';
    wrapper.dataset.sfBgFill = bgFill;

    const oldGrid = wrapper.querySelector('.cy-native-grid-layer');
    if (oldGrid) oldGrid.remove();

    if (pattern === 'pattern-png') {
        // Endless Shapes: tile assets/images/Pattern.png over the solid or gradient fill
        wrapper.style.backgroundColor = bgColor;
        const pat = "url('assets/images/Pattern.png')";
        if (_prefs && _prefs.bgGrad) {
            wrapper.style.backgroundImage = pat + ', ' + bgFill;
            wrapper.style.backgroundSize = '280px 280px, auto';
            wrapper.style.backgroundRepeat = 'repeat, no-repeat';
            wrapper.style.backgroundPosition = 'top left, center';
        } else {
            wrapper.style.backgroundImage = pat;
            wrapper.style.backgroundSize = '280px 280px';
            wrapper.style.backgroundRepeat = 'repeat';
            wrapper.style.backgroundPosition = 'top left';
        }
        wrapper.style.backgroundBlendMode = 'normal';
        wrapper.style.opacity = '1';
    } else if (pattern === 'blueprint') {
        wrapper.classList.add('cy-pattern-blueprint');
        const grid = "linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.16) 1px, transparent 1px)";
        wrapper.style.backgroundImage = (_prefs && _prefs.bgGrad) ? (grid + ', ' + bgFill) : grid;
        wrapper.style.backgroundSize = '100px 100px, 100px 100px' + ((_prefs && _prefs.bgGrad) ? ', auto' : '');
        wrapper.style.backgroundRepeat = 'repeat';
    } else if (pattern === 'dots') {
        wrapper.classList.add('cy-pattern-dots');
        const dots = "radial-gradient(rgba(255,255,255,.25) 1.5px, transparent 1.5px)";
        wrapper.style.backgroundImage = (_prefs && _prefs.bgGrad) ? (dots + ', ' + bgFill) : dots;
        wrapper.style.backgroundSize = '22px 22px' + ((_prefs && _prefs.bgGrad) ? ', auto' : '');
        wrapper.style.backgroundRepeat = 'repeat';
    } else if (pattern === 'none') {
        // Solid Color: inline 'none' beats the .cy-wrapper stylesheet assets/images/Pattern.png rule.
        wrapper.classList.add('cy-pattern-none');
        wrapper.style.backgroundImage = (_prefs && _prefs.bgGrad) ? bgFill : 'none';
        wrapper.style.backgroundBlendMode = 'normal';
    } else if (pattern === 'cy-grid') {
        // Native Grid: no image at all, grid is drawn on the canvas below.
        wrapper.classList.add('cy-pattern-cy-grid');
        wrapper.style.backgroundImage = (_prefs && _prefs.bgGrad) ? bgFill : 'none';
        wrapper.style.backgroundBlendMode = 'normal';
        if (window._cyInstance || window._sfCy) {
        const cy = window._cyInstance || window._sfCy;
        const gridCanvas = document.createElement('canvas');
        gridCanvas.className = 'cy-native-grid-layer';
        gridCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;';
        wrapper.prepend(gridCanvas);
        const drawCyGrid = () => {
            if (!gridCanvas.isConnected) return;
            gridCanvas.width = wrapper.clientWidth;
            gridCanvas.height = wrapper.clientHeight;
            const ctx = gridCanvas.getContext('2d');
            const zoom = cy.zoom();
            const pan = cy.pan();
            const step = 40 * zoom;
            ctx.clearRect(0, 0, gridCanvas.width, gridCanvas.height);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.lineWidth = 1;
            for (let x = pan.x % step; x < gridCanvas.width; x += step) {
                ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, gridCanvas.height); ctx.stroke();
            }
            for (let y = pan.y % step; y < gridCanvas.height; y += step) {
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(gridCanvas.width, y); ctx.stroke();
            }
        };
        drawCyGrid();
        cy.off('pan zoom resize', drawCyGrid);
        cy.on('pan zoom resize', drawCyGrid);
        }
    }
}

function setupMindMapBarriers(cy) {
    if (!cy) return;
    const PADDING = 150;
    const MAX_ARENA = 1400;
    let isClamping = false;

    function getGraphBounds() {
        const nodes = cy.nodes();
        if (!nodes.length) return { x1: -500, y1: -400, x2: 500, y2: 400 };
        const bb = nodes.boundingBox();
        return {
            x1: bb.x1 - PADDING,
            y1: bb.y1 - PADDING,
            x2: bb.x2 + PADDING,
            y2: bb.y2 + PADDING
        };
    }

    cy.on('pan', () => {
        const toggle = document.getElementById('mindMapBarrierToggle');
        if (isClamping || (toggle && !toggle.checked)) return;
        isClamping = true;

        const bounds = getGraphBounds();
        const zoom = cy.zoom();
        const pan = cy.pan();
        const w = cy.width();
        const h = cy.height();

        const minPanX = w - bounds.x2 * zoom;
        const maxPanX = -bounds.x1 * zoom;
        const minPanY = h - bounds.y2 * zoom;
        const maxPanY = -bounds.y1 * zoom;

        const clampedX = minPanX < maxPanX
            ? Math.min(Math.max(pan.x, minPanX), maxPanX)
            : (minPanX + maxPanX) / 2;

        const clampedY = minPanY < maxPanY
            ? Math.min(Math.max(pan.y, minPanY), maxPanY)
            : (minPanY + maxPanY) / 2;

        if (clampedX !== pan.x || clampedY !== pan.y) {
            cy.pan({ x: clampedX, y: clampedY });
        }
        isClamping = false;
    });

    cy.on('drag', 'node', (evt) => {
        const toggle = document.getElementById('mindMapBarrierToggle');
        if (toggle && !toggle.checked) return;
        const node = evt.target;
        const pos = node.position();
        const clampedX = Math.max(-MAX_ARENA, Math.min(MAX_ARENA, pos.x));
        const clampedY = Math.max(-MAX_ARENA, Math.min(MAX_ARENA, pos.y));
        if (clampedX !== pos.x || clampedY !== pos.y) {
            node.position({ x: clampedX, y: clampedY });
        }
    });
}

function toggleMindMapBarriers() {
    const cy = window._cyInstance || window._sfCy;
    if (!cy) return;
    const enabled = document.getElementById('mindMapBarrierToggle')?.checked ?? true;
    cy.minZoom(enabled ? 0.35 : 0.05);
    cy.maxZoom(enabled ? 2.2 : 10);
}

function showMindMapColorControls() {
    const box = document.getElementById('mindMapColorControls');
    if (box && userProfile.unlockedItems && userProfile.unlockedItems.coloredMindMap) {
        box.classList.remove('hidden');
        const node = document.getElementById('mindMapNodeColor');
        const bg = document.getElementById('mindMapBgColor');
        if (node) node.value = localStorage.getItem('studyforge_mindmap_node_color') || '#10b981';
        if (bg) bg.value = localStorage.getItem('studyforge_mindmap_bg_color') || '#1d63b8';
        const n2 = document.getElementById('mindMapNodeColor2');
        const b2 = document.getElementById('mindMapBgColor2');
        if (n2) n2.value = localStorage.getItem('studyforge_mindmap_node_color2') || '#059669';
        if (b2) b2.value = localStorage.getItem('studyforge_mindmap_bg_color2') || '#1e3a8a';
        const ng = document.getElementById('mindMapNodeGrad');
        const bgG = document.getElementById('mindMapBgGrad');
        if (ng) ng.checked = localStorage.getItem('studyforge_mindmap_node_grad') === '1';
        if (bgG) bgG.checked = localStorage.getItem('studyforge_mindmap_bg_grad') === '1';
        const nd = document.getElementById('mindMapNodeGradDir');
        const bd = document.getElementById('mindMapBgGradDir');
        if (nd) nd.value = localStorage.getItem('studyforge_mindmap_node_grad_dir') || 'to-right';
        if (bd) bd.value = localStorage.getItem('studyforge_mindmap_bg_grad_dir') || '135';
        if (typeof sfMindMapToggleGradRows === 'function') sfMindMapToggleGradRows();
        const pat = document.getElementById('mindMapBgPattern');
        if (pat) pat.value = localStorage.getItem('studyforge_mindmap_bg_pattern') || 'pattern-png';
    }
}
setTimeout(showMindMapColorControls, 1500);

// Restore
document.addEventListener('DOMContentLoaded', () => {
    if (localStorage.getItem('studyforge_sidebar_collapsed') === '1') {
        const aside = document.querySelector('aside.sticky');
        if (aside) aside.classList.add('sidebar-collapsed');
        document.body.classList.add('sidebar-is-collapsed');
    }
});

function updateCustomAudioShopUI() {
            const box = document.getElementById('customAudioUploadBox');
            const shopBtn = document.getElementById('shopBtn-customSfx');
            if (userProfile.unlockedItems && userProfile.unlockedItems.customSfx) {
                if (shopBtn) {
                    shopBtn.textContent = "Purchased";
                    shopBtn.disabled = true;
                    shopBtn.className = "w-full py-2 bg-emerald-500 text-white font-bold rounded-xl text-xs cursor-default shadow-md";
                }
                if (box) box.classList.remove('hidden');
                updateAudioDisplays();
            }
        }

        function updateAudioDisplays() {
            const winDisp = document.getElementById('winAudioNameDisplay');
            const loseDisp = document.getElementById('loseAudioNameDisplay');

            if (winDisp) {
                winDisp.textContent = userProfile.customWinAudioName ? `Loaded: ${userProfile.customWinAudioName}` : "No track selected";
            }
            if (loseDisp) {
                loseDisp.textContent = userProfile.customLoseAudioName ? `Loaded: ${userProfile.customLoseAudioName}` : "No track selected";
            }
        }

        function handleWallpaperUpload(event) {
            const file = event.target.files[0];
            if (!file) return;
            const nameEl = document.getElementById('wallpaperFileName');
            if (nameEl) nameEl.textContent = file.name;
            const isVideo = file.type.startsWith('video/');
            if (isVideo) {
                if (!userProfile.unlockedItems || !userProfile.unlockedItems.animatedWallpaper) {
                    alert('Unlock Animated Wallpaper in the shop to use videos.');
                    return;
                }
                const url = URL.createObjectURL(file);
                setVideoWallpaper(url);
                localStorage.setItem('studyforge_video_wallpaper_name', file.name);
                alert('Video wallpaper applied!');
            } else {
                if (file.size > 5 * 1024 * 1024) {
                    alert("Please choose an image file smaller than 5MB.");
                    return;
                }
                const reader = new FileReader();
                reader.onload = async function(e) {
                    const base64Image = e.target.result;
                    userProfile.customBg = base64Image;
                    userProfile.customBgName = file.name;
                    document.getElementById('bodyRoot').style.backgroundImage = `url(${base64Image})`;
                    removeVideoWallpaper();
                    await saveAccountData();
                    alert("Successfully applied custom wallpaper!");
                };
                reader.readAsDataURL(file);
            }
        }

        function removeWallpaper() {
            removeVideoWallpaper();
            document.getElementById('bodyRoot').style.backgroundImage = '';
            userProfile.customBg = null;
            userProfile.customBgName = '';
            const nameEl = document.getElementById('wallpaperFileName');
            if (nameEl) nameEl.textContent = 'No file chosen';
            if (typeof saveAccountData === 'function') saveAccountData();
        }

        function handleAudioUpload(event, type) {
            const file = event.target.files[0];
            if (!file) return;
            if (file.size > 5 * 1024 * 1024) {
                alert("Please choose an audio file smaller than 5MB.");
                return;
            }
            const reader = new FileReader();
            reader.onload = async function(e) {
                const base64Audio = e.target.result;
                if (type === 'win') {
                    userProfile.customWinAudio = base64Audio;
                    userProfile.customWinAudioName = file.name;
                } else if (type === 'lose') {
                    userProfile.customLoseAudio = base64Audio;
                    userProfile.customLoseAudioName = file.name;
                }

                await saveAccountData();
                updateAudioDisplays();
                alert(`Successfully saved custom ${type} music: ${file.name}!`);
            };
            reader.readAsDataURL(file);
        }

        function triggerFnfBanner(textType) {
            const banner = document.getElementById('fnfSideBanner');
            const content = document.getElementById('fnfBannerContent');

            const word = textType === 'win' ? 'FLAWLESS' : 'AWFUL';

            const verticalStackHtml = word.split('')
                .map(letter => `<span class="block text-center font-extrabold p-0 m-0 leading-none">${letter}</span>`)
                .join('');

            content.innerHTML = Array(4).fill(
                `<div class="flex flex-col items-end p-0 m-0 leading-none py-4">${verticalStackHtml}</div>`
            ).join('');

            banner.classList.remove('hidden');

            content.style.animation = 'none';
            void content.offsetHeight;
            content.style.animation = 'fnfScrollUpSlow 24s linear infinite';
        }

        function hideFnfBanner() {
            const banner = document.getElementById('fnfSideBanner');
            const content = document.getElementById('fnfBannerContent');
            if (banner) banner.classList.add('hidden');
            if (content) content.style.animation = 'none';
        }

        function playQuizResultMusic(isWin) {
            let audioSrc = isWin ? userProfile.customWinAudio : userProfile.customLoseAudio;
            if (audioSrc) {
                try {
                    if (currentResultAudio) {
                        currentResultAudio.pause();
                        currentResultAudio.currentTime = 0;
                    }

                    currentResultAudio = sfReadyAudio(audioSrc);
                    currentResultAudio.volume = 0.5;
                    currentResultAudio.loop = true;
                    currentResultAudio.play().catch(e => console.log("Custom audio play blocked:", e));
                } catch (err) {
                    console.error("Audio error:", err);
                }
            }
        }

        function checkRewardsUnlock() {
            const colorInput = document.getElementById('settingsCustomColor');
            const colorStatus = document.getElementById('colorThemeStatus');
            const shopBtn = document.getElementById('shopBtn-color');
            const bgShopBtn = document.getElementById('shopBtn-bg');
            const gifShopBtn = document.getElementById('shopBtn-gif');
            const wallpaperBox = document.getElementById('customWallpaperUploadBox');
            const fontBtn = document.getElementById('shopBtn-customFont');
            const mindBtn = document.getElementById('shopBtn-coloredMindMap');
            const videoBtn = document.getElementById('shopBtn-animatedWallpaper');

            try { if (typeof sfThemeRefreshUI === "function") sfThemeRefreshUI(); } catch (e) {}

            if (userProfile.unlockedItems && userProfile.unlockedItems.bg) {
                if (bgShopBtn) { bgShopBtn.textContent = "Purchased"; bgShopBtn.disabled = true; bgShopBtn.className = "w-full py-2 bg-emerald-500 text-white font-bold rounded-xl text-xs cursor-default shadow-md"; }
                if (wallpaperBox) wallpaperBox.classList.remove('hidden');
            }

            if (userProfile.unlockedItems && userProfile.unlockedItems.gif) {
                if (gifShopBtn) { gifShopBtn.textContent = "Purchased"; gifShopBtn.disabled = true; gifShopBtn.className = "w-full py-2 bg-emerald-500 text-white font-bold rounded-xl text-xs cursor-default shadow-md"; }
            try { if (typeof sfFontRefreshUI === "function") sfFontRefreshUI(); } catch (e) {}
            if (userProfile.unlockedItems && userProfile.unlockedItems.coloredMindMap) {
                if (mindBtn) { mindBtn.textContent = "Purchased"; mindBtn.disabled = true; mindBtn.className = "w-full py-2 bg-emerald-500 text-white font-bold rounded-xl text-xs cursor-default shadow-md"; }
                if (typeof showMindMapColorControls === 'function') showMindMapColorControls();
            }
            if (userProfile.unlockedItems && userProfile.unlockedItems.animatedWallpaper) {
                if (videoBtn) { videoBtn.textContent = "Purchased"; videoBtn.disabled = true; videoBtn.className = "w-full py-2 bg-emerald-500 text-white font-bold rounded-xl text-xs cursor-default shadow-md"; }
                const wallpaperBox = document.getElementById('customWallpaperUploadBox'); if (wallpaperBox) wallpaperBox.classList.remove('hidden');
            }

            }

            updateCustomAudioShopUI();
        }

        async function applyCustomColor(colorHex, save = true) {
            /* V1.54: themes come from the Theme Spinner; this keeps old callers working */
            if (save) return sfThemeSetCustomPlain(colorHex);
            if (typeof sfThemeBoot === 'function') sfThemeBoot();
        }

        async function sfStickyDbV() { const d = new Dexie('StudyForgeAI_Sticky'); d.version(1).stores({ notes: '++id, username, status' }); return d; }
        // source: a cloud record to back up; omitted = the data on this device
        async function sfSaveBackupV(source, tag) {
            const local = !source; source = source || {};
            const list = x => Array.isArray(x) ? x.filter(Boolean) : Object.values(x || {});
            const localStorageData = {};
            if (local) for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('studyforge_') && !sfIsSecretKeyV117(k)) localStorageData[k] = localStorage.getItem(k); }
            const profile = sfPublicProfileV117(local ? userProfile : source.profile);
            profile.username = profile.username || currentUser;
            const gmail = local ? (userProfile.googleEmail || localStorage.getItem('studyforge_local_gmail') || '') : (source.gmail || profile.googleEmail || '');
            const data = { version: "0.92", app: "StudyForge", profile: profile,
                materials: local ? materials : list(source.materials), decks: local ? decks : list(source.decks),
                settings: { username: profile.username },
                apiVault: local ? (window.sfGetVaultBlobV117 ? window.sfGetVaultBlobV117() : null) : (source.apiVault || null),
                localStorageData: local ? localStorageData : (source.localStorageData || {}),
                gmail: gmail, googleEmail: gmail, exportDate: new Date().toISOString() };
            if (local) { const d = await sfStickyDbV(); try { data.stickyNotes = await d.notes.where('username').equals(currentUser).toArray(); } finally { d.close(); } }
            try { data.checksum = await computeChecksumV092(buildChecksumPayloadV092(data)); } catch (e) {}
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
            a.download = 'studyforge_backup_' + String(profile.username).replace(/[^\w-]+/g, '_') + (tag ? '_' + tag : '') + '.json';
            document.body.appendChild(a); a.click(); a.remove();
        }

        async function downloadAccountData() {
            if (!currentUser) return;
            try {
                await sfSaveBackupV();
            } catch (err) {
                alert("Error exporting data: " + err.message);
            }
        }

        async function clearAppData() {
            if (confirm(`Clear local cache and settings for "${currentUser}"?`)) {
                await db.settings.delete(currentUser);
                alert("Local settings cleared.");
            }
        }

        async function initiateAccountDeletion() {
            if (!confirm("WARNING 1: You are about to permanently delete your account and all associated study materials, decks, and progress.")) return;
            if (!confirm("WARNING 2: This action CANNOT be undone. All your XP, coins, and levels will be completely wiped out.")) return;
            const typed = prompt("FINAL WARNING: Type 'DELETE' in all caps to confirm permanent account deletion:");
            if (typed !== "DELETE") {
                alert("Account deletion cancelled.");
                return;
            }

            try {
                await db.materials.where('username').equals(currentUser).delete();
                await db.decks.where('username').equals(currentUser).delete();
                await db.profiles.delete(currentUser);
                await db.settings.delete(currentUser);
                try { await sfUsernameReleaseV118(currentUser); } catch (_) {}
                alert("Account successfully deleted.");
                logout();
            } catch (err) {
                alert("Error deleting account: " + err.message);
            }
        }

        function setupAuthPrompt() {
            if (currentUser) document.getElementById('authModal').classList.add('hidden');
            else document.getElementById('authModal').classList.remove('hidden');
        }

        function logout() {
            localStorage.removeItem('studyforge_session');
            localStorage.removeItem('studyforge_plain_pass');
            currentUser = null;
            currentUserPlainPass = '';
            sfClearSecretsV();
            hideFnfBanner();
            document.getElementById('appContainer').classList.add('hidden');
            document.getElementById('authModal').classList.remove('hidden');
            document.getElementById('loginUser').value = '';
            document.getElementById('loginPass').value = '';
        }

        function showApp() {
            // Restore wallpaper filename display
            const nameEl = document.getElementById('wallpaperFileName');
            if (nameEl && userProfile && userProfile.customBgName) {
                nameEl.textContent = userProfile.customBgName;
            }
            document.getElementById('authModal').classList.add('hidden');
            document.getElementById('appContainer').classList.remove('hidden');
            document.getElementById('loggedInUserDisplay').textContent = currentUser;
            document.getElementById('profileUsernameDisplay').textContent = currentUser;
            updateStats();
            renderMaterials();
            renderDecks();
            checkRewardsUnlock();
            applyUserPfp();
            renderSubjectBarChart();
            try { if (typeof updateUsernameChangerShopUI === 'function') updateUsernameChangerShopUI(); } catch (e) {}
            
            // V1.32: resume unfinished guided tour
            try {
              const saved = JSON.parse(localStorage.getItem('studyforge_tour_progress') || 'null');
              if (saved && saved.id && saved.id !== 'done' && typeof sfTourStartV131 === 'function') {
                setTimeout(function(){ try { sfTourStartV131(); } catch(e){} }, 600);
              }
            } catch(e){}
        }

        function toggleMobileDrawer() {
            const drawer = document.getElementById('mobileDrawer');
            if (drawer.classList.contains('hidden')) {
                drawer.classList.remove('hidden');
            } else {
                drawer.classList.add('hidden');
            }
        }

        function switchTabMobile(tabId) {
            if (currentResultAudio) {
                currentResultAudio.pause();
                currentResultAudio.src = "";
                currentResultAudio.load();
                currentResultAudio = null;
            }
            hideFnfBanner();
            switchTab(tabId);
            toggleMobileDrawer();
        }

        function switchTab(tabId) {
            try { if (typeof playPageFlipSfx === 'function') playPageFlipSfx(); } catch (e) {}
            if (tabId === 'shop') { try { if (typeof updateUsernameChangerShopUI === 'function') updateUsernameChangerShopUI(); } catch (e) {} try { if (typeof window.sfPrepareSpinSfx === 'function') window.sfPrepareSpinSfx(); } catch (e) {} }
            if (currentResultAudio) {
                currentResultAudio.pause();
                currentResultAudio.src = "";
                currentResultAudio.load();
                currentResultAudio = null;
            }
            hideFnfBanner();

            ['overview', 'upload', 'homework', 'decks', 'quizzes', 'wordgame', 'notemaker', 'mindmap', 'exam', 'quests', 'code', 'code-exam', 'socials', 'shop', 'profile', 'leaderboard', 'report', 'guide'].forEach(t => {
                const btn = document.getElementById(`sidebar-${t}`);
                const content = document.getElementById(`content-${t}`);
                if (t === tabId) {
                    if (btn) btn.className = "w-full px-4 py-3 rounded-xl font-semibold text-xs transition-all bg-brand-500 text-white shadow-md shadow-brand-500/20 flex items-center space-x-3";
                    if(content) content.classList.remove('hidden');
                } else {
                    if (btn) btn.className = "w-full px-4 py-3 rounded-xl font-semibold text-xs transition-all text-slate-600 dark:text-slate-300 hover:bg-white/40 dark:hover:bg-slate-800/40 flex items-center space-x-3";
                    if(content) content.classList.add('hidden');
                }
            });

            ['overview', 'homework', 'decks', 'quizzes', 'notemaker', 'profile'].forEach(bt => {
                const navBtn = document.getElementById(`bottomNav-${bt}`);
                if (navBtn) {
                    if (bt === tabId) {
                        navBtn.className = "flex flex-col items-center space-y-1 text-brand-500 p-2";
                    } else {
                        navBtn.className = "flex flex-col items-center space-y-1 text-slate-400 hover:text-brand-500 p-2";
                    }
                }
            });

            // Initialize/relayout embedded Monaco editors only when their coding screens are opened.
            if (tabId === 'code' && typeof window.sfInitCodePracticeMonacoV1 === 'function') {
                try { window.sfInitCodePracticeMonacoV1(); } catch (e) { console.warn('Practice editor init failed', e); }
            }
            if (tabId === 'code' || tabId === 'code-exam') {
                setTimeout(() => {
                    try { if (window.sfCodePracticeEditorV1) window.sfCodePracticeEditorV1.layout(); } catch (e) {}
                    try { if (window._sfCodeExam && window._sfCodeExam.editor) window._sfCodeExam.editor.layout(); } catch (e) {}
                }, 80);
            }

            // V0.92 fix: track current tab for Gemini Chat FAB and related logic
            window._sfCurrentTabV092 = tabId;
            try { if (typeof updateGeminiChatVisibilityV092 === 'function') updateGeminiChatVisibilityV092(tabId); } catch(e) {}
        }


        const STORAGE_LIMIT_BYTES = 100 * 1024 * 1024; // 100 MB

        async function updateStorageUsage() {
            try {
                let used = 0;
                if (navigator.storage && navigator.storage.estimate) {
                    const est = await navigator.storage.estimate();
                    used = est.usage || 0;
                } else {
                    // Fallback: rough estimate from stored materials + decks
                    const matSize = materials.reduce((sum, m) => sum + (m.content ? m.content.length : 0), 0);
                    const deckSize = decks.reduce((sum, d) => sum + JSON.stringify(d.cards || []).length, 0);
                    used = matSize + deckSize + 1024 * 50; // small overhead
                }

                const capped = Math.min(used, STORAGE_LIMIT_BYTES);
                const percent = Math.min(100, Math.round((capped / STORAGE_LIMIT_BYTES) * 100));
                const usedMB = (used / (1024 * 1024)).toFixed(1);
                const limitMB = 100;

                const bar = document.getElementById('storageProgressBar');
                const text = document.getElementById('storageUsageText');
                if (bar) bar.style.width = percent + '%';
                if (text) text.textContent = usedMB + ' MB / ' + limitMB + ' MB';

                // Color warning if near limit
                if (bar) {
                    if (percent >= 90) bar.className = "h-full bg-red-500 transition-all duration-500 rounded-full";
                    else if (percent >= 70) bar.className = "h-full bg-amber-500 transition-all duration-500 rounded-full";
                    else bar.className = "h-full bg-brand-500 transition-all duration-500 rounded-full";
                }
            } catch (e) {
                console.warn("Storage estimate failed", e);
            }
        }

        function updateStats() {
            userProfile.level = Math.floor(userProfile.xp / 100) + 1;
            const streakStr = `${userProfile.streak || 0} 🔥`;
            const coinsStr = `${userProfile.coins || 0} 🪙`;

            document.getElementById('navStreakDisplay').textContent = streakStr;
            try { var _sfFz = Math.max(0, userProfile.streakFreezes || 0); if (_sfFz > 0) document.getElementById('navStreakDisplay').textContent = streakStr + ' ❄️' + (_sfFz > 1 ? '×' + _sfFz : ''); } catch (e) {}
            document.getElementById('statStreak').textContent = streakStr;
            document.getElementById('profileStreakText').textContent = streakStr;
            document.getElementById('navCoinsDisplay').textContent = `${userProfile.coins || 0} Coins`;
            document.getElementById('profileCoinsText').textContent = coinsStr;
            document.getElementById('shopCoinsBalance').textContent = `${userProfile.coins || 0} Coins`;
            document.getElementById('statLevel').textContent = `Level ${userProfile.level}`;
            updateStorageUsage();
            
            document.getElementById('navLevelDisplay').textContent = `Level ${userProfile.level}`;
            document.getElementById('navXpDisplay').textContent = `${userProfile.xp} XP`;

            const currentLevelXp = userProfile.xp % 100;
            const percent = Math.min(100, Math.round((currentLevelXp / 100) * 100));
            document.getElementById('xpProgressText').textContent = `${currentLevelXp} / 100 XP`;
            const xpPct = document.getElementById('xpPercentText'); if (xpPct) xpPct.textContent = `${percent}%`;
            document.getElementById('xpProgressBar').style.width = `${percent}%`;
            document.getElementById('profileLevelText').textContent = `Level ${userProfile.level}`;
            document.getElementById('profileXpText').textContent = `${userProfile.xp} XP`;
            document.getElementById('profileQuizText').textContent = userProfile.quizzesCompleted;
            
            updateTitlesAndBadges();
            saveAccountData();
        }

        function updateTitlesAndBadges() {
            const unlocked = availableBadges.filter(b => userProfile.xp >= b.reqXp && userProfile.quizzesCompleted >= b.reqQuizzes);
            if (!userProfile.equippedTitle || !unlocked.some(b => b.name === userProfile.equippedTitle)) {
                userProfile.equippedTitle = unlocked.length > 0 ? unlocked[unlocked.length - 1].name : '🌱 Novice Scholar';
            }

            const select = document.getElementById('equippedTitleSelect');
            if (select) {
                select.innerHTML = unlocked.map(b => `
                    <option value="${b.name}" ${userProfile.equippedTitle === b.name ? 'selected' : ''}>${b.name}</option>
                `).join('');
            }

            const badgeSubtitle = document.getElementById('profileBadgeSubtitle');
            const overviewTitle = document.getElementById('overviewBadgeTitle');
            if (badgeSubtitle) badgeSubtitle.textContent = userProfile.equippedTitle;
            if (overviewTitle) overviewTitle.textContent = userProfile.equippedTitle;
        }

        async function changeEquippedTitle(titleName) {
            userProfile.equippedTitle = titleName;
            await saveAccountData();
            updateTitlesAndBadges();
        }

        function triggerPasswordSecurityQuiz() {
            alert('Passwords are stored as one-way hashes and can no longer be shown. Use "Change password" in Edit Profile to set a new one.');
        }

        function verifySecurityAnswer(isCorrect) {
            closeAdaptiveSecurityModal();
        }

        function closeAdaptiveSecurityModal() {
            document.getElementById('adaptiveSecurityModal').classList.add('hidden');
        }

        function detectSubjectFromContentOnly(content){
            const t=(content||"").toLowerCase();
            // CONTENT ONLY. Never call this with a bare filename — use
            // detectSubjectFromTitleAndContent(title, content) for that.
            // Kisi-Kisi PH file content is PPKn -> Civics, not "Kisi-Kisi PH"
            // Religion (PAK / PAI / etc.). Specific terms only, checked first so religious text is not mistaken for Civics or History.
            if(/pendidikan agama|agama kristen|kristen|kristiani|katolik|alkitab|injil|yesus|kristus|gereja|perjanjian lama|perjanjian baru|christian|the bible|bible study|gospel|al-?qur.?an|quran|hadis|hadits|pendidikan agama islam|agama hindu|agama buddha|agama budha|konghucu|religious education|religion|\bpak\b|\bpai\b|\bpab\b/.test(t)) return "Religion";
            if(t.includes("pancasila")||t.includes("uud 1945")||t.includes("ppkn")||t.includes("gotong royong")||t.includes("kewarganegaraan")||t.includes("bhinneka")||t.includes("hak dan kewajiban")||t.includes("demokrasi")) return "Civics";
            if(t.includes("photosynthesis")||t.includes("fotosintesis")||t.includes("biology")||t.includes("biologi")||t.includes("reproduction")||t.includes("reproduksi")||t.includes("sel darah")||t.includes("ekosistem")) return "Biology";
            // Mandarin / Chinese: Chinese characters or clear Mandarin study terms win over the language the notes are written in
            if(/[\u4e00-\u9fff]/.test(content||"") || t.includes("mandarin") || t.includes("bahasa mandarin") || t.includes("chinese language") || t.includes("hanzi") || t.includes("pinyin") || t.includes("zhongwen") || t.includes("hanyu") || t.includes("putonghua") || t.includes("中文") || t.includes("汉语") || t.includes("普通话")) return "Mandarin";
            if(t.includes("tense")||t.includes("grammar")||t.includes("bahasa inggris")||t.includes("narrative text")||t.includes("recount text")||t.includes("present perfect")) return "English";
            if(t.includes("bahasa indonesia")) return "Indonesian Language";
            if(t.includes("algebra")||t.includes("persamaan")||t.includes("matematika")||t.includes("mathematics")||t.includes("geometri")||t.includes("akar kuadrat")||t.includes("fungsi kuadrat")) return "Mathematics";
            if(t.includes("physics")||t.includes("fisika")||t.includes("gaya")||t.includes("velocity")||t.includes("kecepatan")||t.includes("bunyi")) return "Physics";
            if(t.includes("sejarah")||t.includes("history")||t.includes("proklamasi")||t.includes("kemerdekaan")||t.includes("penjajahan")) return "History";
            if(t.includes("kimia")||t.includes("chemistry")||t.includes("atom")||t.includes("molekul")||t.includes("asam basa")) return "Chemistry";
            if(t.includes("geografi")||t.includes("geography")||t.includes("peta")||t.includes("iklim")||t.includes("cuaca")) return "Geography";
            if(t.includes("ekonomi")||t.includes("economics")||t.includes("inflasi")||t.includes("pasar bebas")) return "Economics";
            if(/\bipa\b/.test(t)||t.includes("ilmu pengetahuan alam")) return "Science";
            if(/\bips\b/.test(t)||t.includes("ilmu pengetahuan sosial")) return "Social Studies";
            if(t.includes("informatika")||t.includes("computer science")||t.includes("pemrograman")||t.includes("programming")) return "Computer Science";
            if(t.includes("seni budaya")||t.includes("seni rupa")) return "Art";
            return null;
        }
        // V1.34: a subject can also come from the TITLE — the file / material name, or the
        // title line inside the file itself. This fixes e.g. a "Pendidikan Agama Kristen" /
        // "Christian" file whose questions never repeat the word Kristen / Christian, so
        // content-only detection fell through to "General" in analytics.
        // Safety: generic exam words (kisi-kisi, PH, PTS, PAS, ulangan, ujian, bab,
        // chapter, kelas, latihan, soal, ...) are NOT subjects, so "Kisi-Kisi PH" on its
        // own still returns null and the caller falls back to content (PPKn -> Civics).
        // Short codes use word boundaries, so "PAKET" does not match "PAK".
        function _sfCleanTitleForSubject(title){
            if(!title||typeof title!=='string') return '';
            let t=title.trim();
            t=t.replace(/\.(pdf|docx|doc|pptx|xlsx|xls|txt|csv|png|jpe?g|gif|webp|bmp|mp3|wav|mp4|mov)$/i,'');
            t=t.replace(/(\s*\((pdf|docx|doc|pptx|xlsx|xls|txt|ocr|transcript)\))+\s*$/i,'');
            t=t.replace(/^(ai material|text|sticky note|deck|transcript material|transcript)\s*[-:]\s*/i,'');
            return t.trim();
        }
        function detectSubjectFromTitle(title){
            const cleaned=_sfCleanTitleForSubject(title);
            if(!cleaned) return null;
            const t=cleaned.toLowerCase();
            const rules=[
              [/pendidikan agama kristen|agama kristen|pendidikan agama katolik|agama katolik|pendidikan agama islam|agama islam|pendidikan agama hindu|agama hindu|pendidikan agama buddha|pendidikan agama budha|agama buddha|agama budha|pendidikan agama konghucu|agama konghucu|pendidikan agama\b/, "Religion"],
              [/\bkristen\b|\bkristiani\b|\bkatolik\b|\balkitab\b|\binjil\b|\byesus\b|\bkristus\b|\bgereja\b|\bchristian\b|\bchristianity\b|\bbible\b|\bgospel\b|\bchurch\b|\bjesus\b|\bchrist\b|\breligion\b/, "Religion"],
              [/\bal-?qur.?an\b|\bquran\b|\bhadis\b|\bhadits\b|\bislam\b/, "Religion"],
              [/\bhindu\b|\bbuddha\b|\bbudha\b|\bkonghucu\b/, "Religion"],
              [/\bpak\b|\bpai\b|\bpab\b/, "Religion"],
              [/pendidikan pancasila|pancasila|\bppkn\b|\bpkn\b|\bcivics\b|kewarganegaraan|gotong royong|bhinneka|hak dan kewajiban|demokrasi/, "Civics"],
              [/mandarin|bahasa mandarin|chinese language|hanzi|pinyin|zhongwen|hanyu|putonghua|中文|汉语|普通话/, "Mandarin"],
              [/bahasa indonesia|indonesian language/, "Indonesian Language"],
              [/bahasa inggris|\benglish\b/, "English"],
              [/matematika|mathematics|\bmath\b|\bmaths\b|aljabar|algebra|geometri|geometry|persamaan kuadrat|fungsi kuadrat|akar kuadrat/, "Mathematics"],
              [/\bfisika\b|physics/, "Physics"],
              [/\bkimia\b|chemistry|asam basa/, "Chemistry"],
              [/\bbiologi\b|biology|fotosintesis|photosynthesis|ekosistem|reproduksi|reproduction/, "Biology"],
              [/\bsejarah\b|history|proklamasi|kemerdekaan|penjajahan/, "History"],
              [/\bgeografi\b|geography/, "Geography"],
              [/\bekonomi\b|economics|inflasi|pasar bebas/, "Economics"],
              [/\bipa\b|ilmu pengetahuan alam|\bscience\b/, "Science"],
              [/\bips\b|ilmu pengetahuan sosial|social studies/, "Social Studies"],
              [/informatika|computer science|pemrograman|programming/, "Computer Science"],
              [/\bseni\b|\bart\b/, "Art"],
              [/\bsosiologi\b|sociology/, "Sociology"],
              [/\bpjok\b|pendidikan jasmani/, "Physical Education"]
            ];
            for(const pair of rules){ if(pair[0].test(t)) return pair[1]; }
            return null;
        }
        // Title wins when it names an explicit subject ("PAK - Bab 1" -> Religion even if
        // the questions only say "Siapakah..."), otherwise content wins, otherwise the
        // heading / title line inside the file itself (first lines) gets a last
        // title-style check — that catches a "PAK" header when the rest is generic.
        function detectSubjectFromTitleAndContent(title, content){
            const fromTitle=detectSubjectFromTitle(title);
            if(fromTitle) return fromTitle;
            const fromContent=detectSubjectFromContentOnly(content);
            if(fromContent) return fromContent;
            if(content){
              const head=String(content).slice(0,800).split(/\n/).slice(0,4).join(' ');
              const fromHead=detectSubjectFromTitle(head);
              if(fromHead) return fromHead;
            }
            return null;
        }
        // Titles of every loaded material, newest first (last uploaded = most likely current).
        function _sfMaterialTitles(){
            try{
              if(typeof materials==='undefined'||!Array.isArray(materials)) return [];
              return materials.slice().reverse().map(function(m){ return m&&(m.name||m.title||''); }).filter(Boolean);
            }catch(e){ return []; }
        }
        // V1.21: every generator (quiz, flashcards, notes, mind map, exam) also asks the AI for the broad subject.
        const _SF_SUBJECT_RULE_BODY = 'the ONE broad school subject these materials belong to, in English, 1 to 3 words. Use the broad subject, never the specific topic (algebra -> "Mathematics", photosynthesis -> "Biology", Pancasila -> "Civics", tenses -> "English"). Prefer one of these names when it fits: Mathematics, Physics, Chemistry, Biology, English, Indonesian Language, Mandarin, History, Geography, Economics, Civics, Computer Science, Art, Religion. If the materials are about learning Mandarin / Chinese / Hanzi / Pinyin (even if the notes are written in Indonesian or English), use "Mandarin". Do not call it Indonesian Language just because the notes are written in Indonesian. If the materials do not point to a subject, use "General".';
        const _SF_SUBJECT_RULE_OBJECT = '\n\nEXTRA REQUIRED FIELD: in the top-level JSON object also add a key "subject" with ' + _SF_SUBJECT_RULE_BODY;
        const _SF_SUBJECT_RULE_ARRAY = '\n\nEXTRA REQUIRED FIELD: in EVERY object of the JSON array also add a key "subject" with ' + _SF_SUBJECT_RULE_BODY;
        function _sfCleanSubject(v){
            if(typeof v!=='string') return null;
            let out=v.split("\n")[0].replace(/[^\p{L}\p{N} &-]/gu,"").replace(/\s+/g," ").trim();
            if(out.length<2||out.length>28) return null;
            out=out.toLowerCase().replace(/\b\p{L}/gu,c=>c.toUpperCase());
            const alias={"Math":"Mathematics","Maths":"Mathematics","Matematika":"Mathematics","Bahasa Indonesia":"Indonesian Language","Bahasa Inggris":"English","Pkn":"Civics","Ppkn":"Civics","Ipa":"Science","Ips":"Social Studies","Sejarah":"History","Biologi":"Biology","Fisika":"Physics","Kimia":"Chemistry","Geografi":"Geography","Ekonomi":"Economics","Pendidikan Agama Kristen":"Religion","Pendidikan Agama Kristen Dan Budi Pekerti":"Religion","Pendidikan Agama":"Religion","Pendidikan Agama Islam":"Religion","Pendidikan Agama Katolik":"Religion","Agama Kristen":"Religion","Agama":"Religion","Pak":"Religion","Pai":"Religion","Pab":"Religion","Christian Religious Education":"Religion","Religious Education":"Religion","Christianity":"Religion","Christian":"Religion","Kristen":"Religion","Katolik":"Religion","Agama Islam":"Religion","Agama Hindu":"Religion","Agama Buddha":"Religion","Agama Budha":"Religion","Agama Konghucu":"Religion","Bible":"Religion","Bible Study":"Religion","Christian Education":"Religion","Religious Studies":"Religion","Islamic Studies":"Religion","Gospel":"Religion","Jesus":"Religion","Pancasila":"Civics","Kewarganegaraan":"Civics"};
            out=alias[out]||out;
            if(["General","Other","Unknown","None","Na"].includes(out)) return null;
            return out;
        }
        // Reads (and removes) the "subject" key from an AI result. Works for an array of objects or a single object.
        function _sfRememberSubject(data){
            let raw=null;
            try{
                if(Array.isArray(data)){
                    for(const it of data){ if(it&&typeof it==='object'){ if(!raw&&it.subject) raw=it.subject; delete it.subject; } }
                }else if(data&&typeof data==='object'){ raw=data.subject; delete data.subject; }
            }catch(e){}
            const sub=_sfCleanSubject(raw);
            if(sub) window._sfCurrentSubject=sub;
            return sub;
        }
        // V1.21: ask the AI to name the subject when the keyword list can't. Returns null on any failure.
        async function classifySubjectWithAI(text, title){
            try{
                // Title is checked first and needs no AI key: "Pendidikan Agama Kristen"
                // must not stay General just because there is no key / the AI failed.
                if(typeof detectSubjectFromTitleAndContent==="function"){
                  const kw=detectSubjectFromTitleAndContent(title||"", text||"");
                  if(kw) return kw;
                }
                if(!sfHasAnyAiKeyV126()) return null;
                const titlePart=(title?String(title).trim().slice(0,200):"");
                const sample=(text||"").trim().slice(0,1500);
                if(sample.length<20&&!titlePart) return null;
                const prompt="What school subject is this study material about? Answer with ONLY the subject name in English, 1 to 3 words (for example: Biology, Civics, Computer Science, Art, Indonesian Language, Mandarin). If the material is about learning Mandarin or Chinese, answer Mandarin even if the notes are written in Indonesian. No punctuation, no explanation.\n\n"+(titlePart?"Title: "+titlePart+"\n\n":"")+"Material:\n"+sample;
                const r=await callGeminiApi(prompt,null,null,{timeoutMs:15000,maxAttempts:1});
                return _sfCleanSubject(r&&r.text||"");
            }catch(e){ return null; }
        }
        // Fills in "General" subjects using AI, for the new record plus up to 3 older unchecked ones. Each record is checked only once.
        async function refineSubjectsWithAI(){
            try{
                const recs=((userProfile&&userProfile.quizHistoryRecords)||[]).concat((userProfile&&userProfile.activityRecords)||[]);
                const todo=recs.filter(r=>(!r.subject||r.subject==="General")&&!r.aiChecked).slice(-4);
                if(!todo.length) return;
                let changed=false;
                for(const r of todo){
                    const _title=r.topic||r.title||r.materialName||r.name||r.deck||"";
                    const _content=r.materialContent||r.sample||"";
                    // Keyword / title check first (works with no AI key), then AI with the title in its prompt.
                    let sub=null;
                    try{ sub=(typeof detectSubjectFromTitleAndContent==="function")?detectSubjectFromTitleAndContent(_title,_content):null; }catch(e){}
                    if(!sub) sub=await classifySubjectWithAI(_content,_title);
                    r.aiChecked=true;
                    if(sub){ r.subject=sub; changed=true; }
                }
                if(changed){ await saveAccountData(); renderSubjectBarChart(); }
            }catch(e){ console.warn("refineSubjectsWithAI failed",e); }
        }
        function renderSubjectBarChart() {
            const container = document.getElementById('subjectBarChartContainer');
            const labelsEl = document.getElementById('subjectChartLabels');
            const periodEl = document.getElementById('subjectPeriodNote');
            const cmpEl = document.getElementById('subjectCompareList');
            if (!container) return;
            // V1.61: calendar months. Chart = ALL subjects of this month; text compares each subject with last month (top 5 saved).
            try {
              if (typeof _sfRollPeriodIfNeeded === 'function' && _sfRollPeriodIfNeeded()) {
                // Rollover happened with no new score yet — persist the clean period.
                if (typeof _sfQueueCloudSync === 'function') _sfQueueCloudSync();
              }
            } catch (e) {}
            container.innerHTML = '';
            try { const _inner = document.getElementById('subjectChartInner'); if (_inner) _inner.style.minWidth = ''; } catch (e) {}
            if (labelsEl) labelsEl.innerHTML = '';
            if (cmpEl) cmpEl.innerHTML = '';
            if (periodEl) periodEl.textContent = '';
            const cur = (userProfile && userProfile.subjectStats) ? userProfile.subjectStats : {};
            const prev = (userProfile && userProfile.prevPeriod) ? userProfile.prevPeriod : {};
            const curKeys = Object.keys(cur).filter(k => (cur[k].count || 0) > 0);
            const prevKeys = Object.keys(prev);

            // Build the rows to draw: {subject, avg, count, kinds}
            let rows = [], showingPrev = false, hiddenCount = 0;
            if (curKeys.length) {
                const ranked = curKeys.map(k => ({ subject: k, avg: Math.round(cur[k].totalScore / cur[k].count), count: cur[k].count, kinds: cur[k].kinds || {} }))
                    .sort((x, y) => (y.avg - x.avg) || (y.count - x.count));
                rows = ranked;   // V1.61: every subject of this month is shown (only the top 5 are saved for next month)
            } else if (prevKeys.length) {
                // Case: new period just started and nothing logged yet -> keep showing last period's bars
                showingPrev = true;
                rows = prevKeys.map(k => ({ subject: k, avg: prev[k].avg, count: prev[k].count, kinds: {} })).sort((x, y) => (y.avg - x.avg) || (y.count - x.count));
            }
            if (!rows.length) {
                container.innerHTML = '<p class="text-xs text-slate-400 w-full text-center py-8">There\'s nothing to see here until you start studying...</p>';
                if (labelsEl) labelsEl.innerHTML = '<span>No data</span>';
                try { sfDrawPassLineV121(); } catch (e) {}
                return;
            }
            const _kindNames = { quiz: 'Quiz', flashcards: 'Flashcards', exam: 'Exam', notes: 'Notes', mindmap: 'Mind map' };
            rows.forEach(r => {
                const _pv = (!showingPrev && prev[r.subject]) ? prev[r.subject] : null;
                const _pvText = _pv ? ' · last month ' + _pv.avg + '%' : '';
                const kindText = Object.keys(r.kinds).map(k => (_kindNames[k] || k) + ' ' + r.kinds[k]).join(' · ');
                const barWrapper = document.createElement('div');
                barWrapper.title = r.subject + (kindText ? ': ' + kindText : '');
                barWrapper.className = "flex-1 min-w-0 flex flex-col items-center h-full justify-end group relative";
                barWrapper.innerHTML = `
                    <span class="absolute -top-6 text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-opacity bg-slate-800 text-white px-1.5 py-0.5 rounded shadow whitespace-nowrap z-10">${r.avg}% • ${r.count}${_pvText}</span>
                    <div class="sf-bar-track w-full bg-brand-500/20 rounded-t-xl overflow-hidden h-full flex items-end">
                        <div class="w-full transition-all duration-1000 rounded-t-xl sf-analytics-bar" style="height: ${r.avg}%; background:${showingPrev ? 'linear-gradient(0deg,#475569,#94a3b8)' : 'var(--sf-theme-bar, var(--brand-custom, #10b981))'}"></div>
                    </div>
                    <span class="text-[10px] font-bold mt-1">${r.avg}%</span>`;
                container.appendChild(barWrapper);
                if (labelsEl) { const lab = document.createElement('span'); lab.className = 'flex-1 min-w-0 text-center truncate'; lab.title = r.subject; lab.textContent = r.subject + " (" + r.count + ")"; labelsEl.appendChild(lab); }
            });

            // Many subjects: give each bar room and let the chart scroll sideways
            try { const _inner = document.getElementById('subjectChartInner'); if (_inner) _inner.style.minWidth = rows.length > 6 ? (rows.length * 64) + 'px' : ''; } catch (e) {}

            // Period label (calendar month)
            if (periodEl) {
                const monthName = new Date().toLocaleString('en-US', { month: 'long' });
                const daysLeft = Math.max(0, Math.ceil((_sfMonthStart(Date.now(), 1) - Date.now()) / 86400000));
                const _pl = sfPrevLabelV130();
                if (showingPrev) periodEl.textContent = (_pl === 'last month' ? 'Showing your last month. ' : (_pl === 'your last active month' ? 'Showing your last active month. ' : 'Showing your ' + _pl + ' results. ')) + 'A new month started — take a quiz to fill it. (' + daysLeft + ' day' + (daysLeft === 1 ? '' : 's') + ' left)';
                else periodEl.textContent = 'This month (' + monthName + ') · ' + daysLeft + ' day' + (daysLeft === 1 ? '' : 's') + ' left ';
            }

            // Comparison with last month: one overall line + one line per subject
            if (cmpEl && !showingPrev) {
                const wAvg = (arr) => { let t = 0, n = 0; arr.forEach(x => { t += x.avg * x.count; n += x.count; }); return { avg: n ? Math.round(t / n) : 0, n: n }; };
                const _than = sfPrevLabelV130();
                const add = (txt, cls, big) => { const p = document.createElement('p'); p.className = (big ? 'text-[12px] font-bold ' : 'text-[11px] font-semibold ') + cls; p.textContent = txt; cmpEl.appendChild(p); };
                // Overall: only subjects that exist in both months (last month only kept the top 5)
                const common = rows.filter(r => prev[r.subject]);
                const curAll = wAvg(common);
                const prevAll = wAvg(common.map(r => prev[r.subject]));
                if (!prevKeys.length) {
                    add("First month — keep going, we'll compare next month!", 'text-slate-400', true);
                } else if (curAll.n < SF_MIN_SAMPLES || prevAll.n < SF_MIN_SAMPLES) {
                    add('Not enough scores yet to compare with ' + _than + ' — keep going!', 'text-slate-400', true);
                } else {
                    const diff = curAll.avg - prevAll.avg;
                    if (diff > 0) add('You got ' + diff + '% higher than ' + _than + ' (' + prevAll.avg + '% → ' + curAll.avg + '%), keep it up! 🎉', 'text-emerald-500', true);
                    else if (diff < 0) add('You got ' + Math.abs(diff) + '% lower than ' + _than + ' (' + prevAll.avg + '% → ' + curAll.avg + "%) — you've got this! 💪", 'text-amber-500', true);
                    else add('Same as ' + _than + ' (' + curAll.avg + '%) — steady!', 'text-slate-500', true);
                }
                // Per subject: "You got 12% better in Biology than last month"
                const per = [];
                rows.forEach(r => { const pv = prev[r.subject]; if (pv && r.count >= SF_MIN_SAMPLES && (pv.count || 0) >= SF_MIN_SAMPLES) per.push({ subject: r.subject, diff: r.avg - pv.avg, from: pv.avg, to: r.avg }); });
                per.sort((x, y) => y.diff - x.diff).forEach(x => {
                    if (x.diff > 0) add('📈 You got ' + x.diff + '% better in ' + x.subject + ' than ' + _than + ' (' + x.from + '% → ' + x.to + '%)', 'text-emerald-500', false);
                    else if (x.diff < 0) add('📉 ' + Math.abs(x.diff) + '% lower in ' + x.subject + ' than ' + _than + ' (' + x.from + '% → ' + x.to + "%) — you've got this!", 'text-amber-500', false);
                    else add('➖ ' + x.subject + ': same as ' + _than + ' (' + x.to + '%)', 'text-slate-500', false);
                });
                if (prevKeys.length && rows.some(r => !prev[r.subject])) add('Only the top ' + SF_TOP_SUBJECTS + ' subjects of ' + _than + ' were saved, so only those can be compared.', 'text-slate-400 font-normal', false);
            }
            try { sfDrawPassLineV121(); } catch (e) {}
        }


        function openSubjectRenameModal() {
            const modal = document.getElementById('subjectRenameModal');
            const list = document.getElementById('subjectRenameList');
            if (!modal || !list) return;
            list.innerHTML = '';
            const cur = (userProfile && userProfile.subjectStats) ? Object.keys(userProfile.subjectStats) : [];
            const prev = (userProfile && userProfile.prevPeriod) ? Object.keys(userProfile.prevPeriod) : [];
            const subjects = Array.from(new Set([...cur, ...prev])).filter(Boolean).sort();
            if (!subjects.length) {
                list.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">No subjects yet. Study something first!</p>';
            } else {
                                subjects.forEach(sub => {
                    const row = document.createElement('div');
                    row.className = 'flex items-center gap-2';
                    const lab = document.createElement('label');
                    lab.className = 'text-xs font-semibold text-slate-500 w-24 truncate';
                    lab.title = sub;
                    lab.textContent = sub;
                    const inp = document.createElement('input');
                    inp.type = 'text';
                    inp.dataset.old = sub;
                    inp.value = sub;
                    inp.className = 'flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:border-brand-500';
                    inp.maxLength = 40;
                    row.appendChild(lab);
                    row.appendChild(inp);
                    list.appendChild(row);
                });
            }
            modal.classList.remove('hidden');
        }
        function closeSubjectRenameModal() {
            const modal = document.getElementById('subjectRenameModal');
            if (modal) modal.classList.add('hidden');
        }
        async function saveSubjectRenames() {
            const list = document.getElementById('subjectRenameList');
            if (!list || !userProfile) return closeSubjectRenameModal();
            const inputs = list.querySelectorAll('input[data-old]');
            let changed = false;
            const renames = {};
            inputs.forEach(inp => {
                const oldName = inp.dataset.old;
                const newName = (inp.value || '').trim();
                if (newName && newName !== oldName) {
                    renames[oldName] = newName;
                    changed = true;
                }
            });
            if (!changed) return closeSubjectRenameModal();
            // Apply renames to subjectStats and prevPeriod
            function renameKeys(obj) {
                if (!obj || typeof obj !== 'object') return;
                Object.keys(renames).forEach(old => {
                    if (obj[old] !== undefined) {
                        const neu = renames[old];
                        if (obj[neu]) {
                            // merge if target exists
                            const a = obj[old], b = obj[neu];
                            b.totalScore = (b.totalScore || 0) + (a.totalScore || 0);
                            b.count = (b.count || 0) + (a.count || 0);
                            if (a.kinds && b.kinds) {
                                Object.keys(a.kinds).forEach(k => { b.kinds[k] = (b.kinds[k] || 0) + (a.kinds[k] || 0); });
                            } else if (a.kinds) b.kinds = Object.assign({}, a.kinds, b.kinds || {});
                        } else {
                            obj[neu] = obj[old];
                        }
                        delete obj[old];
                    }
                });
            }
            renameKeys(userProfile.subjectStats);
            renameKeys(userProfile.prevPeriod);
            try { if (typeof saveAccountData === 'function') await saveAccountData(); } catch (e) {}
            try { if (typeof renderSubjectBarChart === 'function') renderSubjectBarChart(); } catch (e) {}
            closeSubjectRenameModal();
            if (typeof showToastV092 === 'function') showToastV092('Subject names updated', 'success');
            else alert('Subject names updated');
        }
        /* ===== V1.59: FREEZE STREAK + CUSTOM QUEST COUNTDOWN ===== */
        // Tuning knobs
        var SF_FREEZE_PRICE_V159 = 120;     // coins
        var SF_FREEZE_STOCK_V159 = 1;       // how many can be bought per hourly restock
        var SF_FREEZE_MAX_V159   = 3;       // most freezes a player can hold at once
        function sfFreezeHourKeyV159(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0') + '-' + String(d.getHours()).padStart(2,'0'); }
        function sfFreezeOwnedV159(){ try { return Math.max(0, (userProfile && userProfile.streakFreezes) || 0); } catch (e) { return 0; } }
        function sfFreezeMirrorKeyV159(){ var u = ''; try { u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : ''; } catch (e) {} return 'studyforge_freeze_stock_' + u; }
        // Bought-this-hour count. Mirrored in localStorage so a refresh before the save finishes cannot reset the stock.
        function sfFreezeBoughtThisHourV159(){
            var k = sfFreezeHourKeyV159(), n = 0;
            try { if (userProfile && userProfile.streakFreezeHourKey === k) n = Math.max(n, userProfile.streakFreezeHourCount || 0); } catch (e) {}
            try { var m = JSON.parse(localStorage.getItem(sfFreezeMirrorKeyV159()) || 'null'); if (m && m.k === k) n = Math.max(n, m.c || 0); } catch (e) {}
            return n;
        }
        function sfFreezeStockV159(){ return Math.max(0, SF_FREEZE_STOCK_V159 - sfFreezeBoughtThisHourV159()); }
        function sfFreezeMsToRestockV159(){ var n = new Date(); var nx = new Date(n.getTime()); nx.setHours(n.getHours() + 1, 0, 0, 0); return nx - n; }
        function sfFreezeShopUIV159(){
            var o = document.getElementById('streakFreezeOwned'); if (!o) return;
            var st = document.getElementById('streakFreezeStatus'), btn = document.getElementById('shopBtn-streakFreeze'), pr = document.getElementById('streakFreezePrice');
            var owned = sfFreezeOwnedV159(), stock = sfFreezeStockV159(), full = owned >= SF_FREEZE_MAX_V159;
            o.textContent = 'You own: ' + owned + ' / ' + SF_FREEZE_MAX_V159;
            if (pr) pr.textContent = SF_FREEZE_PRICE_V159 + ' Coins';
            var on = 'w-full py-2 bg-sky-500 hover:bg-sky-600 text-white font-bold rounded-xl text-xs transition-all shadow-md';
            var off = 'w-full py-2 bg-slate-300 dark:bg-slate-700 text-slate-500 font-bold rounded-xl text-xs cursor-not-allowed shadow-md';
            if (full) { if (st) st.textContent = 'You are holding the maximum'; if (btn) { btn.disabled = true; btn.textContent = 'Max Owned'; btn.className = off; } return; }
            if (stock > 0) { if (st) st.textContent = 'In stock: ' + stock + ' · restocks every hour'; if (btn) { btn.disabled = false; btn.textContent = 'Buy Freeze'; btn.className = on; } return; }
            var s = Math.ceil(sfFreezeMsToRestockV159() / 1000), mm = String(Math.floor(s / 60)).padStart(2,'0'), ss = String(s % 60).padStart(2,'0');
            if (st) st.textContent = 'Sold out · restocks in ' + mm + ':' + ss;
            if (btn) { btn.disabled = true; btn.textContent = 'Restocks in ' + mm + ':' + ss; btn.className = off; }
        }
        async function buyStreakFreezeV159(){
            if (window._sfFreezeBusyV159) return;
            window._sfFreezeBusyV159 = true;
            try {
                if (!userProfile) return;
                if (sfFreezeOwnedV159() >= SF_FREEZE_MAX_V159) { if (typeof showToastV092 === 'function') showToastV092('You already hold the maximum of ' + SF_FREEZE_MAX_V159 + ' Freeze Streaks', 'warn'); return; }
                if (sfFreezeStockV159() <= 0) { if (typeof showToastV092 === 'function') showToastV092('Sold out - restocks at the top of the hour', 'warn'); return; }
                if ((userProfile.coins || 0) < SF_FREEZE_PRICE_V159) { alert('Insufficient coins! Need ' + SF_FREEZE_PRICE_V159 + ' coins.'); return; }
                try { await sfShowPurchaseLoading(); } catch (e) {}
                var k = sfFreezeHourKeyV159(), bought = sfFreezeBoughtThisHourV159() + 1;
                userProfile.coins -= SF_FREEZE_PRICE_V159;
                userProfile.streakFreezes = sfFreezeOwnedV159() + 1;
                userProfile.streakFreezeHourKey = k; userProfile.streakFreezeHourCount = bought;
                try { localStorage.setItem(sfFreezeMirrorKeyV159(), JSON.stringify({ k: k, c: bought })); } catch (e) {}
                try { playPurchaseSfx(); } catch (e) {}
                try { updateStats(); } catch (e) {}
                try { var nb = document.getElementById('navStreakDisplay'); if (nb) { nb.classList.remove('sf-fz-pop'); void nb.offsetWidth; nb.classList.add('sf-fz-pop'); setTimeout(function(){ nb.classList.remove('sf-fz-pop'); }, 700); } } catch (e) {}
                sfFreezeShopUIV159();
                try { await saveAccountData(); } catch (e) {}
                try { if (typeof saveUserToServerV092 === 'function') await saveUserToServerV092(); } catch (e) {}
                if (typeof showToastV092 === 'function') showToastV092('❄️ Freeze Streak bought! You own ' + userProfile.streakFreezes, 'success');
            } finally { window._sfFreezeBusyV159 = false; }
        }
        // One freeze protects one missed day. Not enough freezes for the whole gap = streak resets and no freeze is spent.
        function sfFreezeCoverV159(diffDays){
            var missed = diffDays - 1;
            if (missed < 1) return false;
            var owned = sfFreezeOwnedV159();
            if ((userProfile.streak || 0) > 0 && owned >= missed) { userProfile.streakFreezes = owned - missed; return true; }
            return false;
        }
        function sfQueueFreezeSceneV159(){
            var tries = 0;
            (function wait(){
                var a = document.getElementById('appContainer');
                if (a && !a.classList.contains('hidden')) { setTimeout(sfPlayFreezeSceneV159, 350); }
                else if (tries++ < 40) { setTimeout(wait, 150); }
            })();
        }
        function sfPlayFreezeSceneV159(){
            try {
                var old = document.getElementById('sfFreezeSceneV159'); if (old) old.remove();
                var el = document.createElement('div'); el.id = 'sfFreezeSceneV159'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
                el.innerHTML = '<div class="sf-fz-flash"></div><div class="sf-fz-text"><span>❄️</span><span>Your freeze streak protected your streak</span></div>';
                document.body.appendChild(el);
                try { playIceCrackSfx(); } catch (e) {}
                try { updateStats(); } catch (e) {}
                setTimeout(function(){ try { el.remove(); } catch (e) {} }, 3300);
            } catch (e) {}
        }
        // Custom quest countdown
        function sfCqCountdownTextV159(due){
            var ms = Number(due) - Date.now(), over = ms < 0, s = Math.floor(Math.abs(ms) / 1000);
            var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
            var txt = d > 0 ? (d + 'd ' + h + 'h ' + m + 'm ' + sec + 's') : (h > 0 ? (h + 'h ' + m + 'm ' + sec + 's') : (m + 'm ' + sec + 's'));
            return over ? ('⏰ Overdue by ' + txt) : ('⏳ ' + txt + ' left');
        }
        setInterval(function(){
            try {
                document.querySelectorAll('[data-sf-cq-due]').forEach(function(el){
                    var due = Number(el.getAttribute('data-sf-cq-due')); el.textContent = sfCqCountdownTextV159(due);
                    var over = due < Date.now(); el.classList.toggle('text-red-500', over); el.classList.toggle('text-brand-500', !over);
                });
                sfFreezeShopUIV159();
            } catch (e) {}
        }, 1000);

        
/* ===== V1.59: FLOATING QUEST CLOCK (drag, resize, close) ===== */
        var SF_CLK_KEY_V159 = 'studyforge_quest_clock_v159';   // {x, y, w, closed}
        function sfClkLoadV159(){ try { var s = JSON.parse(localStorage.getItem(SF_CLK_KEY_V159) || 'null'); if (s && typeof s === 'object') return s; } catch (e) {} return {}; }
        function sfClkSaveV159(s){ try { localStorage.setItem(SF_CLK_KEY_V159, JSON.stringify(s)); } catch (e) {} }
        function sfClkClampV159(x, y, w, h){ var vw = window.innerWidth, vh = window.innerHeight; return { x: Math.max(4, Math.min(x, vw - w - 4)), y: Math.max(4, Math.min(y, vh - h - 4)) }; }
        // Which quest the clock shows, in order:
        //  1) a STOPPED quest stays pinned (frozen) until it is resumed, snoozed, completed or deleted
        //  2) a quest that just hit zero stays up for 10 minutes so 00:00:00 can be seen and handled
        //  3) otherwise the nearest upcoming quest; 4) if none, the most recently due one
        var SF_CLK_ZERO_HOLD_MS_V159 = 10 * 60000;
        function sfClkPickQuestV159(){
            var list = [];
            try { list = (typeof getCustomQuestsV095 === 'function' ? getCustomQuestsV095() : []).filter(function(q){ return q && !q.done && q.due; }); } catch (e) {}
            if (!list.length) return null;
            var stopped = list.filter(function(q){ return q.clockStopped; }).sort(function(a, b){ return (b.stoppedAt || 0) - (a.stoppedAt || 0); });
            if (stopped.length) return stopped[0];
            var now = Date.now();
            var justZero = list.filter(function(q){ return q.due <= now && now - q.due <= SF_CLK_ZERO_HOLD_MS_V159; }).sort(function(a, b){ return b.due - a.due; });
            if (justZero.length) return justZero[0];
            var upcoming = list.filter(function(q){ return q.due > now; }).sort(function(a, b){ return a.due - b.due; });
            if (upcoming.length) return upcoming[0];
            return list.sort(function(a, b){ return b.due - a.due; })[0];
        }
        // At zero (or past it) the clock shows a blank 00:00:00 instead of counting up.
        function sfClkFmtMsV159(ms){
            if (!(ms >= 1000)) return { over: true, text: '00:00:00' };
            var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
            var p = function(n){ return String(n).padStart(2, '0'); };
            return { over: false, text: (d > 0 ? d + 'd ' : '') + p(h) + ':' + p(m) + ':' + p(sec) };
        }
        function sfClkFormatV159(due){ return sfClkFmtMsV159(Number(due) - Date.now()); }
        function sfClkApplyV159(el){
            var s = sfClkLoadV159(), vw = window.innerWidth;
            var w = Math.max(120, Math.min(s.w || (vw < 600 ? 150 : 180), 360, vw - 8));
            el.style.width = w + 'px'; el.style.fontSize = Math.max(9, w * 0.075) + 'px';
            var h = el.offsetHeight || 90;
            var x = (typeof s.x === 'number') ? s.x : (vw - w - 12), y = (typeof s.y === 'number') ? s.y : 76;
            var c = sfClkClampV159(x, y, w, h); el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
        }
        function sfClkEnsureV159(){
            var el = document.getElementById('sfQuestClockV159'); if (el) return el;
            if (!document.getElementById('sfQuestClockCssV159')) {
                var st = document.createElement('style'); st.id = 'sfQuestClockCssV159';
                st.textContent = '#sfQuestClockV159{position:fixed;z-index:45;left:0;top:0;width:180px;box-sizing:border-box;padding:8px 10px 22px;border-radius:14px;background:rgba(15,23,42,.9);color:#e2e8f0;border:1px solid rgba(148,163,184,.25);box-shadow:0 8px 24px rgba(0,0,0,.35);backdrop-filter:blur(8px);cursor:grab;user-select:none;-webkit-user-select:none;touch-action:none;font-family:var(--app-font,inherit)}'
                    + '#sfQuestClockV159.dragging{cursor:grabbing;opacity:.92}'
                    + '#sfQuestClockV159 .sfqc-bar{display:flex;align-items:center;justify-content:space-between;gap:6px}'
                    + '#sfQuestClockV159 .sfqc-label{font-size:.72em;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#94a3b8}'
                    + '#sfQuestClockV159 .sfqc-close{background:transparent;border:0;color:#94a3b8;font-size:.95em;cursor:pointer;padding:2px 6px;line-height:1;border-radius:6px}'
                    + '#sfQuestClockV159 .sfqc-close:hover{background:rgba(148,163,184,.2);color:#fff}'
                    + '#sfQuestClockV159 .sfqc-title{font-size:.95em;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}'
                    + '#sfQuestClockV159 .sfqc-time{font-size:1.7em;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.15;margin-top:2px;white-space:nowrap;color:#7dd3fc}'
                    + '#sfQuestClockV159.over .sfqc-time{color:#f87171}#sfQuestClockV159.stopped .sfqc-time{color:#94a3b8}'
                    + '@keyframes sfqcBlink{0%{opacity:1}50%{opacity:0}}'
                    + '#sfQuestClockV159.blink .sfqc-time{animation:sfqcBlink 1s step-end infinite}'
                    + '@media (prefers-reduced-motion:reduce){#sfQuestClockV159.blink .sfqc-time{animation:none}}'
                    + '#sfQuestClockV159 .sfqc-sub{font-size:.75em;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
                    + '#sfQuestClockV159 .sfqc-actions{display:flex;gap:6px;margin-top:6px}'
                    + '#sfQuestClockV159 .sfqc-btn{flex:1;min-width:0;font-size:.8em;font-weight:700;padding:5px 4px;border-radius:8px;border:1px solid rgba(148,163,184,.35);background:rgba(148,163,184,.12);color:#e2e8f0;cursor:pointer;white-space:nowrap;touch-action:manipulation}'
                    + '#sfQuestClockV159 .sfqc-btn:hover{background:rgba(148,163,184,.28)}'
                    + '#sfQuestClockV159 .sfqc-stop{color:#fca5a5}#sfQuestClockV159 .sfqc-snooze{color:#7dd3fc}'
                    + '#sfQuestClockV159 .sfqc-resize{position:absolute;right:2px;bottom:2px;width:22px;height:22px;cursor:nwse-resize;touch-action:none;background:linear-gradient(135deg,transparent 55%,rgba(148,163,184,.8) 55%,rgba(148,163,184,.8) 63%,transparent 63%,transparent 73%,rgba(148,163,184,.8) 73%,rgba(148,163,184,.8) 81%,transparent 81%)}';
                document.head.appendChild(st);
            }
            el = document.createElement('div'); el.id = 'sfQuestClockV159'; el.setAttribute('role', 'timer'); el.setAttribute('aria-label', 'Quest countdown clock');
            el.innerHTML = '<div class="sfqc-bar"><span class="sfqc-label">⏳ Quest</span><button type="button" class="sfqc-close" aria-label="Close clock" title="Close">✕</button></div>'
                + '<div class="sfqc-title"></div><div class="sfqc-time">--:--:--</div><div class="sfqc-sub"></div><div class="sfqc-actions"><button type="button" class="sfqc-btn sfqc-stop" title="Stop this timer">⏹ Stop</button><button type="button" class="sfqc-btn sfqc-snooze" title="Snooze">😴 Snooze</button></div><div class="sfqc-resize" title="Drag to resize"></div>';
            el.style.display = 'none';
            document.body.appendChild(el);
            var drag = null;
            el.addEventListener('pointerdown', function(e){
                if (e.button !== undefined && e.button !== 0) return;
                if (e.target.closest && e.target.closest('.sfqc-close, .sfqc-btn')) return;
                var onResize = e.target.closest && e.target.closest('.sfqc-resize');
                drag = onResize ? { mode: 'size', sx: e.clientX, ow: el.offsetWidth, ox: el.offsetLeft }
                                : { mode: 'move', sx: e.clientX, sy: e.clientY, ox: el.offsetLeft, oy: el.offsetTop };
                try { el.setPointerCapture(e.pointerId); } catch (err) {}
                el.classList.add('dragging'); e.preventDefault();
            });
            el.addEventListener('pointermove', function(e){
                if (!drag) return;
                if (drag.mode === 'move') {
                    var c = sfClkClampV159(drag.ox + (e.clientX - drag.sx), drag.oy + (e.clientY - drag.sy), el.offsetWidth, el.offsetHeight);
                    el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
                } else {
                    var nw = Math.max(120, Math.min(360, drag.ow + (e.clientX - drag.sx), window.innerWidth - drag.ox - 4));
                    el.style.width = nw + 'px'; el.style.fontSize = Math.max(9, nw * 0.075) + 'px';
                }
            });
            var end = function(e){
                if (!drag) return; drag = null; el.classList.remove('dragging');
                try { el.releasePointerCapture(e.pointerId); } catch (err) {}
                var s = sfClkLoadV159(); s.x = el.offsetLeft; s.y = el.offsetTop; s.w = el.offsetWidth; sfClkSaveV159(s);
                sfClkApplyV159(el);   // re-clamp: resizing changes the height
            };
            el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
            el.querySelector('.sfqc-close').addEventListener('click', function(ev){
                ev.stopPropagation(); var s = sfClkLoadV159(); s.closed = true; sfClkSaveV159(s); el.style.display = 'none'; sfClkTickV159();
            });
            el.querySelector('.sfqc-stop').addEventListener('click', function(ev){ ev.stopPropagation(); var qid = el.getAttribute('data-qid'); if (el.getAttribute('data-stopped') === '1') sfClkResumeV159(qid); else sfClkStopV159(qid); });
            el.querySelector('.sfqc-snooze').addEventListener('click', function(ev){ ev.stopPropagation(); sfClkSnoozeV159(el.getAttribute('data-qid')); });
            var refit = function(){ if (el.style.display !== 'none') sfClkApplyV159(el); };
            window.addEventListener('resize', refit); window.addEventListener('orientationchange', function(){ setTimeout(refit, 200); });
            return el;
        }
        function sfClkTickV159(){
            try {
                var app = document.getElementById('appContainer');
                var loggedIn = !!(app && !app.classList.contains('hidden'));
                var s = sfClkLoadV159(), q = loggedIn ? sfClkPickQuestV159() : null;
                var el = document.getElementById('sfQuestClockV159');
                var btn = document.getElementById('sfClkShowBtnV159');
                if (btn) btn.textContent = (s.closed || !q) ? '⏱ Show clock' : '⏱ Hide clock';
                if (!q || s.closed) { if (el) el.style.display = 'none'; return; }
                el = sfClkEnsureV159();
                if (el.style.display === 'none') { el.style.display = 'block'; sfClkApplyV159(el); }
                var stopped = !!q.clockStopped;
                var f = stopped ? sfClkFmtMsV159(q.stoppedRemain || 0) : sfClkFormatV159(q.due);   // stopped = frozen display
                el.querySelector('.sfqc-title').textContent = q.title || 'Quest';
                el.querySelector('.sfqc-time').textContent = f.text;
                el.querySelector('.sfqc-sub').textContent = stopped ? '⏹ Stopped' : (f.over ? "Time's up" : ('Due ' + new Date(q.due).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })));
                el.classList.toggle('over', f.over && !stopped); el.classList.toggle('stopped', stopped);
                // At zero: red 00:00:00 -> blank -> red ... (1 flip per 0.5s) for the hold window, then solid red
                el.classList.toggle('blink', f.over && !stopped && (Date.now() - q.due) <= SF_CLK_ZERO_HOLD_MS_V159);
                var stb = el.querySelector('.sfqc-stop'); if (stb) { stb.textContent = stopped ? '▶ Resume' : '⏹ Stop'; stb.title = stopped ? 'Resume this timer' : 'Stop this timer'; }
                el.setAttribute('data-stopped', stopped ? '1' : '0');
                el.setAttribute('data-qid', q.id); var sbn = el.querySelector('.sfqc-snooze'); if (sbn) sbn.title = 'Snooze ' + (q.snoozeMin || 30) + ' minutes';
            } catch (e) {}
        }
        function sfClkOpenV159(){ var s = sfClkLoadV159(); s.closed = false; sfClkSaveV159(s); sfClkTickV159(); }
        function sfClkToggleV159(){
            if (!sfClkPickQuestV159()) { if (typeof showToastV092 === 'function') showToastV092('No running quest timers. Create a quest, or tap Resume on a stopped one.', 'warn'); return; }
            var s = sfClkLoadV159(); s.closed = !s.closed; sfClkSaveV159(s); sfClkTickV159();
        }
        // Stop = freeze this quest's timer on the clock (the clock stays open). The quest stays unfinished, no coins.
        // Resume or Snooze brings it back; its due alert is silenced while stopped.
        function sfClkStopV159(id){
            try {
                var list = getCustomQuestsV095(); var q = list.find(function(x){ return x.id === id; });
                if (!q || q.done || q.clockStopped) return;
                q.clockStopped = true; q.notified = true;   // notified=true silences the due alert for this quest
                q.stoppedAt = Date.now(); q.stoppedRemain = Math.max(0, q.due - Date.now());
                saveCustomQuestsV095(list); try { sfSaveCustomQuestToCloudV096(q); } catch (e) {}
                try { renderCustomQuestsV095(); } catch (e) {}
                sfClkTickV159();
                if (typeof showToastV092 === 'function') showToastV092('Timer stopped. Tap Resume to continue.', 'warn');
            } catch (e) {}
        }
        // Resume continues toward the ORIGINAL due time (the deadline is not pushed back; use Snooze for that).
        function sfClkResumeV159(id){
            try {
                var list = getCustomQuestsV095(); var q = list.find(function(x){ return x.id === id; });
                if (!q || q.done) return;
                q.clockStopped = false; delete q.stoppedAt; delete q.stoppedRemain;
                q.notified = (Date.now() >= q.due);   // already overdue -> do not re-alert instantly
                saveCustomQuestsV095(list); try { sfSaveCustomQuestToCloudV096(q); } catch (e) {}
                try { renderCustomQuestsV095(); } catch (e) {}
                sfClkOpenV159();
                if (typeof showToastV092 === 'function') showToastV092('Timer resumed', 'success');
            } catch (e) {}
        }
        // Snooze = the quest's own snooze (due time becomes now + its snooze minutes)
        function sfClkSnoozeV159(id){
            try {
                var list = getCustomQuestsV095(); var q = list.find(function(x){ return x.id === id; });
                if (!q || q.done) return;
                q.clockStopped = false; saveCustomQuestsV095(list);
                snoozeCustomQuestV095(id);
                sfClkTickV159();
            } catch (e) {}
        }
        setInterval(sfClkTickV159, 1000);

        
function checkAndVerifyStreak() {
            if (!userProfile.lastGameDate) return;
            const today = new Date().toDateString();
            const lastDate = new Date(userProfile.lastGameDate).toDateString();
            if (today !== lastDate) {
                const diffTime = Math.abs(new Date(today) - new Date(lastDate));
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                if (diffDays > 1) {
                    if (sfFreezeCoverV159(diffDays)) {
                        // Freeze Streak used: bridge the missed day(s) so studying today continues the streak
                        userProfile.lastGameDate = new Date(Date.now() - 86400000).toISOString();
                        saveAccountData();
                        sfQueueFreezeSceneV159();
                    } else { userProfile.streak = 0; saveAccountData(); }
                }
            }
        }

        function registerGameCompletionStreak() {
            const today = new Date().toDateString();
            if (userProfile.lastGameDate) {
                const lastDate = new Date(userProfile.lastGameDate).toDateString();
                const diffTime = Math.abs(new Date(today) - new Date(lastDate));
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                if (diffDays === 1) userProfile.streak += 1;
                else if (diffDays > 1) { if (sfFreezeCoverV159(diffDays)) { userProfile.streak += 1; sfQueueFreezeSceneV159(); } else userProfile.streak = 1; }
            } else { userProfile.streak = 1; }
            userProfile.lastGameDate = new Date().toISOString();
            updateStats();
        }

        function setWordMode(mode) {
            wordGameMode = mode;
            ['easy', 'normal', 'hard'].forEach(m => {
                const btn = document.getElementById(`modeBtn-${m}`);
                if (m === mode) btn.className = "py-2.5 rounded-xl border border-brand-500 bg-brand-500 text-white font-bold text-xs transition-all";
                else btn.className = "py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-xs transition-all hover:border-brand-500";
            });
        }

        async function startWordGame() {
            if (!sfHasAnyAiKeyV126()) {
                alert("Add an AI API key (Gemini, OpenAI, Groq or Claude) in Settings first!");
                openSettingsModal();
                return;
            }

            document.getElementById('wordGameSetup').classList.add('hidden');
            document.getElementById('wordGameResult').classList.add('hidden');
            document.getElementById('wordGamePlay').classList.add('hidden');
            document.getElementById('wordGameLoading').classList.remove('hidden');
            try { var _wgl = document.querySelector('#wordGameLoading p'); if (_wgl) _wgl.textContent = 'The AI (' + sfNextModelLabelV126() + ') is thinking of a word...'; } catch (_) {}

            try {
                let difficultyGuide = "";
                if (wordGameMode === 'easy') {
                    difficultyGuide = "Easy difficulty: a common everyday word that is 4 to 6 letters long. Use simple, well-known vocabulary suitable for beginners.";
                } else if (wordGameMode === 'normal') {
                    difficultyGuide = "Normal difficulty: a moderately challenging word that is 6 to 9 letters long. Use intermediate vocabulary that requires some thought.";
                } else {
                    difficultyGuide = "Hard difficulty: an obscure, advanced, or rare English word that is 8 to 14 letters long. Use sophisticated vocabulary.";
                }

                const prompt = `Generate exactly one English word for a "Guess the Word" vocabulary game.
${difficultyGuide}

Requirements:
- The word must contain ONLY uppercase letters A-Z (no spaces, hyphens, numbers, or punctuation).
- Provide a clear, helpful clue/definition that does not directly reveal the word.
- Return ONLY a valid JSON object in this exact format with no markdown, no code fences, and no extra text:
{"word": "EXAMPLE", "clue": "A short definition or clue for the word."}

Do not include any other text.`;

                const res = await callGeminiApi(prompt, null, null, { requireJson: true });
                let data = parseAiJson(res.text);
                if (data && (data.notMath === true || (Array.isArray(data) && data[0] && data[0].notMath))) {
                  document.getElementById('hwLoadingSection').classList.add('hidden');
                  if (typeof showToastV092 === 'function') showToastV092('Math Breaker only works for math.', 'error');
                  else alert('Math Breaker only works for math.');
                  resetMathBreakerHelper();
                  return;
                }
                // Handle if AI returned an array by mistake
                if (Array.isArray(data)) data = data[0];
                if (!data || !data.word || !data.clue) {
                    throw new Error("Invalid response from AI");
                }

                let word = String(data.word).toUpperCase().replace(/[^A-Z]/g, '');
                if (word.length < 3 || word.length > 20) {
                    throw new Error("Generated word has invalid length");
                }

                wordGameCurrent = { word, clue: String(data.clue).trim() };
                wordGameGuessed = [];
                wordGameAttemptsLeft = wordGameMode === 'easy' ? 8 : (wordGameMode === 'normal' ? 6 : 4);

                document.getElementById('wordGameModeBadge').textContent = `Mode: ${wordGameMode.toUpperCase()}`;
                document.getElementById('wordGameClue').textContent = wordGameCurrent.clue;
                updateWordGameBlanks();

                document.getElementById('wordGameLoading').classList.add('hidden');
                document.getElementById('wordGamePlay').classList.remove('hidden');
            } catch (err) {
                console.error(err);
                alert("Failed to generate word with Gemini: " + (err.message || err));
                document.getElementById('wordGameLoading').classList.add('hidden');
                document.getElementById('wordGameSetup').classList.remove('hidden');
            }
        }

        function updateWordGameBlanks() {
            let displayStr = '';
            let complete = true;
            for (let char of wordGameCurrent.word) {
                if (wordGameGuessed.includes(char)) displayStr += char + ' ';
                else { displayStr += '_ '; complete = false; }
            }
            document.getElementById('wordGameBlanks').textContent = displayStr.trim();
            document.getElementById('wordGameAttemptsBadge').textContent = `Attempts Left: ${wordGameAttemptsLeft}`;
            document.getElementById('wordGameGuessedLetters').textContent = `Guessed: ${wordGameGuessed.join(', ') || 'None'}`;

            if (complete) endWordGame(true);
            else if (wordGameAttemptsLeft <= 0) endWordGame(false);
        }

        function submitWordGuessLetter() {
            const input = document.getElementById('wordGuessInput');
            const val = input.value.trim().toUpperCase();
            input.value = '';
            if (!val || val.length !== 1 || !/[A-Z]/.test(val)) return;
            if (wordGameGuessed.includes(val)) return;
            wordGameGuessed.push(val);
            if (!wordGameCurrent.word.includes(val)) wordGameAttemptsLeft--;
            updateWordGameBlanks();
        }

        async function endWordGame(won) {
            document.getElementById('wordGamePlay').classList.add('hidden');
            document.getElementById('wordGameResult').classList.remove('hidden');

            const resultTitle = document.getElementById('wordGameResultTitle');
            const xpText = document.getElementById('wordGameXpEarned');
            const iconBox = document.getElementById('wordGameResultIconBox');
            const icon = document.getElementById('wordGameResultIcon');

            if (won) {
                resultTitle.textContent = "You Won!";
                iconBox.className = "w-16 h-16 bg-emerald-500/20 text-emerald-500 rounded-3xl mx-auto flex items-center justify-center text-2xl";
                icon.className = "fa-solid fa-trophy";

                let earned = wordGameMode === 'hard' ? 100 : (wordGameMode === 'normal' ? 60 : 30);
                xpText.textContent = `+${earned} Coins & +${earned} XP Earned`;

                userProfile.xp += earned;
                userProfile.coins += earned;

                await saveAccountData();
                registerGameCompletionStreak();

                playCoinsSfx();
                playQuizResultMusic(true);
                triggerFnfBanner('win');
                if (typeof recordGameWin === 'function') recordGameWin('wordgame', wordGameMode === 'hard');
            } else {
                resultTitle.textContent = "You Lost!";
                iconBox.className = "w-16 h-16 bg-red-500/20 text-red-500 rounded-3xl mx-auto flex items-center justify-center text-2xl";
                icon.className = "fa-solid fa-skull text-red-500";
                xpText.textContent = "No Rewards Earned.";

                playQuizResultMusic(false);
                triggerFnfBanner('lose');
            }

            document.getElementById('wordGameCorrectWordReveal').textContent = `Word: ${wordGameCurrent.word}`;
            updateStats();
        }

        function resetWordGame() {
            hideFnfBanner();
            if (currentResultAudio) {
                currentResultAudio.pause();
                currentResultAudio.currentTime = 0;
            }
            document.getElementById('wordGameResult').classList.add('hidden');
            document.getElementById('wordGameLoading').classList.add('hidden');
            document.getElementById('wordGamePlay').classList.add('hidden');
            document.getElementById('wordGameSetup').classList.remove('hidden');
        }

        async function handleGeneralMaterialUpload(event) {
            const files = event.target.files;
            if (!files.length) return;

            window._sfOcrDoneInBatch = 0; window._sfFailedUploads = [];
            // Dedup: hashes of images already scanned in THIS batch.
            // (Added after success only — if the 1st copy fails, the 2nd copy still gets a chance.)
            window._sfBatchHashes = new Set();
            if (!openAiKey && !groqKey && !claudeKey) console.warn('SF: No OpenAI, Groq or Claude key saved — Gemini-only mode.');
            // Hashes of images already saved in an EARLIER batch (loaded from your saved materials).
            const _sfExistingHashes = new Set((typeof materials !== 'undefined' ? materials : []).map(m => m._sfHash).filter(Boolean));
            const listContainer = document.getElementById('materialListContainer');
            const originalHtml = listContainer.innerHTML;
            if (!openAiKey && !groqKey && !claudeKey) { try { listContainer.innerHTML = `<p class="text-xs text-amber-600 col-span-2 font-semibold">Note: No backup keys (OpenAI/Groq) saved — running Gemini-only. Paste them in Settings to enable fallback.</p>`; } catch(e){} }

            // Soft check against 100 MB limit
            try {
                if (navigator.storage && navigator.storage.estimate) {
                    const est = await navigator.storage.estimate();
                    const used = est.usage || 0;
                    const totalNew = Array.from(files).reduce((s, f) => s + (f.size || 0), 0);
                    if (used + totalNew > 100 * 1024 * 1024) {
                        alert("This upload would exceed the 100 MB storage limit. Please delete some materials first.");
                        event.target.value = '';
                        return;
                    }
                }
            } catch (e) { /* ignore */ }

            for (const file of files) {
                const fileName = file.name.toLowerCase();
                const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|tiff?)$/i.test(fileName);
                const isDocx = fileName.endsWith('.docx');
                const isPdf = fileName.endsWith('.pdf');
                 const isAudioVideo = (typeof isAudioVideoFileV092 === 'function' ? isAudioVideoFileV092(file) : false);
                 const isPptx = fileName.endsWith('.pptx');
                 const isXlsx = fileName.endsWith('.xlsx') || fileName.endsWith('.xls');
                 const isDoc = fileName.endsWith('.doc');

                try {
                    if (isImage) {
                        if (!sfHasAnyAiKeyV126()) {
                            alert("Image OCR requires an API Key — Gemini or OpenAI. Please set one in Settings first.");
                            openSettingsModal();
                            continue;
                        }
                        // --- DEDUP: same image twice = scan once, skip the 2nd copy ---
                        // Hash = SHA-256 of the file bytes, so it works even if you
                        // renamed the file. Different image = different hash = scanned normally.
                        let _sfHash = '';
                        try {
                            const _buf = await file.arrayBuffer();
                            const _digest = await crypto.subtle.digest('SHA-256', _buf);
                            _sfHash = Array.from(new Uint8Array(_digest)).map(b => b.toString(16).padStart(2, '0')).join('');
                        } catch (e) { _sfHash = file.name + '|' + file.size + '|' + file.lastModified; }
                        if (window._sfBatchHashes.has(_sfHash)) {
                            listContainer.innerHTML = `<p class="text-xs text-slate-400 col-span-2 font-semibold">Skipped duplicate in this upload: "${sfEscV117(file.name)}" — already scanned above, not scanned again.</p>`;
                            await new Promise(r => setTimeout(r, 600));
                            continue;
                        }
                        if (_sfHash && _sfExistingHashes.has(_sfHash)) {
                            listContainer.innerHTML = `<p class="text-xs text-slate-400 col-span-2 font-semibold">Skipped duplicate: "${sfEscV117(file.name)}" — this exact image is already saved in your materials.</p>`;
                            await new Promise(r => setTimeout(r, 600));
                            continue;
                        }
                        // --- Batch pacing: NO 8-image limit in the app, but Gemini free ---
                        // tier is ~10 requests/minute. 1.2s pacing = ~50 req/min = 429 after
                        // ~8 images. 6s pacing = 10 req/min = stays under the limit.
                        if (typeof window._sfOcrLastCallAt === 'number') {
                            const _wait = 6000 - (Date.now() - window._sfOcrLastCallAt);
                            if (_wait > 0) await new Promise(r => setTimeout(r, _wait));
                        }
                        // Chunk pause: after every 5 OCR images, rest 45s so the
                        // per-minute quota fully resets before the next chunk.
                        // This is why 11 now works: 5 + pause + 5 + pause + 1.
                        if (window._sfOcrDoneInBatch >= 5 && Array.from(files).indexOf(file) < files.length - 1) {
                            window._sfOcrDoneInBatch = 0;
                            for (let _s = 45; _s > 0; _s--) {
                                listContainer.innerHTML = `<p class="text-xs text-amber-500 col-span-2 font-semibold">Quota rest — scanned 5, pausing ${_s}s so Gemini doesn't block the rest...</p>`;
                                await new Promise(r => setTimeout(r, 1000));
                            }
                        }
                        if (typeof window._sfOcrDoneInBatch !== 'number') window._sfOcrDoneInBatch = 0;
                        const _totalFiles = files.length;
                        const _fileIndex = Array.from(files).indexOf(file) + 1;
                        let ocrText = '';
                        let lastOcrErr = null;
                        // Max 3 attempts, but ONLY for transient errors, with real backoff.
                        // 429/timeout: 2s -> 6s -> 15s. Empty text is NOT retried.
                        const maxOcrTries = 3;
                        const backoffs = [15000, 30000, 60000]; // 429 = wait 15s -> 30s -> 60s
                        for (let tryNum = 1; tryNum <= maxOcrTries; tryNum++) {
                            listContainer.innerHTML = `<p class="text-xs text-brand-500 col-span-2 font-semibold"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Running OCR ${_fileIndex}/${_totalFiles} — "${sfEscV117(file.name)}"${tryNum > 1 ? ' (retry ' + tryNum + '/' + maxOcrTries + ')' : ''}...</p>`;
                            try {
                                window._sfOcrLastCallAt = Date.now();
                                ocrText = await extractTextFromImage(file);
                                if (ocrText && ocrText.length >= 2) break;
                                lastOcrErr = new Error('No readable text found');
                                break; // empty = not transient, do not re-send same image
                            } catch (ocrErr) {
                                lastOcrErr = ocrErr;
                                const emsg = String(ocrErr.message || '').toLowerCase();
                                if (emsg.includes('401') || emsg.includes('403') || emsg.includes('api key') || emsg.includes('permission') || emsg.includes('invalid api') || emsg.includes('400') || emsg.includes('404')) {
                                    throw ocrErr;
                                }
                                const isTransient = emsg.includes('timeout') || emsg.includes('timed out') || emsg.includes('429') || emsg.includes('500') || emsg.includes('502') || emsg.includes('503') || emsg.includes('network') || emsg.includes('fetch') || emsg.includes('failed to fetch') || emsg.includes('overloaded') || emsg.includes('resource exhausted');
                                if (isTransient && tryNum < maxOcrTries) {
                                    const waitMs = backoffs[tryNum - 1] || 15000;
                                    listContainer.innerHTML = `<p class="text-xs text-amber-500 col-span-2 font-semibold">Gemini is busy / rate-limited on "${sfEscV117(file.name)}". Waiting ${Math.round(waitMs/1000)}s before retry ${tryNum + 1}/${maxOcrTries}...</p>`;
                                    await new Promise(r => setTimeout(r, waitMs));
                                    continue;
                                }
                                throw ocrErr;
                            }
                        }
                        if (!ocrText || ocrText.length < 2) {
                            throw lastOcrErr || new Error('No readable text found');
                        }
                        window._sfOcrDoneInBatch = (window._sfOcrDoneInBatch || 0) + 1;
                        if (_sfHash) { window._sfBatchHashes.add(_sfHash); _sfExistingHashes.add(_sfHash); }
                        await db.materials.add({
                            username: currentUser,
                            name: file.name + " (OCR)",
                            size: (file.size / 1024).toFixed(1) + ' KB',
                            content: ocrText,
                            _sfHash: _sfHash || null
                        });
                    } else if (isDocx) {
                        const arrayBuffer = await file.arrayBuffer();
                        const result = await mammoth.extractRawText({ arrayBuffer });
                        if (!result.value || result.value.trim().length < 2) throw new Error('No text found in this DOCX');
                        await db.materials.add({
                            username: currentUser,
                            name: file.name,
                            size: (file.size / 1024).toFixed(1) + ' KB',
                            content: result.value
                        });
                    } else if (isDoc) {
                        listContainer.innerHTML = `<p class="text-xs text-brand-500 col-span-2 font-semibold"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Extracting DOC "${sfEscV117(file.name)}"...</p>`;
                        const docText = await extractTextFromDOC(file);
                        await db.materials.add({
                            username: currentUser,
                            name: file.name + " (DOC)",
                            size: (file.size / 1024).toFixed(1) + ' KB',
                            content: docText
                        });
                    } else if (isPdf) {
                        listContainer.innerHTML = `<p class="text-xs text-brand-500 col-span-2 font-semibold"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Extracting PDF "${sfEscV117(file.name)}" (${file.size} bytes)...</p>`;
                        const pdfText = await extractTextFromPDF(file);
                        await db.materials.add({
                            username: currentUser,
                            name: file.name + " (PDF)",
                            size: (file.size / 1024).toFixed(1) + ' KB',
                            content: pdfText
                        });
                    } else if (isPptx) {
                         listContainer.innerHTML = `<p class="text-xs text-brand-500 col-span-2 font-semibold"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Extracting PPTX "${sfEscV117(file.name)}"...</p>`;
                         const pptxText = await extractTextFromPPTX(file);
                         if (!pptxText || pptxText.length < 2) { alert(`No text found in PPTX: ${sfEscV117(file.name)}`); listContainer.innerHTML = originalHtml; continue; }
                         await db.materials.add({ username: currentUser, name: file.name + " (PPTX)", size: (file.size / 1024).toFixed(1) + ' KB', content: pptxText });
                         materials = await db.materials.where('username').equals(currentUser).toArray(); renderMaterials(); continue;
                     } else if (isXlsx) {
                         listContainer.innerHTML = `<p class="text-xs text-brand-500 col-span-2 font-semibold"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Extracting XLSX "${sfEscV117(file.name)}"...</p>`;
                         const xlsxText = await extractTextFromXLSX(file);
                         if (!xlsxText || xlsxText.length < 2) { alert(`No text found in XLSX: ${sfEscV117(file.name)}`); listContainer.innerHTML = originalHtml; continue; }
                         await db.materials.add({ username: currentUser, name: file.name + " (XLSX)", size: (file.size / 1024).toFixed(1) + ' KB', content: xlsxText });
                         materials = await db.materials.where('username').equals(currentUser).toArray(); renderMaterials(); continue;
                     } else if (isAudioVideo) {
                        if (!apiKey) { alert("Audio/Video transcription requires a Gemini API Key. Please set it in Settings first."); openSettingsModal(); listContainer.innerHTML = originalHtml; continue; }
                        if (file.size > 14 * 1024 * 1024) { alert("Audio/Video file too large for Gemini inline transcription (max ~14 MB). Please trim / split to under 14 MB, or use TranscriptMagic for YouTube."); listContainer.innerHTML = originalHtml; continue; }
                        listContainer.innerHTML = `<p class="text-xs text-brand-500 col-span-2 font-semibold"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Transcribing "${sfEscV117(file.name)}" with Gemini...</p>`;
                        const transcript = await extractTextFromAudioVideo(file);
                        if (!transcript || transcript.length < 2) { alert(`No speech found in: ${sfEscV117(file.name)}`); listContainer.innerHTML = originalHtml; continue; }
                        await db.materials.add({ username: currentUser, name: file.name + " (Transcript)", size: (file.size / 1024).toFixed(1) + ' KB', content: transcript });
                        materials = await db.materials.where('username').equals(currentUser).toArray(); renderMaterials(); continue;
                    } else {
                        // Plain text / other
                        const textContent = await file.text();
                        await db.materials.add({
                            username: currentUser,
                            name: file.name,
                            size: (file.size / 1024).toFixed(1) + ' KB',
                            content: textContent
                        });
                    }

                    materials = await db.materials.where('username').equals(currentUser).toArray();
                    renderMaterials();
                } catch (err) {
                    const msg = String(err.message || err || '').toLowerCase();
                    let userMsg = `Failed to process "${file.name}": ${err.message}`;
                    if (msg.includes('failed to fetch') || msg.includes('network') || msg.includes('timed out') || msg.includes('timeout') || msg.includes('abort')) {
                        userMsg = `Internet / connection error while processing "${file.name}". Check your connection or ad blockers.`;
                    } else if (msg.includes('401') || msg.includes('403') || msg.includes('api key') || msg.includes('permission') || msg.includes('invalid api') || msg.includes('unauthenticated')) {
                        userMsg = `API key error while processing "${file.name}". Check your Gemini API key in Settings.`;
                    }
                    // Browser storage (IndexedDB) failures are not API/rate-limit problems: say so clearly.
                    let _failMsg = err.message || String(err);
                    if (/backing store|indexeddb|quotaexceeded|databaseclosed|unknownerror/i.test(String(err && err.name) + ' ' + _failMsg)) {
                        _failMsg = "Your browser could not save to its storage (not an AI/API problem). Free up phone storage, close other tabs or restart the browser, then re-upload this file.";
                        userMsg = `Could not save "${file.name}": ${_failMsg}`;
                    }
                    // Collect failures instead of alert() per file: 3 alerts in a row
                    // made it look like the whole batch died. Show ONE summary at the end.
                    window._sfFailedUploads = window._sfFailedUploads || [];
                    window._sfFailedUploads.push({ name: file.name, error: _failMsg });
                    // Keep the error visible in the list instead of instantly resetting
                    listContainer.innerHTML = `<p class="text-xs text-red-500 col-span-2 font-semibold">${sfEscV117(userMsg)}</p>`;
                    setTimeout(() => { renderMaterials(); }, 4000);
                }
            }
            // Batch summary: if some images failed, tell the user exactly which ones
            // so they can re-upload ONLY those — not all 11 again.
            if (window._sfFailedUploads && window._sfFailedUploads.length) {
                const _failed = window._sfFailedUploads.splice(0);
                const _trace = window._sfLastAiTrace ? ('\n\nLast attempt trace — Gemini: ' + window._sfLastAiTrace.gemini + ' | OpenAI: ' + window._sfLastAiTrace.openai + ' | Groq: ' + (window._sfLastAiTrace.groq || 'n/a') + ' | Claude: ' + (window._sfLastAiTrace.claude || 'n/a')) : '';
                const _names = _failed.map(f => '• ' + f.name + ' — ' + f.error).join('\n');
                const _ok = files.length - _failed.length;
                listContainer.innerHTML = `<p class="text-xs text-amber-600 col-span-2 font-semibold">Done: ${_ok}/${files.length} saved. Failed: ${sfEscV117(_failed.map(f => f.name).join(', '))}. Re-upload just the failed ones — no need to redo the rest.</p>`;
                alert(`Done: ${_ok}/${files.length} files saved.\n\nThese failed (usually Gemini rate limit — wait ~1 minute, then re-upload ONLY these):\n${_names}${_trace}`);
                setTimeout(() => { renderMaterials(); }, 6000);
            }
            // Reset file input so the same file can be re-selected later
            event.target.value = '';
        }

        async function renderMaterials() {
            const container = document.getElementById('materialListContainer');
            if (materials.length === 0) { 
                container.innerHTML = `<p class="text-xs text-slate-400 col-span-2">No materials uploaded yet.</p>`; 
                updateStorageUsage();
                return; 
            }
            container.innerHTML = materials.map(m => `
                <div class="glass-panel p-4 rounded-2xl flex items-center justify-between shadow-md">
                    <div class="flex items-center space-x-3 overflow-hidden">
                        <div class="w-10 h-10 rounded-xl bg-brand-500/20 text-brand-500 flex items-center justify-center flex-shrink-0"><i class="fa-solid fa-file-lines"></i></div>
                        <div class="overflow-hidden"><h4 class="font-bold text-xs truncate">${sfEscV117(m.name)}</h4><p class="text-[10px] text-slate-400">${sfEscV117(m.size)}</p></div>
                    </div>
                    <div class="flex items-center flex-shrink-0">
                        <button onclick="viewMaterial(${sfIdV117(m.id)})" title="View content" class="text-slate-400 hover:text-brand-500 text-xs px-2 py-1 flex items-center space-x-1"><i class="fa-solid fa-eye"></i><span class="font-semibold">View</span></button>
                        <button onclick="removeMaterial(${sfIdV117(m.id)})" title="Delete" class="text-slate-400 hover:text-red-500 text-xs px-2 py-1"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
            `).join('');
            updateStorageUsage();
        }

        // ---- View material content (read-only popup) ----
        function closeMaterialViewer() {
            const el = document.getElementById('materialViewerModal');
            if (el) el.remove();
            document.removeEventListener('keydown', window._sfMatViewEsc);
        }

        async function viewMaterial(id) {
            let m = (typeof materials !== 'undefined' ? materials : []).find(x => x.id === id);
            if (!m) { try { m = await db.materials.get(id); } catch (e) {} }
            if (!m) { alert('Material not found.'); return; }
            closeMaterialViewer();
            const text = (m.content == null || String(m.content).trim() === '') ? '(This material has no readable text content.)' : String(m.content);
            const wordCount = String(m.content || '').trim() ? String(m.content).trim().split(/\s+/).length : 0;
            const wrap = document.createElement('div');
            wrap.id = 'materialViewerModal';
            wrap.className = 'fixed inset-0 z-[10002] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4';
            wrap.setAttribute('style', 'position:fixed;inset:0;');
            wrap.onclick = (e) => { if (e.target === wrap) closeMaterialViewer(); };
            wrap.innerHTML = `
                <div class="glass-panel bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-3xl flex flex-col" style="max-height:88vh;">
                    <div class="flex items-start justify-between gap-3 p-4 border-b border-slate-200 dark:border-slate-700">
                        <div class="overflow-hidden">
                            <h3 class="font-bold text-sm truncate">${sfEscV117(m.name)}</h3>
                            <p class="text-[10px] text-slate-400">${sfEscV117(m.size || '')} · ${wordCount} words</p>
                        </div>
                        <div class="flex items-center gap-2 flex-shrink-0">
                            <button id="materialViewerCopyBtn" class="px-3 py-1.5 rounded-xl border text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"><i class="fa-solid fa-copy mr-1"></i>Copy</button>
                            <button onclick="closeMaterialViewer()" class="px-3 py-1.5 rounded-xl bg-brand-500 text-white text-xs font-bold">✕ Close</button>
                        </div>
                    </div>
                    <div class="p-4 overflow-y-auto">
                        <pre class="whitespace-pre-wrap break-words text-xs leading-relaxed" style="font-family:inherit;">${sfEscV117(text)}</pre>
                    </div>
                </div>`;
            document.body.appendChild(wrap);
            const copyBtn = document.getElementById('materialViewerCopyBtn');
            if (copyBtn) copyBtn.onclick = async () => {
                try { await navigator.clipboard.writeText(String(m.content || '')); copyBtn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>Copied'; }
                catch (e) { copyBtn.textContent = 'Copy failed'; }
                setTimeout(() => { if (copyBtn.isConnected) copyBtn.innerHTML = '<i class="fa-solid fa-copy mr-1"></i>Copy'; }, 1500);
            };
            window._sfMatViewEsc = (e) => { if (e.key === 'Escape') closeMaterialViewer(); };
            document.addEventListener('keydown', window._sfMatViewEsc);
        }

        async function removeMaterial(id) {
            await db.materials.delete(id);
            materials = await db.materials.where('username').equals(currentUser).toArray();
            renderMaterials();
        }

        function renderDecks() {
            const grid = document.getElementById('deckGrid');
            if (decks.length === 0) {
                grid.innerHTML = `<p class="text-xs text-slate-400 col-span-3">No flashcard decks available. Click "Generate AI Deck" to create one!</p>`;
                // decks count removed from overview
                return;
            }

            grid.innerHTML = decks.map((d, idx) => `
                <div class="glass-panel p-6 rounded-2xl flex flex-col justify-between space-y-4 shadow-xl relative group">
                    <div>
                        <div class="flex items-center justify-between mb-2">
                            <span class="px-2.5 py-0.5 bg-brand-500/20 text-brand-500 text-[10px] font-bold rounded-full">${d.cards.length} Cards</span>
                            <button onclick="removeDeck(${sfIdV117(d.id)})" class="text-slate-400 hover:text-red-500 text-xs transition-colors p-1" title="Delete Deck">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        </div>
                        <h3 class="font-bold text-base mb-1">${sfEscV117(d.title)}</h3>
                        <p class="text-xs text-slate-400">${sfEscV117(d.desc)}</p>
                    </div>
                    <button onclick="openReviewDeck(${idx})" class="w-full py-2.5 bg-brand-500/20 hover:bg-brand-500 hover:text-white text-brand-500 font-semibold rounded-xl text-xs transition-all">Review Deck</button>
                </div>
            `).join('');
            // decks count removed from overview
        }

        async function removeDeck(id) {
            if (!confirm("Are you sure you want to delete this deck?")) return;
            await db.decks.delete(id);
            decks = await db.decks.where('username').equals(currentUser).toArray();
            renderDecks();
            updateStats();
        }

        async function handleMathBreakerUpload(event) {
            const file = event.target.files[0];
            if (!file) return;
            if (!sfHasAnyAiKeyV126()) { alert("Add an AI API key (Gemini, OpenAI, Groq or Claude) in Settings first!"); openSettingsModal(); return; }

            document.getElementById('hwUploadSection').classList.add('hidden');
            document.getElementById('hwLoadingSection').classList.remove('hidden');

            const fileName = file.name.toLowerCase();
            const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|tiff?)$/i.test(fileName);
            const isDocx = fileName.endsWith('.docx');
            const isPdf = fileName.endsWith('.pdf');
                 const isAudioVideo = (typeof isAudioVideoFileV092 === 'function' ? isAudioVideoFileV092(file) : false);
                 const isPptx = fileName.endsWith('.pptx');
                 const isXlsx = fileName.endsWith('.xlsx') || fileName.endsWith('.xls');
                 const isDoc = fileName.endsWith('.doc');

            try {
                let textContent = '';
                if (isImage) {
                    textContent = await extractTextFromImage(file);
                    if (!textContent || textContent.length < 2) {
                        throw new Error("No readable text found in the homework image.");
                    }
                } else if (isDocx) {
                    const arrayBuffer = await file.arrayBuffer();
                    const result = await mammoth.extractRawText({ arrayBuffer });
                    textContent = result.value;
                } else if (isDoc) {
                    textContent = await extractTextFromDOC(file);
                } else if (isPdf) {
                    textContent = await extractTextFromPDF(file);
                } else if (isPptx) {
                    textContent = await extractTextFromPPTX(file);
                } else if (isXlsx) {
                    textContent = await extractTextFromXLSX(file);
                } else if (isAudioVideo) {
                    if (file.size > 14 * 1024 * 1024) { throw new Error("Audio/Video file too large for Gemini inline transcription (max ~14 MB). Please trim / split to under 14 MB."); }
                    textContent = await extractTextFromAudioVideo(file);
                } else {
                    textContent = await file.text();
                }
                await processMathBreakerText(textContent);
            } catch (err) {
                alert("Error processing homework: " + err.message);
                resetMathBreakerHelper();
            }
            event.target.value = '';
        }

        async function processMathBreakerText(textContent) {
            try {
                const prompt = `You are Math Breaker. You ONLY work for MATH problems. If NOT math, return EXACTLY: {"notMath": true} and do NOT solve. If IS math, solve step-by-step. Read the following math problem text carefully. Find every question and any answer that is already provided.

Return ONLY a valid JSON array of objects. Each object must have these exact keys:
- "question": the full question text (clean, without options mixed in)
- "type": either "multiple-choice" or "written"
- "options": array of option strings if multiple-choice, otherwise null
- "answer": the correct answer if it is already in the document (the letter or the full text), otherwise null

Rules:
- If the document has answer choices (A, B, C, D, etc.), set type to "multiple-choice" and put the choices in options.
- If no answer is given in the document, set answer to null.
- Do not invent answers here. Only extract what is actually written in the file.
- If a question has no options, set type to "written" and options to null.

Homework text:
${textContent}`;

                const aiRes = await callGeminiApi(prompt);
                let parsed = parseAiJson(aiRes.text);
                // V0.92 FIX: enforce notMath, prompt alone was not enough
                if (parsed && (parsed.notMath === true || (parsed[0] && parsed[0].notMath === true))) {
                  document.getElementById('hwLoadingSection').classList.add('hidden');
                  if (typeof showToastV092 === 'function') showToastV092('Math Breaker only works for math. This file is not math.', 'error');
                  else alert('Math Breaker only works for math. This file is not math.');
                  resetMathBreakerHelper();
                  return;
                }
                if (!Array.isArray(parsed)) parsed = [parsed];
                parsed = parsed.filter(function(q){ return !(q && q.notMath === true); });
                if (!parsed.length) {
                  document.getElementById('hwLoadingSection').classList.add('hidden');
                  if (typeof showToastV092 === 'function') showToastV092('Math Breaker only works for math.', 'error');
                  resetMathBreakerHelper();
                  return;
                }

                hwParsedQuestions = parsed.map(q => ({
                    question: q.question || String(q),
                    type: (q.type === "multiple-choice" || q.type === "written") ? q.type : "written",
                    options: Array.isArray(q.options) ? q.options : null,
                    answer: q.answer || null
                }));

                hwCompletedIndices.clear();
                document.getElementById('hwLoadingSection').classList.add('hidden');
                renderMathBreakerQuestionsList();
            } catch (err) {
                alert("Error parsing homework: " + err.message);
                resetMathBreakerHelper();
            }
        }

        function renderMathBreakerQuestionsList() {
            const list = document.getElementById('hwQuestionsList');
            if (!list) return;

            if (hwParsedQuestions.length === 0) {
                list.innerHTML = `<p class="text-xs text-slate-400">No questions found.</p>`;
                document.getElementById('hwSelectQuestionSection').classList.remove('hidden');
                return;
            }

            if (hwCompletedIndices.size >= hwParsedQuestions.length) {
                list.innerHTML = `
                    <div class="text-center space-y-3 py-4">
                        <div class="w-12 h-12 bg-emerald-500/20 text-emerald-500 rounded-2xl mx-auto flex items-center justify-center text-xl"><i class="fa-solid fa-check"></i></div>
                        <p class="text-xs font-bold text-emerald-500">All questions completed! Great job.</p>
                        <button onclick="resetMathBreakerHelper()" class="px-4 py-2 bg-brand-500 text-white font-bold rounded-xl text-xs">Start New Homework</button>
                    </div>`;
                document.getElementById('hwSelectQuestionSection').classList.remove('hidden');
                document.getElementById('hwSocraticSection').classList.add('hidden');
                return;
            }

            list.innerHTML = hwParsedQuestions.map((q, i) => {
                const isDone = hwCompletedIndices.has(i);
                const baseClass = isDone
                    ? "w-full p-4 rounded-xl glass-panel text-left text-xs font-semibold opacity-40 cursor-not-allowed line-through bg-slate-200/50 dark:bg-slate-800/50"
                    : "w-full p-4 rounded-xl glass-panel text-left text-xs font-semibold hover:bg-brand-500 hover:text-white transition-all shadow-md";
                const onclickAttr = isDone ? "" : `onclick="selectHwQuestion(${i})"`;
                const status = isDone ? " (Completed)" : "";
                const typeLabel = q.type === "multiple-choice" ? " [MCQ]" : " [Written]";
                const preview = (q.question || "").slice(0, 90) + ((q.question || "").length > 90 ? "..." : "");
                return `<button ${onclickAttr} class="${baseClass}" ${isDone ? "disabled" : ""}>
                    Problem ${i+1}${typeLabel}${status}: ${sfRichV(preview)}
                </button>`;
            }).join('');

            document.getElementById('hwSelectQuestionSection').classList.remove('hidden');
            document.getElementById('hwSocraticSection').classList.add('hidden');
        }

        async function selectHwQuestion(index) {
            if (hwCompletedIndices.has(index)) return;
            hwActiveQuestionIndex = index;
            const qObj = hwParsedQuestions[index] || {};
            hwActiveQuestion = qObj.question || "";
            document.getElementById('hwSelectQuestionSection').classList.add('hidden');
            document.getElementById('hwLoadingSection').classList.remove('hidden');
            document.getElementById('hwActiveQuestionBadge').textContent = `Working on Problem ${index + 1} (${qObj.type === "multiple-choice" ? "Multiple Choice" : "Written"})`;
            let questionDisplay = hwActiveQuestion;
            if (qObj.type === "multiple-choice" && Array.isArray(qObj.options) && qObj.options.length) {
                const optsText = qObj.options.map((o, idx) => `${String.fromCharCode(65 + idx)}. ${o}`).join("\n");
                questionDisplay += "\n\n" + optsText;
            }
            document.getElementById('hwCurrentQuestionText').textContent = questionDisplay;

            let prompt = "";
            if (qObj.type === "multiple-choice") {
                const opts = (qObj.options || []).map((o, idx) => `${String.fromCharCode(65 + idx)}. ${o}`).join("\n");
                prompt = `You are Math Breaker. You ONLY work for MATH problems. If NOT math, return EXACTLY: {"notMath": true} and do NOT solve. The student has this multiple-choice question.

Question: ${hwActiveQuestion}
Options:
${opts}
${qObj.answer ? `The correct answer already in the document is: ${qObj.answer}` : "No answer was provided in the document. Determine the correct option."}

Return ONLY a valid JSON object with this exact structure:
{
  "steps": [
    "Step 1 text here...",
    "Step 2 text here...",
    "Step 3 text here..."
  ],
  "finalAnswer": "The correct choice (e.g. c) and a short reason"
}

Rules:
- Break the solution into clear, separate steps (at least 2 if possible).
- Each step should make the question easier to solve.
- Do not put all steps in one string.
- The finalAnswer should clearly state the correct option.`;
            } else {
                prompt = `You are Math Breaker. You ONLY work for MATH problems. If NOT math, return EXACTLY: {"notMath": true} and do NOT solve. The student has this written-answer question.

Question: ${hwActiveQuestion}
${qObj.answer ? `The expected answer already in the document is: ${qObj.answer}` : "No answer was provided in the document. You must produce a clear correct written answer."}

Return ONLY a valid JSON object with this exact structure:
{
  "steps": [
    "Step 1 text here...",
    "Step 2 text here...",
    "Step 3 text here..."
  ],
  "finalAnswer": "The complete written answer the student should produce"
}

Rules:
- Break the solution into clear, separate steps (at least 2 if possible).
- Each step should help the student write the answer.
- Do not put all steps in one string.
- The finalAnswer should be a clean written response.`;
            }

            try {
                const res = await callGeminiApi(prompt, null, null, { requireJson: true });
                let data = parseAiJson(res.text);
                if (!data || !Array.isArray(data.steps) || data.steps.length === 0) {
                    throw new Error("AI did not return valid steps");
                }
                hwCurrentSteps = data.steps;
                if (data.finalAnswer) {
                    hwCurrentSteps.push("Final Answer: " + data.finalAnswer);
                }
                hwCurrentStepIndex = 0;
                showCurrentMathBreakerStep();
                document.getElementById('hwLoadingSection').classList.add('hidden');
                document.getElementById('hwSocraticSection').classList.remove('hidden');
            } catch (err) { 
                alert("Error: " + err.message); 
                document.getElementById('hwLoadingSection').classList.add('hidden');
                renderMathBreakerQuestionsList();
            }
        }

        function showCurrentMathBreakerStep() {
            const textEl = document.getElementById('hwAiPromptText');
            const counterEl = document.getElementById('hwStepCounter');
            const nextBtn = document.getElementById('hwNextStepBtn');
            const prevBtn = document.getElementById('hwPrevStepBtn');
            const responseArea = document.getElementById('hwResponseArea');

            if (!hwCurrentSteps.length) return;

            textEl.textContent = hwCurrentSteps[hwCurrentStepIndex];
            counterEl.textContent = `Step ${hwCurrentStepIndex + 1} of ${hwCurrentSteps.length}`;

            const isFirst = hwCurrentStepIndex === 0;
            const isLast = hwCurrentStepIndex >= hwCurrentSteps.length - 1;

            if (prevBtn) {
                prevBtn.style.visibility = isFirst ? 'hidden' : 'visible';
                prevBtn.disabled = isFirst;
            }

            if (isLast) {
                nextBtn.textContent = "Done with Steps";
                nextBtn.onclick = finishCurrentQuestion;
                if (responseArea) responseArea.classList.remove('hidden');
            } else {
                nextBtn.textContent = "Next Step";
                nextBtn.onclick = nextMathBreakerStep;
                if (responseArea) responseArea.classList.add('hidden');
            }
        }

        function nextMathBreakerStep() {
            if (hwCurrentStepIndex < hwCurrentSteps.length - 1) {
                hwCurrentStepIndex++;
                showCurrentMathBreakerStep();
            }
        }

        function prevMathBreakerStep() {
            if (hwCurrentStepIndex > 0) {
                hwCurrentStepIndex--;
                showCurrentMathBreakerStep();
            }
        }

        async function submitMathBreakerStep() {
            const userAns = document.getElementById('hwUserResponseInput').value.trim();
            if (!userAns) return;
            document.getElementById('hwUserResponseInput').value = '';
            document.getElementById('hwLoadingSection').classList.remove('hidden');
            document.getElementById('hwSocraticSection').classList.add('hidden');
            try {
                const res = await callGeminiApi(`You are a Socratic tutor. Problem: "${hwActiveQuestion}". Student response: "${userAns}". Provide the next step of guidance (Step ${++hwSocraticStepCount}). Continue guiding the student step by step toward the solution. If the student has essentially solved it correctly, acknowledge the solution and say the problem is complete. Otherwise, give the next helpful step and end with a guiding question.`);
                document.getElementById('hwAiPromptText').textContent = res.text;
                document.getElementById('hwLoadingSection').classList.add('hidden');
                document.getElementById('hwSocraticSection').classList.remove('hidden');
            } catch (err) { 
                alert("Error: " + err.message); 
                document.getElementById('hwLoadingSection').classList.add('hidden');
                document.getElementById('hwSocraticSection').classList.remove('hidden');
            }
        }

        function finishCurrentQuestion() {
            if (hwActiveQuestionIndex >= 0) {
                hwCompletedIndices.add(hwActiveQuestionIndex);
            }
            const input = document.getElementById('hwUserResponseInput');
            if (input) input.value = '';
            hwCurrentSteps = [];
            hwCurrentStepIndex = 0;
            document.getElementById('hwSocraticSection').classList.add('hidden');
            renderMathBreakerQuestionsList();
        }

        function resetMathBreakerHelper() {
            hwCompletedIndices.clear();
            hwActiveQuestionIndex = -1;
            hwActiveQuestion = "";
            hwSocraticStepCount = 0;
            hwCurrentSteps = [];
            hwCurrentStepIndex = 0;
            document.getElementById('hwLoadingSection').classList.add('hidden');
            document.getElementById('hwSelectQuestionSection').classList.add('hidden');
            document.getElementById('hwSocraticSection').classList.add('hidden');
            document.getElementById('hwUploadSection').classList.remove('hidden');
        }

        function openCreateDeckModal() {
            if (!sfHasAnyAiKeyV126()) { alert("API Key required! Add a Gemini, OpenAI, Groq or Claude key in Settings."); openSettingsModal(); return; }
            triggerPreGenFlow('deck');
        }

        function triggerPreGenFlow(type) {
             pendingPreGenType = type;
             window._sfDeckModeChoice = null;
             const deckSec = document.getElementById('preGenDeckSection');
             const quizSec = document.getElementById('preGenQuizSection');
             if (deckSec) deckSec.classList.toggle('hidden', type !== 'deck');
             if (quizSec) quizSec.classList.toggle('hidden', type !== 'quiz');
             const explain = document.getElementById('deckModeExplainV092');
             if (explain) explain.textContent = "Pick a mode above to see how it works.";
             ['recall','fixgaps','repetition','no'].forEach(function(m){
               const b = document.getElementById('deckModeBtn-' + m);
               if (b) { b.style.outline = 'none'; b.style.boxShadow = 'none'; }
             });
             const cardsEl = document.getElementById('deckModeCardsV092');
             if (cardsEl) cardsEl.value = 10;
             document.getElementById('preGenModal').classList.remove('hidden');
         }
         function selectDeckModeV092(mode) {
             window._sfDeckModeChoice = mode;
             const explains = {
               recall: "Recall Memory: Play the deck once. After you finish, it asks Repeat again? Yes = same deck again. Deck locks for 10 → 15 → 20 → 25 mins (+5 each time). Wrong = back to 10.",
               fixgaps: "Fix Gaps: New deck = your failed cards + new cards to fill to the number you set. After you finish a Fix Gaps deck, Regenerate Deck appears to make that new deck.",
               repetition: "Repetition: Shows only due cards. Wrong = sooner, Right = later (1d → 3d → 7d → 14d). Deck locks for days until due.",
               no: "No / Free: Normal deck. No lock, no timer. Play anytime."
             };
             const ex = document.getElementById('deckModeExplainV092');
             if (ex) ex.textContent = explains[mode] || "";
             ['recall','fixgaps','repetition','no'].forEach(function(m){
               const b = document.getElementById('deckModeBtn-' + m);
               if (b) { b.style.outline = (m === mode ? '3px solid #fff' : 'none'); b.style.boxShadow = (m === mode ? '0 0 0 3px #10b981' : 'none'); }
             });
         }
         function confirmDeckModeAndGenerateV092() {
             const mode = window._sfDeckModeChoice;
             if (!mode) { alert("Pick a mode first - Recall Memory, Fix Gaps, Repetition, or No / Free."); return; }
             const cardsEl = document.getElementById('deckModeCardsV092');
             let wanted = parseInt(cardsEl?.value || '10', 10) || 10;
             wanted = Math.min(50, Math.max(1, wanted));
             if (cardsEl) cardsEl.value = wanted;
             const hiddenWanted = document.getElementById('flashWantedCountV092');
             if (hiddenWanted) hiddenWanted.value = wanted;
             window._sfFlashV092.mode = mode;
             window._sfFlashV092.failedList = [];
             closePreGenModal();
             if (typeof executeGeneration === 'function') executeGeneration();
         }

        function answerPreGenTest(isYes) {
            if (isYes) {
                document.getElementById('preGenStep1').classList.add('hidden');
                document.getElementById('preGenStep2').classList.remove('hidden');
            } else { closePreGenModal(); executeGeneration(); }
        }

        function answerPreGenRecall(isYes) { closePreGenModal(); executeGeneration(); }
        function closePreGenModal() { document.getElementById('preGenModal').classList.add('hidden'); }

        function selectQuizModeV092(mode) {
            window._sfQuizModeChoice = mode;
            const explains = {
              test: "Test Mode: No hints. Pure challenge — answer without AI help.",
              practice: "Practice Mode: With hints. You can request an AI tip on each question."
            };
            const ex = document.getElementById('quizModeExplainV092');
            if (ex) ex.textContent = explains[mode] || "";
            ['test','practice'].forEach(function(m){
              const b = document.getElementById('quizModeBtn-' + m);
              if (b) { b.style.outline = (m === mode ? '3px solid #fff' : 'none'); b.style.boxShadow = (m === mode ? '0 0 0 3px #10b981' : 'none'); }
            });
            // Also set the actual quiz mode used by the app
            if (typeof startQuizModeV092 === 'function') startQuizModeV092(mode);
        }
        function confirmQuizModeAndGenerateV092() {
            const mode = window._sfQuizModeChoice;
            if (!mode) { alert("Pick a mode first — Test (No Hints) or Practice (With Hints)."); return; }
            const timed = document.getElementById('quizTimerCheck').checked;
            const minutes = Number(document.getElementById('quizTimerMinutes').value);
            if (timed && !(minutes >= 1 && minutes <= 180)) { alert("Enter a time from 1 to 180 minutes."); return; }
            window._sfQuizMinutes = timed ? minutes : 0;
            pendingPreGenType = 'quiz';
            closePreGenModal();
            if (typeof startAiQuiz === 'function') startAiQuiz();
        }


        function executeGeneration() {
            if (pendingPreGenType === 'deck') generateAiFlashcards();
            else if (pendingPreGenType === 'quiz') startAiQuiz();
        }

        function _sfRepairJson(src) {
            // V1.17.13: repair AI JSON that is cut off (token limit) or has raw line breaks inside strings
            let out = '', inStr = false, esc = false; const stack = []; let safeLen = -1, safeStack = [];
            for (let i = 0; i < src.length; i++) {
                const c = src[i];
                if (inStr) {
                    if (esc) { out += c; esc = false; }
                    else if (c === '\\') { out += c; esc = true; }
                    else if (c === '"') { out += c; inStr = false; }
                    else if (c === '\n') out += '\\n';
                    else if (c === '\r') { /* skip */ }
                    else if (c === '\t') out += '\\t';
                    else out += c;
                    continue;
                }
                if (c === '"') { inStr = true; out += c; }
                else if (c === '{' || c === '[') { stack.push(c); out += c; }
                else if (c === '}' || c === ']') { stack.pop(); out += c; if (stack.length <= 2) { safeLen = out.length; safeStack = stack.slice(); } if (!stack.length) break; }
                else out += c;
            }
            if (inStr || stack.length) {
                if (safeLen < 0) throw new Error('Cannot repair truncated JSON');
                out = out.slice(0, safeLen).replace(/,\s*$/, '');
                for (let k = safeStack.length - 1; k >= 0; k--) out += (safeStack[k] === '{' ? '}' : ']');
            }
            return out.replace(/,\s*([\]}])/g, '$1');
        }

        function extractJson(text) {
            if (!text || typeof text !== 'string') {
                throw new Error("No valid response text to parse as JSON");
            }

            let cleaned = text.trim();

            // Strip markdown code fences (```json ... ``` or ``` ... ```)
            cleaned = cleaned.replace(/^```(?:json|JSON)?\s*/i, '').replace(/\s*```$/i, '');
            // Also handle fenced blocks that appear mid-response
            const fenceMatch = cleaned.match(/```(?:json|JSON)?\s*([\s\S]*?)```/i);
            if (fenceMatch) cleaned = fenceMatch[1].trim();

            // Try direct parse first
            try {
                const direct = JSON.parse(cleaned);
                if (Array.isArray(direct) || (direct && typeof direct === 'object')) {
                    return JSON.stringify(direct);
                }
            } catch (_) { /* continue */ }

            // Prefer array (most of our prompts ask for arrays)
            const arrayStart = cleaned.indexOf('[');
            const arrayEnd = cleaned.lastIndexOf(']');
            if (arrayStart !== -1 && arrayEnd > arrayStart && !(cleaned.indexOf('{') !== -1 && cleaned.indexOf('{') < arrayStart)) {
                let candidate = cleaned.slice(arrayStart, arrayEnd + 1);
                // Remove trailing commas before ] or }
                candidate = candidate.replace(/,\s*([\]}])/g, '$1');
                try {
                    JSON.parse(candidate);
                    return candidate;
                } catch (_) { /* continue */ }
            }

            // Fallback: object
            const objStart = cleaned.indexOf('{');
            const objEnd = cleaned.lastIndexOf('}');
            if (objStart !== -1 && objEnd > objStart) {
                let candidate = cleaned.slice(objStart, objEnd + 1);
                candidate = candidate.replace(/,\s*([\]}])/g, '$1');
                try {
                    JSON.parse(candidate);
                    return candidate;
                } catch (_) { /* continue */ }
            }

            try { const _st = cleaned.search(/[\[{]/); if (_st !== -1) { const _fixed = _sfRepairJson(cleaned.slice(_st)); JSON.parse(_fixed); return _fixed; } } catch (_) { /* give up below */ }
            throw new Error("No valid JSON array or object found in AI response");
        }

        function parseAiJson(text) {
            return JSON.parse(extractJson(text));
        }

        async function _sfTestKey(which) {
            const el = document.getElementById('_sfKeyTestResult');
            const say = (s, ok) => { if (el) { el.textContent = s; el.style.color = ok ? 'green' : 'red'; } alert(s); };
            try {
                if (which === 'gemini') {
                    if (!apiKey) return say('Gemini: NO KEY saved in this file. Paste it above first.', false);
                    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with just the word OK' }] }] }) });
                    const txt = await r.text();
                    if (!r.ok) return say('Gemini FAILED: HTTP ' + r.status + ' — ' + txt.slice(0, 200), false);
                    return say('Gemini OK — key works.', true);
                } else if (which === 'openai') {
                    if (!openAiKey) return say('OpenAI: NO KEY saved in this file. Paste it above first.', false);
                    const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + openAiKey }, body: JSON.stringify({ model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'Reply with just the word OK' }], max_tokens: 5 }) });
                    const txt = await r.text();
                    if (!r.ok) return say('OpenAI FAILED: HTTP ' + r.status + ' — ' + txt.slice(0, 250), false);
                    return say('OpenAI OK — key works, credits available.', true);
                } else if (which === 'groq') {
                    if (!groqKey) return say('Groq: NO KEY saved in this file. Paste it above first.', false);
                    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + groqKey }, body: JSON.stringify({ model: 'openai/gpt-oss-20b', messages: [{ role: 'user', content: 'Reply with just the word OK' }], max_tokens: 5 }) });
                    const txt = await r.text();
                    if (!r.ok) return say('Groq FAILED: HTTP ' + r.status + ' — ' + txt.slice(0, 250), false);
                    return say('Groq OK — key works.', true);
                } else if (which === 'claude') {
                    if (!claudeKey) return say('Claude: NO KEY saved in this file. Paste it above first.', false);
                    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': claudeKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 16, messages: [{ role: 'user', content: 'Reply with just the word OK' }] }) });
                    const txt = await r.text();
                    if (!r.ok) return say('Claude FAILED: HTTP ' + r.status + ' — ' + txt.slice(0, 250), false);
                    return say('Claude OK — key works, credits available.', true);
                } else if (which === 'deepseek') {
                    if (!deepseekKey) return say('DeepSeek: NO KEY saved in this file. Paste it above first.', false);
                    const r = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + deepseekKey }, body: JSON.stringify({ model: 'deepseek-flash', messages: [{ role: 'user', content: 'Reply with just the word OK' }], max_tokens: 5 }) });
                    const txt = await r.text();
                    if (!r.ok) return say('DeepSeek FAILED: HTTP ' + r.status + ' — ' + txt.slice(0, 250), false);
                    return say('DeepSeek OK — key works.', true);
                } else if (which === 'custom') {
                    const url = sfCustomChatUrlV126();
                    if (!url) return say('Custom: add a Base URL in Settings first.', false);
                    if (!customAiModel) return say('Custom: add a Model name in Settings first.', false);
                    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + customAiKey }, body: JSON.stringify({ model: customAiModel, messages: [{ role: 'user', content: 'Reply with just the word OK' }], max_tokens: 5 }) });
                    const txt = await r.text();
                    if (!r.ok) return say('Custom FAILED: HTTP ' + r.status + ' — ' + txt.slice(0, 250), false);
                    return say('Custom OK — endpoint works.', true);
                } else {
                    return say('Unknown test target.', false);
                }
            } catch (e) { return say(which + ' FAILED TO FETCH — network / browser blocked the request: ' + (e.message || e), false); }
        }
        function _sfIsValidJson(text) { try { const _e = (typeof extractJson === 'function') ? extractJson(text) : text; JSON.parse(_e); return true; } catch (e) { return false; } }
function _sfJsonCheck(text, provider, model) {
  if (!_sfIsValidJson(text)) { window._sfLastBadJson = text; window._sfLastAiTrace[provider] = 'FILTERED ' + model + ': replied but NOT valid JSON, trying next AI'; return false; }
  window._sfLastAiTrace[provider] = 'OK ' + model + ' (valid JSON)'; return true;
}
/* V1.18 Local JSON repair: fixes replies that were cut off mid-way (closes strings/brackets after the last complete item). */
function _sfLocalJsonRepair(text) {
  let t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = t.search(/[\[{]/); if (start < 0) return null; t = t.slice(start);
  try { JSON.parse(t); return t; } catch (e) {}
  let inStr = false, esc = false; const stack = []; let good = -1, goodStack = [];
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') stack.push(c);
    else if (c === '}' || c === ']') { stack.pop(); if (stack.length <= 2) { good = i + 1; goodStack = stack.slice(); } }
  }
  const closeWith = (str, st) => str + st.slice().reverse().map(b => b === '{' ? '}' : ']').join('');
  const tries = [];
  if (good > 0) tries.push(closeWith(t.slice(0, good).replace(/,\s*$/, ''), goodStack)); // drop the incomplete last item
  if (!inStr) tries.push(closeWith(t.replace(/,\s*$/, ''), stack));
  for (const c of tries) { try { JSON.parse(c); return c; } catch (e) {} }
  return null;
}
/* V1.18 callGeminiApi wrapper: when JSON is required and every AI returned invalid JSON, first repair locally (free),
   then ask an AI once to repair the bad text. The normal AI chain still runs first, exactly as before. */
async function callGeminiApi(promptText, imageBase64 = null, mimeType = null, options = {}) {
  window._sfLastBadJson = null;
  try { return await _sfCallAiCore(promptText, imageBase64, mimeType, options); }
  catch (err) {
    const bad = window._sfLastBadJson;
    if (!options.requireJson || options._sfRepairing || !bad) throw err;
    const local = _sfLocalJsonRepair(bad);
    if (local) { window._sfLastAiTrace && (window._sfLastAiTrace.repair = 'local repair OK'); return { text: local }; }
    if (options.localJsonRepairOnly) throw err; // Exam generation never spends another model call merely to repair formatting.
    try {
      const fixPrompt = 'The text below was meant to be ONE valid JSON value but is malformed or cut off. Repair it: fix quotes, commas and brackets; if it was cut off, close it after the last complete item and drop the incomplete one. Do not add or change content. Return ONLY the corrected JSON.\n\n' + String(bad).slice(0, 30000);
      const r = await _sfCallAiCore(fixPrompt, null, null, { ...options, _sfRepairing: true });
      window._sfLastAiTrace && (window._sfLastAiTrace.repair = 'AI repair OK');
      return r;
    } catch (e2) { throw err; }
  }
}
function _sfExtractChatResponseText(payload) {
  if (!payload || typeof payload !== 'object') return '';
  const choice = Array.isArray(payload.choices) ? payload.choices[0] : null;
  const message = choice && choice.message ? choice.message : null;
  const candidates = [
    message && message.content,
    message && message.final,
    message && message.output_text,
    message && message.response,
    message && message.answer,
    message && message.final_answer,
    choice && choice.text,
    payload.output_text,
    payload.generated_text,
    payload.final_answer,
    payload.answer,
    payload.response,
    payload.result,
    payload.text
  ];
  for (const candidate of candidates) {
    const textValue = _ceValueText(candidate);
    if (textValue && textValue.trim()) return textValue.trim();
  }
  return '';
}

async function _sfCallAiCore(promptText, imageBase64 = null, mimeType = null, options = {}) {
            if (!sfHasAnyAiKeyV126()) throw new Error("API Key is missing.");
            const timeoutMs = options.timeoutMs || 45000;
            const maxAttempts = options.maxAttempts || 2;
            const _sfOnly = options.only || null; const _sfOk = (p) => !_sfOnly || _sfOnly === p;
            // Some workflows (notably Code Exam) must make exactly one provider/model request.
            // Keep the normal fallback chain unchanged for all other StudyForge features.
            const _sfLimitModels = (list) => options.singleModelOnly ? list.slice(0, 1) : list;
            // Prefer current fast model first, then one stable backup
            const models = ["gemini-3.8-flash", "gemini-3.6-flash"];
            const parts = [{ text: promptText }];
            if (imageBase64 && mimeType) {
                const rawBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
                parts.push({ inline_data: { mime_type: mimeType, data: rawBase64 } });
            }

            let lastError = null;
            window._sfLastAiTrace = { gemini: apiKey ? 'not tried' : 'no key', openai: openAiKey ? 'not tried' : 'NO KEY SAVED IN THIS FILE', groq: groqKey ? 'not tried' : 'NO KEY SAVED IN THIS FILE', claude: claudeKey ? 'not tried' : 'NO KEY SAVED IN THIS FILE', deepseek: deepseekKey ? 'not tried' : 'NO KEY SAVED IN THIS FILE', custom: customAiModel ? 'not tried' : 'no key', at: new Date().toISOString() };

            async function fetchWithTimeout(url, init) {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), timeoutMs);
                try {
                    const res = await fetch(url, { ...init, signal: controller.signal });
                    clearTimeout(timer);
                    return res;
                } catch (err) {
                    clearTimeout(timer);
                    if (err.name === 'AbortError') throw new Error('Request timed out after ' + (timeoutMs/1000) + 's');
                    throw err;
                }
            }

            for (let attempt = 0; attempt < maxAttempts; attempt++) {
                // No Gemini key? Skip Gemini entirely — go straight to OpenAI below.
                for (const modelName of (apiKey && _sfOk('gemini') ? _sfLimitModels(models) : [])) {
                    try {
                        const res = await fetchWithTimeout(
                            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
                            {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
                                body: JSON.stringify({ contents: [{ parts }], ...(options.requireJson || options.maxTokens ? { generationConfig: { ...(options.requireJson ? { responseMimeType: 'application/json' } : {}), ...(options.maxTokens ? { maxOutputTokens: options.maxTokens } : {}) } } : {}) })
                            }
                        );
                        if (!res.ok) {
                            const errText = await res.text().catch(() => '');
                            const status = res.status;
                            if (status === 401 || status === 403) {
                                throw new Error(`API key error (HTTP ${status}): ${errText.slice(0, 200)}`);
                            }
                            throw new Error(`Gemini ${modelName} HTTP ${status}: ${errText.slice(0, 280)}`);
                        }
                        const data = await res.json();
                        window._sfLastAiTrace.gemini = 'OK ' + modelName;
                        const geminiParts = data?.candidates?.[0]?.content?.parts || [];
                        const text = geminiParts.filter(part => part && typeof part.text === 'string' && part.thought !== true).map(part => part.text).join('\n').trim() || geminiParts.filter(part => part && typeof part.text === 'string').map(part => part.text).join('\n').trim();
                        if (text) { if (options.requireJson && !_sfJsonCheck(text, 'gemini', modelName)) continue; return { text }; }
                        throw new Error(`Gemini ${modelName}: empty response`);
                    } catch (err) {
                        lastError = err;
                        window._sfLastAiTrace.gemini = 'FAIL ' + modelName + ': ' + String(err.message || err).slice(0,120);
                        console.warn(modelName + ' failed', err.message || err);
                        // LOOP RESTORED: keep trying the next Gemini model even on 429.
                        // 3.8 and 3.6 can have separate quota pools, so a 429 on
                        // one does NOT mean the other is also out. No break here —
                        // the for-loop moves to the next model on its own.
                    }
                }

                // 429 = Gemini rate-limited: fall through to OpenAI below.
                // OpenAI is a SEPARATE quota, so it can still save this image
                // instead of failing the whole batch. Only if OpenAI ALSO fails
                // do we throw (see end of loop) and let the batch back off.
                // Limited OpenAI fallback (once per attempt)
                if (openAiKey && _sfOk('openai')) {
                    const oaiModels = ["gpt-4o-mini", "gpt-4o"];
                    for (const oaiModel of _sfLimitModels(oaiModels)) {
                        try {
                            const oaiContent = [{ type: "text", text: promptText }];
                            if (imageBase64) oaiContent.push({ type: "image_url", image_url: { url: imageBase64 } });
                            const oaiRes = await fetchWithTimeout("https://api.openai.com/v1/chat/completions", {
                                method: "POST",
                                headers: { "Content-Type": "application/json", "Authorization": "Bearer " + openAiKey },
                                body: JSON.stringify(options.requireJson ? { model: oaiModel, response_format: { type: "json_object" }, ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}), messages: [{ role: "system", content: "You are a structured-data API. Return exactly one valid JSON object and follow the user's requested property names and value types exactly. Do not add wrappers, Markdown, code fences, explanations, or text outside the JSON object." }, { role: "user", content: oaiContent }] } : { model: oaiModel, ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}), messages: [{ role: "user", content: oaiContent }] })
                            });
                            if (!oaiRes.ok) {
                                const errText = await oaiRes.text().catch(() => '');
                                const status = oaiRes.status;
                                window._sfLastAiTrace.openai = 'FAIL ' + oaiModel + ' HTTP ' + status + ': ' + errText.slice(0,120);
                                if (status === 401 || status === 403) {
                                    throw new Error(`API key error (HTTP ${status}): ${errText.slice(0, 200)}`);
                                }
                                throw new Error(`OpenAI ${oaiModel} HTTP ${status}: ${errText.slice(0, 280)}`);
                            }
                            const oaiData = await oaiRes.json();
                            window._sfLastAiTrace.openai = 'OK ' + oaiModel;
                            const text = _sfExtractChatResponseText(oaiData);
                            if (text) { if (options.requireJson && !_sfJsonCheck(text, 'openai', oaiModel)) continue; return { text }; }
                        } catch (err) {
                            lastError = err;
                            window._sfLastAiTrace.openai = 'FAIL ' + oaiModel + ': ' + String(err.message || err).slice(0,160);
                            console.warn(oaiModel + " failed", err.message || err);
                        }
                    }
                }

                // Groq fallback (OpenAI-compatible API, very fast)
                if (groqKey && _sfOk('groq')) {
                    // Use vision model for image/OCR, currently supported text models otherwise
                    const groqModels = imageBase64
                        ? ["qwen/qwen3.8-27b"]
                        : ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
                    for (const groqModel of _sfLimitModels(groqModels)) {
                        try {
                            const groqContent = [{ type: "text", text: promptText }];
                            if (imageBase64) groqContent.push({ type: "image_url", image_url: { url: imageBase64 } });
                            const groqRes = await fetchWithTimeout("https://api.groq.com/openai/v1/chat/completions", {
                                method: "POST",
                                headers: { "Content-Type": "application/json", "Authorization": "Bearer " + groqKey },
                                body: JSON.stringify(options.requireJson ? { model: groqModel, response_format: { type: "json_object" }, ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}), messages: [{ role: "system", content: "You are a structured-data API. Return exactly one valid JSON object and follow the user's requested property names and value types exactly. Do not add wrappers, Markdown, code fences, explanations, or text outside the JSON object." }, { role: "user", content: groqContent }] } : { model: groqModel, ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}), messages: [{ role: "user", content: groqContent }] })
                            });
                            if (!groqRes.ok) {
                                const errText = await groqRes.text().catch(() => '');
                                const status = groqRes.status;
                                window._sfLastAiTrace.groq = 'FAIL ' + groqModel + ' HTTP ' + status + ': ' + errText.slice(0,120);
                                if (status === 401 || status === 403) {
                                    throw new Error(`API key error (HTTP ${status}): ${errText.slice(0, 200)}`);
                                }
                                throw new Error(`Groq ${groqModel} HTTP ${status}: ${errText.slice(0, 280)}`);
                            }
                            const groqData = await groqRes.json();
                            window._sfLastAiTrace.groq = 'OK ' + groqModel;
                            const text = _sfExtractChatResponseText(groqData);
                            if (text) { if (options.requireJson && !_sfJsonCheck(text, 'groq', groqModel)) continue; return { text }; }
                        } catch (err) {
                            lastError = err;
                            window._sfLastAiTrace.groq = 'FAIL ' + groqModel + ': ' + String(err.message || err).slice(0,160);
                            console.warn(groqModel + " failed", err.message || err);
                        }
                    }
                }

                // DeepSeek fallback (OpenAI-compatible API)
                if (deepseekKey && _sfOk('deepseek')) {
                    const dsModels = ["deepseek-flash", "deepseek-v4-pro"];
                    for (const dsModel of _sfLimitModels(dsModels)) {
                        try {
                            const dsContent = [{ type: "text", text: promptText }];
                            if (imageBase64) dsContent.push({ type: "image_url", image_url: { url: imageBase64 } });
                            const dsRes = await fetchWithTimeout("https://api.deepseek.com/chat/completions", {
                                method: "POST",
                                headers: { "Content-Type": "application/json", "Authorization": "Bearer " + deepseekKey },
                                body: JSON.stringify(options.requireJson ? { model: dsModel, response_format: { type: "json_object" }, ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}), messages: [{ role: "system", content: "You are a structured-data API. Return exactly one valid JSON object and follow the user's requested property names and value types exactly. Do not add wrappers, Markdown, code fences, explanations, or text outside the JSON object." }, { role: "user", content: dsContent }] } : { model: dsModel, ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}), messages: [{ role: "user", content: dsContent }] })
                            });
                            if (!dsRes.ok) {
                                const errText = await dsRes.text().catch(() => '');
                                const status = dsRes.status;
                                window._sfLastAiTrace.deepseek = 'FAIL ' + dsModel + ' HTTP ' + status + ': ' + errText.slice(0,120);
                                if (status === 401 || status === 403) {
                                    throw new Error(`API key error (HTTP ${status}): ${errText.slice(0, 200)}`);
                                }
                                throw new Error(`DeepSeek ${dsModel} HTTP ${status}: ${errText.slice(0, 280)}`);
                            }
                            const dsData = await dsRes.json();
                            window._sfLastAiTrace.deepseek = 'OK ' + dsModel;
                            const text = _sfExtractChatResponseText(dsData);
                            if (text) { if (options.requireJson && !_sfJsonCheck(text, 'deepseek', dsModel)) continue; return { text }; }
                        } catch (err) {
                            lastError = err;
                            window._sfLastAiTrace.deepseek = 'FAIL ' + dsModel + ': ' + String(err.message || err).slice(0,160);
                            console.warn(dsModel + " failed", err.message || err);
                        }
                    }
                }

                // Claude fallback (Anthropic Messages API, called straight from the browser - BYOK)
                // V1.26: Custom OpenAI-compatible endpoint. After named providers, acts as another fallback. Key optional (local servers often need none).
                if (customAiModel && _sfOk('custom')) {
                    const customUrl = sfCustomChatUrlV126();
                    if (customUrl) {
                        try {
                            const customContent = imageBase64 ? [{ type: "text", text: promptText }, { type: "image_url", image_url: { url: imageBase64 } }] : promptText;
                            const customRes = await fetchWithTimeout(customUrl, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + customAiKey }, body: JSON.stringify(options.requireJson ? { model: customAiModel, max_tokens: options.maxTokens || 8192, response_format: { type: "json_object" }, messages: [{ role: "system", content: "You are a structured-data API. Return exactly one valid JSON object and follow the user's requested property names and value types exactly. Do not add wrappers, Markdown, code fences, explanations, or text outside the JSON object." }, { role: "user", content: customContent }] } : { model: customAiModel, ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}), messages: [{ role: "user", content: customContent }] }) });
                            if (!customRes.ok) { const errText = await customRes.text().catch(() => ''); const status = customRes.status; window._sfLastAiTrace.custom = 'FAIL ' + customAiModel + ' HTTP ' + status + ': ' + errText.slice(0,120); if (status === 401 || status === 403) throw new Error(`API key error (HTTP ${status}): ${errText.slice(0, 200)}`); throw new Error(`Custom ${customAiModel} HTTP ${status}: ${errText.slice(0, 280)}`); }
                            const customData = await customRes.json(); window._sfLastAiTrace.custom = 'OK ' + customAiModel; const text = _sfExtractChatResponseText(customData);
                            if (text) { if (options.requireJson && !_sfJsonCheck(text, 'custom', customAiModel)) continue; window._sfLastModel = customAiModel; return { text }; }
                            throw new Error(`Custom ${customAiModel}: empty response`);
                        } catch (err) { lastError = err; window._sfLastAiTrace.custom = 'FAIL ' + customAiModel + ': ' + String(err.message || err).slice(0,160); console.warn(customAiModel + " failed", err.message || err); }
                    }
                }


                // Claude accepts jpeg/png/gif/webp images only, so other image types skip this provider.
                if (claudeKey && _sfOk('claude') && (!imageBase64 || /^image\/(jpeg|png|gif|webp)$/i.test(mimeType || ''))) {
                    const claudeModels = ["claude-haiku-5-5", "claude-sonnet-5-5"];
                    for (const claudeModel of _sfLimitModels(claudeModels)) {
                        try {
                            const claudeContent = [];
                            if (imageBase64 && mimeType) {
                                const rawClaudeB64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
                                claudeContent.push({ type: "image", source: { type: "base64", media_type: mimeType, data: rawClaudeB64 } });
                            }
                            claudeContent.push({ type: "text", text: promptText });
                            const claudeRes = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
                                method: "POST",
                                headers: {
                                    "Content-Type": "application/json",
                                    "x-api-key": claudeKey,
                                    "anthropic-version": "2023-06-01",
                                    "anthropic-dangerous-direct-browser-access": "true"
                                },
                                body: JSON.stringify(options.requireJson ? { model: claudeModel, max_tokens: options.maxTokens || 8192, system: "You are a structured-data API. Return exactly one valid JSON value and follow the user's requested property names and value types exactly. Do not add wrappers, Markdown, code fences, explanations, or text outside the JSON value.", messages: [{ role: "user", content: claudeContent }] } : { model: claudeModel, max_tokens: options.maxTokens || 8192, messages: [{ role: "user", content: claudeContent }] })
                            });
                            if (!claudeRes.ok) {
                                const errText = await claudeRes.text().catch(() => '');
                                const status = claudeRes.status;
                                window._sfLastAiTrace.claude = 'FAIL ' + claudeModel + ' HTTP ' + status + ': ' + errText.slice(0,120);
                                if (status === 401 || status === 403) {
                                    throw new Error(`API key error (HTTP ${status}): ${errText.slice(0, 200)}`);
                                }
                                throw new Error(`Claude ${claudeModel} HTTP ${status}: ${errText.slice(0, 280)}`);
                            }
                            const claudeData = await claudeRes.json();
                            window._sfLastAiTrace.claude = 'OK ' + claudeModel;
                            const text = (claudeData?.content || []).filter(b => b && b.type === 'text').map(b => b.text).join('');
                            if (text) { if (options.requireJson && !_sfJsonCheck(text, 'claude', claudeModel)) continue; return { text }; }
                            throw new Error(`Claude ${claudeModel}: empty response`);
                        } catch (err) {
                            lastError = err;
                            window._sfLastAiTrace.claude = 'FAIL ' + claudeModel + ': ' + String(err.message || err).slice(0,160);
                            console.warn(claudeModel + " failed", err.message || err);
                        }
                    }
                }

                // If Gemini was 429 AND OpenAI didn't save it, fail fast so the
                // batch loop can back off (15s/30s/60s) instead of looping.
                if (String(lastError && lastError.message || '').includes('429') && !openAiKey && !groqKey && !deepseekKey && !customAiKey && !claudeKey) {
                    throw new Error('Gemini quota exhausted (429) and no OpenAI/Groq/DeepSeek/Custom/Claude key saved in THIS file, so there was no fallback. Wait for Gemini reset, or paste another provider key with credits in Settings in THIS file.');
                }
                if (attempt < maxAttempts - 1) {
                    const status = document.getElementById('deckGenStatusText');
                    if (status) status.textContent = 'AI busy, retrying once...';
                    await new Promise(r => setTimeout(r, 2000));
                }
            }

            throw lastError || new Error("All AI models failed after limited retries");
        }

async function extractTextFromImage(file) {
    // OPTIMIZED OCR (v1.10.3): no double-Base64, smaller payload, no wasted retries inside.
    // Batch pacing + 429 handling lives in handleGeneralMaterialUpload.
    const MAX_DIM = 1280, JPEG_QUALITY = 0.72, SKIP_COMPRESS_BYTES = 450 * 1024;
    function fileToDataUrl(blob){
        return new Promise((resolve, reject)=>{
            const r = new FileReader();
            r.onload = ()=>resolve(r.result);
            r.onerror = ()=>reject(new Error("Failed to read image file"));
            r.readAsDataURL(blob);
        });
    }
    async function prepareDataUrl(){
        if (file.size && file.size <= SKIP_COMPRESS_BYTES) return { dataUrl: await fileToDataUrl(file), mimeType: file.type || 'image/jpeg' };
        const objectUrl = URL.createObjectURL(file);
        try{
            const bitmap = await createImageBitmap(file).catch(()=>null);
            if (!bitmap) return { dataUrl: await fileToDataUrl(file), mimeType: file.type || 'image/jpeg' };
            try{
                const scale = Math.min(1, MAX_DIM / Math.max(bitmap.width, bitmap.height));
                const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
                const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
                ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
                ctx.drawImage(bitmap, 0, 0, w, h);
                const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', JPEG_QUALITY));
                if (!blob || blob.size >= file.size) return { dataUrl: await fileToDataUrl(file), mimeType: file.type || 'image/jpeg' };
                return { dataUrl: await fileToDataUrl(blob), mimeType: 'image/jpeg' };
            } finally { if (bitmap.close) bitmap.close(); }
        } finally { URL.revokeObjectURL(objectUrl); }
    }
    const { dataUrl, mimeType } = await prepareDataUrl();
    const prompt = "Transcribe ALL visible text exactly as written. Preserve equations, labels, line breaks, and readable handwriting. Return only the transcription.";
    // maxAttempts:1 — callGeminiApi still tries its model fallback list once; the
    // outer batch loop owns all retries so one image can never fire 10+ requests.
    // API first (Gemini -> OpenAI). If BOTH fail (Gemini 429 + OpenAI no credits),
    // fall back to FREE offline OCR in your browser (Tesseract) so you're not blocked.
    // It's weaker on handwriting/equations than AI, but fine for printed notes.
    try {
        const res = await callGeminiApi(prompt, dataUrl, mimeType, { maxAttempts: 1, timeoutMs: 30000 });
        const txt = (res.text || '').trim();
        if (txt.length >= 2) return txt;
        throw new Error('No readable text found');
    } catch (apiErr) {
        try {
            if (typeof Tesseract === 'undefined') {
                await new Promise((resolve, reject) => {
                    const s = document.createElement('script');
                    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
                    s.onload = resolve; s.onerror = () => reject(new Error('Could not load offline OCR'));
                    document.head.appendChild(s);
                });
            }
            const offTxt = await sfTesseractSmartV2(dataUrl);
            if (offTxt.length >= 2) {
                try { const lc = document.getElementById('materialListContainer'); if (lc) lc.innerHTML = `<p class="text-xs text-emerald-600 col-span-2 font-semibold">AI quota/credits out — used FREE offline OCR for "${sfEscV117(file.name)}". Printed text should be good; handwriting/equations may be rougher.</p>`; } catch (e) {}
                return offTxt;
            }
        } catch (offErr) { /* offline OCR also failed — fall through to the real API error */ }
        throw apiErr;
    }
}
async function extractTextFromAudioVideo(file) {
  // NEW: Audio / Video -> Transcript material that Gemini can read
  // Same pattern as extractTextFromImage: send file as inline_data to Gemini, get transcript back as text
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async function(e) {
      try {
        const dataUrl = e.target.result;
        let mimeType = (file.type || '').toLowerCase();
        if (mimeType === 'video/quicktime') mimeType = 'video/mov'; // normalize .mov for Gemini
        const name = (file.name || '').toLowerCase();
        if (!mimeType) {
          if (name.endsWith('.mp3')) mimeType = 'audio/mp3';
          else if (name.endsWith('.wav')) mimeType = 'audio/wav';
          else if (name.endsWith('.m4a')) mimeType = 'audio/mp4';
          else if (name.endsWith('.mp4')) mimeType = 'video/mp4';
          else if (name.endsWith('.mov')) mimeType = 'video/mov'; // Gemini expects video/mov for .mov frame reading, not video/quicktime
          else mimeType = 'audio/mp3';
        }
        const isVideo = mimeType.startsWith('video/');
        const prompt = isVideo
          ? "You are given a VIDEO file. Analyze BOTH its audio track AND its video frames. Transcribe this video verbatim in its ORIGINAL language. Do NOT translate. If Indonesian, output Indonesian. If English, output English. If Japanese, output Japanese, etc. Include ALL spoken words, AND read the video frames: transcribe any visible text / slides / whiteboard / diagrams / on-screen labels / handwritten notes in each frame, in order. Return only the transcript + visible text, nothing else."
          : "Transcribe this audio verbatim in its ORIGINAL language. Do NOT translate. If Indonesian, output Indonesian. If English, output English. If Japanese, output Japanese, etc. Return only the transcript, nothing else.";
        const res = await callGeminiApi(prompt, dataUrl, mimeType);
        resolve((res.text || '').trim());
      } catch (err) { reject(err); }
    };
    reader.onerror = () => reject(new Error("Failed to read audio/video file"));
    reader.readAsDataURL(file);
  });
}
function isAudioVideoFileV092(file) {
  try {
    const type = (file.type || '').toLowerCase();
    const name = (file.name || '').toLowerCase();
    return type.startsWith('audio/') || type.startsWith('video/') || /\.(mp3|wav|m4a|mp4|mov)$/i.test(name);
  } catch (e) { return false; }
}


        // Offline OCR that also reads Chinese (hanzi). English+Indonesian first; if Tesseract is unsure (low confidence,
        // which is what happens when it is fed hanzi), retry with Simplified + Traditional Chinese and keep the better result.
        // Chinese language data is a one-time download of a few tens of MB, then the browser caches it.
        async function sfTesseractSmartV2(dataUrl) {
            const run = async (lang) => {
                const { data } = await Tesseract.recognize(dataUrl, lang, { logger: () => {} });
                return { text: (data && data.text ? data.text : '').trim(), conf: (data && data.confidence) || 0 };
            };
            let best = await run('eng+ind');
            if (best.conf < 70 || best.text.length < 2) {
                try {
                    const cjk = await run('chi_sim+chi_tra+eng');
                    if (cjk.text.length >= 2 && cjk.conf > best.conf) best = cjk;
                } catch (e) { console.warn('Chinese OCR pass failed', e); }
            }
            // Tesseract puts a space between every Chinese character; remove those
            const CJ = '\\u3400-\\u9fff\\uf900-\\ufaff\\u3000-\\u303f\\uff00-\\uffef';
            return best.text.replace(new RegExp('([' + CJ + '])[ \\t]+(?=[' + CJ + '])', 'g'), '$1');
        }

        async function _sfTesseractOcr(dataUrl) {
            // FREE offline OCR in the browser. Last resort when no AI provider can read the page.
            try {
                if (typeof Tesseract === 'undefined') {
                    await new Promise((resolve, reject) => {
                        const sc = document.createElement('script');
                        sc.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
                        sc.onload = resolve; sc.onerror = () => reject(new Error('Could not load offline OCR'));
                        document.head.appendChild(sc);
                    });
                }
                return await sfTesseractSmartV2(dataUrl);
            } catch (e) { console.warn('Offline OCR failed', e); return ''; }
        }

        async function _sfOcrScannedPdf(pdf) {
            // Scanned PDF (no text layer): render each page, OCR it with the AI providers first
            // (Gemini -> OpenAI -> Groq -> DeepSeek -> Claude, all handled inside callGeminiApi),
            // and only if EVERY provider fails / is unavailable use free offline OCR (Tesseract).
            const OCR_MAX_PAGES = 30;
            const total = Math.min(pdf.numPages, OCR_MAX_PAGES);
            let aiOn = !!sfHasAnyAiKeyV126();
            let failStreak = 0, aiPages = 0, offlinePages = 0;
            const showMsg = (html) => { try { const lc = document.getElementById('materialListContainer'); if (lc) lc.innerHTML = html; } catch (e) {} };
            const prompt = "Transcribe ALL visible text exactly as written. Preserve equations, labels, line breaks, and readable handwriting. Return only the transcription.";
            const pages = [];
            for (let i = 1; i <= total; i++) {
                showMsg('<p class="text-xs text-brand-500 col-span-2 font-semibold"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Scanned PDF - reading page ' + i + '/' + total + (aiOn ? ' with AI OCR' : ' with free offline OCR (no AI provider available)') + '...</p>');
                const page = await pdf.getPage(i);
                const base = page.getViewport({ scale: 1 });
                const scale = Math.min(3, 1600 / Math.max(base.width, base.height));
                const vp = page.getViewport({ scale: scale });
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(vp.width)); canvas.height = Math.max(1, Math.round(vp.height));
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
                await page.render({ canvasContext: ctx, viewport: vp }).promise;
                const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
                canvas.width = 1; canvas.height = 1;
                let text = '';
                if (aiOn) {
                    // Gemini free tier is ~10 requests/minute, so pace the AI calls
                    if (typeof window._sfOcrLastCallAt === 'number') {
                        const wait = 6000 - (Date.now() - window._sfOcrLastCallAt);
                        if (wait > 0) await new Promise(r => setTimeout(r, wait));
                    }
                    try {
                        window._sfOcrLastCallAt = Date.now();
                        const res = await callGeminiApi(prompt, dataUrl, 'image/jpeg', { maxAttempts: 1, timeoutMs: 30000 });
                        text = ((res && res.text) || '').trim();
                        failStreak = 0;
                        if (text.length >= 2) aiPages++; else text = '';
                    } catch (err) {
                        failStreak++;
                        const m = String(err && err.message || '').toLowerCase();
                        if (failStreak >= 2 || m.includes('api key') || m.includes('401') || m.includes('403')) aiOn = false; // all providers failing -> offline for the rest
                        text = '';
                    }
                }
                if (!text) {
                    text = await _sfTesseractOcr(dataUrl);
                    if (text) offlinePages++;
                }
                if (text) pages.push(text);
            }
            if (!pages.length) throw new Error('No readable text found in this PDF, even with OCR.');
            let out = pages.join('\n\n');
            if (pdf.numPages > total) out += '\n\n[... OCR stopped after ' + total + ' of ' + pdf.numPages + ' pages ...]';
            console.log('PDF OCR done: ' + aiPages + ' page(s) via AI, ' + offlinePages + ' page(s) via offline OCR');
            return out;
        }

        async function extractTextFromPDF(file) {
            const arrayBuffer = await file.arrayBuffer();
            if (typeof pdfjsLib === 'undefined') throw new Error("PDF.js library not loaded");
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            let fullText = "";
            // Text layer: first 50 pages
            const maxPages = Math.min(pdf.numPages, 50);
            for (let i = 1; i <= maxPages; i++) {
                const page = await pdf.getPage(i);
                const textContent = await page.getTextContent();
                fullText += textContent.items.map(item => item.str).join(" ") + "\n\n";
            }
            if (pdf.numPages > 50) fullText += `\n[... ${pdf.numPages - 50} more pages truncated for length ...]`;
            const cleaned = fullText.replace(/\s+/g, " ").trim();
            if (cleaned.length >= 10) return cleaned;
            // No text layer = scanned PDF -> OCR (AI first, offline OCR as the last resort)
            return await _sfOcrScannedPdf(pdf);
        }


        function setDeckGenProgress(percent, statusText) {
            const bar = document.getElementById('deckGenProgressBar');
            const pct = document.getElementById('deckGenPercentText');
            const status = document.getElementById('deckGenStatusText');
            if (bar) bar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
            if (pct) pct.textContent = `${Math.round(percent)}%`;
            if (status && statusText) status.textContent = statusText;
        }

        function showDeckGenLoading() {
            document.getElementById('deckMainView').classList.add('hidden');
            document.getElementById('deckReviewView').classList.add('hidden');
            document.getElementById('deckResultContainer').classList.add('hidden');
            document.getElementById('deckGenLoadingView').classList.remove('hidden');
            setDeckGenProgress(0, 'Preparing materials...');
        }

        function hideDeckGenLoading() {
            document.getElementById('deckGenLoadingView').classList.add('hidden');
            document.getElementById('deckMainView').classList.remove('hidden');
        }


        function isMultipleChoiceQuestion(q) {
            if (!q || typeof q !== 'string') return false;
            const lower = q.toLowerCase();
            const mcqPatterns = [
                /which of the following/,
                /select the (best|correct|right)/,
                /choose the (best|correct|right)/,
                /what is the correct/,
                /\b[a-d]\)\s/,
                /\b[a-d]\.\s/,
                /options?:/,
                /\(a\)|\(b\)|\(c\)|\(d\)/,
                /a\)\s.*b\)\s/,
                /multiple.?choice/
            ];
            return mcqPatterns.some(p => p.test(lower));
        }

        async function generateAiFlashcards() {
            showDeckGenLoading(); const _wantedCards = (typeof getFlashWantedCount==='function' ? getFlashWantedCount() : 10); const _deckMode = (window._sfFlashV092 && window._sfFlashV092.mode) || 'no';
            try {
                setDeckGenProgress(15, 'Collecting study materials...');
                await new Promise(r => setTimeout(r, 200));

                let materialContext = materials.map(m => `File: ${m.name}\nContent:\n${(m.content || '').slice(0, 3000)}`).join("\n\n").slice(0, 12000);

                let promptText;
                if (materialContext.trim().length > 0) {
                    // Truncate very large contexts to stay within token limits
                    if (materialContext.length > 28000) {
                        materialContext = materialContext.slice(0, 28000) + "\n\n[...truncated for length...]";
                    }
                    promptText = `Based on the following study materials, generate a JSON array. IMPORTANT (V0.92 Better Prompt): First reuse questions that appear in the materials file (Kisi-Kisi / Latihan Soal / Essay). If the user has already used all questions from the file (used questions list is provided), then generate NEW AI questions from the same materials with the same topics. Do NOT repeat used questions. Generate a JSON array of exactly ${_wantedCards} flashcards for active recall practice. Each flashcard must contain: {"q":"question", "a":"answer", "readingText":"full reading passage if the question is based on a paragraph, story, article, dialogue, or reading comprehension text; otherwise empty string", "imageQuery":"optional short search term for a helpful diagram, photo, chart or map; omit if no image helps", "answerImageQuery":"optional short search term for an image of the answer itself; omit if the answer needs no picture"}.

CRITICAL RULES:
1. ALL questions MUST be open-ended recall questions. NEVER generate multiple-choice questions.
2. Do NOT include options (A, B, C, D), "which of the following", "select the best", or any choice lists in the question.
3. If the original concept would normally be a multiple-choice item, rewrite it as a direct open-ended question that tests the same idea/subject (e.g., "What is the capital of France?" instead of "Which of the following is the capital of France? A) London...").
4. Every flashcard must include q, a, and readingText.
5. If the question refers to a passage, copy the complete passage into readingText.
6. If the question does not require a passage, set readingText to "".
7. Do not summarize passages.
8. If a diagram, photo, chart or map would help the student recall the answer, add an optional "imageQuery" string with a short descriptive search term. Omit it when no image is useful. Do not invent image URLs.
9. If the answer itself is visual (an organ, a shape, a map, a formula diagram), add an optional "answerImageQuery" string. This image is shown only on the answer side. Omit it when the answer needs no picture.
10. Return ONLY valid JSON. No markdown. No code blocks.

Study Materials: ${materialContext}`;
                } else {
                    promptText = `Generate a JSON array of exactly ${_wantedCards} open-ended flashcards covering essential study habits and learning strategies. Each object must contain keys "q" and "a". Optional "imageQuery" is a short search term for a helpful diagram/photo. Optional "answerImageQuery" is a short search term for an image of the answer itself (shown only on the answer side). 
IMPORTANT: Questions must be open-ended recall questions only. Do NOT create multiple-choice questions or include any answer options. Return ONLY a valid JSON array, no markdown.`;
                }

                setDeckGenProgress(40, 'Generating flashcards, please wait...');
                const res = await callGeminiApi(promptText + _SF_SUBJECT_RULE_ARRAY);

                setDeckGenProgress(75, 'Parsing flashcards...');
                await new Promise(r => setTimeout(r, 150));

                let cards = parseAiJson(res.text);
                window._sfLastDeckSubject = _sfRememberSubject(cards);
                if (!Array.isArray(cards)) {
                    throw new Error("AI did not return a valid array of flashcards");
                }
                // Normalize cards to {q, a}
                cards = cards.map(c => ({
                    q: c.q || c.question || c.prompt || String(c),
                    a: c.a || c.answer || c.explanation || '',
                    readingText: c.readingText || ''
                })).filter(c => c.q && c.a);

                if (cards.length === 0) {
                    throw new Error("No valid flashcards could be extracted from the AI response");
                }

                // Post-process: convert any remaining multiple-choice style questions to open-ended
                setDeckGenProgress(82, 'Ensuring open-ended questions...');
                for (let i = 0; i < cards.length; i++) {
                    if (isMultipleChoiceQuestion(cards[i].q)) {
                        try {
                            const rewritePrompt = `Rewrite the following question as a clear open-ended recall question. Keep the exact same idea, subject, and learning goal. Do NOT include any answer choices or options. Return ONLY the rewritten question text, nothing else.\n\nOriginal question: ${cards[i].q}`;
                            const rewriteRes = await callGeminiApi(rewritePrompt);
                            const newQ = (rewriteRes.text || '').trim().replace(/^[\"'`]+|[\"'`]+$/g, '');
                            if (newQ && newQ.length > 5 && !isMultipleChoiceQuestion(newQ)) {
                                cards[i].q = newQ;
                            }
                        } catch (rwErr) {
                            console.warn("Failed to rewrite MCQ card:", rwErr);
                        }
                    }
                }

                setDeckGenProgress(90, 'Saving deck...'); if(typeof showAutoSaveIndicatorV092==='function') showAutoSaveIndicatorV092();
                const deckTitle = materials.length > 0 ? `Deck: ${materials[materials.length - 1].name.slice(0, 20)}` : `AI Deck ${decks.length + 1}`;
                const newDeck = {
                    username: currentUser,
                    title: deckTitle,
                    desc: materials.length > 0 ? 'Generated from uploaded materials' : 'General Study Deck', mode: (typeof _deckMode !== 'undefined' ? _deckMode : (window._sfFlashV092 && window._sfFlashV092.mode) || 'no'),
                    subject: window._sfLastDeckSubject || null,
                    cards
                };

                const id = await db.decks.add(newDeck);
                newDeck.id = id;
                decks.push(newDeck);
                renderDecks();
                await saveAccountData();
updateStats();

alert("✨ Flashcard deck generated successfully!");
                hideDeckGenLoading();
            } catch (e) {
                hideDeckGenLoading();
                console.error(e);
                alert("Flashcard generation failed: " + (e.message || e));
            }
        }

        function openReviewDeck(idx) {
            activeReviewDeck = decks[idx]; if (activeReviewDeck && activeReviewDeck.mode) { try { window._sfFlashV092.mode = activeReviewDeck.mode; } catch(e){} }
             try {
               const _title = decks[idx]?.title || 'deck';
               const _lockUntil = parseInt(localStorage.getItem('studyforge_deck_lock_' + _title) || '0', 10) || 0;
               if (_lockUntil && Date.now() < _lockUntil) {
                 const _leftMin = Math.ceil((_lockUntil - Date.now()) / 60000);
                 const _leftDays = (_lockUntil - Date.now()) / (24*60*60*1000);
                 const _msg = _leftDays >= 1 ? ("Deck '" + _title + "' is locked for Repetition. Come back in " + _leftDays.toFixed(1) + " days.") : ("Deck '" + _title + "' is locked for Recall Memory. Come back in " + _leftMin + " mins.");
                 alert("Locked: " + _msg);
                 activeReviewDeck = null;
                 return;
               }
               window._sfFlashV092.failedList = [];
               const _rb = document.getElementById('deckRegenerateBtnV092'); if (_rb) _rb.classList.add('hidden');
               const _le = document.getElementById('deckLockStatusV092'); if (_le) _le.classList.add('hidden');
             } catch(e){}

            currentCardIndex = 0; cardMasteredCount = 0; isCardFlipped = false; cardFlipLocked = false; window._sfFlashRatings = { mastered: 0, good: 0, retry: 0 };
            document.getElementById('deckMainView').classList.add('hidden');
            document.getElementById('deckResultContainer').classList.add('hidden');
            document.getElementById('deckReviewView').classList.remove('hidden');
            loadCardContent();
        }

        function closeReviewDeck() {
            hideFnfBanner();
            // Stop win/lose result music when leaving the result screen
            if (currentResultAudio) {
                currentResultAudio.pause();
                currentResultAudio.currentTime = 0;
                currentResultAudio.src = "";
                currentResultAudio.load();
                currentResultAudio = null;
            }
            document.getElementById('deckReviewView').classList.add('hidden');
            document.getElementById('deckResultContainer').classList.add('hidden');
            document.getElementById('deckGenLoadingView')?.classList.add('hidden');
            document.getElementById('deckMainView').classList.remove('hidden');
            activeReviewDeck = null;
        }

        function loadCardContent() {
            if (!activeReviewDeck) return;
            const card = activeReviewDeck.cards[currentCardIndex];
            document.getElementById("cardQuestionText").textContent = card.q;
            document.getElementById("cardAnswerText").textContent = card.a;
            const cardImg = document.getElementById("cardImageContainer");
            if (cardImg) {
                if (card.imageQuery) {
                    cardImg.classList.remove("hidden");
                    cardImg.innerHTML = sfQuestionImageHtml("cardImg-" + currentCardIndex, card.imageQuery);
                    sfFillQuestionImage("cardImg-" + currentCardIndex, card.imageQuery);
                } else {
                    cardImg.classList.add("hidden");
                    cardImg.innerHTML = "";
                }
            }
            const cardAnsImg = document.getElementById("cardAnswerImageContainer");
            if (cardAnsImg) {
                if (card.answerImageQuery) {
                    cardAnsImg.classList.remove("hidden");
                    cardAnsImg.innerHTML = sfQuestionImageHtml("cardAnsImg-" + currentCardIndex, card.answerImageQuery);
                    sfFillQuestionImage("cardAnsImg-" + currentCardIndex, card.answerImageQuery);
                } else {
                    cardAnsImg.classList.add("hidden");
                    cardAnsImg.innerHTML = "";
                }
            }
            const rb=document.getElementById("cardReadingContainer");
            const rt=document.getElementById("cardReadingText");
            if(card.readingText && card.readingText.trim()){rt.textContent=card.readingText;rb.classList.remove("hidden");}
            else{rt.textContent="";rb.classList.add("hidden");}
            document.getElementById("reviewProgressLabel").textContent = `Card ${currentCardIndex + 1} of ${activeReviewDeck.cards.length}`;
            if (isCardFlipped) toggleCardFlip();
        }

        function toggleCardFlip() {
            if (cardFlipLocked) return;
            const inner = document.getElementById('flashcardInner');
            const notice = document.getElementById('antiCheatLockNotice');
            if (!isCardFlipped) {
                isCardFlipped = true;
                inner.style.transform = 'rotateY(180deg)';
            } else {
                cardFlipLocked = true;
                notice.classList.remove('hidden');
                setTimeout(() => {
                    isCardFlipped = false;
                    inner.style.transform = 'rotateY(0deg)';
                    notice.classList.add('hidden');
                    cardFlipLocked = false;
                }, 1000);
            }
        }

        function recordCardReview(rating) { if (!activeReviewDeck) return;
            if (rating === true) rating = 'mastered'; else if (rating === false) rating = 'retry';
            const passed = rating !== 'retry';
            if (!window._sfFlashRatings) window._sfFlashRatings = { mastered: 0, good: 0, retry: 0 };
            window._sfFlashRatings[rating] = (window._sfFlashRatings[rating] || 0) + 1;
            try { sfSticker(passed, 'flash', currentCardIndex); } catch(e){}
            if (passed) { cardMasteredCount++; } else { try { if (!window._sfFlashV092.failedList) window._sfFlashV092.failedList = []; window._sfFlashV092.failedList.push(activeReviewDeck.cards[currentCardIndex]); } catch(e){} }
            /* Per-card spaced-repetition record: Retry = again, Good = good, Mastered = easy */
            try { updateSRSV092((activeReviewDeck.title || 'deck') + '_' + currentCardIndex, rating === 'retry' ? 'again' : (rating === 'good' ? 'good' : 'easy')); } catch(e){}
            const inner = document.getElementById('flashcardInner');
            isCardFlipped = false;
            inner.style.transform = 'rotateY(0deg)';

            setTimeout(() => {
                currentCardIndex++;
                if (currentCardIndex >= activeReviewDeck.cards.length) {
                    document.getElementById('deckReviewView').classList.add('hidden');
                    document.getElementById('deckResultContainer').classList.remove('hidden');
                     try {
                       const _mode = window._sfFlashV092.mode;
                       const _regenBtn = document.getElementById('deckRegenerateBtnV092');
                       const _lockEl = document.getElementById('deckLockStatusV092');
                       const _deckTitle = activeReviewDeck?.title || 'deck';
                       const _lockKey = 'studyforge_deck_lock_' + _deckTitle;
                       if (_mode === 'fixgaps') {
                         if (_regenBtn) _regenBtn.classList.remove('hidden');
                         if (_lockEl) { _lockEl.classList.remove('hidden'); _lockEl.textContent = "Fix Gaps: Tap Regenerate to make a new deck with your failed cards + new fillers."; }
                       } else if (_mode === 'recall') {
                         if (_regenBtn) _regenBtn.classList.add('hidden');
                         const _rt = window._sfFlashRatings || { mastered: 0, good: 0, retry: 0 };
                         const _stepKey = 'studyforge_deck_step_recall_' + _deckTitle;
                         let _step = parseInt(localStorage.getItem(_stepKey) || '0', 10) || 0;
                         if (_rt.retry > 0) _step = 0; /* any Retry = back to 10 mins */
                         const _intervals = window._sfFlashV092.recallIntervals || [10,15,20,25];
                         const _waitMin = _intervals[Math.min(_step, _intervals.length-1)] + (_step >= _intervals.length ? (_step - _intervals.length + 1) * 5 : 0);
                         localStorage.setItem(_stepKey, String(_step + 1));
                         window._sfFlashV092.recallStep = _step + 1;
                         const _until = Date.now() + _waitMin * 60 * 1000;
                         localStorage.setItem(_lockKey, String(_until));
                         if (_lockEl) { _lockEl.classList.remove('hidden'); _lockEl.textContent = "Recall Memory: Deck locked for " + _waitMin + " mins" + (_rt.retry > 0 ? " (you used Retry, so the timer went back to the start)" : "") + ". Come back after the timer."; }
                         try { if (typeof scheduleRecallNotificationV092==='function') scheduleRecallNotificationV092(_waitMin); } catch(e){}
                       } else if (_mode === 'repetition') {
                         if (_regenBtn) _regenBtn.classList.add('hidden');
                         const _rtR = window._sfFlashRatings || { mastered: 0, good: 0, retry: 0 };
                         const _stepKeyR = 'studyforge_deck_step_repetition_' + _deckTitle;
                         let _stepR = parseInt(localStorage.getItem(_stepKeyR) || '0', 10) || 0;
                         const _ladder = [1,3,7,14];
                         const _allMastered = _rtR.retry === 0 && _rtR.good === 0 && _rtR.mastered > 0;
                         let _days, _nextStep;
                         if (_rtR.retry > 0) { _days = _ladder[0]; _nextStep = 1; }                 /* Retry: sooner, restart ladder */
                         else if (_allMastered) { _days = _ladder[Math.min(_stepR + 1, 3)]; _nextStep = _stepR + 2; } /* all Mastered: skip a step */
                         else { _days = _ladder[Math.min(_stepR, 3)]; _nextStep = _stepR + 1; }      /* Good: normal next step */
                         localStorage.setItem(_stepKeyR, String(_nextStep));
                         window._sfFlashV092.repetitionStep = _nextStep;
                         const _untilR = Date.now() + _days * 24 * 60 * 60 * 1000;
                         try { localStorage.setItem('studyforge_deck_due_' + _deckTitle, String(_untilR)); } catch(e){}
                         localStorage.setItem(_lockKey, String(_untilR));
                         if (_lockEl) { _lockEl.classList.remove('hidden'); _lockEl.textContent = "Repetition: Deck locked for " + _days + " day(s). Retry = 1d, Good = next step, all Mastered = skip a step (1d -> 3d -> 7d -> 14d). We'll remind you when it's due."; }
                       } else {
                         if (_regenBtn) _regenBtn.classList.add('hidden');
                         if (_lockEl) _lockEl.classList.add('hidden');
                       }
                     } catch(e){}

                    sfCountUp(document.getElementById('deckScorePercentText'), Math.round((cardMasteredCount/activeReviewDeck.cards.length)*100), true, () => { playQuizResultMusic(true); triggerFnfBanner('win'); playCoinsSfx(); });
                    try {
                        const _pct = Math.round((cardMasteredCount/activeReviewDeck.cards.length)*100);
                        const _txt = activeReviewDeck.cards.map(c => (c.q || '') + ' ' + (c.a || '')).join(' ').slice(0, 1500);
                        const _sub = _sfPickSubject(activeReviewDeck.subject, _txt, activeReviewDeck.title);
                        _sfLogActivity('flashcards', _sub, _pct, { deck: activeReviewDeck.title || '', sample: _sub === 'General' ? _txt.slice(0, 600) : undefined });
                    } catch (e) { console.warn('flashcard analytics failed', e); }
                    const completionBonusXp = 30;
const completionBonusCoins = 30;

const _fr = window._sfFlashRatings || { mastered: cardMasteredCount, good: 0, retry: 0 };
const _cardPts = (_fr.mastered * 10) + (_fr.good * 5);
userProfile.xp += _cardPts + completionBonusXp;
userProfile.coins += _cardPts + completionBonusCoins;

saveAccountData();
registerGameCompletionStreak();

document.getElementById('deckXpEarnedText').textContent =
`+${_cardPts + completionBonusCoins} Coins & +${_cardPts + completionBonusXp} XP Earned`;

if (typeof recordGameWin === 'function') recordGameWin('decks', false);
updateStats();
                } else { loadCardContent(); }
            }, 1000);
        }

        async function fetchAiTipForCard() {
            const cardIndex = currentCardIndex;
            const cardText = activeReviewDeck.cards[cardIndex].q;

            openAiTipModal("Generating hint...");

            try {
                const res = await callGeminiApi(
                    `Hint for: ${cardText}`
                );

                if (cardIndex !== currentCardIndex) {
                    return;
                }

                document.getElementById('aiTipTextContent').textContent =
                    res?.text || "No hint available.";
            } catch (err) {
                document.getElementById('aiTipTextContent').textContent =
                    "Failed to generate hint.";
                console.error(err);
            }
        }

        async function fetchAiTipForQuiz() {
            if (!activeQuizQuestions.length) return;

            const questionIndex = currentQuizQuestionIndex;
            const questionText = activeQuizQuestions[questionIndex].q;

            openAiTipModal("Generating hint...");

            try {
                const res = await callGeminiApi(
                    `Hint for quiz: ${questionText}`
                );

                if (questionIndex !== currentQuizQuestionIndex) {
                    return;
                }

                document.getElementById('aiTipTextContent').textContent =
                    res?.text || "No hint available.";
            } catch (err) {
                document.getElementById('aiTipTextContent').textContent =
                    "Failed to generate hint.";
                console.error(err);
            }
        }

        function openAiTipModal(txt) { document.getElementById('aiTipTextContent').textContent = txt; document.getElementById('aiTipModal').classList.remove('hidden'); }
        function closeAiTipModal() { document.getElementById('aiTipModal').classList.add('hidden'); }

        async function startAiQuiz() {
            const qty = document.getElementById('quizQuantitySelect').value;
            document.getElementById('quizStartContainer').classList.add('hidden');
            document.getElementById('quizLoadingContainer').classList.remove('hidden');
            try { var _ql = document.querySelector('#quizLoadingContainer p'); if (_ql) _ql.textContent = 'Synthesizing quiz questions with the AI (' + sfNextModelLabelV126() + ')...'; } catch (_) {}

            try {
                /* Extract text from uploaded IndexedDB materials */
                let materialContext = materials.map(m => `File: ${m.name}\nContent:\n${m.content}`).join("\n\n");
                
                let promptText;
                if (materialContext.trim().length > 0) {
                    promptText = `Based on the following study materials, generate a JSON array. IMPORTANT (V0.92 Better Prompt): First reuse questions that appear in the materials file (Kisi-Kisi / Latihan Soal / Essay). If the user has already used all questions from the file (used questions list is provided), then generate NEW AI questions from the same materials with the same topics. Do NOT repeat used questions. Generate a JSON array of ${qty} multiple-choice questions.

READ THIS FIRST - the materials are often OCR text from photos of handwritten notebooks, so they can contain misspelled words, broken sentences, random letters, stray numbers, page numbers, and doodle noise. Follow these steps:
1. Silently work out what the materials are REALLY about. Find the real subject and the key concepts (for example, "Globalisasi" means Globalization), using the words you can recognise plus your own knowledge of that subject. Fix misspellings in your head.
2. Write questions about the CONCEPTS and FACTS of that subject, the way a good teacher would test a student on the topic. Do NOT write questions about the exact wording of the messy text.
3. NEVER copy garbled, misspelled, or nonsense text into a question, an option, or an explanation. NEVER quote a fragment you do not fully understand. If a part of the notes is unreadable, skip that part and use the parts that make sense.
4. CRITICAL — READING PASSAGES & DIALOGUES: If a question refers to a dialogue, conversation, passage, text, article, story, excerpt, or "the materials" (using phrases such as "according to the dialogue", "in the passage", "from the text", "in the conversation", etc.), you MUST put the FULL, clean, complete relevant dialogue or passage into the "readingText" field. The student must be able to answer using only the question + the readingText. If you cannot provide the full clean text, rewrite the question so it is completely self-contained and does not refer to any external dialogue or passage. NEVER generate a question that says "according to the dialogue" (or similar) without including that dialogue in readingText.
5. If the whole text is too messy to understand, pick the clearest keywords or the title/topic you can recognise and ask accurate general-knowledge questions about that topic. Do NOT invent random facts, and do not produce questions that make no sense.
6. Every question must be factually correct and have exactly ONE clearly correct option, plus 3 plausible but wrong options. Write in the same language as the materials (for example Indonesian notes get Indonesian questions). Mix easy and harder questions, and cover different parts of the topic.
Keys required for each object:
- "q": The main question string.
- "options": An array of 4 multiple choice options.
- "correct": Index (0-3) of the correct option.
- "explanation": 1-2 short sentences, in the same language as the question, saying why the correct option is right.
- "readingText": (String or null) REQUIRED whenever the question refers to a dialogue, conversation, passage, text, article, or story. Put the FULL clean relevant text here so the student can read it. If the source text is too messy or unclear, do not refer to it in the question at all — rewrite the question to be self-contained. For questions that do not need any extra text, set this to null.
- "imageQuery": (Optional string) When a diagram, photo, chart, map, or other visual would help the student answer (for any question type), add a short descriptive search term such as "photosynthesis diagram" or "human heart anatomy". Do not invent an image URL. Omit the field when no image is useful.
- "answerImageQuery": (Optional string) A short search term for an image of the correct answer itself (shown only after the quiz, in the review). Use when the correct answer is visual. Omit when not useful.

Study Materials:
${materialContext}`;
                } else {
                    promptText = `Generate a JSON array of ${qty} multiple-choice questions. Keys: "q", "options" (array of 4 strings), "correct" (index 0-3), "explanation" (1-2 short sentences, same language as the question, why the correct option is right), "readingText" (null or passage string if applicable), "imageQuery" (optional short search term for a helpful diagram/photo/chart, or omit), "answerImageQuery" (optional short search term for an image of the correct answer, shown only in review, or omit).`;
                }

                const res = await callGeminiApi(promptText + _SF_SUBJECT_RULE_ARRAY);
                activeQuizQuestions = parseAiJson(res.text);
                // V1.64: Drop questions that refer to a dialogue/passage but forgot to include it
                activeQuizQuestions = (activeQuizQuestions || []).filter(function(q) {
                    if (!q || typeof q.q !== 'string') return false;
                    var needsReading = /according to (the )?(dialogue|passage|text|excerpt|article|story|conversation)|in the (dialogue|passage|text|excerpt|conversation)|from the (dialogue|passage|text)/i.test(q.q);
                    if (needsReading && (!q.readingText || !String(q.readingText).trim())) {
                        console.warn('[StudyForge] Filtered incomplete question (missing readingText):', q.q);
                        return false;
                    }
                    return true;
                });
                if (!activeQuizQuestions.length) {
                    throw new Error("The AI generated questions that referred to a dialogue or passage but did not include the text. Please try generating the quiz again.");
                }

                window._sfQuizSubject = _sfRememberSubject(activeQuizQuestions);
                var _qb = document.getElementById('quizModelBadge'); if (_qb) _qb.textContent = 'Model: ' + sfLastModelNameV126();
                if (!Array.isArray(activeQuizQuestions)) {
                    throw new Error("AI did not return a valid array of quiz questions");
                }
                currentQuizQuestionIndex = 0; 
                quizScore = 0;
                quizUserAnswers = new Array(activeQuizQuestions.length).fill(null);
                document.getElementById('quizLoadingContainer').classList.add('hidden');
                document.getElementById('quizActiveContainer').classList.remove('hidden');
                loadQuizQuestion();
                startQuizTimer(window._sfQuizMinutes);
            } catch (e) {
                const msg = "Quiz generation failed: " + (e.message || e) + (window._sfLastAiTrace ? " | Gemini: " + window._sfLastAiTrace.gemini + " | OpenAI: " + window._sfLastAiTrace.openai + " | Groq: " + (window._sfLastAiTrace.groq || "n/a") + " | Claude: " + (window._sfLastAiTrace.claude || "n/a") + " | Custom: " + (window._sfLastAiTrace.custom || "n/a") : "");
                alert(msg);
                try {
                    const sc = document.getElementById('quizStartContainer');
                    if (sc) { let err = document.getElementById('_sfQuizError'); if (!err) { err = document.createElement('p'); err.id = '_sfQuizError'; err.className = 'text-xs font-bold text-red-500'; sc.prepend(err); } err.textContent = msg; }
                } catch (_) {}
                resetQuiz();
                if (!sfHasAnyAiKeyV126() && typeof openSettingsModal === 'function') openSettingsModal();
            }
        }

        let quizTimerId = null;
        function stopQuizTimer() { clearInterval(quizTimerId); }
        // The clock starts once the questions are ready, so AI loading time does not count
        function startQuizTimer(minutes) {
            stopQuizTimer();
            const label = document.getElementById('quizTimeLeft');
            label.classList.toggle('hidden', !minutes);
            if (!minutes) return;
            const end = Date.now() + minutes * 60000;
            window._sfQuizEnd = end;
            const tick = () => {
                const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
                label.textContent = '⏱ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
                label.style.color = left <= 10 ? '#ef4444' : '';
                if (left > 0) return;
                stopQuizTimer();
                if (typeof closeAiTipModal === 'function') closeAiTipModal();
                currentQuizQuestionIndex = activeQuizQuestions.length - 1;
                continueQuiz(); // ends the quiz; unchecked questions count as wrong
            };
            tick();
            quizTimerId = setInterval(tick, 250);
        }

        function loadQuizQuestion() {
            const q = activeQuizQuestions[currentQuizQuestionIndex];
            document.getElementById('quizQuestionNumber').textContent = `Question ${currentQuizQuestionIndex + 1} of ${activeQuizQuestions.length}`;

            const prevBtn = document.getElementById('quizPrevBtn');
            const nextBtn = document.getElementById('quizNextBtn');
            if (prevBtn) {
                prevBtn.style.visibility = currentQuizQuestionIndex === 0 ? 'hidden' : 'visible';
                prevBtn.disabled = currentQuizQuestionIndex === 0;
            }
            if (nextBtn) {
                const isLast = currentQuizQuestionIndex >= activeQuizQuestions.length - 1;
                nextBtn.style.visibility = isLast ? 'hidden' : 'visible';
                nextBtn.disabled = isLast;
            }
            
            // Check if question includes a reading passage
            const readingContainer = document.getElementById('quizReadingContainer');
            const readingTextEl = document.getElementById('quizReadingText');
            
            var needsReading = q && typeof q.q === 'string' && /according to (the )?(dialogue|passage|text|excerpt|article|story|conversation)|in the (dialogue|passage|text|excerpt|conversation)|from the (dialogue|passage|text)/i.test(q.q);
            if (q.readingText && q.readingText.trim().length > 0) {
                readingTextEl.textContent = q.readingText;
                readingContainer.classList.remove('hidden');
            } else if (needsReading) {
                readingTextEl.textContent = 'The AI referred to a dialogue or passage but did not include it. This question may be incomplete — check your uploaded materials for the original text.';
                readingContainer.classList.remove('hidden');
            } else {
                readingTextEl.textContent = '';
                readingContainer.classList.add('hidden');
            }

            document.getElementById('quizQuestionText').textContent = q.q;

            const imgBox = document.getElementById('quizImageContainer');
            if (imgBox) {
                if (q.imageQuery) {
                    imgBox.classList.remove('hidden');
                    imgBox.innerHTML = sfQuestionImageHtml('quizImg-' + currentQuizQuestionIndex, q.imageQuery);
                    sfFillQuestionImage('quizImg-' + currentQuizQuestionIndex, q.imageQuery);
                } else {
                    imgBox.classList.add('hidden');
                    imgBox.innerHTML = '';
                }
            }

            document.getElementById('quizOptionsContainer').innerHTML = q.options.map((opt, i) =>
                `<button onclick="selectQuizOption(${i})" class="w-full p-3 rounded-xl glass-panel text-left text-xs font-semibold hover:bg-brand-500 hover:text-white transition-all shadow-md">${sfRichV(opt)}</button>`
            ).join('');
            quizPendingPick = null;
            if (quizUserAnswers[currentQuizQuestionIndex] != null) return showQuizFeedback();
            const check = document.createElement('button');
            check.id = 'quizCheckBtn';
            check.className = 'w-full py-3 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl text-xs disabled:opacity-40';
            check.textContent = 'Check answer';
            check.disabled = true;
            check.onclick = checkQuizAnswer;
            document.getElementById('quizOptionsContainer').append(check);
        }

        // Locks the options, marks right/wrong, explains a wrong answer and adds the Continue button
        function showQuizFeedback() {
            const q = activeQuizQuestions[currentQuizQuestionIndex];
            const picked = quizUserAnswers[currentQuizQuestionIndex];
            const box = document.getElementById('quizOptionsContainer');
            const check = document.getElementById('quizCheckBtn');
            if (check) check.remove();
            const buttons = Array.from(box.children);

            buttons.forEach((btn, i) => {
                btn.disabled = true;
                btn.className = 'w-full p-3 rounded-xl border-2 text-left text-xs font-semibold';
                if (i === q.correct) {
                    btn.className += ' border-emerald-500 bg-emerald-500/20';
                    btn.insertAdjacentText('afterbegin', '✓ ');
                } else if (i === picked) {
                    btn.className += ' border-red-500 bg-red-500/20';
                    btn.insertAdjacentText('afterbegin', '✗ ');
                } else {
                    btn.className += ' border-transparent opacity-50';
                }
            });

            if (picked !== q.correct) {
                const note = document.createElement('p');
                note.className = 'p-3 rounded-xl bg-red-500/10 text-xs leading-relaxed';
                const answer = buttons[q.correct] ? buttons[q.correct].textContent.replace('✓ ', '') : '';
                note.textContent = q.explanation || ('The correct answer is: ' + answer);
                buttons[picked].after(note);
            }

            const next = document.createElement('button');
            next.className = 'w-full py-3 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl text-xs';
            next.textContent = 'Continue';
            next.onclick = () => { next.disabled = true; continueQuiz(); };
            box.append(next);
        }

        function prevQuizQuestion() {
            if (currentQuizQuestionIndex > 0) {
                currentQuizQuestionIndex--;
                loadQuizQuestion();
            }
        }

        function nextQuizQuestion() {
            if (currentQuizQuestionIndex < activeQuizQuestions.length - 1) {
                currentQuizQuestionIndex++;
                loadQuizQuestion();
            }
        }

        let quizPendingPick = null;
        // Picking only highlights the option, so it can still be changed
        function selectQuizOption(idx) {
            if (quizUserAnswers[currentQuizQuestionIndex] != null) return;
            quizPendingPick = idx;
            const box = document.getElementById('quizOptionsContainer');
            Array.from(box.children).slice(0, activeQuizQuestions[currentQuizQuestionIndex].options.length).forEach((btn, i) => {
                btn.classList.toggle('bg-brand-500', i === idx);
                btn.classList.toggle('text-white', i === idx);
            });
            document.getElementById('quizCheckBtn').disabled = false;
        }

        function checkQuizAnswer() {
            const idx = quizPendingPick;
            if (idx === null || quizUserAnswers[currentQuizQuestionIndex] != null) return;
            const currentQ = activeQuizQuestions[currentQuizQuestionIndex];
            const isCorrect = idx === currentQ.correct;

            try { sfSticker(isCorrect, 'quiz', currentQuizQuestionIndex); } catch(e){}
            if (isCorrect) {
                quizScore++;
                if (typeof recordCorrectAnswer === 'function') recordCorrectAnswer();
            }

            quizUserAnswers[currentQuizQuestionIndex] = idx;
            showQuizFeedback();
        }

        async function continueQuiz() {
            const currentQ = activeQuizQuestions[currentQuizQuestionIndex];
            currentQuizQuestionIndex++;

            if (currentQuizQuestionIndex >= activeQuizQuestions.length) {
                stopQuizTimer();
                document.getElementById('quizActiveContainer').classList.add('hidden');
                document.getElementById('quizResultContainer').classList.remove('hidden');
                const finalPercent = Math.round((quizScore/activeQuizQuestions.length)*100);
                sfCountUp(document.getElementById('quizScorePercentText'), finalPercent, finalPercent >= 50, () => {
                    playQuizResultMusic(finalPercent >= 50);
                    triggerFnfBanner(finalPercent >= 50 ? 'win' : 'lose');
                    if (finalPercent >= 50) playCoinsSfx();
                });
                
                const resultTitle = document.getElementById('quizResultTitle');
                const iconBox = document.getElementById('quizResultIconBox');
                const icon = document.getElementById('quizResultIcon');

                const isWin = finalPercent >= 50;

                if (isWin) {
                    resultTitle.textContent = "Quiz Completed!";
                    iconBox.className = "w-16 h-16 bg-emerald-500/20 text-emerald-500 rounded-3xl mx-auto flex items-center justify-center text-2xl";
                    icon.className = "fa-solid fa-trophy";
                    if (typeof recordGameWin === 'function') recordGameWin('quizzes', false);
                } else {
                    resultTitle.textContent = "Quiz Completed!";
                    iconBox.className = "w-16 h-16 bg-red-500/20 text-red-500 rounded-3xl mx-auto flex items-center justify-center text-2xl";
                    icon.className = "fa-solid fa-skull text-red-500";
                }

                userProfile.xp += quizScore * 15; 
                userProfile.coins += quizScore * 10; 
                userProfile.quizzesCompleted++;

                // V1.23: fold the score into the running number, then discard the raw quiz data
                let _matContent = "";
                try{ _matContent = (typeof materials!=='undefined' ? materials.map(m=>m.content||"").join("\n\n") : "") || ""; }catch(e){}
                const _qSub = _sfPickSubject(window._sfQuizSubject, _matContent || currentQ.q || "");
                try { _sfFoldScore("quiz", _qSub, finalPercent); } catch (e) {}

                await saveAccountData(); 
                registerGameCompletionStreak();
                renderSubjectBarChart();
                refineSubjectsWithAI(); // background: AI names the subject if keywords couldn't
            } else { 
                loadQuizQuestion(); 
            }
        }


        // ========== QUEST & MISSION SYSTEM ==========
        let questProgress = {
            easyWins: 0,
            normalCorrect: 0,
            diffWins: { homework: 0, decks: 0, quizzes: 0, wordgame: 0 },
            hardWordWins: 0,
            claimedEasy: false,
            claimedNormal: false,
            claimedDiff: false,
            claimedHard: false,
            cooldownUntil: 0
        };

        function loadQuestProgress() {
            try {
                const saved = localStorage.getItem('studyforge_quests');
                if (saved) Object.assign(questProgress, JSON.parse(saved));
            } catch (e) {}
            if (!questProgress.diffWins) questProgress.diffWins = { homework: 0, decks: 0, quizzes: 0, wordgame: 0 };
        }

        function saveQuestProgress() {
            localStorage.setItem('studyforge_quests', JSON.stringify(questProgress));
        }

        function getDiffTotal() {
            const w = questProgress.diffWins || {};
            // Count how many different modes have at least 3 wins
            let modesWith3 = 0;
            ['homework','decks','quizzes','wordgame'].forEach(m => {
                if ((w[m] || 0) >= 3) modesWith3++;
            });
            return modesWith3; // 0–4, need 3
        }

        function getDiffProgressText() {
            const w = questProgress.diffWins || {};
            const parts = [];
            ['homework','decks','quizzes','wordgame'].forEach(m => {
                const c = w[m] || 0;
                if (c > 0) parts.push(m + ':' + c);
            });
            return parts.length ? parts.join(', ') : '0';
        }

        function updateQuestUI() {
            const now = Date.now();
            const onCooldown = questProgress.cooldownUntil && now < questProgress.cooldownUntil;

            const active = document.getElementById('questActiveView');
            const cool = document.getElementById('questCooldownView');
            if (active) active.classList.toggle('hidden', !!onCooldown);
            if (cool) cool.classList.toggle('hidden', !onCooldown);

            if (onCooldown) {
                const left = questProgress.cooldownUntil - now;
                const h = Math.floor(left / 3600000);
                const m = Math.floor((left % 3600000) / 60000);
                const s = Math.floor((left % 60000) / 1000);
                const el = document.getElementById('questCooldownTimer');
                if (el) el.textContent = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
                return;
            }

            if (questProgress.cooldownUntil && now >= questProgress.cooldownUntil) {
                questProgress = { easyWins:0, normalCorrect:0, diffWins:{homework:0,decks:0,quizzes:0,wordgame:0}, hardWordWins:0, claimedEasy:false, claimedNormal:false, claimedDiff:false, claimedHard:false, cooldownUntil:0 };
                saveQuestProgress();
            }

            const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
            setText('qEasyProgress', questProgress.easyWins || 0);
            setText('qNormalProgress', questProgress.normalCorrect || 0);
            setText('missionDiffProgress', getDiffTotal() + ' modes');
            setText('missionHardProgress', questProgress.hardWordWins || 0);

            const showClaim = (id, show) => { const el = document.getElementById(id); if (el) el.classList.toggle('hidden', !show); };
            showClaim('claimEasyBtn', (questProgress.easyWins||0) >= 2 && !questProgress.claimedEasy);
            showClaim('claimNormalBtn', (questProgress.normalCorrect||0) >= 20 && !questProgress.claimedNormal);
            showClaim('claimDiffBtn', getDiffTotal() >= 3 && !questProgress.claimedDiff);
            showClaim('claimHardBtn', (questProgress.hardWordWins||0) >= 3 && !questProgress.claimedHard);
        }

        function recordGameWin(mode, isHardWord) {
            loadQuestProgress();
            if (questProgress.cooldownUntil && Date.now() < questProgress.cooldownUntil) return;
            questProgress.easyWins = (questProgress.easyWins || 0) + 1;
            if (mode && questProgress.diffWins) {
                questProgress.diffWins[mode] = (questProgress.diffWins[mode] || 0) + 1;
            }
            if (isHardWord) questProgress.hardWordWins = (questProgress.hardWordWins || 0) + 1;
            saveQuestProgress();
            updateQuestUI();
        }

        function recordCorrectAnswer() {
            loadQuestProgress();
            if (questProgress.cooldownUntil && Date.now() < questProgress.cooldownUntil) return;
            questProgress.normalCorrect = (questProgress.normalCorrect || 0) + 1;
            saveQuestProgress();
            updateQuestUI();
        }

        function claimQuest(type) {
            loadQuestProgress();
            if (type === 'easy' && (questProgress.easyWins||0) >= 2 && !questProgress.claimedEasy) {
                userProfile.coins = (userProfile.coins||0) + 50;
                userProfile.xp = (userProfile.xp||0) + 50;
                questProgress.claimedEasy = true;
                alert('Claimed 50 Coins & 50 EXP!');
            } else if (type === 'normal' && (questProgress.normalCorrect||0) >= 20 && !questProgress.claimedNormal) {
                userProfile.coins = (userProfile.coins||0) + 100;
                userProfile.xp = (userProfile.xp||0) + 100;
                questProgress.claimedNormal = true;
                alert('Claimed 100 Coins & 100 EXP!');
            }
            checkAllClaimed();
            saveQuestProgress();
            saveAccountData();
            updateStats();
            updateQuestUI();
        }

        function claimMission(type) {
            loadQuestProgress();
            if (type === 'diff' && getDiffTotal() >= 3 && !questProgress.claimedDiff) {
                userProfile.coins = (userProfile.coins||0) + 650;
                userProfile.xp = (userProfile.xp||0) + 650;
                questProgress.claimedDiff = true;
                alert('Claimed 650 Coins & 650 EXP!');
            } else if (type === 'hard' && (questProgress.hardWordWins||0) >= 3 && !questProgress.claimedHard) {
                userProfile.coins = (userProfile.coins||0) + 700;
                userProfile.xp = (userProfile.xp||0) + 700;
                questProgress.claimedHard = true;
                alert('Claimed 700 Coins & 700 EXP!');
            }
            checkAllClaimed();
            saveQuestProgress();
            saveAccountData();
            updateStats();
            updateQuestUI();
        }

        function checkAllClaimed() {
            if (questProgress.claimedEasy && questProgress.claimedNormal && questProgress.claimedDiff && questProgress.claimedHard) {
                questProgress.cooldownUntil = Date.now() + 24 * 60 * 60 * 1000;
                alert('All quests and missions complete! More will be here later.');
            }
        }

        // Call update periodically and on load
        setInterval(updateQuestUI, 1000);
        setTimeout(() => { loadQuestProgress(); updateQuestUI(); }, 500);




        // ========== MIND MAP ==========
        let mindMapSourceText = "";
        let mindMapGeneratedText = "";

        async function handleMindMapUpload(event) {
            const file = event.target.files && event.target.files[0];
            const status = document.getElementById('mindMapFileStatus');
            if (!file) return;

            const fileName = file.name.toLowerCase();
            const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(fileName);
            const isDocx = fileName.endsWith('.docx');
            const isPdf = fileName.endsWith('.pdf');
                 const isAudioVideo = (typeof isAudioVideoFileV092 === 'function' ? isAudioVideoFileV092(file) : false);
                 const isPptx = fileName.endsWith('.pptx');
                 const isXlsx = fileName.endsWith('.xlsx') || fileName.endsWith('.xls');
                 const isDoc = fileName.endsWith('.doc');

            if (status) {
                status.classList.remove('hidden');
                status.textContent = "Reading " + file.name + "...";
            }

            try {
                let extracted = "";
                if (isImage) {
                    if (!sfHasAnyAiKeyV126()) {
                        alert("Image OCR requires an API Key — Gemini or OpenAI. Please set one in Settings first.");
                        openSettingsModal();
                        if (status) status.textContent = "Upload cancelled — API key required for images.";
                        event.target.value = "";
                        return;
                    }
                    extracted = await extractTextFromImage(file);
                } else if (isDocx) {
                    const arrayBuffer = await file.arrayBuffer();
                    const result = await mammoth.extractRawText({ arrayBuffer });
                    extracted = result.value || "";
                } else if (isDoc) {
                    if (status) status.textContent = "Extracting DOC " + file.name + "...";
                    extracted = await extractTextFromDOC(file);
                } else if (isPdf) {
                    if (status) status.textContent = "Extracting PDF " + file.name + "...";
                    extracted = await extractTextFromPDF(file);
                } else if (isPptx) {
                    if (status) status.textContent = "Extracting PPTX " + file.name + "...";
                    extracted = await extractTextFromPPTX(file);
                } else if (isXlsx) {
                    if (status) status.textContent = "Extracting XLSX " + file.name + "...";
                    extracted = await extractTextFromXLSX(file);
                } else if (isAudioVideo) {
                    if (!apiKey) { alert("Audio/Video transcription requires a Gemini API Key. Please set it in Settings first."); openSettingsModal(); if (status) status.textContent = "Upload cancelled — API key required for audio/video."; event.target.value = ""; return; }
                    if (file.size > 14 * 1024 * 1024) { alert("Audio/Video file too large for Gemini inline transcription (max ~14 MB). Please trim / split to under 14 MB."); if (status) status.textContent = "File too large for Gemini transcription (max 14 MB)."; event.target.value = ""; return; }
                    if (status) status.textContent = "Transcribing " + file.name + " with Gemini...";
                    extracted = await extractTextFromAudioVideo(file);
                } else {
                    extracted = await file.text();
                }

                extracted = (extracted || "").trim();
                if (!extracted) throw new Error("No text could be extracted.");

                mindMapSourceText = extracted;
                if (status) {
                    status.textContent = "Ready: " + file.name + " (" + extracted.length + " characters)";
                    status.classList.remove('text-slate-400');
                    status.classList.add('text-emerald-500');
                }
            } catch (err) {
                console.error(err);
                mindMapSourceText = "";
                alert("Failed to read file: " + (err.message || err));
                if (status) {
                    status.textContent = "Failed to read file.";
                    status.classList.add('text-red-500');
                }
            }
            event.target.value = "";
        }

        async function generateMindMap() {
            // Source = notes converted from Note Maker (one-shot), otherwise the Materials page
            let content = (mindMapSourceText || '').trim();
            mindMapSourceText = "";
            if (!content && typeof materials !== 'undefined' && materials.length) {
                content = materials.map(m => `File: ${m.name}\nContent:\n${m.content || ''}`).join('\n\n').slice(0, 15000);
            }
            if (!content) {
                alert("Add study materials on the Materials page first.");
                if (typeof switchTab === 'function') switchTab('upload');
                return;
            }
            if (!sfHasAnyAiKeyV126()) {
                alert("Add an AI API key (Gemini, OpenAI, Groq or Claude) in Settings first!");
                openSettingsModal();
                return;
            }

            const progress = document.getElementById('mindMapProgress');
            const output = document.getElementById('mindMapOutput');
            const canvas = document.getElementById('mindMapCanvas');
            const btn = document.getElementById('mindMapGenerateBtn');

            progress.classList.remove('hidden');
            output.classList.add('hidden');
            if (btn) btn.disabled = true;

            document.getElementById('mindMapProgressBar').style.width = '30%';
            document.getElementById('mindMapProgressText').textContent = 'Generating mind map structure...';

            try {
                const prompt = `You are a mind map structure extractor. You must give EXPLANATIONS, not just titles.

Task:
1. Identify Root Topic - The single central concept. Provide label + 1-2 sentence explanation.
2. Identify Main Objects - MAXIMUM 5 core themes that branch from Root. Each needs label + 1-2 sentence explanation. Limit to 5 for safety (51 nodes max).
3. Identify Sub Objects - For each Main Object, MAXIMUM 3 sub-topics. Each needs label + explanation. Limit to 3.
4. Identify Details - For each Sub Object, MAXIMUM 2 specific details. Each needs label + explanation. Limit to 2.
5. Return JSON only.

SAFETY LIMIT: Max 5 Main Objects, 3 Sub Objects per Main, 2 Details per Sub = 1 + 5 + 15 + 30 = 51 nodes max. This is much safer for Cytoscape rendering.

Rules:
- Every node MUST have both label (2-6 words) and explanation (1-2 sentences).
- Root is ONE topic.
- No orphan nodes.
- Strictly based on content.

Return ONLY valid JSON with exact structure:
{
  "root": { "label": "Root Topic", "explanation": "Explanation..." },
  "branches": [
    {
      "label": "Main Object",
      "explanation": "Explanation...",
      "children": [
        {
          "label": "Sub Object",
          "explanation": "Explanation...",
          "children": [ { "label": "Detail", "explanation": "..." } ]
        }
      ]
    }
  ]
}

Content:
${content.slice(0, 12000)}`;

                const res = await callGeminiApi(prompt + _SF_SUBJECT_RULE_OBJECT);
                document.getElementById('mindMapProgressBar').style.width = '80%';
                document.getElementById('mindMapProgressText').textContent = 'Rendering with Cytoscape.js V0.75...';

                const data = parseAiJson(res.text);
                window._sfMindMapSubject = _sfRememberSubject(data);
                window._sfMindMapGen = Date.now();
                window._sfMindMapSize = _sfCountMindMapNodes(data);
                mindMapGeneratedText = JSON.stringify(data, null, 2);

                let rootObj = data.root || { label: "Mind Map", explanation: "" };
                if (typeof rootObj === 'string') rootObj = { label: rootObj, explanation: '' };
                const rootLabel = rootObj.label || "Mind Map";
                const rootExp = rootObj.explanation || "";
                let branches = Array.isArray(data.branches) ? data.branches : [];
                branches = branches.slice(0,5).map(main => {
                    const subs = Array.isArray(main.children) ? main.children.slice(0,3) : [];
                    return {
                        ...main,
                        children: subs.map(sub => ({
                            ...sub,
                            children: Array.isArray(sub.children) ? sub.children.slice(0,2) : []
                        }))
                    };
                });

                if (!branches.length) {
                    canvas.innerHTML = `<div class="text-center text-xs text-slate-400 py-6">No hierarchy found. Try regenerating.</div>`;
                } else {
                    canvas.innerHTML = `
                    <style>
                    #mindMapCanvas { padding: 0 !important; background: transparent !important; border: none !important; overflow: visible !important; }
                    .cy-wrapper {
                        background-color: #1d63b8;
                        background-image: url('assets/images/Pattern.png');
                        background-repeat: repeat;
                        background-size: 280px 280px;
                        background-position: top left;
                        border: 2px solid rgba(255, 255, 255, 0.25);
                        border-radius: 18px;
                        overflow: hidden;
                        position: relative;
                        width: 100%;
                        min-height: 640px;
                        touch-action: pan-y;
                        overscroll-behavior: contain;
                        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
                    }
                    .cy-wrapper.cy-pattern-blueprint {
                        background-image:
                            linear-gradient(rgba(255, 255, 255, 0.16) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(255, 255, 255, 0.16) 1px, transparent 1px),
                            linear-gradient(rgba(255, 255, 255, 0.07) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(255, 255, 255, 0.07) 1px, transparent 1px);
                        background-size: 100px 100px, 100px 100px, 20px 20px, 20px 20px;
                    }
                    .cy-wrapper.cy-pattern-none, .cy-wrapper.cy-pattern-cy-grid {
                        background-image: none;
                    }
                    .cy-wrapper.cy-pattern-dots {
                        background-image: radial-gradient(rgba(255, 255, 255, 0.25) 1.5px, transparent 1.5px);
                        background-size: 22px 22px;
                    }
                    .cy-wrapper:fullscreen { width: 100vw; height: 100vh; border-radius: 0; border: none; }
                    .cy-wrapper:-webkit-full-screen { width: 100vw; height: 100vh; border-radius: 0; }
                    #cy { width: 100%; height: 640px; display: block; }
                    .cy-wrapper:fullscreen #cy { height: 100vh !important; }
                    .cy-toolbar { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; justify-content: space-between; align-items: center; z-index: 10; pointer-events: none; gap: 8px; flex-wrap: wrap; }
                    .cy-toolbar * { pointer-events: auto; }
                    .cy-info { position: absolute; bottom: 12px; right: 12px; width: 340px; max-width: 90%; background: rgba(15,23,42,0.98); border: 1px solid #334155; border-radius: 14px; padding: 16px; color: #e2e8f0; font-size: 12.5px; line-height: 1.5; box-shadow: 0 10px 30px rgba(0,0,0,0.6); display: none; z-index: 20; max-height: 75%; overflow-y: auto; }
                    .cy-info.show { display: block; animation: slideIn 0.25s ease; }
                    @keyframes slideIn { from { opacity:0; transform: translateY(10px);} to { opacity:1; transform: translateY(0);} }
                    .cy-scroll-overlay { position: absolute; inset: 0; background: rgba(15,23,42,0.82); backdrop-filter: blur(2px); display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 15; cursor: pointer; transition: opacity 0.25s ease; text-align: center; padding: 20px; }
                    .cy-scroll-overlay.hidden { opacity: 0; pointer-events: none; }
                    .cy-scroll-overlay .overlay-icon { width: 56px; height: 56px; background: #38bdf8; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 24px; margin-bottom: 12px; box-shadow: 0 8px 20px rgba(56,189,248,0.4); }
                    @media (max-width: 768px) {
                        .cy-wrapper { min-height: 70vh; border-radius: 16px; }
                        #cy { height: 70vh; min-height: 480px; }
                        .cy-toolbar { top: 8px; left: 8px; right: 8px; flex-direction: column; align-items: stretch; }
                        .cy-toolbar > div { justify-content: center; }
                        .cy-toolbar button { padding: 10px 14px !important; font-size: 12px !important; min-height: 44px; }
                        .cy-info { bottom: 0; right: 0; left: 0; width: 100%; max-width: 100%; border-radius: 16px 16px 0 0; max-height: 55vh; border-bottom: none; }
                    }
                    
        .sf-question-scroll { max-height: 180px; overflow-y: auto; padding-right: 6px; scrollbar-width: thin; }
        .sf-question-scroll::-webkit-scrollbar { width: 6px; }
        .sf-question-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 999px; }
        .sf-tip-blur { filter: blur(8px); user-select: none; transition: filter .3s; }
        .sf-tip-blur.revealed { filter: none; }
        /* Health Reminder */
        #healthReminderOverlay { background: #000; }
        #healthReminderOverlay h2 { color: #ef4444; }
        #healthReminderOverlay p, #healthReminderOverlay div { color: #fff; }
        #studyLockOverlay { background: rgba(0,0,0,0.85); }
</style>
                    <div class="cy-wrapper" id="cyWrapper">
                        <div class="cy-toolbar">
                            <div style="display:flex; gap:8px; align-items:center; background:rgba(15,23,42,0.85); padding:6px 12px; border-radius:20px; border:1px solid #334155;">
                                <div style="width:10px; height:10px; border-radius:50%; background:#10b981;"></div>
                                <span style="font-size:11px; color:#94a3b8; font-weight:600;">Cytoscape V0.75 • 51 nodes max</span>
                            </div>
                            <div style="display:flex; gap:6px; flex-wrap:wrap; justify-content:center;">
                                <button id="cyFullscreenBtn" style="background:#8b5cf6; border:none; color:white; padding:6px 12px; border-radius:8px; font-size:11px; font-weight:700; cursor:pointer;">⛶ Fullscreen</button>
                                <button id="cyToggleScroll" style="background:#f59e0b; border:none; color:#0f172a; padding:6px 12px; border-radius:8px; font-size:11px; font-weight:700; cursor:pointer; display:none;">🔓 Map Mode</button>
                                <button id="cyFit" style="background:#1e293b; border:1px solid #334155; color:#94a3b8; padding:6px 12px; border-radius:8px; font-size:11px; cursor:pointer;">Fit</button>
                                <button id="cyReset" style="background:#38bdf8; border:none; color:#0f172a; padding:6px 12px; border-radius:8px; font-size:11px; font-weight:700; cursor:pointer;">Reset</button>
                            </div>
                        </div>
                        <div id="cy"></div>
                        <div class="cy-info" id="cyInfo"></div>
                        <div class="cy-scroll-overlay" id="cyOverlay">
                            <div class="overlay-icon">🗺️</div>
                            <div style="color:#e2e8f0; font-weight:700; font-size:14px; margin-bottom:6px;">Mind Map Ready</div>
                            <div style="color:#94a3b8; font-size:11px; line-height:1.4; max-width:260px;">
                                <span class="hidden md:inline">Desktop: Drag to pan, scroll to zoom, tap boxes for explanation. Fullscreen for bigger view.</span>
                                <span class="md:hidden">Mobile: Tap Fullscreen button to drag & pan. Outside fullscreen, page scrolls normally.</span>
                                <br><br>
                                <span style="background:rgba(56,189,248,0.2); border:1px solid #38bdf8; color:#38bdf8; padding:4px 10px; border-radius:20px; font-size:11px;" id="overlayActionText">Tap to enable</span>
                            </div>
                            <div style="margin-top:16px; color:#64748b; font-size:10px;">📱 Mobile: Fullscreen required for dragging • Desktop: Works without fullscreen</div>
                        </div>
                        <div style="position:absolute; bottom:8px; left:12px; font-size:10px; color:#475569; background:rgba(15,23,42,0.7); padding:3px 8px; border-radius:10px; z-index:5;" id="cyHint">V0.75 • 5 Main / 3 Sub / 2 Details = 51 nodes max • Safe for mobile</div>
                    </div>
                    <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                        <div style="display:flex; gap:12px; font-size:10px; color:#64748b; flex-wrap:wrap; flex:1;">
                            <span><span style="display:inline-block; width:10px; height:10px; background:#10b981; border-radius:2px; vertical-align:middle; margin-right:4px;"></span>Root</span>
                            <span><span style="display:inline-block; width:10px; height:10px; background:#38bdf8; border-radius:2px; vertical-align:middle; margin-right:4px;"></span>Main (max 5)</span>
                            <span><span style="display:inline-block; width:10px; height:10px; background:#a78bfa; border-radius:2px; vertical-align:middle; margin-right:4px;"></span>Sub (max 3)</span>
                            <span><span style="display:inline-block; width:10px; height:10px; background:#fbbf24; border-radius:2px; vertical-align:middle; margin-right:4px;"></span>Detail (max 2)</span>
                        </div>
                        <button id="cyRegenBtn" onclick="generateMindMap()" style="background:#1e293b; border:1px solid #334155; color:#38bdf8; padding:8px 16px; border-radius:10px; font-size:11px; font-weight:700; cursor:pointer; display:flex; align-items:center; gap:6px;">
                            🔄 Re-generate (Different output, same material)
                        </button>
                    </div>
                    `;

                    const elements = [];
                    let nid = 0;
                    const makeId = () => 'n' + (nid++);

                    const rootId = makeId();
                    elements.push({ data: { id: rootId, label: rootLabel, explanation: rootExp, type: 'root', level: 0, fullLabel: rootLabel } });

                    branches.forEach(main => {
                        const mid = makeId();
                        elements.push({ data: { id: mid, label: main.label||'Main', explanation: main.explanation||'', type: 'main', level: 1, parentLabel: rootLabel, fullLabel: main.label||'Main' } });
                        elements.push({ data: { id: 'e-'+rootId+'-'+mid, source: rootId, target: mid } });

                        (main.children||[]).forEach(sub => {
                            const sid = makeId();
                            elements.push({ data: { id: sid, label: sub.label||'Sub', explanation: sub.explanation||'', type: 'sub', level: 2, parentLabel: main.label||'Main', fullLabel: sub.label||'Sub' } });
                            elements.push({ data: { id: 'e-'+mid+'-'+sid, source: mid, target: sid } });

                            (sub.children||[]).forEach(det => {
                                const did = makeId();
                                elements.push({ data: { id: did, label: det.label||'Detail', explanation: det.explanation||'', type: 'detail', level: 3, parentLabel: sub.label||'Sub', fullLabel: det.label||'Detail' } });
                                elements.push({ data: { id: 'e-'+sid+'-'+did, source: sid, target: did } });
                            });
                        });
                    });

                    console.log(`V0.75 Cytoscape: ${elements.filter(e=>e.data.source===undefined).length} nodes (max 51)`);

                    const isMobile = window.innerWidth < 768;
                    let mapInteractionEnabled = !isMobile;
                    let isFullscreen = false;

                    const cy = cytoscape({
                        container: document.getElementById('cy'),
                        elements: elements,
                        style: [
                            { selector: 'node', style: { 'label': 'data(label)', 'text-valign': 'center', 'text-halign': 'center', 'text-wrap': 'wrap', 'text-max-width': isMobile ? '110px' : '140px', 'font-size': '11px', 'font-weight': '600', 'font-family': 'Inter, sans-serif', 'color': '#e2e8f0', 'width': 'label', 'height': 'label', 'padding': isMobile ? '14px' : '12px', 'shape': 'round-rectangle', 'background-color': '#334155', 'border-width': '1px', 'border-color': '#475569' } },
                            { selector: 'node[type="root"]', style: { 'background-color': '#1e293b', 'border-width': '0 0 0 4px', 'border-color': '#10b981', 'font-size': isMobile ? '12px' : '13px', 'font-weight': '800', 'padding': '16px' } },
                            { selector: 'node[type="main"]', style: { 'background-color': '#334155', 'border-width': '0 0 0 3px', 'border-color': '#38bdf8' } },
                            { selector: 'node[type="sub"]', style: { 'background-color': '#2d3748', 'border-color': '#a78bfa', 'border-width': '0 0 0 3px', 'font-size': '10.5px', 'opacity': 0.95 } },
                            { selector: 'node[type="detail"]', style: { 'background-color': '#283244', 'border-color': '#fbbf24', 'border-width': '0 0 0 3px', 'font-size': '10px', 'opacity': 0.9 } },
                            { selector: 'edge', style: { 'width': 1.5, 'line-color': '#475569', 'line-style': 'dashed', 'line-dash-pattern': [6,4], 'curve-style': 'bezier', 'target-arrow-shape': 'none', 'opacity': 0.7 } },
                            { selector: 'node:selected', style: { 'background-color': '#1e3a5f', 'border-color': '#38bdf8', 'border-width': '2px' } }
                        ],
                        layout: { name: 'dagre', rankDir: 'LR', nodeSep: isMobile ? 24 : 18, rankSep: isMobile ? 60 : 80, edgeSep: 10, spacingFactor: 1.15, animate: true, animationDuration: 400 },
                        wheelSensitivity: 0.2,
                        minZoom: 0.35,
                        maxZoom: 2.2
                    });

                    window._cyInstance = cy;
                    window._sfCy = cy;

                    // V1.09 Colored Mind Map if unlocked
                    if (typeof userProfile !== 'undefined' && userProfile.unlockedItems && userProfile.unlockedItems.coloredMindMap) {
                        sfApplyMindMapNodeStyle(cy, sfMindMapColorPrefs());
                    }

                    // V1.10 Surroundings Barriers & assets/images/Pattern.png Tiled Background
                    setupMindMapBarriers(cy);
                    applyMindMapPattern();

                    const infoEl = document.getElementById('cyInfo');
                    const overlayEl = document.getElementById('cyOverlay');
                    const toggleBtn = document.getElementById('cyToggleScroll');
                    const wrapperEl = document.getElementById('cyWrapper');
                    const fsBtn = document.getElementById('cyFullscreenBtn');

                    function enableMapInteraction() {
                        mapInteractionEnabled = true;
                        try { cy.userPanningEnabled(true); } catch(e){}
                        try { cy.userZoomingEnabled(true); } catch(e){}
                        try { cy.boxSelectionEnabled(true); } catch(e){}
                        if (overlayEl) overlayEl.classList.add('hidden');
                        if (toggleBtn) {
                            toggleBtn.style.display = 'block';
                            toggleBtn.textContent = '🔒 Scroll Page';
                            toggleBtn.style.background = '#10b981';
                        }
                        if (wrapperEl) wrapperEl.style.touchAction = 'none';
                        const hint = document.getElementById('cyHint');
                        if (hint) hint.textContent = isFullscreen ? '⛶ Fullscreen • Drag to pan, pinch to zoom' : '🔓 Map Mode: Drag to pan, pinch to zoom • Tap 🔒 to scroll page';
                    }
                    function disableMapInteraction() {
                        mapInteractionEnabled = false;
                        try { cy.userPanningEnabled(false); } catch(e){}
                        try { cy.userZoomingEnabled(false); } catch(e){}
                        try { cy.boxSelectionEnabled(false); } catch(e){}
                        if (overlayEl) overlayEl.classList.remove('hidden');
                        if (toggleBtn) {
                            toggleBtn.style.display = 'block';
                            toggleBtn.textContent = '🔓 Map Mode';
                            toggleBtn.style.background = '#f59e0b';
                        }
                        if (wrapperEl) wrapperEl.style.touchAction = 'pan-y';
                        const hint = document.getElementById('cyHint');
                        if (hint) hint.textContent = isMobile ? '📱 Mobile: Tap Fullscreen to drag • Outside: scroll page' : '📱 Desktop: Works without fullscreen • Fullscreen for bigger view';
                    }

                    function enterFullscreen() {
                        const el = wrapperEl;
                        if (!el) return;
                        if (el.requestFullscreen) el.requestFullscreen();
                        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
                        else if (el.msRequestFullscreen) el.msRequestFullscreen();
                        else {
                            el.style.position = 'fixed';
                            el.style.inset = '0';
                            el.style.zIndex = '9999';
                            el.style.width = '100vw';
                            el.style.height = '100vh';
                            el.style.borderRadius = '0';
                            const cyDiv = document.getElementById('cy');
                            if (cyDiv) cyDiv.style.height = '100vh';
                            isFullscreen = true;
                            enableMapInteraction();
                            if (fsBtn) fsBtn.textContent = '✕ Exit Fullscreen';
                            setTimeout(() => { try { cy.resize(); cy.fit(null, 20); } catch(e){} }, 300);
                        }
                    }
                    function exitFullscreen() {
                        if (document.fullscreenElement) {
                            if (document.exitFullscreen) document.exitFullscreen();
                            else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
                        } else {
                            const el = wrapperEl;
                            if (!el) return;
                            el.style.position = '';
                            el.style.inset = '';
                            el.style.zIndex = '';
                            el.style.width = '';
                            el.style.height = '';
                            el.style.borderRadius = '';
                            const cyDiv = document.getElementById('cy');
                            if (cyDiv) cyDiv.style.height = isMobile ? '70vh' : '640px';
                            isFullscreen = false;
                            if (fsBtn) fsBtn.textContent = '⛶ Fullscreen';
                            setTimeout(() => { try { cy.resize(); cy.fit(null, 20); } catch(e){} }, 300);
                            if (isMobile) disableMapInteraction();
                        }
                    }

                    if (fsBtn) {
                        fsBtn.onclick = () => {
                            if (!isFullscreen && !document.fullscreenElement) enterFullscreen();
                            else exitFullscreen();
                        };
                    }

                    document.addEventListener('fullscreenchange', () => {
                        isFullscreen = !!document.fullscreenElement;
                        if (isFullscreen) {
                            enableMapInteraction();
                            if (fsBtn) fsBtn.textContent = '✕ Exit Fullscreen';
                            setTimeout(() => { try { cy.resize(); cy.fit(null, 20); } catch(e){} }, 300);
                        } else {
                            if (fsBtn) fsBtn.textContent = '⛶ Fullscreen';
                            setTimeout(() => { try { cy.resize(); cy.fit(null, isMobile ? 20 : 30); } catch(e){} }, 300);
                            if (isMobile) disableMapInteraction();
                            else enableMapInteraction();
                        }
                    });

                    if (isMobile) {
                        disableMapInteraction();
                        const tb = document.getElementById('cyToggleScroll');
                        if (tb) tb.style.display = 'block';
                    } else {
                        if (overlayEl) overlayEl.classList.add('hidden');
                        try { cy.userPanningEnabled(true); cy.userZoomingEnabled(true); } catch(e){}
                        const tb = document.getElementById('cyToggleScroll');
                        if (tb) tb.style.display = 'none';
                    }

                    if (overlayEl) {
                        overlayEl.onclick = () => {
                            if (isMobile) enterFullscreen();
                            else enableMapInteraction();
                        };
                    }
                    if (toggleBtn) {
                        toggleBtn.onclick = () => {
                            if (mapInteractionEnabled) disableMapInteraction();
                            else enableMapInteraction();
                        };
                    }

                    cy.on('tap', 'node', function(evt){
                        const d = evt.target.data();
                        cy.nodes().unselect();
                        evt.target.select();
                        const children = evt.target.outgoers('node');
                        const childrenList = children.map(c => {
                            const cd = c.data();
                            return `<li style="margin-bottom:8px;"><div style="font-weight:600;">${escapeHtml(cd.label)}</div><div style="font-size:11px; opacity:0.8; margin-top:2px;">${escapeHtml(cd.explanation||'No explanation')}</div></li>`;
                        }).join('');
                        if (infoEl) {
                            infoEl.innerHTML = `
                                <div style="display:flex; justify-content:space-between; margin-bottom:10px;">
                                    <span style="font-size:10px; text-transform:uppercase; color:${d.type==='root'?'#10b981':d.type==='main'?'#38bdf8':d.type==='sub'?'#a78bfa':'#fbbf24'}; font-weight:700;">${d.type}</span>
                                    <button onclick="document.getElementById('cyInfo').classList.remove('show')" style="background:transparent; border:none; color:#64748b; cursor:pointer; font-size:18px;">✕</button>
                                </div>
                                <div style="font-weight:800; font-size:15px; margin-bottom:6px;">${escapeHtml(d.fullLabel)}</div>
                                ${d.parentLabel ? `<div style="font-size:11px; opacity:0.7; margin-bottom:10px;">Parent: <span style="color:#38bdf8;">${escapeHtml(d.parentLabel)}</span></div>` : ''}
                                <div style="background:rgba(51,65,85,0.6); border-radius:10px; padding:12px; margin-bottom:12px; border-left:3px solid ${d.type==='root'?'#10b981':d.type==='main'?'#38bdf8':d.type==='sub'?'#a78bfa':'#fbbf24'};">
                                    <div style="font-size:10px; text-transform:uppercase; color:#94a3b8; margin-bottom:6px; font-weight:600;">Explanation</div>
                                    <div style="font-size:12.5px; line-height:1.55;">${escapeHtml(d.explanation||'No explanation provided.')}</div>
                                </div>
                                ${children.length ? `<div><div style="font-size:10px; text-transform:uppercase; color:#94a3b8; margin-bottom:8px; font-weight:600;">Spreads to ${children.length} →</div><ul style="padding-left:14px; list-style:disc;">${childrenList}</ul></div>` : '<div style="font-style:italic; opacity:0.6; font-size:11px;">Deepest level</div>'}
                            `;
                            infoEl.classList.add('show');
                        }
                    });
                    cy.on('tap', function(evt){ 
                        if (evt.target === cy) { 
                            if (infoEl) infoEl.classList.remove('show'); 
                            cy.nodes().unselect(); 
                        } 
                    });
                    const fitBtn = document.getElementById('cyFit');
                    if (fitBtn) fitBtn.onclick = () => { try { cy.fit(null, isMobile ? 20 : 30); } catch(e){} };
                    const resetBtn = document.getElementById('cyReset');
                    if (resetBtn) resetBtn.onclick = () => { try { cy.fit(null, isMobile ? 20 : 30); cy.zoom(isMobile ? 0.75 : 1); cy.center(); } catch(e){} };
                    const centerBtn = document.getElementById('cyCenter');
                    if (centerBtn) centerBtn.onclick = () => { try { cy.center(); } catch(e){} };
                    window._cyInstance = cy;
                    setTimeout(() => {
                        try { cy.fit(null, isMobile ? 20 : 30); if (isMobile) { cy.zoom(0.75); cy.center(); } } catch(e){}
                    }, 250);
                    window.addEventListener('resize', () => {
                        if (window._cyInstance) {
                            try { window._cyInstance.resize(); window._cyInstance.fit(null, window.innerWidth < 768 ? 20 : 30); } catch(e){}
                        }
                    });
                }

                output.classList.remove('hidden');
                document.getElementById('mindMapProgressBar').style.width = '100%';
                setTimeout(() => progress.classList.add('hidden'), 500);

            } catch (err) {
                console.error(err);
                alert("Failed to generate mind map: " + (err.message || err));
                progress.classList.add('hidden');
            } finally {
                if (btn) btn.disabled = false;
            }
        }

        function downloadMindMap() {
            if (!mindMapGeneratedText) {
                alert("No mind map to download yet.");
                return;
            }
            const blob = new Blob([mindMapGeneratedText], { type: "application/json;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "studyforge_mindmap.json";
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        }


        // ========== NOTE MAKER ==========
        let noteMakerGeneratedText = "";
        let noteMakerSourceText = "";

        function setNoteProgress(percent, statusText) {
            const bar = document.getElementById('noteMakerProgressBar');
            const txt = document.getElementById('noteMakerProgressText');
            if (bar) bar.style.width = percent + '%';
            if (txt && statusText) txt.textContent = statusText;
        }

        async function handleNoteMakerUpload(event) {
            const file = event.target.files && event.target.files[0];
            const status = document.getElementById('noteMakerFileStatus');
            if (!file) return;

            const fileName = file.name.toLowerCase();
            const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|tiff?)$/i.test(fileName);
            const isDocx = fileName.endsWith('.docx');
            const isPdf = fileName.endsWith('.pdf');
                 const isAudioVideo = (typeof isAudioVideoFileV092 === 'function' ? isAudioVideoFileV092(file) : false);
                 const isPptx = fileName.endsWith('.pptx');
                 const isXlsx = fileName.endsWith('.xlsx') || fileName.endsWith('.xls');
                 const isDoc = fileName.endsWith('.doc');

            if (status) {
                status.classList.remove('hidden');
                status.textContent = "Reading " + file.name + "...";
            }

            try {
                let extracted = "";
                if (isImage) {
                    if (!sfHasAnyAiKeyV126()) {
                        alert("Image OCR requires an API Key — Gemini or OpenAI. Please set one in Settings first.");
                        openSettingsModal();
                        if (status) status.textContent = "Upload cancelled — API key required for images.";
                        event.target.value = "";
                        return;
                    }
                    extracted = await extractTextFromImage(file);
                    if (!extracted || extracted.length < 2) {
                        throw new Error("No readable text found in the image.");
                    }
                } else if (isDocx) {
                    const arrayBuffer = await file.arrayBuffer();
                    const result = await mammoth.extractRawText({ arrayBuffer });
                    extracted = result.value || "";
                } else if (isDoc) {
                    if (status) status.textContent = "Extracting DOC " + file.name + "...";
                    extracted = await extractTextFromDOC(file);
                } else if (isPdf) {
                    if (status) status.textContent = "Extracting PDF " + file.name + "...";
                    extracted = await extractTextFromPDF(file);
                } else if (isPptx) {
                    if (status) status.textContent = "Extracting PPTX " + file.name + "...";
                    extracted = await extractTextFromPPTX(file);
                } else if (isXlsx) {
                    if (status) status.textContent = "Extracting XLSX " + file.name + "...";
                    extracted = await extractTextFromXLSX(file);
                } else if (isAudioVideo) {
                    if (!apiKey) { alert("Audio/Video transcription requires a Gemini API Key. Please set it in Settings first."); openSettingsModal(); if (status) status.textContent = "Upload cancelled — API key required for audio/video."; event.target.value = ""; return; }
                    if (file.size > 14 * 1024 * 1024) { alert("Audio/Video file too large for Gemini inline transcription (max ~14 MB). Please trim / split to under 14 MB."); if (status) status.textContent = "File too large for Gemini transcription (max 14 MB)."; event.target.value = ""; return; }
                    if (status) status.textContent = "Transcribing " + file.name + " with Gemini...";
                    extracted = await extractTextFromAudioVideo(file);
                } else {
                    extracted = await file.text();
                }

                extracted = (extracted || "").trim();
                if (!extracted) {
                    throw new Error("No text could be extracted from the file.");
                }

                noteMakerSourceText = extracted;
                if (status) {
                    status.textContent = "Ready: " + file.name + " (" + extracted.length + " characters extracted)";
                    status.classList.remove('text-slate-400');
                    status.classList.add('text-emerald-500');
                }
            } catch (err) {
                console.error(err);
                noteMakerSourceText = "";
                alert("Failed to read file: " + (err.message || err));
                if (status) {
                    status.textContent = "Failed to read file.";
                    status.classList.remove('text-emerald-500');
                    status.classList.add('text-red-500');
                }
            }
            event.target.value = "";
        }


        function toggleDetailedConceptOptions() {
            const type = document.getElementById('noteMakerType')?.value;
            const box = document.getElementById('detailedConceptOptions');
            if (box) box.classList.toggle('hidden', type !== 'detailedconcept');
        }

        async function generateNotes() {
            const typeEl = document.getElementById('noteMakerType');
            const content = (typeof materials !== 'undefined' ? materials : []).map(m => `File: ${m.name}\nContent:\n${m.content || ''}`).join('\n\n').trim().slice(0, 30000);
            noteMakerSourceText = content;
            const noteType = typeEl.value;

            if (!content) {
                alert("Add study materials on the Materials page first.");
                if (typeof switchTab === 'function') switchTab('upload');
                return;
            }
            if (!sfHasAnyAiKeyV126()) {
                alert("Add an AI API key (Gemini, OpenAI, Groq or Claude) in Settings first!");
                openSettingsModal();
                return;
            }

            const progress = document.getElementById('noteMakerProgress');
            const outputWrap = document.getElementById('noteMakerOutputWrapper');
            const output = document.getElementById('noteMakerOutput');
            const btn = document.getElementById('noteMakerGenerateBtn');

            progress.classList.remove('hidden');
            outputWrap.classList.add('hidden');
            if (btn) btn.disabled = true;

            // Simulated staged progress while AI works
            const stages = [
                { p: 10, t: "10% - Reading content..." },
                { p: 30, t: "30% - Identifying topics..." },
                { p: 60, t: "60% - Extracting key concepts..." },
                { p: 85, t: "85% - Building notes..." }
            ];
            let stageIndex = 0;
            setNoteProgress(stages[0].p, stages[0].t);
            const stageTimer = setInterval(() => {
                stageIndex++;
                if (stageIndex < stages.length) {
                    setNoteProgress(stages[stageIndex].p, stages[stageIndex].t);
                }
            }, 900);

            try {
                let prompt;
                const sourceMode = document.querySelector('input[name="detailedSource"]:checked')?.value || 'materials';

                if (noteType === 'cornell') {
                    prompt = `You are a study notes expert. Convert the following study material into Cornell Notes format.

Return ONLY valid JSON (no markdown, no code fences) with this exact structure:
{
  "title": "Main topic title",
  "rows": [
    { "question": "A useful study question", "notes": "Corresponding concise notes" }
  ],
  "summary": "A short overall summary of the material"
}

Rules:
- Create 4 to 8 question/notes pairs.
- Questions should be clear and useful for review.
- Notes should be concise but informative.
- Summary should be 2-4 sentences.
- Do not invent facts not present in the material.

Study Material:
${content}`;
                } else if (noteType === 'detailedconcept') {
                    const baseRules = `You are an expert study guide creator. Generate a clear, detailed, adaptive study guide from the material below.

The structure should adapt to the content (do not force a fixed template), but always aim for:
- Clear explanations of key ideas
- Useful examples
- Important points highlighted
- Student-friendly language

Return ONLY valid JSON (no markdown, no code fences) with this structure:
{
  "title": "Descriptive title",
  "sections": [
    {
      "heading": "Section heading",
      "points": ["Detailed point or explanation"]
    }
  ]
}

Make it detailed enough to study from.`;

                    if (sourceMode === 'supplement') {
                        prompt = baseRules + `

You MAY add accurate supporting knowledge from general sources when it helps explain the concepts, but keep the core based on the uploaded material.

Study Material:
${content}`;
                    } else {
                        prompt = baseRules + `

Base the guide strictly on the uploaded material. Do not add external facts.

Study Material:
${content}`;
                    }
                } else {
                    prompt = `You are a study notes expert. Convert the following study material into Outline Notes format.

Return ONLY valid JSON (no markdown, no code fences) with this exact structure:
{
  "title": "Main topic title",
  "sections": [
    {
      "heading": "Section heading",
      "points": ["Key point one", "Key point two"]
    }
  ]
}

Rules:
- Use clear hierarchical outline style.
- Include 3 to 6 main sections.
- Each section should have 2 to 5 bullet points.
- Keep language concise and student-friendly.
- Do not invent facts not present in the material.

Study Material:
${content}`;
                }

                const res = await callGeminiApi(prompt + _SF_SUBJECT_RULE_OBJECT);
                clearInterval(stageTimer);
                setNoteProgress(100, "100% - Notes generated!");

                const data = parseAiJson(res.text);
                window._sfNotesSubject = _sfRememberSubject(data);
                window._sfNotesGen = Date.now();
                let html = "";
                let plain = "";

                if (noteType === 'cornell') {
                    const title = data.title || "Cornell Notes";
                    const rows = Array.isArray(data.rows) ? data.rows : [];
                    const summary = data.summary || "";

                    html += `<div class="text-2xl font-bold mb-4 text-brand-500">${escapeHtml(title)}</div>`;
                    html += `<div class="space-y-4">`;
                    rows.forEach(r => {
                        html += `
                            <div class="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-100/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700">
                                <div class="md:col-span-1">
                                    <div class="text-[10px] font-bold uppercase tracking-wider text-brand-500 mb-1">Question</div>
                                    <div>${escapeHtml(r.question || "")}</div>
                                </div>
                                <div class="md:col-span-2">
                                    <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Notes</div>
                                    <div>${escapeHtml(r.notes || "")}</div>
                                </div>
                            </div>`;
                    });
                    html += `</div>`;
                    if (summary) {
                        html += `
                            <div class="mt-6 p-4 rounded-xl bg-brand-500/10 border border-brand-500/30">
                                <div class="text-[10px] font-bold uppercase tracking-wider text-brand-500 mb-1">Summary</div>
                                <div>${escapeHtml(summary)}</div>
                            </div>`;
                    }
                    plain = title + "\n\n" + rows.map(r => "Question: " + (r.question||"") + "\nNotes: " + (r.notes||"")).join("\n\n") + "\n\nSummary:\n" + summary;
                } else {
                    const title = data.title || "Outline Notes";
                    const sections = Array.isArray(data.sections) ? data.sections : [];

                    html += `<div class="text-2xl font-bold mb-4 text-brand-500">${escapeHtml(title)}</div>`;
                    sections.forEach(sec => {
                        html += `<div class="mt-5 mb-2 text-xl font-bold">${escapeHtml(sec.heading || "")}</div>`;
                        html += `<ul class="space-y-1.5 ml-1">`;
                        (sec.points || []).forEach(pt => {
                            html += `<li>• ${escapeHtml(pt)}</li>`;
                        });
                        html += `</ul>`;
                    });
                    plain = title + "\n\n" + sections.map(s => "## " + (s.heading||"") + "\n" + (s.points||[]).map(p => "• " + p).join("\n")).join("\n\n");
                }

                noteMakerGeneratedText = plain;
                output.innerHTML = html;
                outputWrap.classList.remove('hidden');
                if (typeof sfResetNoteEditStateV153 === 'function') sfResetNoteEditStateV153();
                try{ if (typeof sfUpdateDownloadLabelV153 === 'function') sfUpdateDownloadLabelV153(); }catch(e){}
                // V094: only show Regenerate once a note actually exists
                document.getElementById('noteMakerRegenerateBtn')?.classList.remove('hidden');

                setTimeout(() => {
                    progress.classList.add('hidden');
                    setNoteProgress(0, "");
                }, 700);

            } catch (err) {
                clearInterval(stageTimer);
                console.error(err);
                alert("Failed to generate notes: " + (err.message || err));
                progress.classList.add('hidden');
                setNoteProgress(0, "");
            } finally {
                if (btn) btn.disabled = false;
            }
        }

        function escapeHtml(str) {
            if (str == null) return "";
            return String(str)
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#039;");
        }

        function convertNotesToMindMap() {
            if (!noteMakerGeneratedText || !noteMakerGeneratedText.trim()) {
                alert("Generate notes first, then convert to mind map.");
                return;
            }
            // Feed the generated notes into the mind map source
            if (typeof mindMapSourceText !== 'undefined') {
                mindMapSourceText = noteMakerGeneratedText;
            } else {
                window.mindMapSourceText = noteMakerGeneratedText;
            }
            // Optional: pre-fill the topic field with a short hint
            const topicEl = document.getElementById('mindMapTopic');
            if (topicEl && !topicEl.value.trim()) {
                const firstLine = noteMakerGeneratedText.split('\n').find(l => l.trim().length > 5) || 'Notes';
                topicEl.value = firstLine.trim().slice(0, 80);
            }
            // Switch to Mind Map tab and auto-generate
            if (typeof switchTab === 'function') switchTab('mindmap');
            setTimeout(() => {
                if (typeof generateMindMap === 'function') generateMindMap();
            }, 300);
        }

        let _sfNoteEditBackupHtml = '';
        let _sfNoteEditingV153 = false;
        function sfResetNoteEditStateV153(){
          const out = document.getElementById('noteMakerOutput');
          const st = document.getElementById('noteMakerEditStatus');
          _sfNoteEditingV153 = false; _sfNoteEditBackupHtml = '';
          if (out){ out.contentEditable = 'false'; out.classList.remove('sf-note-editing'); }
          const editBtn = document.getElementById('noteMakerEditBtn'); const saveBtn = document.getElementById('noteMakerSaveBtn'); const cancelBtn = document.getElementById('noteMakerCancelEditBtn');
          if (editBtn) editBtn.classList.remove('hidden');
          if (saveBtn) saveBtn.classList.add('hidden');
          if (cancelBtn) cancelBtn.classList.add('hidden');
          if (st) st.textContent = 'Generated - click Edit to change anything';
        }
        function sfEditNotesV153(){
          const out = document.getElementById('noteMakerOutput');
          if (!out || !out.innerText.trim()){ alert('Generate notes first, then Edit.'); return; }
          _sfNoteEditBackupHtml = out.innerHTML; _sfNoteEditingV153 = true;
          out.contentEditable = 'true'; out.classList.add('sf-note-editing'); out.focus();
          const st = document.getElementById('noteMakerEditStatus'); if (st) st.textContent = 'Editing... Save to keep your changes.';
          document.getElementById('noteMakerEditBtn')?.classList.add('hidden');
          document.getElementById('noteMakerSaveBtn')?.classList.remove('hidden');
          document.getElementById('noteMakerCancelEditBtn')?.classList.remove('hidden');
        }
        function sfSaveNoteEditV153(){
          const out = document.getElementById('noteMakerOutput');
          if (!out) return;
          noteMakerGeneratedText = out.innerText || '';
          _sfNoteEditingV153 = false; _sfNoteEditBackupHtml = '';
          out.contentEditable = 'false'; out.classList.remove('sf-note-editing');
          const st = document.getElementById('noteMakerEditStatus'); if (st) st.textContent = 'Saved - your edits will be used for Download.';
          document.getElementById('noteMakerEditBtn')?.classList.remove('hidden');
          document.getElementById('noteMakerSaveBtn')?.classList.add('hidden');
          document.getElementById('noteMakerCancelEditBtn')?.classList.add('hidden');
          try{ if (typeof saveAccountData === 'function') saveAccountData(); }catch(e){}
        }
        function sfCancelNoteEditV153(){
          const out = document.getElementById('noteMakerOutput');
          if (!out) return;
          if (_sfNoteEditBackupHtml) out.innerHTML = _sfNoteEditBackupHtml;
          _sfNoteEditingV153 = false; _sfNoteEditBackupHtml = '';
          out.contentEditable = 'false'; out.classList.remove('sf-note-editing');
          const st = document.getElementById('noteMakerEditStatus'); if (st) st.textContent = 'Edits discarded - back to generated version.';
          document.getElementById('noteMakerEditBtn')?.classList.remove('hidden');
          document.getElementById('noteMakerSaveBtn')?.classList.add('hidden');
          document.getElementById('noteMakerCancelEditBtn')?.classList.add('hidden');
        }
        function sfIsMobileV153(){
          try{
            var ua = navigator.userAgent || '';
            if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return true;
            if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900) return true;
            if ('ontouchstart' in window && Math.min(screen.width, screen.height) < 820) return true;
          }catch(e){}
          return false;
        }
        function sfUpdateDownloadLabelV153(){
          var lbl = document.getElementById('noteMakerDownloadLabel'); var fmt = document.getElementById('noteMakerDownloadFormat');
          if (lbl) lbl.textContent = 'Download Notes';
          if (fmt) fmt.textContent = sfIsMobileV153() ? '(.pdf on this device)' : '(.docx on this device)';
        }
        function sfNoteFormatV153(cmd, value){
          var out = document.getElementById('noteMakerOutput');
          if (!out || !out.innerText.trim()){ alert('Generate notes first, then Edit.'); return; }
          if (out.contentEditable !== 'true'){ try{ sfEditNotesV153(); }catch(e){ out.contentEditable = 'true'; } }
          out.focus();
          try{
            if (window._sfNoteSavedRangeV153){
              var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(window._sfNoteSavedRangeV153);
            }
          }catch(e){}
          try{ document.execCommand('styleWithCSS', false, true); }catch(e){}
          try{
            if (cmd === 'hiliteColor'){ document.execCommand('hiliteColor', false, value); document.execCommand('backColor', false, value); }
            else if (cmd === 'formatBlock'){ document.execCommand('formatBlock', false, value); }
            else { document.execCommand(cmd, false, (value === undefined || value === null) ? null : value); }
          }catch(e){}
          try{ noteMakerGeneratedText = out.innerText; }catch(e){}
          var st = document.getElementById('noteMakerEditStatus'); if (st) st.textContent = 'Editing... Save to keep your changes.';
        }
        function sfNoteHeadingV153(v){
          if (!v) return;
          if (v === 'p') sfNoteFormatV153('formatBlock', '<p>');
          else if (v === 'h1') sfNoteFormatV153('formatBlock', '<h1>');
          else if (v === 'h2') sfNoteFormatV153('formatBlock', '<h2>');
          else if (v === 'h3') sfNoteFormatV153('formatBlock', '<h3>');
        }
        function sfNoteFontSizeV153(v){
          if (!v) return;
          var map = { small: '2', normal: '4', large: '5', title: '6' };
          sfNoteFormatV153('fontSize', map[v] || '4');
        }
        function sfColorToHexV153(c){
          if (!c) return null; c = String(c).trim();
          if (c.charAt(0) === '#') return c.replace('#','').slice(0,6).toUpperCase();
          var m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          if (m){ var h = function(n){ return Number(n).toString(16).padStart(2,'0'); }; return (h(m[1])+h(m[2])+h(m[3])).toUpperCase(); }
          return null;
        }
        function sfHighlightToValV153(c){
          if (!c) return null; c = String(c);
          if (c.indexOf('255, 255, 0') !== -1 || c.indexOf('254, 240') !== -1 || c.indexOf('254, 249') !== -1) return 'yellow';
          if (c.indexOf('255, 192') !== -1 || c.indexOf('255, 0, 255') !== -1) return 'magenta';
          if (c.indexOf('0, 255, 0') !== -1) return 'green';
          if (c.indexOf('0, 255, 255') !== -1) return 'cyan';
          if (c.indexOf('0, 0, 255') !== -1) return 'blue';
          if (c.indexOf('255, 0, 0') !== -1) return 'red';
          return 'yellow';
        }
        function sfNoteBlocksV153(outEl){
          var blocks = [];
          if (!outEl){ return [{ heading: 0, align: 'left', runs: [{ text: (typeof noteMakerGeneratedText !== 'undefined' ? noteMakerGeneratedText : '') }] }]; }
          function fmtFromNode(node, inh){
            var f = { bold: inh.bold, italic: inh.italic, underline: inh.underline, strike: inh.strike, size: inh.size, color: inh.color, highlight: inh.highlight };
            if (node.nodeType === 1){
              var tag = (node.tagName || '').toLowerCase();
              if (tag === 'b' || tag === 'strong') f.bold = true;
              if (tag === 'i' || tag === 'em') f.italic = true;
              if (tag === 'u') f.underline = true;
              if (tag === 's' || tag === 'del' || tag === 'strike') f.strike = true;
              var st = node.style || {};
              if (st.fontWeight === 'bold' || st.fontWeight === '700' || st.fontWeight === '800' || st.fontWeight === '900') f.bold = true;
              if (st.fontStyle === 'italic') f.italic = true;
              if (st.textDecoration && st.textDecoration.indexOf('underline') !== -1) f.underline = true;
              if (st.textDecoration && st.textDecoration.indexOf('line-through') !== -1) f.strike = true;
              if (st.color) { var hc = sfColorToHexV153(st.color); if (hc) f.color = hc; }
              if (st.backgroundColor && st.backgroundColor !== 'rgba(0, 0, 0, 0)' && st.backgroundColor !== 'transparent'){ var hv = sfHighlightToValV153(st.backgroundColor); if (hv) f.highlight = hv; }
              if (st.fontSize){ var px = parseFloat(st.fontSize); if (px) f.size = px * 0.75; }
            }
            return f;
          }
          function collect(node, inh, outRuns){
            if (node.nodeType === 3){ if (node.textContent) outRuns.push({ text: node.textContent, bold: inh.bold, italic: inh.italic, underline: inh.underline, strike: inh.strike, size: inh.size, color: inh.color, highlight: inh.highlight }); return; }
            if (node.nodeType !== 1) return;
            var f = fmtFromNode(node, inh);
            var tg = (node.tagName || '').toLowerCase();
            if (tg === 'br'){ outRuns.push({ text: '\n', bold: f.bold, italic: f.italic, underline: f.underline, strike: f.strike, size: f.size, color: f.color, highlight: f.highlight }); return; }
            if (tg === 'font' && node.getAttribute('size')){ var szMap = { '1': 8, '2': 10, '3': 12, '4': 14, '5': 18, '6': 24, '7': 32 }; f.size = szMap[node.getAttribute('size')] || f.size; if (node.getAttribute('color')){ var cc = sfColorToHexV153(node.getAttribute('color')); if (cc) f.color = cc; } }
            Array.prototype.forEach.call(node.childNodes, function(c){ collect(c, f, outRuns); });
          }
          var hasBlocks = Array.prototype.some.call(outEl.childNodes, function(n){ return n.nodeType === 1 && ['div','p','h1','h2','h3','ul','ol','li'].indexOf((n.tagName || '').toLowerCase()) !== -1; });
          if (!hasBlocks){
            (outEl.innerText || '').split('\n').forEach(function(line){ blocks.push({ heading: 0, align: 'left', runs: [{ text: line }] }); });
            return blocks;
          }
          Array.prototype.forEach.call(outEl.childNodes, function(child){
            if (child.nodeType === 3){ if (child.textContent.trim()) blocks.push({ heading: 0, align: 'left', runs: [{ text: child.textContent }] }); return; }
            if (child.nodeType !== 1) return;
            var tag = (child.tagName || '').toLowerCase();
            if (tag === 'ul' || tag === 'ol'){
              Array.prototype.forEach.call(child.childNodes, function(li, idx){
                if (li.nodeType !== 1) return;
                var runs = []; collect(li, {}, runs);
                var prefix = tag === 'ul' ? '• ' : (idx + 1) + '. ';
                if (runs.length) runs[0].text = prefix + runs[0].text; else runs.push({ text: prefix });
                blocks.push({ heading: 0, align: 'left', runs: runs });
              });
              return;
            }
            if (tag === 'li'){ var r2 = []; collect(child, {}, r2); blocks.push({ heading: 0, align: 'left', runs: r2 }); return; }
            var heading = 0, align = 'left';
            if (tag === 'h1') heading = 1; else if (tag === 'h2') heading = 2; else if (tag === 'h3') heading = 3;
            else { var cls = child.className || ''; if (typeof cls === 'string' && cls.indexOf('text-2xl') !== -1) heading = 1; else if (typeof cls === 'string' && cls.indexOf('text-xl') !== -1) heading = 2; }
            var st2 = child.style || {}; if (st2.textAlign) align = st2.textAlign;
            var runs3 = []; collect(child, {}, runs3);
            blocks.push({ heading: heading, align: align, runs: runs3 });
          });
          return blocks;
        }
        function sfDownloadBlobV153(blob, filename){
          var url = URL.createObjectURL(blob); var a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
        }
        async function sfDownloadNotesDocxV153(outEl){
          var blocks = sfNoteBlocksV153(outEl);
          var esc = function(s){ return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
          var body = '';
          blocks.forEach(function(b){
            var pPr = '';
            if (b.align === 'center') pPr += '<w:jc w:val="center"/>';
            if (b.align === 'right') pPr += '<w:jc w:val="right"/>';
            if (b.heading === 1) pPr += '<w:pStyle w:val="Heading1"/>';
            else if (b.heading === 2) pPr += '<w:pStyle w:val="Heading2"/>';
            else if (b.heading === 3) pPr += '<w:pStyle w:val="Heading3"/>';
            var runsXml = '';
            if (!b.runs || !b.runs.length) runsXml = '<w:r><w:t></w:t></w:r>';
            else b.runs.forEach(function(r){
              var rPr = '';
              if (r.bold) rPr += '<w:b/>';
              if (r.italic) rPr += '<w:i/>';
              if (r.underline) rPr += '<w:u w:val="single"/>';
              if (r.strike) rPr += '<w:strike/>';
              var sz = r.size ? Math.round(r.size * 2) : (b.heading === 1 ? 36 : b.heading === 2 ? 28 : b.heading === 3 ? 24 : 22);
              rPr += '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>';
              if (r.color) rPr += '<w:color w:val="' + r.color + '"/>';
              if (r.highlight) rPr += '<w:highlight w:val="' + r.highlight + '"/>';
              var parts = String(r.text).split('\n');
              parts.forEach(function(part, idx){
                if (idx > 0) runsXml += '<w:r><w:br/></w:r>';
                if (part) runsXml += '<w:r><w:rPr>' + rPr + '</w:rPr><w:t xml:space="preserve">' + esc(part) + '</w:t></w:r>';
              });
            });
            body += '<w:p>' + (pPr ? '<w:pPr>' + pPr + '</w:pPr>' : '') + runsXml + '</w:p>';
          });
          var docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
          var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>';
          var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
          var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="100"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style></w:styles>';
          var core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"><dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">StudyForge Notes</dc:title></cp:coreProperties>';
          var app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>StudyForge</Application></Properties>';
          if (typeof JSZip === 'undefined'){ var htmlDoc = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"></head><body>' + (outEl ? outEl.innerHTML : '') + '</body></html>'; sfDownloadBlobV153(new Blob([htmlDoc], { type: 'application/msword' }), 'studyforge_notes.doc'); return; }
          var zip = new JSZip();
          zip.file('[Content_Types].xml', contentTypes);
          zip.folder('_rels').file('.rels', rels);
          zip.folder('word').file('document.xml', docXml);
          zip.folder('word').file('styles.xml', styles);
          zip.folder('docProps').file('core.xml', core);
          zip.folder('docProps').file('app.xml', app);
          var blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
          sfDownloadBlobV153(blob, 'studyforge_notes.docx');
        }
        function sfPdfEscapeV153(s){
          return String(s || '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/\r/g, '').split('').map(function(ch){ return ch.charCodeAt(0) > 255 ? '?' : ch; }).join('');
        }
        function sfBuildPdfV153(blocks){
          var pages = []; var cur = []; var y = 770;
          function lineH(size){ return size * 1.45; }
          function wrap(text, size){
            var maxChars = Math.max(20, Math.floor(487 / (size * 0.55)));
            var words = String(text).split(/\s+/).filter(Boolean); var lines = []; var curLine = '';
            words.forEach(function(w){ var test = curLine ? curLine + ' ' + w : w; if (test.length > maxChars && curLine){ lines.push(curLine); curLine = w; } else curLine = test; });
            if (curLine) lines.push(curLine);
            if (!lines.length) lines.push('');
            return lines;
          }
          blocks.forEach(function(b){
            var baseSize = b.heading === 1 ? 18 : b.heading === 2 ? 14 : b.heading === 3 ? 12 : 11;
            var text = (b.runs || []).map(function(r){ return r.text; }).join('').replace(/\n/g, ' ');
            if (!text.trim()){ if (y < 80){ pages.push(cur); cur = []; y = 770; } y -= 12; cur.push({ text: '', font: 'F1', size: 11, y: y, align: 'left' }); return; }
            var isBold = b.heading > 0 || (b.runs || []).some(function(r){ return r.bold; });
            var isItalic = (b.runs || []).some(function(r){ return r.italic; });
            var font = 'F1'; if (isBold && isItalic) font = 'F4'; else if (isBold) font = 'F2'; else if (isItalic) font = 'F3';
            wrap(text, baseSize).forEach(function(lineText){
              if (y < 80){ pages.push(cur); cur = []; y = 770; }
              cur.push({ text: lineText, font: font, size: baseSize, y: y, align: b.align || 'left' });
              y -= lineH(baseSize);
            });
            y -= 4;
          });
          if (cur.length) pages.push(cur);
          if (!pages.length) pages.push([{ text: 'StudyForge Notes', font: 'F2', size: 18, y: 770, align: 'left' }]);
          var N = pages.length;
          var fontStart = 3 + 2 * N;
          var objs = {};
          objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
          var kids = []; for (var i = 0; i < N; i++) kids.push((3 + 2 * i) + ' 0 R');
          objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + N + ' >>';
          for (var pi = 0; pi < N; pi++){
            var pageObj = 3 + 2 * pi, contentObj = 4 + 2 * pi;
            var content = '';
            pages[pi].forEach(function(line){
              if (!line.text) return;
              var estW = line.text.length * line.size * 0.55;
              var x = 54; if (line.align === 'center') x = Math.max(54, 297 - estW / 2); if (line.align === 'right') x = Math.max(54, 541 - estW);
              content += 'BT /' + line.font + ' ' + line.size + ' Tf 1 0 0 1 ' + Math.round(x) + ' ' + Math.round(line.y) + ' Tm (' + sfPdfEscapeV153(line.text) + ') Tj ET\n';
            });
            objs[contentObj] = '<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream';
            objs[pageObj] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ' + fontStart + ' 0 R /F2 ' + (fontStart + 1) + ' 0 R /F3 ' + (fontStart + 2) + ' 0 R /F4 ' + (fontStart + 3) + ' 0 R >> >> /Contents ' + contentObj + ' 0 R >>';
          }
          objs[fontStart] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
          objs[fontStart + 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
          objs[fontStart + 2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>';
          objs[fontStart + 3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique >>';
          var total = fontStart + 3;
          var pdf = '%PDF-1.4\n'; var offsets = {};
          for (var oi = 1; oi <= total; oi++){ offsets[oi] = pdf.length; pdf += oi + ' 0 obj\n' + objs[oi] + '\nendobj\n'; }
          var xrefPos = pdf.length;
          pdf += 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
          for (var xi = 1; xi <= total; xi++){ pdf += String(offsets[xi]).padStart(10, '0') + ' 00000 n \n'; }
          pdf += 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF';
          return new Blob([pdf], { type: 'application/pdf' });
        }
        async function sfDownloadNotesPdfV153(outEl){
          var blocks = sfNoteBlocksV153(outEl);
          var blob = sfBuildPdfV153(blocks);
          sfDownloadBlobV153(blob, 'studyforge_notes.pdf');
        }
        async function downloadNotes() {
            if (_sfNoteEditingV153){ const _o = document.getElementById('noteMakerOutput'); if (_o && _o.innerText.trim()) noteMakerGeneratedText = _o.innerText; }
            if (!noteMakerGeneratedText) {
                alert("No notes to download yet.");
                return;
            }
            const _outEl = document.getElementById('noteMakerOutput');
            try{ sfUpdateDownloadLabelV153(); }catch(e){}
            if (sfIsMobileV153()){
              try{ await sfDownloadNotesPdfV153(_outEl); return; }
              catch(e){ alert('PDF failed, downloading as text instead: ' + e.message); }
            } else {
              try{ await sfDownloadNotesDocxV153(_outEl); return; }
              catch(e){ alert('DOCX failed, downloading as text instead: ' + e.message); }
            }
            const blob = new Blob([noteMakerGeneratedText], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "studyforge_notes.txt";
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        }

        /* Review Answers for the quiz game (same style as Exam Maker's review). */
        function openQuizReview() {
            document.getElementById('quizResultContainer').classList.add('hidden');
            document.getElementById('quizReviewView').classList.remove('hidden');
            renderQuizReview('all');
            try { document.getElementById('quizReviewView').scrollIntoView({ block: 'start' }); } catch (e) {}
        }
        function closeQuizReview() {
            document.getElementById('quizReviewView').classList.add('hidden');
            document.getElementById('quizResultContainer').classList.remove('hidden');
        }
        function renderQuizReview(filter) {
            const qs = activeQuizQuestions || [];
            const L = (i) => 'ABCDEFGH'[i] || String(i + 1);
            const markBtn = (id, on) => { const b = document.getElementById(id); if (b) b.className = 'px-3 py-1.5 rounded-lg text-[11px] font-bold border ' + (on ? 'bg-brand-500 text-white border-brand-500' : 'border-slate-300 dark:border-slate-600'); };
            markBtn('quizReviewFilterAll', filter !== 'wrong'); markBtn('quizReviewFilterWrong', filter === 'wrong');
            const wrongCount = qs.filter((q, i) => quizUserAnswers[i] !== q.correct).length;
            const sum = document.getElementById('quizReviewSummary');
            if (sum) sum.textContent = (qs.length - wrongCount) + ' correct, ' + wrongCount + ' wrong or unanswered, out of ' + qs.length + '.';
            const optRow = (text, cls, tag) => `<div class="flex items-start justify-between gap-2 px-3 py-2 rounded-xl border text-sm ${cls}"><span>${escapeHtml(text)}</span>${tag ? `<span class="text-[10px] font-black uppercase whitespace-nowrap">${tag}</span>` : ''}</div>`;
            const GREEN = 'border-emerald-500 bg-emerald-500/10', RED = 'border-red-500 bg-red-500/10', PLAIN = 'border-slate-200 dark:border-slate-700';
            let html = '';
            qs.forEach((q, i) => {
                const a = quizUserAnswers[i];
                const ok = a === q.correct;
                if (filter === 'wrong' && ok) return;
                const body = (q.options || []).map((o, oi) => {
                    const isC = oi === q.correct, isU = a === oi;
                    if (isC) return optRow(L(oi) + '. ' + o, GREEN, isU ? 'Your answer · Correct' : 'Correct answer');
                    if (isU) return optRow(L(oi) + '. ' + o, RED, 'Your answer');
                    return optRow(L(oi) + '. ' + o, PLAIN, '');
                }).join('');
                html += `<div class="p-4 rounded-2xl border ${ok ? 'border-emerald-500/40' : 'border-red-500/40'} space-y-2">
                    <div class="flex items-center justify-between gap-2"><span class="text-[11px] font-black uppercase text-slate-400">Question ${i + 1}</span>
                    <span class="text-[11px] font-black ${ok ? 'text-emerald-500' : 'text-red-500'}">${ok ? '✓ Right' : '✗ Wrong'}</span></div>
                    ${q.readingText ? `<p class="text-xs italic text-slate-500 dark:text-slate-400">${escapeHtml(q.readingText)}</p>` : ''}
                    <p class="font-bold text-sm">${escapeHtml(q.q || '')}</p>
                    ${q.imageQuery ? `<div class="my-1">${sfQuestionImageHtml('quizRevImg-' + i, q.imageQuery)}</div>` : ''}
                    ${q.answerImageQuery ? `<div class="mt-1"><div class="text-[10px] font-bold text-emerald-500 uppercase mb-1">Answer image</div>${sfQuestionImageHtml('quizAnsImg-' + i, q.answerImageQuery)}</div>` : ''}
                    ${a == null ? '<p class="text-[11px] font-bold text-amber-500">You did not answer this question.</p>' : ''}
                    <div class="space-y-1.5">${body}</div></div>`;
            });
            if (!html) html = '<p class="text-sm text-center text-emerald-500 font-bold py-6">No wrong answers. Perfect!</p>';
            document.getElementById('quizReviewList').innerHTML = html;
            qs.forEach((q, i) => { if (!q) return; if (q.imageQuery) sfFillQuestionImage('quizRevImg-' + i, q.imageQuery); if (q.answerImageQuery) sfFillQuestionImage('quizAnsImg-' + i, q.answerImageQuery); });
        }

        function resetQuiz() {
            stopQuizTimer();
            hideFnfBanner();
            { const _qr = document.getElementById('quizReviewView'); if (_qr) _qr.classList.add('hidden'); }
            if (currentResultAudio) {
                currentResultAudio.pause();
                currentResultAudio.currentTime = 0;
            }
            document.getElementById('quizLoadingContainer').classList.add('hidden');
            document.getElementById('quizResultContainer').classList.add('hidden');
            document.getElementById('quizActiveContainer').classList.add('hidden');
            document.getElementById('quizStartContainer').classList.remove('hidden');
        }
        /* Repetition reminder: when a deck's due time passes, notify once (in-app + browser) */
        function sfCheckDeckDueReminders() {
            try {
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    if (!k || k.indexOf('studyforge_deck_due_') !== 0) continue;
                    const title = k.slice('studyforge_deck_due_'.length);
                    const due = parseInt(localStorage.getItem(k) || '0', 10) || 0;
                    if (!due || Date.now() < due) continue;
                    const nid = 'deckdue_' + title + '_' + due;
                    if (localStorage.getItem('studyforge_deck_notified_' + nid)) continue;
                    localStorage.setItem('studyforge_deck_notified_' + nid, '1');
                    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('StudyForge - Flashcards due', { body: 'Time to review: ' + title }); } catch (e) {}
                    try {
                        if (typeof addNotification === 'function') {
                            addNotification({ id: nid, category: 'Flashcards', emoji: '🃏', title: 'Flashcards due: ' + title, description: 'Your Repetition deck is ready to review again.', date: new Date(due).toLocaleString([], {month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'}), read: false, claimed: false, at: Date.now() });
                            if (typeof renderNotifications === 'function') renderNotifications();
                        }
                    } catch (e) {}
                }
            } catch (e) {}
        }
        setInterval(sfCheckDeckDueReminders, 60000);
        setTimeout(sfCheckDeckDueReminders, 4000);
        loadSavedTheme();
    