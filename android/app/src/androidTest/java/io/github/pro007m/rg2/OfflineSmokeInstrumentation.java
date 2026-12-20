package io.github.pro007m.rg2;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** No-JUnit device smoke test. Run only on an isolated QA app/profile.
 * adb shell am instrument -w -e timeoutMs 90000 \
 * io.github.pro007m.rg2.test/io.github.pro007m.rg2.OfflineSmokeInstrumentation
 * adb pull /sdcard/Android/data/io.github.pro007m.rg2/files/qa
 * This drives the packaged WebView through its actual public app/UI actions.
 */
public final class OfflineSmokeInstrumentation extends Instrumentation {
    private static final String PACKAGE = BuildConfig.APPLICATION_ID;
    private final JSONArray checks = new JSONArray();
    private final JSONArray screenshots = new JSONArray();
    private Activity activity;
    private WebView webView;
    private File output;
    private JSONObject storageBackup;
    private long started;
    private long deadline;
    private long limit = 90000;
    private int sequence;
    private String targetVersionName;
    private long targetVersionCode = -1;
    private Bundle testArguments = new Bundle();
    private JSONObject installedTarget;
    private JSONObject virtualDatabaseBackup;
    private boolean virtualPuzzles;
    private boolean virtualDatabaseRestored;
    private boolean reviewMode;
    private JSONObject reviewDatabaseBackup;
    private boolean reviewDatabaseRestored;
    private boolean launcherIcons;
    private JSONObject launcherIconEvidence;
    private boolean blindMode;
    private boolean expectGithubUpdater;
    private JSONObject githubUpdaterEvidence;

    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        if (arguments != null) {
            testArguments = new Bundle(arguments);
            String virtualArgument = arguments.getString("virtualPuzzles", "false");
            require("true".equals(virtualArgument) || "false".equals(virtualArgument), "virtualPuzzles must be true or false");
            virtualPuzzles = "true".equals(virtualArgument);
            String reviewArgument = arguments.getString("reviewMode", "false");
            require("true".equals(reviewArgument) || "false".equals(reviewArgument), "reviewMode must be true or false");
            reviewMode = "true".equals(reviewArgument);
            String iconArgument = arguments.getString("launcherIcons", "false");
            require("true".equals(iconArgument) || "false".equals(iconArgument), "launcherIcons must be true or false");
            launcherIcons = "true".equals(iconArgument);
            blindMode = "true".equals(arguments.getString("blindMode"));
            expectGithubUpdater = "true".equals(arguments.getString("githubUpdater"));
            long maximum = reviewMode || blindMode ? 240000 : virtualPuzzles ? 180000 : 90000;
            try { limit = Math.max(40000, Math.min(maximum, Long.parseLong(arguments.getString("timeoutMs", String.valueOf(maximum))))); }
            catch (NumberFormatException ignored) { }
        }
        start();
    }

    @Override public void onStart() {
        super.onStart();
        started = SystemClock.elapsedRealtime();
        deadline = started + limit;
        Throwable failure = null;
        boolean restored = false;
        try {
            output = new File(getTargetContext().getExternalFilesDir(null), "qa");
            require(output.isDirectory() || output.mkdirs(), "Cannot create private QA output directory");
            installedTarget = InstalledTarget.inspect(getTargetContext(), getContext(), testArguments);
            if (launcherIcons) launcherIconEvidence = LauncherIconVerification.verify(getTargetContext(), output, screenshots);
            PackageInfo info = getTargetContext().getPackageManager().getPackageInfo(PACKAGE, PackageManager.GET_PERMISSIONS);
            targetVersionName = info.versionName;
            targetVersionCode = android.os.Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
            boolean internet = false;
            boolean installer = false;
            boolean camera = false;
            if (info.requestedPermissions != null) for (String permission : info.requestedPermissions) {
                if ("android.permission.INTERNET".equals(permission)) internet = true;
                else if ("android.permission.REQUEST_INSTALL_PACKAGES".equals(permission)) installer = true;
                else if ("android.permission.CAMERA".equals(permission)) camera = true;
                else require((PACKAGE + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION").equals(permission),
                    "Unexpected target permission: " + permission);
            }
            require(internet == expectGithubUpdater && installer == expectGithubUpdater,
                "Target permissions do not match the requested release channel");
            if (targetVersionCode >= 7) require(camera, "Missing camera scanner permission");
            Intent launch = new Intent().setClassName(PACKAGE, MainActivity.class.getName())
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
            activity = startActivitySync(launch);
            require(activity != null, "Target activity did not start");
            runOnMainSync(() -> webView = findWebView(activity.getWindow().getDecorView()));
            require(webView != null, "Target WebView not found");
            AtomicReference<Boolean> blocked = new AtomicReference<>(false);
            runOnMainSync(() -> blocked.set(webView.getSettings().getBlockNetworkLoads()));
            require(blocked.get(), "WebView must not make network requests");
            record("native-offline-permissions", new JSONObject()
                .put("internetPermission", internet).put("requestInstallPackages", installer)
                .put("updateCacheCleanup", UpdaterSmoke.verifyCleanup(getTargetContext().getCacheDir()))
                .put("cameraPermission", camera)
                .put("webViewNetworkBlocked", blocked.get()));
            waitFor("app exposed", "Boolean(window.RG2App)", 10000);
            record("boot", runJs("""
                const a=window.RG2App,ok=await a.ready;
                if(!ok||a.state.bootError)throw Error('boot: '+a.state.bootError);
                if(location.origin!=='https://appassets.androidplatform.net')throw Error('wrong asset origin');
                return {ready:ok,origin:location.origin,bootError:a.state.bootError,userAgent:navigator.userAgent};
                """, 10000));
            storageBackup = evalObject("Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('rg2.')||k.startsWith('twistforge.')).map(k=>[k,localStorage.getItem(k)]))");
            runJs("""
                const app=window.RG2App,q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
                const wait=async s=>{for(let i=0;i<140;i++){if(q(s))return q(s);await new Promise(r=>setTimeout(r,60))}throw Error('4x4 missing '+s)};
                const click=async s=>(await wait(s)).click();
                app.navigate({type:'phase',id:'BIG_MAIN'});
                await click('[data-open-item="BIG_MAIN-0"]');
                await wait('[data-topic=parity]');
                if(all('.fc-grid [data-topic]').length!==9)throw Error('4x4 topics');
                await click('[data-topic=parity]');
                await click('[data-open-item="BEGIN_4X4-6"]');
                await wait('.fv-canvas canvas');
                await click('[data-fv=next]');
                for(let i=0;i<80&&!q('.fv-count').textContent.startsWith('1 /');i++)await new Promise(r=>setTimeout(r,80));
                if(!q('.fv-count').textContent.startsWith('1 /'))throw Error('4x4 animated step');
                await click('[data-solve]');
                await wait('.four-sol-scramble textarea');
                if(!q('.four-sol-scramble textarea').value)throw Error('4x4 setup missing');
                await click('[data-sol=paint]');
                await click('[data-sol=transfer]');
                await click('[data-sol=solve]');
                await wait('[data-stage="0"]');
                if(!q('.four-sol-current').textContent.includes('OLL'))throw Error('4x4 parity');
                app.navigate({type:'phase',id:'BLIND_4X4'});
                await click('[data-b=open]');
                await wait('[data-b-player]');
                app.navigate({type:'phase',id:'BEGIN_4X4'});
                await click('[data-topic=practice]');
                await click('[data-answers] button');
                await wait('[data-answer]:not([hidden])');
                app.navigate({type:'tool',id:'solver'});
                await click('[data-solve-size="4"]');
                await wait('[data-sol=paint]');
                app.navigate({type:'phase',id:'BEGIN_4X4'});
                await wait('[data-topic=centers]');
                return {course:true,animated:true,paint:true,solver:true,blind:true,practice:true};
                """, 37000);
            screenshot("01-four-course");
            runJs("""
                const app=window.RG2App,q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
                const wait=async s=>{for(let i=0;i<180;i++){if(q(s))return q(s);await new Promise(r=>setTimeout(r,60))}throw Error('5x5 missing '+s)};
                const click=async s=>(await wait(s)).click();
                app.navigate({type:'phase',id:'BIG_MAIN'});
                if(all('.big-family').map(x=>x.textContent).join('/')!=='Все чётные/Все нечётные')throw Error('size groups');
                await click('[data-open-item="BIG_MAIN-2"]');
                await wait('.five-course [data-topic=edges]');
                if(all('.fc-grid [data-topic]').length!==9)throw Error('5x5 topics');
                await click('[data-topic=parity]');
                await click('[data-open-item="BEGIN_5X5-6"]');
                await wait('.five-picker [data-case]');
                await wait('.fv-canvas canvas');
                await click('[data-fv=next]');
                for(let i=0;i<90&&!q('.fv-count').textContent.startsWith('1 /');i++)await new Promise(r=>setTimeout(r,80));
                if(!q('.fv-count').textContent.startsWith('1 /'))throw Error('5x5 animation');
                await click('[data-solve]');
                await wait('.five-sol textarea');
                if(!q('.five-sol textarea').value)throw Error('lesson transfer');
                await click('[data-sol=paint]');
                await click('[data-sol=transfer]');
                const face=await wait('[data-sol-field=face]');
                face.value='-1';face.dispatchEvent(new Event('change',{bubbles:true}));
                if(all('[data-cell]').length!==150||!q('[data-cell="12"]').disabled)throw Error('5x5 net');
                app.navigate({type:'phase',id:'BLIND_5X5'});
                await click('[data-b=open]');
                await wait('.five-blind [data-b-player]');
                app.navigate({type:'phase',id:'BEGIN_5X5'});
                await click('[data-topic=practice]');
                await click('[data-answers] button');
                await wait('[data-answer]:not([hidden])');
                app.navigate({type:'tool',id:'solver'});
                await click('[data-solve-size="5"]');
                await wait('.five-sol [data-sol=paint]');
                app.navigate({type:'phase',id:'BEGIN_5X5'});
                await wait('.five-course [data-topic=centers]');
                return {course:true,animated:true,paint:true,solver:true,blind:true,practice:true};
                """, 45000);
            screenshot("01-five-course");
            runJs("""
                const app=window.RG2App,q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
                const wait=async s=>{for(let i=0;i<240;i++){if(q(s))return q(s);await new Promise(r=>setTimeout(r,60))}throw Error('NxN missing '+s+' '+location.hash+' '+q('#content').innerText.slice(0,200))};
                const click=async s=>(await wait(s)).click();
                for(const n of [6,7]){
                  app.navigate({type:'phase',id:'BIG_MAIN'});
                  await click(n===6?'[data-open-item="BIG_MAIN-3"]':'[data-big="7"]');
                  await wait('.nx-course [data-topic=edges]');
                  if(all('.fc-grid [data-topic]').length!==9||!q('.nx-course h1').textContent.includes(n+'×'+n))throw Error('NxN hub');
                  await click('[data-map]');await wait('.nx-row');await click('.nx-course [data-next]');
                  if(all('.nx-row i').length!==n||all('.nx-row .active').length!==2)throw Error('NxN layer picker');
                  await click('[data-edges]');await click('[data-open-item="BIG_CUBES-2"]');
                  await wait('[data-fv=next]');
                  if(+app.state.route.size!==n)throw Error('NxN size lost');
                  await click('[data-solve]');await wait('.nx-sol textarea');
                  if(!q('.nx-sol textarea').value)throw Error('NxN solver transfer');
                  await click('[data-sol=paint]');await click('[data-sol=transfer]');
                  await wait('[data-cell]');
                  await click('[data-sol=solve]');await wait('[data-stage]');
                  app.navigate({type:'phase',id:'BLIND_NXN',size:n});
                  await click('[data-b=open]');await wait('.nx-blind [data-b-player]');
                  app.navigate({type:'phase',id:'BIG_CUBES',size:n,source:'nxn-practice'});
                  await click('[data-answers] button');await wait('[data-answer]:not([hidden])');
                }
                app.navigate({type:'phase',id:'BIG_MAIN'});
                q('#big-order').value='10';q('.big-custom button').click();
                await wait('.nx-course [data-topic=parity]');
                if(+app.state.route.size!==10)throw Error('custom NxN size');
                app.navigate({type:'phase',id:'BIG_CUBES',size:7});
                await wait('.nx-course [data-topic=parity]');
                return {sizes:[6,7,10],layers:true,paint:true,solver:true,blind:true,practice:true};
                """, 85000);
            screenshot("01-nxn-course");
            if (expectGithubUpdater) {
                waitFor("GitHub update capability", "RG2Mobile.nativeInfo?.githubUpdates === true", 5000);
                runJs("RG2App.navigate({type:'settings'});return { opened:true };", 4000);
                waitFor("idle update controls", """
                    document.querySelector('#android-update-status')?.dataset.phase==='idle'
                    && !document.querySelector('#android-update-controls')?.hidden
                    && !document.querySelector('#android-update-check')?.hidden
                    && document.querySelector('#android-update-download')?.hidden
                    && document.querySelector('#android-update-install')?.hidden
                    """, 6000);
                githubUpdaterEvidence = UpdaterSmoke.verifyPolicy().put("enabled", true)
                    .put("webViewNetworkBlocked", blocked.get()).put("explicitOnly", true);
            }
            if (targetVersionCode >= 8) {
                runJs("RG2App.openItem('OLL-5');return {opened:true};", 4000);
                waitFor("interactive OLL", "Boolean(document.querySelector('.oll-demo') && document.querySelector('.sf-copy')?.dataset.copyAlgorithm)", 12000);
                runJs("""
                    const q=s=>document.querySelector(s);
                    if(document.querySelectorAll('.sf-choice').length<3||!q('.oll-setup-formula').textContent.trim())throw Error('missing OLL choices or setup');
                    q('.oll-practice').click();
                    q('.lab-edit').click();
                    const input=q('.personal-entry textarea');
                    if(!input||document.querySelectorAll('.personal-grips label').length!==4)throw Error('missing grip selector');
                    input.value=input.placeholder.replace('Например, ','');
                    input.dispatchEvent(new Event('input',{bubbles:true}));
                    return {opened:true};
                    """, 5000);
                waitFor("personal OLL verification", "document.querySelector('.personal-verdict')?.dataset.state==='ok'", 12000);
                runJs("""
                    const dialog=document.querySelector('.oll-panel');
                    if(dialog.scrollWidth>dialog.clientWidth+2)throw Error('OLL editor overflows');
                    dialog.close();
                    return {verified:true};
                    """, 5000);
            }
            if (targetVersionCode >= 9) {
                runJs("""
                    RG2App.navigate({type:'phase',id:'F2L_CASES'});
                    const q=s=>document.querySelector(s);
                    if(document.querySelectorAll('.oll-grid .f2l-diagram').length!==41)throw Error('F2L catalog');
                    q('[data-filter="3"]').click();
                    if(document.querySelectorAll('.oll-tile:not([hidden])').length!==5)throw Error('F2L filters');
                    if(q('.oll-grid').scrollWidth>q('.oll-grid').clientWidth+2)throw Error('F2L grid overflow');
                    q('.oll-tile:not([hidden]) .oll-open').click();
                    return {opened:true};
                    """, 5000);
                waitFor("interactive F2L", "Boolean(document.querySelector('.sf-copy')?.dataset.copyAlgorithm)", 12000);
                runJs("""
                    const q=s=>document.querySelector(s);
                    if(!q('[data-plan=speed][aria-pressed=true]')||!q('.f2l-diagram'))throw Error('F2L default choice');
                    const prep=q('.oll-setup-formula').textContent;
                    q('[data-plan=balance]').click();
                    if(!prep.trim()||q('.oll-setup-formula').textContent!==prep)throw Error('F2L preparation');
                    q('.oll-practice').click();q('.lab-edit').click();
                    q('.personal-grips input[value="1"]').click();
                    const input=q('.personal-entry textarea');
                    input.value=input.placeholder.replace('Например, ','');
                    input.dispatchEvent(new Event('input',{bubbles:true}));
                    return {entered:true};
                    """, 5000);
                waitFor("personal F2L", "document.querySelector('.personal-verdict')?.dataset.state==='ok'", 12000);
                runJs("""
                    const d=document.querySelector('.oll-panel');
                    if(d.scrollWidth>d.clientWidth+2||!d.textContent.includes('Белый крест'))throw Error('F2L editor');
                    d.close();
                    return {verified:true};
                    """, 4000);
            }
            JSONArray inventory;
            try (java.util.Scanner reader = new java.util.Scanner(
                    getContext().getAssets().open("original-assets-manifest.json"), "UTF-8")) {
                inventory = new JSONArray(reader.useDelimiter("\\A").next());
            }
            if (inventory.length() == 0) throw new AssertionError("Empty asset inventory");
            JSONArray sample = new JSONArray();
            for (int i = 0; i < 6; i++) sample.put(inventory.getJSONObject(i * (inventory.length() - 1) / 5));
            JSONObject catalogDetails = runJs("const sample=" + sample + ";const assetCount=" + inventory.length() + ";" + """
                const a=RG2App,c=a.catalog;
                const pairs=c.phases.some(p=>p.id==='F2L_CASES');
                const coll=c.phases.some(p=>p.id==='COLL_CASES');
                const phaseCount=71+Number(pairs)+Number(coll);
                const itemCount=745+(pairs?42:0)+(coll?40:0);
                if(c.phases.length!==phaseCount||a.items.size!==itemCount)throw Error('catalog counts '+c.phases.length+'/'+a.items.size);
                const checked=[];
                for(const asset of sample){
                  const url=new URL('assets/'+asset.path,location.href),r=await fetch(url);
                  if(!r.ok||url.origin!==location.origin)throw Error('local image '+asset.path+' HTTP '+r.status);
                  const bytes=await r.arrayBuffer();if(bytes.byteLength!==asset.bytes)throw Error('image length '+asset.path);
                  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
                  if(hash!==asset.sha256)throw Error('image hash '+asset.path);checked.push(asset.path);
                }
                const modules=[];
                for(const path of ['trainer-data.json','solver/core.mjs','solver/tool.mjs','solver/worker.mjs','solver/vendor/three.module.js',
                    'pocket/advanced.json','pocket/player.mjs','pocket/blind.mjs']){
                  const r=await fetch(path);if(!r.ok)throw Error(path+' HTTP '+r.status);
                  const type=r.headers.get('content-type')||'',text=await r.text();
                  if(!text.length||(/\\.(mjs|js)$/.test(path)&&!/(javascript|ecmascript)/i.test(type)))throw Error('module MIME '+path+': '+type);
                  modules.push({path,type,bytes:text.length});
                }
                return {phases:c.phases.length,items:a.items.size,assetManifest:assetCount,sampledImageSha256:checked,modules};
                """, 16000);
            if (targetVersionCode >= 10) {
                catalogDetails.put("training3x3", verifyTrainingMenu());
                screenshot("01-cfop-guide-portrait");
            }
            record("catalog-and-local-resources", catalogDetails);

            JSONObject homeDetails = runJs("""
                RG2App.navigate({type:'phase',id:RG2App.catalog.defaultPhase||'MAIN3X3'});
                if(RG2App.state.route.type!=='phase'||!document.querySelector('.menu-grid'))throw Error('home route did not render');
                return {route:RG2App.state.route,title:document.querySelector('.page-title')?.textContent};
                """, 3000);
            screenshot("01-home-portrait");
            homeDetails.put("training2x2", verifyPocketMenu());
            record("home-route", homeDetails);
            record("article-favorite", runJs("""
                const item=[...RG2App.items.values()].find(i=>i.phaseId==='CUBOID_2X2X3'&&i.kind==='article'&&i.html?.includes('<img'));
                if(!item)throw Error('article with diagram missing');window.__smokeArticle=item.id;
                RG2App.openItem(item.id);
                const body=document.querySelector('#article-body'),button=document.querySelector('.article-actions [data-favorite]');
                if(!body?.textContent.trim()||!button)throw Error('article not rendered');
                if(button.getAttribute('aria-pressed')!=='true')button.click();
                const images=[...body.querySelectorAll('img')];await Promise.all(images.slice(0,3).map(img=>new Promise((ok,bad)=>{if(img.complete)return img.naturalWidth?ok():bad(Error('diagram failed'));img.onload=ok;img.onerror=()=>bad(Error('diagram failed'))})));
                if(!RG2App.state.favorites.includes(item.id))throw Error('favorite click not persisted');
                return {id:item.id,title:item.title,images:images.length,favorites:RG2App.state.favorites.length};
                """, 6000));
            screenshot("02-article-portrait");
            record("native-back-route", runJs("""
                document.querySelector('#sidebar')?.classList.remove('expanded');
                const handled=RG2Mobile.back();
                for(let i=0;i<20&&RG2App.state.route.type==='item';i++)await new Promise(r=>setTimeout(r,50));
                if(!handled||RG2App.state.route.type!=='phase')throw Error('native back did not return from article');
                return {handled,route:RG2App.state.route};
                """, 2000));
            record("tools-route", runJs("""
                RG2App.navigate({type:'tools'});
                if(document.querySelectorAll('[data-tool]').length<5)throw Error('tools missing');
                RG2App.navigate({type:'tool',id:'timer'});
                if(!document.querySelector('#tool-host')?.children.length)throw Error('timer did not mount');
                RG2App.navigate({type:'settings'});
                for(const theme of ['graphite','atelier','graphite']){
                  const input=document.querySelector('input[name="theme"][value="'+theme+'"]');
                  if(!input)throw Error('theme radio missing');input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));
                  if(document.documentElement.dataset.theme!==theme||localStorage.getItem('rg2.theme')!==theme)throw Error('theme failed '+theme);
                }
                return {route:RG2App.state.route,theme:RG2App.state.effectiveTheme,storedTheme:localStorage.getItem('rg2.theme')};
                """, 3000));
            screenshot("03-settings-graphite-portrait");
            JSONObject persistence = evalObject("({article:window.__smokeArticle,theme:localStorage.getItem('rg2.theme')})");
            evalObject("(window.__smokeReloadMarker=true,{marked:true})");
            runOnMainSync(() -> webView.reload());
            SystemClock.sleep(200);
            waitFor("reload app", "Boolean(!window.__smokeReloadMarker&&window.RG2App&&window.RG2App.catalog&&!window.RG2App.state.bootError)", 10000);
            String favoriteId = JSONObject.quote(persistence.getString("article"));
            record("localStorage-survives-reload", runJs("""
                const ok=await RG2App.ready;
                if(!ok||RG2App.state.bootError||RG2App.state.themePreference!=='graphite'||!RG2App.state.favorites.includes(FAVORITE_ID))throw Error('settings/favorite lost after reload');
                return {theme:RG2App.state.themePreference,favorite:FAVORITE_ID,reloaded:true};
                """.replace("FAVORITE_ID", favoriteId), 5000));

            JSONObject solverChoice=runJs(POCKET_NAV+"""
                RG2App.navigate({type:'tools'});
                click(q('[data-tool="solver"]'));
                await wait(()=>visible(q('[data-solve-size="3"]')),'choice');
                check(all('[data-solve-size]').length===6 && !!q('[data-solve-size="6"]') && !!q('[data-solve-size="7"]') && !!q('[data-solve-size="5"]') && !!q('[data-solve-size="4"]'),'solver sizes');
                for(const img of all('.tf-pick img'))await img.decode();
                layout('chooser');return {choices:2};
                """,13000);
            Thread.sleep(500);
            screenshot("31-solver-choice");
            runJs(POCKET_NAV+"""
                click(q('[data-solve-size="2"]'));
                await wait(()=>visible(q('.tf-tabs')),'paint');
                window.__pocketDraft=localStorage.getItem('rg2.pocket.solver.v1');
                click(q('[data-mode="colors"]'));
                check(all('[data-cell]').length===24,'net');
                layout('colors');
                return {stickers:24};
                """,14000);
            Thread.sleep(450);
            screenshot("32-solver-2x2");
            verifyCubeScanner(2);
            solverChoice.put("pocket",runJs(POCKET_NAV+"""
                try{
                  click(q('[data-mode="scramble"]'));
                  click(q('[data-sample]'));
                  click(q('.tf-pocket [data-run]'));
                  await wait(()=>visible(q('[data-stage]')),'solution');
                  check(visible(q('.tf-pocket [data-p2="play"]')),'playback');
                  layout('result');
                  const steps=all('[data-stage]').length;
                  click(q('.tf-solve-switch'));
                  await wait(()=>visible(q('[data-solve-size="3"]')),'back to choices');
                  click(q('[data-solve-size="3"]'));
                  return {steps};
                }finally{
                  if(window.__pocketDraft===null)localStorage.removeItem('rg2.pocket.solver.v1');
                  else localStorage.setItem('rg2.pocket.solver.v1',window.__pocketDraft);
                  delete window.__pocketDraft;
                }
                """,22000));
            waitFor("solver mounts", "Boolean(document.querySelector('#tool-host')?.cfopSolver)", 8000);
            solverChoice.put("cfop",runJs(POCKET_NAV+"""
                check(visible(q('[data-action="manual"]'))&&visible(q('[data-action="scan"]')),'3x3 inputs');
                await wait(()=>document.querySelector('link[data-cfop-style]')?.sheet,'CFOP stylesheet');
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                layout('cfop');return {camera:true,manual:true};
                """,3500));
            record("solver-selection",solverChoice);
            Thread.sleep(450);
            screenshot("33-solver-3x3");
            if (targetVersionCode >= 7) verifyCubeScanner(3);
            record("solver-WebGL2", runJs("""
                const host=document.querySelector('#tool-host'),d=host.cfopSolver.debug(),canvas=host.querySelector('.cfop-cube canvas');
                canvas?.scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                const r=canvas?.getBoundingClientRect(),gl=canvas?.getContext('webgl2');
                if(!canvas||r.width<=0||r.height<=0||r.bottom<=0||r.top>=innerHeight||!gl||gl.isContextLost())throw Error('WebGL2 canvas unavailable/not visible');
                if(d.visual?.caps!==54||d.visual?.state?.length!==54||!d.visual.opaqueCaps)throw Error('renderer 54 opaque facelets unavailable');
                const pause=host.querySelector('[data-setting="pauseForChoice"]');pause.checked=true;pause.dispatchEvent(new Event('change',{bubbles:true}));
                const speed=host.querySelector('[data-setting="speed"]');speed.value='4';speed.dispatchEvent(new Event('change',{bubbles:true}));
                return {canvas:{width:canvas.width,height:canvas.height,cssWidth:r.width,cssHeight:r.height},renderer:d.visual};
                """, 4000));
            screenshot("04-solver-portrait");
            record("random-scramble", runJs("""
                const h=document.querySelector('#tool-host');h.querySelector('[data-action="demo"]').click();
                const d=h.cfopSolver.debug(),core=await import(new URL('./solver/core.mjs',location.href).href);
                if(d.active||d.searching||d.running||d.scramble?.moves?.length!==20||!core.validate(d.input).valid)throw Error('new scramble state invalid/auto-started');
                const base=Uint8Array.from({length:54},(_,i)=>d.scramble.centers[Math.floor(i/9)]),replay=core.applyAlg(base,d.scramble.moves);
                if(replay.some((v,i)=>v!==d.input[i]))throw Error('20-move scramble replay mismatch');
                h.querySelector('[data-action="solve"]').click();
                return {moves:d.scramble.moves,validInput:true,noAutoSolve:true};
                """, 4000));
            waitFor("worker recommendations", "Boolean(document.querySelector('#tool-host')?.cfopSolver?.debug().candidates.length)&&!document.querySelector('#tool-host').cfopSolver.debug().searching", 32000);
            record("worker-candidate-and-playback", runJs("""
                const h=document.querySelector('#tool-host'),d=h.cfopSolver.debug(),core=await import(new URL('./solver/core.mjs',location.href).href);
                const candidate=d.candidates.find(c=>c.moves.length>=3);
                if(!candidate)throw Error('no 3-move cross candidate within bounded search');
                const final=core.applyAlg(candidate.baseState||d.state,candidate.moves);
                if(!core.isCross(final)||final.some((v,i)=>v!==candidate.state[i]))throw Error('worker candidate does not solve cross');
                window.__smokeChosen={id:candidate.id,moves:candidate.moves};
                const button=[...h.querySelectorAll('[data-choose]')].find(b=>b.dataset.choose===candidate.id);
                if(!button||button.disabled)throw Error('candidate action unavailable');
                button.click();h.querySelector('[data-action="pause"]').click();
                return {candidates:d.candidates.length,chosen:window.__smokeChosen,verifiedCross:true};
                """, 4000));
            waitFor("first move paused", "Boolean(document.querySelector('#tool-host')?.cfopSolver?.debug().paused)&&!document.querySelector('#tool-host').cfopSolver.debug().running&&document.querySelector('#tool-host').cfopSolver.debug().executed.length>=1", 4000);
            for (int move = 2; move <= 3; move++) {
                evalObject("(document.querySelector('#tool-host [data-action=\"next\"]').click(),{clicked:true})");
                waitFor("single move " + move, "!document.querySelector('#tool-host').cfopSolver.debug().running&&document.querySelector('#tool-host').cfopSolver.debug().executed.length>=" + move, 4000);
            }
            record("paused-state-replays-exactly", runJs("""
                const h=document.querySelector('#tool-host'),d=h.cfopSolver.debug(),core=await import(new URL('./solver/core.mjs',location.href).href),orientation=await import(new URL('./solver/orientation.mjs',location.href).href);
                const base=orientation.orientForCross(d.input,d.frame.color).state,expected=core.applyAlg(base,d.executed);
                if(!d.paused||d.running||d.executed.length<3||!core.validate(d.state).valid)throw Error('paused state invalid');
                if(expected.some((v,i)=>v!==d.state[i])||d.visual.state.some((v,i)=>v!==d.state[i]))throw Error('controller/renderer/replay mismatch');
                if(d.state[31]!==d.frame.color)throw Error('selected cross color is not down');
                return {executed:d.executed,queue:d.queue.length,stage:d.stage,paused:d.paused,validState:true,rendererMatches:true,traceSegments:d.trace.segments.length};
                """, 4000));
            runOnMainSync(() -> activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE));
            boolean landscape = waitForOptional("innerWidth>innerHeight", 3500);
            runJs("document.querySelector('.cfop-cube canvas')?.scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {scrolledToCube:true};", 2000);
            record("landscape-layout", evalObject("({landscape:innerWidth>innerHeight,width:innerWidth,height:innerHeight,canvasWidth:document.querySelector('.cfop-cube canvas')?.getBoundingClientRect().width,orientationRequested:true})").put("rotationObserved", landscape));
            screenshot(landscape ? "05-solver-landscape" : "05-solver-orientation-unchanged");
            runOnMainSync(() -> activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));
            waitForOptional("innerHeight>innerWidth", 3500);
            runJs("document.querySelector('.cfop-cube canvas')?.scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {scrolledToCube:true};", 2000);
            screenshot("06-solver-portrait-paused");
            if (virtualPuzzles) runVirtualChecks();
            if (reviewMode) runReviewChecks();
            if (blindMode) runBlindChecks();
        } catch (Throwable error) {
            failure = error;
            try { screenshot("failure"); } catch (Throwable ignored) { }
        } finally {
            if (webView != null && storageBackup != null) {
                try {
                    final String snapshot = storageBackup.toString();
                    evalObject("(()=>{RG2App?.navigate({type:'settings'});return {navigated:true}})()");
                    if (virtualDatabaseBackup != null) {
                        final String databaseSnapshot = virtualDatabaseBackup.toString();
                        runJs("const snapshot=" + databaseSnapshot + ";const db=await new Promise((ok,bad)=>{const r=indexedDB.open('rg2-puzzle-games',1);r.onupgradeneeded=()=>r.result.createObjectStore('sessions');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});await new Promise((ok,bad)=>{const t=db.transaction('sessions','readwrite'),s=t.objectStore('sessions');s.clear();for(const e of snapshot.entries)s.put(e.value,e.key);t.oncomplete=ok;t.onerror=()=>bad(t.error)});db.close();return {restored:true};", 10000);
                        virtualDatabaseRestored = true;
                    }
                    if (reviewDatabaseBackup != null) {
                        final String reviewSnapshot = reviewDatabaseBackup.toString();
                        runJs("const snapshot=" + reviewSnapshot + ";const db=await new Promise((ok,bad)=>{const r=indexedDB.open('twistforge-review',1);r.onupgradeneeded=()=>r.result.createObjectStore('workspace');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});await new Promise((ok,bad)=>{const t=db.transaction('workspace','readwrite'),s=t.objectStore('workspace');s.clear();for(const e of snapshot.entries)s.put(e.value,e.key);t.oncomplete=ok;t.onerror=()=>bad(t.error)});db.close();return {restored:true};", 10000);
                        reviewDatabaseRestored = true;
                    }
                    evalObject("(()=>{for(const k of Object.keys(localStorage))if(k.startsWith('rg2.')||k.startsWith('twistforge.'))localStorage.removeItem(k);const old=" + snapshot + ";for(const [k,v]of Object.entries(old))localStorage.setItem(k,v);return {restored:true}})()");
                    restored = true;
                } catch (Throwable error) { if (failure == null) failure = error; }
            }
            if (activity != null) runOnMainSync(() -> activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED));
        }
        Bundle result = new Bundle();
        boolean passed = failure == null;
        try {
            JSONObject report = new JSONObject().put("passed", passed).put("durationMs", SystemClock.elapsedRealtime() - started)
                .put("targetPackage", PACKAGE).put("api", android.os.Build.VERSION.SDK_INT).put("device", android.os.Build.MODEL)
                .put("versionName", targetVersionName).put("versionCode", targetVersionCode)
                .put("installedTarget", installedTarget == null ? JSONObject.NULL : installedTarget)
                .put("testedBuildType", installedTarget == null ? "unknown" : installedTarget.optString("buildType", "unknown"))
                .put("virtualPuzzlesRequested", virtualPuzzles).put("virtualDatabaseRestored", virtualDatabaseRestored)
                .put("reviewModeRequested", reviewMode).put("reviewDatabaseRestored", reviewDatabaseRestored)
                .put("launcherIconsRequested", launcherIcons).put("launcherIcons", launcherIconEvidence == null ? JSONObject.NULL : launcherIconEvidence)
                .put("blindModeRequested", blindMode)
                .put("githubUpdater", githubUpdaterEvidence == null ? JSONObject.NULL : githubUpdaterEvidence)
                .put("checks", checks).put("screenshots", screenshots).put("storageRestored", restored)
                .put("offlineEvidence", "WebView networking blocked; tests run in an offline emulator with APK-local resources")
                .put("error", failure == null ? JSONObject.NULL : failure.toString());
            if (output != null) {
                File reportFile = new File(output, "offline-smoke-result.json");
                try (FileOutputStream stream = new FileOutputStream(reportFile)) { stream.write(report.toString(2).getBytes(StandardCharsets.UTF_8)); }
                result.putString("reportPath", reportFile.getAbsolutePath());
            }
            result.putString("report", report.toString());
            result.putString("screenshots", screenshots.toString());
        } catch (Exception error) { passed = false; result.putString("reportError", error.toString()); }
        result.putBoolean("passed", passed);
        if (failure != null) result.putString("error", failure.toString());
        finish(passed ? Activity.RESULT_OK : Activity.RESULT_CANCELED, result);
    }

    // These checks use the same rendered buttons as an Android learner. Each
    // script invocation has its own scope because screenshots run on the host.
    private static final String POCKET_NAV = """
        const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
        const visible=el=>el?.getClientRects().length&&getComputedStyle(el).visibility==='visible';
        const check=(ok,message)=>{if(!ok)throw Error('2x2 '+message)};
        const wait=async(test,label)=>{
          const until=performance.now()+9000;
          while(!test()){
            check(performance.now()<until,'timeout '+label+' '+JSON.stringify(RG2App.state.route));
            await new Promise(resolve=>requestAnimationFrame(resolve));
          }
        };
        const click=el=>{
          check(visible(el)&&!el.disabled,'missing button '+el?.outerHTML.slice(0,120));
          el.scrollIntoView({block:'nearest'});el.click();
        };
        const category=async id=>{
          if(visible(q('#sidebar-toggle'))&&!q('#sidebar.expanded'))click(q('#sidebar-toggle'));
          const link=all('#category-nav [data-route]').find(el=>JSON.parse(el.dataset.route).id===id);
          await wait(()=>visible(link),'category '+id);
          click(link);
          await wait(()=>RG2App.state.route.id===id&&!q('#sidebar.expanded'),'open '+id);
        };
        const card=id=>q('#content [data-open-item="'+id+'"]');
        const open=async id=>{
          await wait(()=>visible(card(id)),'card '+id);
          click(card(id));
        };
        const layout=label=>{
          for(const el of all('html,#workspace,#content,.pk-case,.pb,.p2-player')){
            check(el.scrollWidth<=el.clientWidth+2,label+' overflow '+(el.id||el.className||el.tagName));
          }
        };
        """;

    private JSONObject verifyPocketMenu() throws Exception {
        JSONObject notation=runJs(POCKET_NAV+"""
            if(visible(q('#sidebar-toggle'))&&!q('#sidebar.expanded'))click(q('#sidebar-toggle'));
            const nav=all('#utility-nav [data-route]').find(el=>JSON.parse(el.dataset.route).type==='notation');
            await wait(()=>visible(nav),'alphabet entry');click(nav);
            await wait(()=>all('.nt-open').length===36&&!q('#sidebar.expanded'),'alphabet grid');
            const tile=q('.nt-open');
            await wait(()=>tile.querySelector('canvas').width>1,'first painted model');
            layout('notation');click(tile);
            await wait(()=>q('.nt-dialog[open] canvas')?.width>1,'fullscreen model');
            const slider=q('.nt-progress');
            slider.value='475';slider.dispatchEvent(new Event('input'));
            check(q('#nt-title').textContent==='R'&&slider.value==='475','position');
            const rect=q('.nt-dialog').getBoundingClientRect();
            check(rect.width>=innerWidth-2&&rect.height>=innerHeight-2,'fullscreen dimensions');
            check(q('.nt-dialog').scrollWidth<=rect.width+2,'horizontal scroll');
            return {move:q('#nt-title').textContent,groups:q('#notation-group').options.length,width:rect.width};
            """,15000);
        Thread.sleep(700); // Let the emulator composite the paused frame.
        screenshot("26-notation-model");
        runJs(POCKET_NAV+"""
            click(q('.nt-next'));check(q('#nt-title').textContent==="R'","next");
            click(q('.nt-reset'));check(q('.nt-progress').value==='0','reset');
            check(RG2Mobile.back(),'back');
            await wait(()=>!q('.nt-dialog')&&visible(q('.nt-open')),'return to tiles');
            return {closed:true};
            """,12000);
        Thread.sleep(700);
        screenshot("26-notation-grid");
        JSONObject details=runJs(POCKET_NAV+"""
            const entry=RG2App.state.route.id;
            await category('MAIN_2X2');
            await wait(()=>visible(card('MAIN_2X2-7')),'main menu');
            const menu=Array.from({length:8},(_,i)=>'MAIN_2X2-'+i);
            check(menu.every(id=>visible(card(id))),'missing course');
            layout('home');
            return {entry,menu};
            """,15000);
        Thread.sleep(700); // Let the emulator composite the course artwork before capturing it.
        screenshot("27-pocket-menu");
        details.put("notation",notation);
        details.put("illustrations",runJs(POCKET_NAV+"""
            const checkCards=async (id,count)=>{
              await open(id);
              await wait(()=>all('.pk-picture img').length===count,'lesson pictures '+id);
              const images=all('.pk-picture img');
              await Promise.all(images.map(im=>im.decode()));
              check(new Set(images.map(im=>im.src)).size===count,'repeated cover '+id);
              for(const im of images){
                const svg=new DOMParser().parseFromString(decodeURIComponent(im.src.split(',')[1]),'image/svg+xml');
                check(svg.querySelectorAll('rect[fill^="url"]').length===12,'2x2 facelet count '+id);
              }
              layout(id);
            };
            await checkCards('MAIN_2X2-5',3);
            await category('MAIN_2X2');
            await checkCards('MAIN_2X2-1',5);
            return {basics:3,lbl:5};
            """,22000));
        Thread.sleep(500);
        screenshot("30-art-lbl");
        details.put("cll",runJs(POCKET_NAV+"""
            await category('MAIN_2X2');
            await open('MAIN_2X2-3');
            await wait(()=>visible(card('CLL-0')),'CLL intro');
            const intro=card('CLL-0').querySelector('.pk-picture img');
            await intro.decode();
            check(intro.src===TwistForgeArt.tile(RG2App.items.get('CLL-1')),'CLL illustration');
            await open('CLL-1');
            await wait(()=>visible(q('.pk-case'))&&visible(q('#content .p2-player [data-p2=play]')),'CLL player');
            const variants=all('#content [data-choice]');
            check(variants.length>=3&&variants.slice(0,3).every(visible),'CLL options');
            check(RG2App.state.route.id==='CLL-1','unexpected CLL route');
            const control=name=>q('#content .p2-player [data-p2='+name+']');
            click(control('play'));
            await wait(()=>Number(control('seek')?.value)>0,'CLL turn');
            if(Number(control('seek').value)<Number(control('seek').max))click(control('play'));
            click(control('start'));
            check(control('seek').value==='0','CLL rewind');
            layout('CLL');
            q('.p2-player').scrollIntoView({block:'center'});
            return {id:RG2App.state.route.id,choices:variants.length,moves:Number(control('seek').max)};
            """,22000));
        screenshot("28-pocket-cll");
        details.put("eg",runJs(POCKET_NAV+"""
            await category('MAIN_2X2');
            await open('MAIN_2X2-6');
            await open('P2_EG-0');
            await wait(()=>visible(card('EG1-1')),'EG1 collection');
            check(RG2App.state.route.id==='EG1','unexpected EG route');
            layout('EG1');
            return {id:RG2App.state.route.id,cards:all('#content [data-open-item^="EG1-"]').length};
            """,18000));
        details.put("blind",runJs(POCKET_NAV+"""
            await category('MAIN_2X2');
            await open('MAIN_2X2-4');
            await wait(()=>visible(q('.pb .p2-player')),'letter map');
            const letters=all('.pb-net [data-letter]');
            check(letters.length===24&&new Set(letters.map(el=>el.dataset.letter)).size===24,'alphabet');
            check(q('.pb-net [data-letter="А"]')?.getAttribute('aria-pressed')==='true','wrong buffer');
            layout('blind');
            q('.pb .p2-player').scrollIntoView({block:'center'});
            return {id:RG2App.state.route.id,stickers:letters.length};
            """,16000));
        screenshot("29-pocket-blind");
        details.put("recall",runJs(POCKET_NAV+"""
            click(q('.pb [data-tab=recall]'));
            click(q('.pb [data-pb=remember]'));
            check(!q('.pb-player,.pb-cues,.pb [name=scramble]')&&visible(q('.pb [name=letters]')),'memory cues');
            for(const letter of 'ГВБ')click(q('.pb [data-key="'+letter+'"]'));
            click(q('.pb [data-pb-form=answer] [type=submit]'));
            check(q('.pb h3')?.textContent.includes('Цепочка верна'),'U recall');
            await category(RG2App.catalog.defaultPhase||'MAIN3X3');
            await wait(()=>visible(q('.menu-grid')),'home restored');
            return {letters:'ГВБ',returnedTo:RG2App.state.route.id};
            """,14000));
        return details;
    }

    /** Exercise the packaged navigation without opening phases through app internals. */
    private JSONObject verifyTrainingMenu() throws Exception {
        return runJs("""
            const app=RG2App,q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
            const check=(ok,message)=>{if(!ok)throw Error(message)};
            const visible=el=>el?.getClientRects().length&&getComputedStyle(el).visibility==='visible';
            const click=el=>{
              check(visible(el)&&!el.disabled,'Unavailable button '+(el?.outerHTML.slice(0,120)??'missing'));
              el.scrollIntoView({block:'nearest'});el.click();
            };
            const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
            const wait=async(test,label)=>{
              const end=performance.now()+8000;
              while(!test()){check(performance.now()<end,'Timeout: '+label);await frame()}
            };
            const route=(type,id)=>app.state.route.type===type&&app.state.route.id===id;
            const phase=id=>check(route('phase',id),'Expected '+id+', got '+JSON.stringify(app.state.route));
            const back=async id=>{
              check(RG2Mobile.back(),'Back not handled for '+id);
              await wait(()=>route('phase',id),'return to '+id);
            };
            const openRoute=async(parent,type,id)=>{
              if(parent!=='#content'&&visible(q('#sidebar-toggle'))&&!q('#sidebar.expanded'))click(q('#sidebar-toggle'));
              const button=all(parent+' [data-route]').find(el=>{
                const r=JSON.parse(el.dataset.route);return r.type===type&&r.id===id;
              });
              await wait(()=>visible(button),'menu button '+(id||type));
              click(button);
              check(route(type,id),'Failed navigation to '+(id||type));
              return button;
            };
            const layout=label=>{
              for(const el of all('html,#workspace,#content,.menu-grid,.oll-grid,.oll-collection,.article-layout')){
                check(el.scrollWidth<=el.clientWidth+2,label+' overflows '+(el.id||el.className||el.tagName)+' '+el.scrollWidth+'/'+el.clientWidth);
              }
            };
            const clean=label=>{
              const text=q('#content').innerText+' '+q('#breadcrumbs').innerText;
              check(!/ACCEL|Максимкин|долгожданн|ускорения для методики|CFOP-щиков|COLL от Дилана/i.test(text),'Unexpected CFOP text in '+label);
              layout(label);
            };
            const cards=expected=>{
              const buttons=all('#content [data-open-item]');
              const ids=buttons.map(b=>b.dataset.openItem);
              check(buttons.every(visible)&&ids.join()===expected.join(),'Unexpected menu '+ids);
              return buttons;
            };
            const lesson=async family=>{
              const button=q('.oll-tile:not([hidden]) .oll-open'),id=button.dataset.openItem;
              click(button);
              check(route('item',id)&&app.items.get(id).lesson.family===family,'Wrong lesson '+id);
              await wait(()=>q('.sf-copy')?.dataset.copyAlgorithm,'interactive '+family);
              check(q('.'+family.toLowerCase()+'-diagram')&&q('.oll-setup-formula')?.innerText.trim(),family+' setup');
              const copy=()=>q('.sf-copy').dataset.copyAlgorithm;
              const before=copy(),choice=q('.sf-choice[aria-pressed=false]:not([data-plan=personal])');
              check(all('.sf-choice').length>=3,family+' choices');
              click(choice);
              check(choice.getAttribute('aria-pressed')==='true'&&copy()!==before,family+' choice did not change');
              const selected=copy(),demo=q('.oll-demo');
              click(demo);
              check(demo.getAttribute('aria-pressed')==='true',family+' demo');
              click(demo);
              check(demo.getAttribute('aria-pressed')==='false'&&copy()===selected,family+' demo return');
              layout(id);
              return id;
            };

            await openRoute('#category-nav','phase','MAIN3X3');
            const home=['MAIN3X3-3','MAIN3X3-4'],menu=cards(home);
            check(/CFOP/i.test(menu[0].innerText)&&/Blind|вслепую|блайнд/i.test(menu[1].innerText),'3x3 titles');
            clean('MAIN3X3');
            click(menu[1]);phase('BLIND');
            await wait(()=>visible(q('.bc-home')),'BLIND course');
            const blind=app.catalog.phases.find(p=>p.id==='BLIND');
            // Report the catalog digest for diagnostics; test the course at its actual entry points.
            const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(blind)));
            const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
            const chapters=all('.bc-home details.bc-chapter');
            const entries=all('.bc-home details.bc-chapter [data-open-item]');
            const syllabusOrder=[0,1,3,11,12,21,2,6,4,8,9,5,7,10,14,15,16,17,13,27,28,29,18,19,20,22,23,24,25,26,30,31,32,33,34,35,36,37,38];
            check(chapters.length===10&&chapters.some(c=>c.open),'BLIND chapter list');
            check(entries.length===39&&entries.every((el,i)=>el.dataset.openItem==='BLIND-'+syllabusOrder[i]&&app.items.has(el.dataset.openItem)),'BLIND lesson links');
            const option=name=>q('input[data-opt="'+name+'"]');
            const toggle=name=>{
              const el=option(name),panel=el?.closest('details:not([open])');
              if(panel)click(panel.querySelector('summary'));
              click(visible(el)?el:el?.closest('label'));
            };
            const verifyOptions=(voice,stories)=>check(option('voice')?.checked===voice&&option('stories')?.checked===stories,'Independent voice and story settings');
            const voice=option('voice').checked,stories=option('stories').checked;
            try{
              toggle('voice');verifyOptions(!voice,stories);
              toggle('stories');verifyOptions(!voice,!stories);
              toggle('voice');verifyOptions(voice,!stories);
            }finally{
              if(option('stories').checked!==stories)toggle('stories');
              if(option('voice').checked!==voice)toggle('voice');
            }
            verifyOptions(voice,stories);layout('BLIND');
            if(!chapters[0].open)click(chapters[0].querySelector('summary'));
            click(q('.bc-chapter [data-open-item="BLIND-0"]'));
            await wait(()=>route('item','BLIND-0')&&visible(q('.bc-lesson .bc-stage')),'BLIND introductory player');
            layout('BLIND-0');await back('BLIND');
            await wait(()=>visible(q('.bc-home')),'return to BLIND course');
            const chain=q('.bc-chapter [data-open-item="BLIND-10"]');
            const chapter=chain.closest('details');
            if(!chapter.open)click(chapter.querySelector('summary'));
            click(chain);
            await wait(()=>route('item','BLIND-10')&&visible(q('.bch-root [data-do=start]')),'BLIND chain practice');
            click(q('.bch-root [data-do=start]'));
            await wait(()=>visible(q('.bch-root [name=edgesText]'))&&visible(q('.bch-root [name=cornersText]')),'BLIND chain fields');
            layout('BLIND-10');click(q('.bch-root [data-do=stop]'));await back('BLIND');
            await wait(()=>visible(q('.bc-home')),'return from BLIND challenge');
            await back('MAIN3X3');
            click(cards(home)[0]);phase('G2F');clean('G2F');
            if(app.catalog.course){check(q('.cfop-author')?.innerText.includes('Павел'),'Guide author');await wait(()=>all('.tf-objective img').length===6&&all('.tf-objective img').every(i=>i.complete&&i.naturalWidth&&i.src.startsWith('data:image/svg+xml')),'Guide diagrams')}
            const stages=['G2F-2','G2F-3','G2F-5','G2F-4'],extras=['G2F-6','G2F-7'],counts={},lessons={};
            const guide=[...stages,...extras];
            const sections=[['CROSS',3],['F2L_CASES',41],['OLL',57],['PLL',21],['COLL_CASES',40],['ROUX',5]];
            for(const [index,[id,size]] of sections.entries()){
              const button=cards(guide)[index];
              check(button.innerText.toUpperCase().includes(id.split('_')[0]),'Wrong stage title '+id);
              click(button);phase(id);
              if(id==='F2L_CASES')click(q('[data-filter="-1"]'));
              const articles=id==='CROSS'||id==='ROUX';
              const nodes=all(articles?'.menu-grid [data-open-item]':'.oll-grid [data-open-item]');
              const items=nodes.map(b=>app.items.get(b.dataset.openItem));
              check(items.length===size&&new Set(items).size===size&&nodes.every(visible)&&
                items.every(i=>i?.phaseId===id&&i.kind==='article'&&(articles||i.lesson)),id+' cards '+items.length);
              counts[id]=items.length;clean(id);
              if(id==='CROSS'||id==='ROUX'){
                for(const item of items){
                  click(q('[data-open-item="'+item.id+'"]'));
                  check(route('item',item.id)&&q('#article-body')?.innerText.trim(),'Missing '+item.id);
                  if(app.catalog.course){
                    await wait(()=>q('.tf-workshop')&&q('.sf-choice')&&q('.sf-viewport canvas,.sf-flat'),item.id+' model');
                    check(all('.sf-choice').length>=3&&q('.oll-setup-formula')?.innerText.trim(),item.id+' plans');
                    check(q('.oll-grip img')?.src.startsWith('data:image/svg+xml'),'diagram '+item.id);
                    click(q('.tf-workshop summary'));
                    const frames=all('.tf-checkpoints button');check(frames.length>=2,item.id+' frames');
                    click(frames.at(-1));check(frames.at(-1).getAttribute('aria-current')==='step',item.id+' last frame');
                    click(frames[0]);
                  }
                  clean(item.id);await back(id);
                }
              }
              if(app.catalog.course&&id==='F2L_CASES'){
                check(all('.f2l-diagram').length>=41,'Missing F2L diagrams');
                lessons.F2L=await lesson('F2L');await back(id);
              }
              if(id==='PLL'){lessons.PLL=await lesson('PLL');await back(id)}
              await back('G2F');
            }
            await openRoute('#utility-nav','tools');
            const card=await openRoute('#content','phase','COLL_CASES');
            check(/COLL/.test(card.textContent)&&!/тест/i.test(card.textContent+q('.oll-collection header').innerText),'COLL trainer card');
            const coll=all('.oll-grid .oll-open');
            check(coll.length===40&&coll.every((b,i)=>visible(b)&&b.dataset.openItem==='COLL-CASE-'+(i+1)),'COLL catalog');
            if(app.catalog.course)check(coll.every(button=>{
              const svg=button.querySelector('.coll-diagram');
              return svg && [1,3,4,5,7].every(i=>svg.children[i+1]?.getAttribute('fill')==='#ffe600') &&
                svg.querySelectorAll('g > [fill="#9099a5"]').length===4;
            }),'Yellow COLL cross and neutral edge sides');
            layout('COLL_CASES');
            lessons.COLL=await lesson('COLL');
            await back('COLL_CASES');
            check(RG2Mobile.back(),'Back from COLL');
            await wait(()=>route('tools'),'trainers');
            await back('G2F');cards(guide);clean('G2F');
            return {home,stages,extras,counts,blindItems:entries.length,blindSha256:digest,lessons,collItems:coll.length};
            """, 35000);
    }

    /** Optional review extension preserves both historical smoke-test contracts. */
    private void runBlindChecks() throws Exception {
        runJs("""
            const raw = "U2 F2 L' D2 R U F' L2 B2 R L2 B2 U R";
            RG2App.navigate({type:'tool',id:'blind-3x3',scramble:raw});
            return { opened: true };
            """, 4000);
        waitFor("blind lesson", "Boolean(document.querySelector('#tool-host')?.blindTool?.debug().result)", 12000);
        record("blind-memo-replay", runJs("""
            const host = document.querySelector('#tool-host'), tool = host.blindTool;
            await tool.ready;
            const click = selector => {
              const control = host.querySelector(selector);
              if (!control) throw Error('Missing blind control '+selector);
              control.click();
            };
            const training = host.querySelector('[data-field=training]');
            if (!training.checked) training.click();
            if (tool.debug().visible !== 0 || host.querySelector('.blind-letter,.blind-equator')) throw Error('Visible hidden answer');
            click('[data-action=reveal-one]');
            if (tool.debug().visible !== 1) throw Error('Reveal one failed');
            click('[data-action=reveal-all]');
            const result = tool.debug().result;
            const edges = result.edges.map(step => step.letter).join('');
            const corners = result.corners.map(step => step.letter).join('');
            if (edges !== 'КЁПОМВЛИЖЯЭ' || corners !== 'ЖВЁЯЕЭЗШМБУ' || result.parity.name !== 'экватор') {
              throw Error('Wrong Chechnev chain');
            }
            const core = await import(new URL('./solver/core.mjs',location.href));
            const replay = core.applyAlg(result.initial,result.steps.flatMap(step => step.moves));
            if (!core.isSolved(replay)) throw Error('Blind replay did not solve');
            click('[data-tab=steps]');
            const initial = tool.debug();
            if (!initial.renderer || initial.markers.length !== 2) throw Error('3D sticker markers missing');
            click('[data-action=next]');
            for(let i=0;i<60&&tool.debug().moveIndex!==1;i++)await new Promise(r=>setTimeout(r,40));
            const moved = tool.debug();
            if (moved.moveIndex!==1 || moved.visualState.every((color,index)=>color===initial.visualState[index])) {
              throw Error('3D step did not update');
            }
            return { edges, corners, parity:result.parity.name, hiddenMode:true, replaySolved:true, markerCount:initial.markers.length, moveIndex:moved.moveIndex };
            """, 12000));
        screenshot("19-blind-memo");
        runJs("RG2App.navigate({type:'phase',id:'BLIND'});return {opened:true};",4000);
        waitFor("Blind course", "Boolean(document.querySelector('.bc-home'))", 9000);
        SystemClock.sleep(700);
        screenshot("22-blind-course");
        runJs("RG2App.openItem('BLIND-4');return {opened:true};",4000);
        waitFor("3D exchange", "Boolean(document.querySelector('.bc-stage canvas,.bc-stage img'))", 10000);
        runJs("""
            const board=document.querySelector('.bc-board');
            if(board.scrollWidth>board.clientWidth+4||board.querySelectorAll('.bc-formula').length!==3)
              throw Error('Blind exchange layout');
            board.querySelector('.bc-stage').scrollIntoView({block:'start'});window.scrollBy(0,-155);
            board.querySelector('[data-pl=next]').click();
            return {opened:true};
            """,5000);
        waitFor("Blind one turn", "document.querySelector('.bc-track')?.value==='1'", 7000);
        SystemClock.sleep(650);
        screenshot("23-blind-player");
        runJs("RG2App.openItem('BLIND-11');return {opened:true};",4000);
        waitFor("Blind letter map", "Boolean(document.querySelector('.blt-cube'))", 8000);
        runJs("document.querySelector('.blt-cube').scrollIntoView({block:'center'});return {opened:true};",4000);
        waitFor("Blind letter map displayed", "document.querySelector('.blt-cube')?.getBoundingClientRect().width>100 && document.querySelector('.blt').clientHeight>250", 6000);
        SystemClock.sleep(1700);
        screenshot("24-blind-letters");
        runJs("RG2App.navigate({type:'phase',id:'BLIND'});return {opened:true};",4000);
        waitFor("Blind course training button","Boolean(document.querySelector('[data-bc=open-33]'))", 7000);
        runJs("document.querySelector('[data-bc=open-33]').click();return {opened:true};",4000);
        waitFor("Blind recall start","Boolean(document.querySelector('[data-mode=recall]'))", 10000);
        runJs("""
            const q=s=>document.querySelector(s), press=k=>q('[data-do='+k+']').click();
            if(q('[data-mode=recall]').getAttribute('aria-pressed')!=='true')throw Error('Incorrect initial training mode');
            const preset=q('[name=preset]');preset.value='first';preset.dispatchEvent(new Event('change',{bubbles:true}));
            press('start');press('help');press('remember');
            if(q('.bch-scene').getClientRects().length||q('[data-part=memo]')||q('[data-face]')||
              q('.bc-tip').getClientRects().length)throw Error('A hint remained visible after memorization');
            q('[data-letter=Г]').click();q('[data-letter=В]').click();
            if(q('[name=edgesText]').value!=='ГВ')throw Error('Failed to enter letters by tapping');
            return {recall:true};
            """,5000);
        SystemClock.sleep(900);
        screenshot("25-blind-recall");
        runJs("""
            const q=s=>document.querySelector(s), press=k=>q('[data-do='+k+']').click();
            press('check');
            if(!q('[data-part=phase]').textContent.includes('верны'))throw Error('Wrong recall result');
            press('drill');
            q('[data-base=south]').click();press('verify');
            if(!q('[data-part=step-feedback]').textContent.includes('выбор'))throw Error('Missed wrong base');
            press('undo');q('[data-base=west]').click();
            return {drill:true};
            """,5000);
        SystemClock.sleep(750);
        screenshot("26-blind-drill");
        runJs("""
            const q=s=>document.querySelector(s), press=k=>q('[data-do='+k+']').click();
            press('verify');q('[data-base=south]').click();press('verify');
            if(q('[name=review]').max!=='28'||!q('[data-part=phase]').textContent.includes('верны'))
              throw Error('Wrong macro replay');
            return {replay:true};
            """,5000);
    }

    private void runReviewChecks() throws Exception {
        String appLabel = getTargetContext().getPackageManager().getApplicationLabel(getTargetContext().getApplicationInfo()).toString();
        require((PACKAGE.endsWith(".preview") ? "TwistForge · Большие кубы Preview" : "TwistForge").equals(appLabel), "Visible Android application name was not renamed");
        waitFor("review controller", "Boolean(window.TwistForgeReview)", 10000);
        runJs("await TwistForgeReview.ready;return {ready:true};", 10000);
        reviewDatabaseBackup = runJs("const db=await new Promise((ok,bad)=>{const r=indexedDB.open('twistforge-review',1);r.onupgradeneeded=()=>r.result.createObjectStore('workspace');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});const entries=await new Promise((ok,bad)=>{const entries=[],r=db.transaction('workspace').objectStore('workspace').openCursor();r.onsuccess=()=>{const c=r.result;if(c){entries.push({key:c.key,value:c.value});c.continue()}else ok(entries)};r.onerror=()=>bad(r.error)});db.close();return {entries};", 10000);
        // Reset only the local convenience gate in the isolated QA profile. The
        // unlock itself below uses five real touch events and the actual form.
        evalObject("(localStorage.removeItem('twistforge.developer.enabled.v1'),window.__reviewReload=true,{reset:true})");
        runOnMainSync(() -> webView.reload());
        SystemClock.sleep(150);
        waitFor("review reload", "Boolean(!window.__reviewReload&&window.TwistForgeReview)", 10000);
        JSONObject build = runJs("await RG2App.ready;await TwistForgeReview.ready;RG2App.navigate({type:'settings'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const e=document.querySelector('#app-version');if(!e||!e.classList.contains('tf-build-number'))throw Error('build number not bound');e.scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(r));if(document.querySelector('.tf-dev-challenge'))throw Error('challenge appears without five taps');const q=e.getBoundingClientRect();return {left:q.left,top:q.top,width:q.width,height:q.height,innerWidth};", 5000);
        float[] position = screenPoint(build, .5f, .5f);
        for (int i = 0; i < 4; i++) { touchTap(position[0], position[1]); SystemClock.sleep(110); }
        require(!evalObject("({shown:Boolean(document.querySelector('.tf-dev-challenge'))})").getBoolean("shown"), "Challenge appeared before fifth tap");
        touchTap(position[0], position[1]);
        waitFor("developer challenge", "Boolean(document.querySelector('.tf-dev-challenge'))", 3000);
        runJs("const c=document.querySelector('.tf-dev-challenge');if(c.querySelector('h3').textContent!=='Что ты здесь делаешь?!?')throw Error('challenge title');c.querySelector('input').value='неверный код';c.querySelector('button').click();if(c.querySelector('input').getAttribute('aria-invalid')!=='true'||localStorage.getItem('twistforge.developer.enabled.v1')==='true')throw Error('wrong code accepted');c.querySelector('input').value='Я знал, что так будет';c.querySelector('button').click();return {wrongCodeRejected:true};", 3000);
        waitFor("developer unlock", "localStorage.getItem('twistforge.developer.enabled.v1')==='true'&&!document.querySelector('.tf-unlock-flight')&&Boolean(document.querySelector('.tf-review-launcher:not([hidden])'))", 6000);
        record("review-developer-unlock", runJs("return {fiveNativeTaps:true,wrongCodeRejected:true,enabled:localStorage.getItem('twistforge.developer.enabled.v1')==='true',launcher:!document.querySelector('.tf-review-launcher').hidden,icon:document.querySelector('.tf-review-launcher img')?.getAttribute('src')};", 2000).put("applicationLabel", appLabel));
        screenshot("11-review-developer-unlocked");
        runReviewEditChecks();
        runReviewDocumentChecks();
    }

    private void touchTap(float x, float y) {
        long down = SystemClock.uptimeMillis();
        sendTouch(down, MotionEvent.ACTION_DOWN, new float[][] {{x, y}});
        SystemClock.sleep(40);
        sendTouch(down, MotionEvent.ACTION_UP, new float[][] {{x, y}});
    }

    private JSONObject reviewCase;
    private void runReviewEditChecks() throws Exception {
        runJs("const item=[...RG2App.items.values()].find(i=>i.kind==='article'&&!/^ABOUT/.test(i.id)&&i.html?.length>50);window.__reviewCase={lessonId:item.id,marker:'TwistForge QA '+Date.now(),source:item.html};RG2App.openItem(item.id);return {lessonId:item.id};", 3000);
        waitFor("review lesson context", "Boolean(TwistForgeReview.debug().contextReady)", 5000);
        runJs("document.querySelector('.tf-review-launcher').click();await new Promise(r=>setTimeout(r,100));document.querySelector('[data-tf-action=\"rewrite\"]').click();return {opened:true};", 2000);
        waitFor("rewrite editor", "Boolean(document.querySelector('.tf-review-rich-editor'))", 3000);
        runJs("const e=document.querySelector('.tf-review-rich-editor');e.innerHTML='<p>'+window.__reviewCase.marker+'</p><p>Алгоритм: R U R&#39; U&#39;</p>';e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));document.querySelector('[data-tf-action=\"save-composer\"]').click();return {edited:true};", 2000);
        waitFor("review saved", "Boolean(TwistForgeReview.debug().composer?.noteId)&&!TwistForgeReview.debug().composer.dirty&&!TwistForgeReview.debug().dirty", 5000);
        reviewCase = runJs("window.__reviewCase.noteId=TwistForgeReview.debug().composer.noteId;window.__reviewCase.count=TwistForgeReview.debug().notes;document.querySelector('[data-tf-action=\"composer-preview\"]').click();return {...window.__reviewCase};", 2000);
        waitFor("rewritten preview", "TwistForgeReview.debug().preview&&document.querySelector('#article-body').textContent.includes(window.__reviewCase.marker)", 5000);
        runJs("if(RG2App.items.get(window.__reviewCase.lessonId).html!==window.__reviewCase.source)throw Error('source lesson mutated');if(TwistForgeReview.debug().conflicts.length)throw Error('unexpected preview conflict');document.querySelector('[data-tf-action=\"close-composer\"]').click();return {sourceUntouched:true};", 2000);
        screenshot("12-review-preview-portrait");
        evalObject("(window.__reviewPersistenceReloadMarker=true,{marked:true})");
        runOnMainSync(() -> webView.reload());
        SystemClock.sleep(200);
        waitFor("review persisted reload", "Boolean(!window.__reviewPersistenceReloadMarker&&window.TwistForgeReview&&window.RG2App?.catalog)", 10000);
        final String lesson = JSONObject.quote(reviewCase.getString("lessonId"));
        runJs("await RG2App.ready;await TwistForgeReview.ready;RG2App.openItem(" + lesson + ");return {ready:true};", 5000);
        waitFor("persisted lesson context", "Boolean(TwistForgeReview.debug().contextReady)", 5000);
        runJs("if(!TwistForgeReview.debug().unlocked)throw Error('developer gate lost on reload');document.querySelector('.tf-review-launcher').click();await new Promise(r=>setTimeout(r,100));document.querySelector('[data-tf-action=\"preview-result\"]').click();return {requested:true};", 2000);
        String marker = JSONObject.quote(reviewCase.getString("marker"));
        waitFor("persisted preview", "document.querySelector('#article-body').textContent.includes(" + marker + ")", 5000);
        runJs("const view=document.querySelector('[data-tf-action=\"view-lesson\"]');if(!view)throw Error('full lesson preview control missing');view.click();return {clicked:true};", 2000);
        waitFor("unobstructed mobile preview", "!TwistForgeReview.debug().panelOpen&&TwistForgeReview.debug().preview", 3000);
        runJs("document.querySelector('#article-body').scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {visible:true};", 2000);
        record("review-edit-preview-persistence", evalObject("({lessonId:" + lesson + ",noteId:" + JSONObject.quote(reviewCase.getString("noteId")) + ",notes:TwistForgeReview.debug().notes,persisted:true,preview:TwistForgeReview.debug().preview,fullLessonVisible:!TwistForgeReview.debug().panelOpen,sourceUnchanged:!RG2App.items.get(" + lesson + ").html.includes(" + marker + ")})"));
        screenshot("13-review-persisted-preview");
        runJs("document.querySelector('.tf-review-launcher').click();await new Promise(r=>setTimeout(r,100));return {panelOpen:TwistForgeReview.debug().panelOpen};", 2000);
    }

    private void runReviewDocumentChecks() throws Exception {
        // Substitute a QA-owned selection for the system picker, then let the
        // actual trusted WebMessage bridge and ContentResolver do all I/O.
        File document = new File(output, "review-roundtrip-" + SystemClock.elapsedRealtime() + ".json");
        Intent result = new Intent().setData(Uri.fromFile(document));
        IntentFilter exportFilter = new IntentFilter(Intent.ACTION_CREATE_DOCUMENT); exportFilter.addDataType("application/json"); exportFilter.addCategory(Intent.CATEGORY_OPENABLE);
        ActivityMonitor exportMonitor = addMonitor(exportFilter, new ActivityResult(Activity.RESULT_OK, result), true);
        try {
            runJs("document.querySelector('[data-tf-action=\"export\"]').click();return {exportClicked:true};", 2000);
            long stop = SystemClock.elapsedRealtime() + remaining(5000);
            while ((!document.isFile() || document.length() == 0 || nativeDocumentBusy()) && SystemClock.elapsedRealtime() < stop) SystemClock.sleep(80);
            require(exportMonitor.getHits() == 1 && document.isFile() && document.length() > 0, "Native review export did not reach the document picker and chosen file");
        } finally { removeMonitor(exportMonitor); }
        String exported = new String(Files.readAllBytes(document.toPath()), StandardCharsets.UTF_8);
        JSONObject packageData = new JSONObject(exported);
        require("twistforge-review".equals(packageData.optString("schema")) && packageData.getInt("version") == 1, "Native export schema mismatch");
        require(exported.getBytes(StandardCharsets.UTF_8).length <= 8 * 1024 * 1024 && exported.contains(reviewCase.getString("marker")), "Native export lost review text or exceeded limit");
        final String noteId = JSONObject.quote(reviewCase.getString("noteId"));
        runJs("const b=[...document.querySelectorAll('[data-tf-action=\"delete-note\"]')].find(e=>e.dataset.noteId===" + noteId + ");if(!b)throw Error('saved note not listed');b.click();return {removed:true};", 2000);
        int expected = reviewCase.getInt("count");
        waitFor("note removed before import", "TwistForgeReview.debug().notes===" + (expected - 1), 4000);
        IntentFilter importFilter = new IntentFilter(Intent.ACTION_OPEN_DOCUMENT); importFilter.addDataType("*/*"); importFilter.addCategory(Intent.CATEGORY_OPENABLE);
        ActivityMonitor importMonitor = addMonitor(importFilter, new ActivityResult(Activity.RESULT_OK, result), true);
        try {
            runJs("document.querySelector('[data-tf-action=\"import\"]').click();return {importClicked:true};", 2000);
            waitFor("native review import callback", "TwistForgeReview.debug().notes===" + expected, 5000);
            require(importMonitor.getHits() == 1, "Native review import did not use the document picker");
        } finally { removeMonitor(importMonitor); }
        require(!nativeDocumentBusy(), "Native document operation did not release its guard");
        record("review-native-document-roundtrip", new JSONObject().put("nativeExport", true).put("nativeImport", true).put("systemPickerIntents", true)
            .put("selection", "instrumentation-selected QA-owned file").put("bytes", document.length()).put("schema", packageData.getString("schema"))
            .put("lessons", packageData.getJSONArray("lessons").length()).put("notes", packageData.getJSONArray("notes").length()).put("restoredDeletedNote", true));
    }

    private boolean nativeDocumentBusy() {
        AtomicReference<Boolean> busy = new AtomicReference<>(false);
        runOnMainSync(() -> { try { java.lang.reflect.Field field = MainActivity.class.getDeclaredField("documentPickerOpen"); field.setAccessible(true); busy.set(field.getBoolean(activity)); }
            catch (ReflectiveOperationException error) { throw new AssertionError(error); } });
        return busy.get();
    }

    private void verifyCubeScanner(int size) throws Exception {
        boolean emulated = "true".equals(testArguments.getString("emulatedCamera"));
        if (emulated) {
            runJs("document.querySelector('[data-action=scan]').click();return {opened:true};", 3000);
            waitFor("live emulated video", "document.querySelector('.cube-scan video')?.videoWidth>0", 12000);
            screenshot(size==2 ? "34-pocket-camera" : "20-cube-camera");
            runJs("""
                const stream=document.querySelector('.cube-scan video').srcObject;
                if(stream.getAudioTracks().length||!stream.getVideoTracks().length)throw Error('wrong camera tracks');
                document.querySelector('[data-scan=close]').click();
                if(stream.getTracks().some(track=>track.readyState!=='ended'))throw Error('camera not released');
                return {stopped:true};
                """, 3000);
        }
        JSONObject evidence = runJs("""
            const n=SCAN_SIZE;
            const root=document.querySelector('#tool-host');
            const core=await import(new URL('./solver/core.mjs',location.href).href);
            const pocket=await import(new URL('./pocket/engine.mjs',location.href).href);
            const {PALETTE}=await import(new URL('./solver/renderer.mjs',location.href).href);
            const {FRAME_FRACTION}=await import(new URL('./solver/scan-colors.mjs',location.href).href);
            const move=n===2?pocket.turn:core.applyAlg;
            const initial=n===2?move(pocket.home,'R U2 R F U F R2 U'):move(core.SOLVED,"R U2 L' D B2 R F U' L2");
            let state=initial;
            const canvas=document.createElement('canvas');
            canvas.width=canvas.height=400;
            const ctx=canvas.getContext('2d'),stream=canvas.captureStream(15);
            const original=navigator.mediaDevices.getUserMedia;
            const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
            const pitch=canvas.width*FRAME_FRACTION/n;
            const edge=(canvas.width-n*pitch)/2;
            navigator.mediaDevices.getUserMedia=async opts=>{
                if(opts.audio!==false)throw Error('audio requested');
                return stream;
            };
            const draw=()=>{
                ctx.fillStyle='#24282b';ctx.fillRect(0,0,400,400);
                for(let i=0;i<n*n;i++){
                    ctx.fillStyle=PALETTE[state[2*n*n+i]];
                    ctx.fillRect(edge+(i%n)*pitch+3,edge+Math.floor(i/n)*pitch+3,pitch-6,pitch-6);
                }
            };
            const q=s=>document.querySelector('.cube-scan '+s);
            try{
                root.querySelector('[data-action=scan]').click();
                if(document.querySelectorAll('.scan-grid span').length!==n*n)throw Error('wrong grid');
                for(const [i,m] of ['','y','y',"x'",'y','y'].entries()){
                    const face='FRBULD'[i];
                    if(q('.scan-progress .active')?.textContent.trim()!==face)throw Error('missed face '+face);
                    if(q('.scan-motion span').textContent!=='◎←←↓←←'[i])throw Error('wrong hint '+face);
                    const grip=q('.scan-grip').textContent;
                    const expectedTop=n===2?(i===0?'Запомни верх':i<3?'верхняя грань':'передняя грань'):(i<3?'белый центр':'зелёный центр');
                    if(!grip.includes(expectedTop))throw Error('wrong top '+face+': '+grip);
                    if(n===3&&!q('.scan-heading').textContent.includes(['Зелёный','Красный','Синий','Белый','Оранжевый','Жёлтый'][i]))throw Error('wrong centre');
                    if(m)state=move(state,m);
                    const start=performance.now();
                    while(q('.scan-progress .active')?.textContent.trim()===face){
                        draw();
                        if(performance.now()-start>5500)throw Error('scan '+face+' '+q('.scan-feedback')?.textContent);
                        await delay(95);
                    }
                }
                if(!q('.scan-review:not([hidden])')||q('[data-scan=solve]').disabled)throw Error('invalid scan review');
                if(stream.getTracks().some(track=>track.readyState!=='ended'))throw Error('stream still active');
                if(document.querySelector('.cube-scan').scrollWidth>document.querySelector('.cube-scan').clientWidth+2)throw Error('camera overflow');
                if(n===2){
                    if(document.querySelectorAll('.scan-tiles button:enabled').length!==24)throw Error('fixed corner');
                    for(let i=0;i<4;i++)q('[data-turn="0"]').click();
                    if(q('[data-scan=solve]').disabled)throw Error('review turn');
                    if(!q('.scan-origin'))throw Error('missing grip');
                }
                return {offline:true,turns:5};
            }finally{
                navigator.mediaDevices.getUserMedia=original;
                stream.getTracks().forEach(track=>track.stop());
            }
            """.replace("SCAN_SIZE",String.valueOf(size)), 40000);
        screenshot(size==2 ? "35-pocket-recheck" : "21-cube-recheck");
        runJs("""
            const n=SCAN_SIZE;
            const core=await import(new URL('./solver/core.mjs',location.href).href);
            const pocket=await import(new URL('./pocket/engine.mjs',location.href).href);
            const state=n===2?pocket.turn(pocket.home,'R U2 R F U F R2 U'):core.applyAlg(core.SOLVED, "R U2 L' D B2 R F U' L2");
            document.querySelector('[data-scan=edit]').click();
            const input=n===2?JSON.parse(localStorage.getItem('rg2.pocket.solver.v1')).colors:document.querySelector('#tool-host').cfopSolver.debug().input;
            if(state.some((value,i)=>value!==input[i]))throw Error('scanned colours mismatch');
            return {matched:true};
            """.replace("SCAN_SIZE",String.valueOf(size)),3000);
        record(size==2 ? "pocket-camera-scan" : "cube-camera-scan", evidence.put("emulatedVideo", emulated).put("matched", 6*size*size));
    }

    /** The optional extension preserves the original 13-check contract. */
    private void runVirtualChecks() throws Exception {
        virtualDatabaseBackup = runJs("""
            const db=await new Promise((ok,bad)=>{const r=indexedDB.open('rg2-puzzle-games',1);r.onupgradeneeded=()=>r.result.createObjectStore('sessions');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});
            const entries=await new Promise((ok,bad)=>{const entries=[],r=db.transaction('sessions').objectStore('sessions').openCursor();r.onsuccess=()=>{const c=r.result;if(c){entries.push({key:c.key,value:c.value});c.continue()}else ok(entries)};r.onerror=()=>bad(r.error)});db.close();return {entries};
            """, 10000);
        evalObject("(RG2App.navigate({type:'tool',id:'virtual-puzzles'}),{navigated:true})");
        waitFor("virtual game mounts", "Boolean(document.querySelector('#tool-host')?.virtualPuzzle)", 10000);
        record("virtual-game-boot", runJs("""
            const h=document.querySelector('#tool-host'),t=h.virtualPuzzle;
            if(!await t.ready)throw Error('virtual tool did not become ready');
            await t.newGame({kind:'cube',size:3});
            const speed=h.querySelector('[data-setting="speed"]');speed.value='4';speed.dispatchEvent(new Event('input',{bubbles:true}));
            const pause=h.querySelector('[data-setting="pause-choice"]');pause.checked=true;pause.dispatchEvent(new Event('change',{bubbles:true}));
            const canvas=h.querySelector('[data-role="scene"] canvas');canvas.scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            const d=t.debug(),rect=canvas.getBoundingClientRect(),gl=canvas.getContext('webgl2');
            if(d.spec.kind!=='cube'||d.spec.size!==3||d.state.length!==54||d.state[31]!==0||!d.solved)throw Error('initial cube/frame invalid');
            if(!gl||gl.isContextLost()||d.visual.contextLost||!d.visual.opaqueCaps||d.visual.caps!==54||rect.width<100||rect.height<100)throw Error('virtual WebGL2 cube unavailable');
            if(d.visual.state.some((v,i)=>v!==d.state[i]))throw Error('virtual renderer disagrees with logical state');
            if(h.querySelectorAll('[data-setting="kind"] option').length!==3)throw Error('three puzzle families missing');
            return {spec:d.spec,whiteDown:true,webgl2:true,opaqueCaps:d.visual.opaqueCaps,quality:d.visual.quality,canvas:{width:canvas.width,height:canvas.height}};
            """, 10000));
        screenshot("07-virtual-cube-portrait");

        record("virtual-nxn50", runJs("""
            const h=document.querySelector('#tool-host'),t=h.virtualPuzzle;
            await t.newGame({kind:'cube',size:50});const initial=t.debug().initial;
            await t.dispatch("25Rw U2 2R'");
            for(let i=0;i<120&&(t.debug().running||t.debug().queued||t.debug().cursor!==3);i++)await new Promise(r=>setTimeout(r,50));
            const d=t.debug(),core=await import(new URL('./puzzles/core.mjs',location.href).href),expected=core.applyAlg(initial,50,"25Rw U2 2R'");
            if(d.spec.size!==50||d.state.length!==15000||d.cursor!==3||d.running||d.queued||d.solved)throw Error('50x50 wide/inner turn did not complete');
            if(expected.some((v,i)=>v!==d.state[i])||d.visual.state.some((v,i)=>v!==d.state[i])||d.visual.caps!==15000||!d.visual.opaqueCaps)throw Error('50x50 replay/renderer mismatch');
            const canvas=h.querySelector('[data-role="scene"] canvas');canvas.scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            if(canvas.getContext('webgl2').isContextLost())throw Error('50x50 WebGL context lost');
            return {size:50,facelets:d.state.length,moves:d.history,verifiedReplay:true,quality:d.visual.quality,triangles:d.visual.triangles,drawCalls:d.visual.drawCalls};
            """, 18000));
        screenshot("08-virtual-cube50");

        record("virtual-polyhedra", runJs("""
            const t=document.querySelector('#tool-host').virtualPuzzle,poly=await import(new URL('./puzzles/poly-core.mjs',location.href).href),results=[];
            for(const kind of ['pyramid','dodecahedron'])for(const size of [2,20]){
              await t.newGame({kind,size});const before=t.debug().initial,p=poly.createPolyPuzzle(kind,size),move=kind==='pyramid'?'U':'A';
              await t.dispatch(move);
              for(let i=0;i<100&&(t.debug().running||t.debug().queued||t.debug().cursor!==1);i++)await new Promise(r=>setTimeout(r,50));
              const d=t.debug(),expected=poly.applyPolyAlg(before,p,move);
              if(d.cursor!==1||d.state.some((v,i)=>v!==expected[i])||d.visual.state.some((v,i)=>v!==d.state[i])||!d.visual.opaqueCaps||d.visual.contextLost)throw Error(kind+size+' replay/opaque model failed');
              if(d.visual.caps!==p.facelets.filter(f=>!f.hidden&&!f.black).length)throw Error(kind+size+' colored cap count mismatch');
              results.push({kind,size,facelets:d.state.length,coloredCaps:d.visual.caps,hiddenCaps:d.visual.hiddenCaps,quality:d.visual.quality});
            }
            document.querySelector('[data-role="scene"] canvas').scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {results};
            """, 25000));
        screenshot("09-virtual-dodeca20");

        record("virtual-ortega-worker", runJs("""
            const h=document.querySelector('#tool-host'),t=h.virtualPuzzle,core=await import(new URL('./puzzles/core.mjs',location.href).href);
            const OriginalWorker=window.Worker,packets=[];
            window.Worker=class extends OriginalWorker{constructor(url,options){super(url,options);this.qaPuzzle=String(url).includes('solver-general-worker.mjs')}postMessage(data,...rest){if(this.qaPuzzle)packets.push({keys:Object.keys(data),spec:data.spec,stateLength:data.state?.length,hasHistory:'history' in data||'moves' in data||'scramble' in data});return super.postMessage(data,...rest)}};
            try {
            await t.newGame({kind:'cube',size:2});await t.dispatch("R U F2 R'");
            for(let i=0;i<120&&(t.debug().running||t.debug().queued||t.debug().cursor!==4);i++)await new Promise(r=>setTimeout(r,50));
            if(t.debug().cursor!==4||t.debug().solved)throw Error('Ortega test position unavailable');
            const phases=[];
            for(let phase=0;phase<4&&!t.debug().solved;phase++){
              const before=t.debug().state;h.querySelector('[data-action="hint"]').click();
              for(let i=0;i<160&&(t.debug().searching||!t.debug().candidates.length);i++)await new Promise(r=>setTimeout(r,50));
              const d=t.debug(),candidate=d.candidates[0];if(!candidate||d.searching)throw Error('state-only Ortega worker returned no stage');
              if(!['D_FACE','OLL','PBL'].includes(candidate.stage))throw Error('wrong Ortega stage '+candidate.stage);
              const expected=core.applyAlg(before,2,candidate.moves);
              if(expected.some((v,i)=>v!==candidate.state[i]))throw Error('Ortega candidate replay invalid');
              const choice=h.querySelector('[data-choice="0"]');if(!choice)throw Error('visible algorithm choice missing');choice.click();
              for(let i=0;i<240&&(t.debug().running||t.debug().queued);i++)await new Promise(r=>setTimeout(r,50));
              const after=t.debug();if(after.running||after.queued||expected.some((v,i)=>v!==after.state[i])||after.visual.state.some((v,i)=>v!==after.state[i]))throw Error('chosen Ortega animation mismatch');
              phases.push({stage:candidate.stage,moves:candidate.moves,verified:true});
            }
            const final=t.debug();if(!final.solved||!final.assisted||!core.isSolved(final.state,2)||!phases.length)throw Error('Ortega pipeline did not solve cube');
            if(!packets.length||packets.some(p=>p.stateLength!==24||p.hasHistory||!p.keys.includes('spec')))throw Error('Ortega worker did not receive state-only puzzle requests');
            const workerClient=await import(new URL('./puzzles/solver-general.mjs',location.href).href),poly=await import(new URL('./puzzles/poly-core.mjs',location.href).href),workerImports=[];
            for(const spec of [{kind:'cube',size:4},{kind:'pyramid',size:3},{kind:'dodecahedron',size:3},{kind:'pyramid',size:20},{kind:'dodecahedron',size:20}]){
              const queryStarted=performance.now(),puzzle=spec.kind==='cube'?null:poly.createPolyPuzzle(spec.kind,spec.size);
              const initial=puzzle?puzzle.solvedState():core.applyAlg(core.solvedState(spec.size),spec.size,'x2'),move=spec.kind==='cube'?'2R':spec.kind==='pyramid'?'U':'A';
              const input=puzzle?poly.applyPolyAlg(initial,puzzle,move):core.applyAlg(initial,spec.size,move),snapshot=[...input],packetStart=packets.length;
              if(puzzle?poly.isPolySolved(input,puzzle):core.isSolved(input,spec.size))throw Error('worker import probe must start unsolved');
              const result=await workerClient.suggestPuzzle({spec,state:input,goal:initial},{maxMs:18000,method:'reduction'}),candidate=result.candidates?.[0];
              if(!candidate?.moves?.length||!candidate.state)throw Error(spec.kind+spec.size+' worker returned no real algorithm');
              if(snapshot.some((v,i)=>v!==input[i]))throw Error('worker probe mutated input');
              const actual=puzzle?poly.applyPolyAlg(input,puzzle,candidate.moves):core.applyAlg(input,spec.size,candidate.moves);
              if(actual.some((v,i)=>v!==candidate.state[i])||actual.every((v,i)=>v===input[i]))throw Error(spec.kind+spec.size+' candidate did not replay independently');
              if(spec.kind==='cube'){
                const reduction=await import(new URL('./puzzles/solver-nxn.mjs',location.href).href);
                if(candidate.stage!=='REDUCTION_CENTERS'||!reduction.extractVirtual3(actual,spec.size).centers)throw Error('4x4 worker did not solve the center phase');
              }else{
                if(!candidate.fixedIndices?.length||candidate.fixedIndices.some(i=>actual[i]!==puzzle.facelets[i].color))throw Error(spec.kind+spec.size+' claimed group is not fixed');
                if(spec.size===3&&!candidate.stage.startsWith('SGS_'))throw Error('standard polyhedron did not use SGS');
              }
              const observed=packets.slice(packetStart);if(observed.length!==1||observed[0].stateLength!==input.length||observed[0].hasHistory||observed[0].spec.kind!==spec.kind||observed[0].spec.size!==spec.size)throw Error('worker import probe was not state-only');
              workerImports.push({spec,stage:candidate.stage,method:result.method||candidate.method,moves:candidate.moves.length,facelets:input.length,independentReplay:true,stateOnlyWorker:true,elapsedMs:Math.round(performance.now()-queryStarted)});
            }
            return {phases,workerPackets:packets,workerImports,stateOnlyWorker:true,solved:true,assisted:final.assisted};
            } finally {window.Worker=OriginalWorker;}
            """, 140000));
        screenshot("10-virtual-ortega");

        JSONObject touchLayout = runJs("""
            const t=document.querySelector('#tool-host').virtualPuzzle;await t.newGame({kind:'cube',size:3});
            const c=document.querySelector('[data-role="scene"] canvas');c.scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            const r=c.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height,innerWidth,innerHeight,cursor:t.debug().cursor};
            """, 10000);
        float[] touch = screenPoint(touchLayout, .57f, .60f);
        float[] end = screenPoint(touchLayout, .78f, .46f);
        touchSwipe(touch[0], touch[1], end[0], end[1]);
        waitFor("native layer swipe", "document.querySelector('#tool-host').virtualPuzzle.debug().cursor===1&&!document.querySelector('#tool-host').virtualPuzzle.debug().running", 6000);
        JSONObject beforePinch = evalObject("(()=>{const d=document.querySelector('#tool-host').virtualPuzzle.debug();return {cursor:d.cursor,distance:d.visual.distance,theta:d.visual.theta,phi:d.visual.phi}})()");
        float[] pinchCenter = screenPoint(touchLayout, .50f, .55f);
        float scale = touchLayout.getInt("innerWidth") == 0 ? 1 : webView.getWidth() / (float) touchLayout.getInt("innerWidth");
        touchPinch(pinchCenter[0], pinchCenter[1], 36 * scale, 75 * scale);
        final String beforePinchJson = beforePinch.toString();
        JSONObject touchEvidence = runJs("""
            await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const before=BEFORE,d=document.querySelector('#tool-host').virtualPuzzle.debug();
            if(d.cursor!==before.cursor||d.running||d.visual.distance>=before.distance-.05)throw Error('native pinch changed state or did not zoom');
            const core=await import(new URL('./puzzles/core.mjs',location.href).href),expected=core.applyAlg(d.initial,3,d.history);
            if(expected.some((v,i)=>v!==d.state[i])||d.visual.state.some((v,i)=>v!==d.state[i]))throw Error('native touch replay mismatch');
            return {swipeNative:true,pinchNative:true,logicalMoves:d.cursor,pinchAddedMoves:0,distanceBefore:before.distance,distanceAfter:d.visual.distance,state:d.state,cursor:d.cursor};
            """.replace("BEFORE", beforePinchJson), 5000);
        runOnMainSync(() -> callActivityOnPause(activity));
        SystemClock.sleep(200);
        runOnMainSync(() -> callActivityOnResume(activity));
        waitFor("native pause callback", "document.querySelector('#tool-host').virtualPuzzle.debug().paused", 5000);
        final String expectedTouch = touchEvidence.toString();
        runJs("""
            const expected=EXPECTED,model=await import(new URL('./puzzles/model.mjs',location.href).href),saved=await model.loadGame();
            if(!saved||saved.cursor!==expected.cursor||saved.state.some((v,i)=>v!==expected.state[i]))throw Error('pause did not preserve IndexedDB game');
            window.__virtualReloadMarker=true;return {indexedDBSaved:true};
            """.replace("EXPECTED", expectedTouch), 6000);
        runOnMainSync(() -> webView.reload());
        waitFor("virtual reload boot", "!window.__virtualReloadMarker&&Boolean(window.RG2App?.catalog)&&Boolean(document.querySelector('#tool-host')?.virtualPuzzle)", 10000);
        JSONObject restored = runJs("""
            const expected=EXPECTED,t=document.querySelector('#tool-host').virtualPuzzle;if(!await t.ready)throw Error('virtual reload failed');
            const d=t.debug();if(d.cursor!==expected.cursor||d.state.some((v,i)=>v!==expected.state[i])||d.visual.state.some((v,i)=>v!==d.state[i]))throw Error('IndexedDB reload changed the game');
            document.querySelector('[data-role="scene"] canvas').scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            return {nativePauseResumeCallbacks:true,indexedDBRestored:true,cursor:d.cursor,opaqueCaps:d.visual.opaqueCaps};
            """.replace("EXPECTED", expectedTouch), 10000);
        JSONObject fullscreen = runJs("""
            const root=document.querySelector('.puz'),t=document.querySelector('#tool-host').virtualPuzzle,before=t.debug(),route=location.hash;
            document.querySelector('[data-action="fullscreen"]').click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            if(!root.classList.contains('puz-fullscreen'))throw Error('mobile fullscreen did not open');
            const bounds=root.getBoundingClientRect();
            if(bounds.top<-.5||bounds.left<-.5||Math.abs(bounds.width-innerWidth)>2||Math.abs(bounds.height-innerHeight)>2)throw Error('mobile fullscreen does not fill WebView');
            return {cursor:before.cursor,state:before.state,route,opened:true,width:bounds.width,height:bounds.height};
            """, 5000);
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        waitFor("native Back exits puzzle fullscreen", "!document.querySelector('.puz')?.classList.contains('puz-fullscreen')", 5000);
        JSONObject fullscreenBack = runJs("""
            const before=BEFORE,t=document.querySelector('#tool-host')?.virtualPuzzle;if(!t||location.hash!==before.route)throw Error('native Back left the game');
            const d=t.debug();if(d.cursor!==before.cursor||d.state.some((v,i)=>v!==before.state[i]))throw Error('native Back changed the game');
            if(document.querySelector('[data-action="fullscreen"]').textContent!=='Полный экран')throw Error('fullscreen label was not restored');
            document.querySelector('[data-role="scene"] canvas').scrollIntoView({block:'center'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            return {opened:before.opened,backKeyNative:true,exited:true,routePreserved:true,statePreserved:true,width:before.width,height:before.height};
            """.replace("BEFORE", fullscreen.toString()), 5000);
        touchEvidence.remove("state");touchEvidence.put("restore", restored).put("fullscreen", fullscreenBack);
        record("virtual-native-touch-and-restore", touchEvidence);
        screenshot("11-virtual-touch-restored");
    }

    private float[] screenPoint(JSONObject layout, float horizontal, float vertical) throws Exception {
        int[] position = new int[2];
        runOnMainSync(() -> webView.getLocationOnScreen(position));
        float scale = webView.getWidth() / (float) layout.getDouble("innerWidth");
        return new float[] {position[0] + (float) (layout.getDouble("left") + layout.getDouble("width") * horizontal) * scale,
            position[1] + (float) (layout.getDouble("top") + layout.getDouble("height") * vertical) * scale};
    }

    private void touchSwipe(float startX, float startY, float endX, float endY) {
        long down = SystemClock.uptimeMillis();
        sendTouch(down, MotionEvent.ACTION_DOWN, new float[][] {{startX, startY}});
        for (int i = 1; i <= 12; i++) {
            SystemClock.sleep(16);
            sendTouch(down, MotionEvent.ACTION_MOVE, new float[][] {{startX + (endX - startX) * i / 12, startY + (endY - startY) * i / 12}});
        }
        sendTouch(down, MotionEvent.ACTION_UP, new float[][] {{endX, endY}});
    }

    private void touchPinch(float centerX, float centerY, float startRadius, float endRadius) {
        long down = SystemClock.uptimeMillis();
        sendTouch(down, MotionEvent.ACTION_DOWN, new float[][] {{centerX - startRadius, centerY}});
        sendTouch(down, MotionEvent.ACTION_POINTER_DOWN | (1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT), new float[][] {{centerX - startRadius, centerY}, {centerX + startRadius, centerY}});
        for (int i = 1; i <= 12; i++) {
            SystemClock.sleep(16);
            float radius = startRadius + (endRadius - startRadius) * i / 12;
            sendTouch(down, MotionEvent.ACTION_MOVE, new float[][] {{centerX - radius, centerY}, {centerX + radius, centerY}});
        }
        sendTouch(down, MotionEvent.ACTION_POINTER_UP | (1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT), new float[][] {{centerX - endRadius, centerY}, {centerX + endRadius, centerY}});
        sendTouch(down, MotionEvent.ACTION_UP, new float[][] {{centerX - endRadius, centerY}});
    }

    private void sendTouch(long downTime, int action, float[][] points) {
        MotionEvent.PointerProperties[] properties = new MotionEvent.PointerProperties[points.length];
        MotionEvent.PointerCoords[] coordinates = new MotionEvent.PointerCoords[points.length];
        for (int i = 0; i < points.length; i++) {
            properties[i] = new MotionEvent.PointerProperties();properties[i].id = i;properties[i].toolType = MotionEvent.TOOL_TYPE_FINGER;
            coordinates[i] = new MotionEvent.PointerCoords();coordinates[i].x = points[i][0];coordinates[i].y = points[i][1];coordinates[i].pressure = 1;coordinates[i].size = 1;
        }
        MotionEvent event = MotionEvent.obtain(downTime, SystemClock.uptimeMillis(), action, points.length, properties, coordinates, 0, 0, 1, 1, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0);
        try { sendPointerSync(event); } finally { event.recycle(); }
    }

    private static WebView findWebView(View view) {
        if (view instanceof WebView) return (WebView) view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) { WebView found = findWebView(group.getChildAt(i)); if (found != null) return found; }
        }
        return null;
    }
    private void record(String name, JSONObject details) throws Exception {
        checks.put(new JSONObject().put("name", name).put("passed", true).put("elapsedMs", SystemClock.elapsedRealtime() - started).put("details", details));
    }
    private static void require(boolean condition, String message) { if (!condition) throw new AssertionError(message); }
    private long remaining(long requested) {
        long available = deadline - SystemClock.elapsedRealtime();
        require(available > 0, "Global smoke-test time budget exceeded");
        return Math.min(requested, available);
    }
    private JSONObject evalObject(String expression) throws Exception {
        CountDownLatch latch = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        runOnMainSync(() -> webView.evaluateJavascript("JSON.stringify(" + expression + ")", value -> { result.set(value); latch.countDown(); }));
        require(latch.await(remaining(5000), TimeUnit.MILLISECONDS), "evaluateJavascript callback timed out");
        Object outer = new JSONTokener(result.get() == null ? "null" : result.get()).nextValue();
        require(outer instanceof String, "JavaScript did not return serialized object: " + result.get());
        return new JSONObject((String) outer);
    }
    private JSONObject runJs(String body, long timeout) throws Exception {
        String key = "step" + (++sequence), quoted = JSONObject.quote(key);
        evalObject("(()=>{const s=window.__rg2Smoke||(window.__rg2Smoke={});s[" + quoted + "]={done:false};(async()=>{" + body + "})().then(value=>s[" + quoted + "]={done:true,value},error=>s[" + quoted + "]={done:true,error:String(error),stack:error.stack});return {started:true}})()");
        long stop = SystemClock.elapsedRealtime() + remaining(timeout);
        do {
            JSONObject result = evalObject("(window.__rg2Smoke?.[" + quoted + "]||{done:false})");
            if (result.optBoolean("done")) {
                require(!result.has("error"), result.optString("error") + " " + result.optString("stack"));
                return result.getJSONObject("value");
            }
            SystemClock.sleep(100);
        } while (SystemClock.elapsedRealtime() < stop);
        throw new AssertionError("Async JavaScript step timed out: " + key);
    }
    private void waitFor(String name, String expression, long timeout) throws Exception {
        require(waitForOptional(expression, timeout), name + " timed out; expression: " + expression);
    }
    private boolean waitForOptional(String expression, long timeout) throws Exception {
        long stop = SystemClock.elapsedRealtime() + remaining(timeout);
        do {
            JSONObject result = evalObject("(()=>{try{return {ok:Boolean(" + expression + ")}}catch(e){return {ok:false,error:String(e)}}})()");
            if (result.optBoolean("ok")) return true;
            SystemClock.sleep(125);
        } while (SystemClock.elapsedRealtime() < stop);
        return false;
    }
    private void screenshot(String name) throws Exception {
        require(output != null, "QA directory unavailable");
        waitForIdleSync();
        if (webView != null) runOnMainSync(() -> webView.postInvalidateOnAnimation());
        SystemClock.sleep(250);
        Bitmap bitmap = getUiAutomation().takeScreenshot();
        require(bitmap != null, "UiAutomation screenshot unavailable");
        File path = new File(output, name + ".png");
        try (FileOutputStream stream = new FileOutputStream(path)) { require(bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream), "PNG encoding failed"); }
        screenshots.put(new JSONObject().put("name", name).put("path", path.getAbsolutePath()).put("width", bitmap.getWidth()).put("height", bitmap.getHeight()));
        bitmap.recycle();
    }
}
