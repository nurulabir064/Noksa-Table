import https from 'node:https';
import http from 'node:http';
import { writeFile } from 'node:fs/promises';

const repo=process.env.GITHUB_REPOSITORY||'nurulabir064/Noksa-Table';
const prodSite=(process.env.SITE_URL||'https://noksa-table.vercel.app').replace(/\/$/,'');
const previewSite=(process.env.CANDIDATE_SITE_URL||'https://noksa-table-n69a541wr-nurulabir064.vercel.app').replace(/\/$/,'');
const prodSha=process.env.PRODUCTION_SOURCE_SHA||'79c51071377506280fbe4cd5002d05ae00c513db';
const prodBranch=process.env.PRODUCTION_BRANCH||'chore/sales-readiness-release-gates';
const candidatePr=Number(process.env.CANDIDATE_PR||13),token=process.env.GITHUB_TOKEN;
const failures=[],unverified=[],stale=[],sources={};

function once(input,method='GET',headers={}) {
 return new Promise((resolve,reject)=>{
  const url=new URL(input),transport=url.protocol==='https:'?https:http;
  const req=transport.request(url,{method,timeout:15000,headers:{'user-agent':'NOKSHA-TABLE-monitor/1.0',...headers}},res=>{
   const socket=res.socket;
   const cert=url.protocol==='https:'&&socket?.getPeerCertificate?socket.getPeerCertificate():null;
   const tls=cert?.valid_to?{authorized:socket.authorized===true,error:socket.authorizationError||null,expiry:cert.valid_to,issuer:cert.issuer?.O||cert.issuer?.CN||null}:null;
   const chunks=[];let bytes=0;
   res.on('data',c=>{if(bytes<2*1024*1024)chunks.push(c.subarray(0,2*1024*1024-bytes));bytes+=c.length;});
   res.on('end',()=>{
    resolve({status:res.statusCode||0,headers:res.headers,body:Buffer.concat(chunks).toString('utf8'),cert:tls});
   });
  });
  req.on('timeout',()=>req.destroy(Object.assign(new Error('15s timeout'),{code:'ETIMEDOUT'})));
  req.on('error',reject);req.end();
 });
}
async function request(url,method='GET',headers={}) {
 const started=Date.now(),chain=[];let current=url,currentHeaders={...headers};
 for(let i=0;i<=6;i++){
  const r=await once(current,method,currentHeaders);chain.push({url:current,status:r.status});
  if([301,302,303,307,308].includes(r.status)&&r.headers.location){
   if(i===6)throw Object.assign(new Error('redirect limit exceeded'),{code:'REDIRECT_LIMIT'});
   const next=new URL(r.headers.location,current);
   if(next.origin!==new URL(current).origin){
    for(const key of Object.keys(currentHeaders))if(['authorization','proxy-authorization','cookie'].includes(key.toLowerCase()))delete currentHeaders[key];
   }
   current=next.toString();continue;
  }
  return {...r,finalUrl:current,redirects:chain.slice(0,-1),chain,elapsedMs:Date.now()-started};
 }
 throw new Error('redirect loop');
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function isTlsError(error){
 return /(?:CERT|TLS|SSL|VERIFY|SELF_SIGNED|UNABLE_TO_VERIFY)/i.test(String(error?.code||'')+' '+String(error?.message||''));
}
async function retry(fn){
 let last;
 for(let n=1;n<=3;n++){
  try{
   const r=await fn();
   if((r.status>=500||r.status===429)&&n<3){
    last=new Error('HTTP '+r.status);
    const retryAfter=Number(r.headers?.['retry-after']);
    await wait(Number.isFinite(retryAfter)&&retryAfter>0?Math.min(retryAfter*1000,10000):n*1000);
    continue;
   }
   return {...r,attempts:n};
  }catch(e){last=e;if(n<3)await wait(n*1000);}
 }
 throw last;
}
async function api(path){
 const h={accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'};
 if(token)h.authorization='Bearer '+token;
 const r=await retry(()=>request('https://api.github.com/repos/'+repo+'/'+path,'GET',h));
 if(r.status!==200)throw new Error('GitHub API '+path+' HTTP '+r.status);
 return JSON.parse(r.body);
}
async function file(ref,path){
 const p=await api('contents/'+path.split('/').map(encodeURIComponent).join('/')+'?ref='+encodeURIComponent(ref));
 if(!p.content||p.encoding!=='base64')throw new Error('Unexpected content response '+path+'@'+ref);
 return Buffer.from(p.content.replace(/\n/g,''),'base64').toString('utf8');
}
function parseData(text){
 return {ids:[...new Set([...text.matchAll(/\bid\s*:\s*['"]([^'"]+)['"]/g)].map(x=>x[1]))],
  images:[...new Set([...text.matchAll(/\bimage\s*:\s*['"](https?:\/\/[^'"]+)['"]/g)].map(x=>x[1]))]};
}
async function mapLimit(items,limit,fn){
 let i=0;await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(i<items.length)await fn(items[i++]);}));
}
async function probeRoutes(base,paths,label,expectedStatus=200){
 const results=[];
 await mapLimit(paths,8,async(path)=>{
  try{
   const r=await retry(()=>request(base+path));
   const type=String(r.headers['content-type']||''),same=new URL(r.finalUrl).origin===new URL(base).origin;
   const pass=expectedStatus===404?(r.status===404&&same):(r.status===200&&type.toLowerCase().includes('text/html')&&same);
   const headers={server:r.headers.server||null,contentType:type,cacheControl:r.headers['cache-control']||null,
    hsts:r.headers['strict-transport-security']||null,csp:r.headers['content-security-policy']||null,
    xContentTypeOptions:r.headers['x-content-type-options']||null,xFrameOptions:r.headers['x-frame-options']||null,
    referrerPolicy:r.headers['referrer-policy']||null,permissionsPolicy:r.headers['permissions-policy']||null};
   const sso=/vercel\.com\/(login|sso)|\/login\?/.test(r.finalUrl);
   const restricted=label==='preview'&&(sso||[401,403].includes(r.status));
   const item={path,status:r.status,finalUrl:r.finalUrl,redirects:r.redirects,elapsedMs:r.elapsedMs,attempts:r.attempts,headers,tls:r.cert,
    title:r.body.match(/<title[^>]*>(.*?)<\/title>/is)?.[1]?.replace(/\s+/g,' ').trim()||null,pass,unverified:restricted};
   results.push(item);
   if(!pass){
    const sso=/vercel\.com\/(login|sso)|\/login\?/.test(r.finalUrl);
    if(label==='preview'&&(sso||[401,403].includes(r.status)))unverified.push('Preview access restricted for '+path+' ('+r.status+' '+r.finalUrl+')');
    else if(label==='candidate-only-on-production'&&r.status===200)unverified.push('Candidate-only route already exists on Production; reconcile deployed source SHA: '+path);
    else failures.push(label+' '+path+': expected '+expectedStatus+'; got '+r.status+' '+type+' final '+r.finalUrl);
   }
   if(r.cert&&(!r.cert.authorized||new Date(r.cert.expiry)<=new Date()))failures.push(label+' '+path+': invalid/expired TLS '+JSON.stringify(r.cert));
   if(label==='production'&&['/','/about','/contact'].includes(path))
    for(const phrase of ['Sample demo landmark','Sample hours, subject to confirmation','Demo area only'])
     if(r.body.toLowerCase().includes(phrase.toLowerCase()))stale.push(path+': '+phrase);
  }catch(e){
   results.push({path,error:e.message,code:e.code||null});
   if(isTlsError(e))failures.push(label+' '+path+': TLS verification failed '+e.message);
   else unverified.push(label+' '+path+': '+(e.code||'NETWORK_ERROR')+' '+e.message);
  }
 });
 return results;
}
async function probeUnknown(base,label){
 try{
  const path='/_noksha-monitor-unknown-'+Date.now(),r=await retry(()=>request(base+path));
  const pass=r.status===404&&new URL(r.finalUrl).origin===new URL(base).origin;
  const restricted=label==='preview'&&(/vercel\.com\/(login|sso)/.test(r.finalUrl)||[401,403].includes(r.status));
  if(restricted)unverified.push('Preview unknown-route probe is SSO protected');
  else if(!pass)failures.push(label+' unknown route expected same-origin HTTP 404; got '+r.status+' '+r.finalUrl);
  return {path,status:r.status,finalUrl:r.finalUrl,pass,unverified:restricted};
 }catch(e){unverified.push(label+' unknown route: '+(e.code||'NETWORK_ERROR')+' '+e.message);return null;}
}

let branchHead=null,candidateRef=null,candidateSha=null;
try{
 branchHead=(await api('branches/'+encodeURIComponent(prodBranch))).commit?.sha||null;
 if(branchHead&&branchHead!==prodSha)unverified.push('Production branch drift: '+branchHead+' vs deployment SHA '+prodSha);
}catch(e){unverified.push('Production branch metadata: '+e.message);}
try{
 const pr=await api('pulls/'+candidatePr);candidateRef=pr.head?.ref;candidateSha=pr.head?.sha;
 if(!candidateSha)throw new Error('PR head SHA unavailable');
}catch(e){unverified.push('Candidate PR metadata: '+e.message);}

for(const [label,ref] of [['production',prodSha],...(candidateSha?[['candidate',candidateSha]]:[])]){
 try{
  const [data,app,vercel,configText]=await Promise.all([file(ref,'src/data.js'),file(ref,'src/App.jsx'),file(ref,'vercel.json'),file(ref,'src/config/site.js')]);
  const parsed=parseData(data);if(!parsed.ids.length)throw new Error('No dish IDs found');
  const gallery=app.slice(app.indexOf('function Gallery()'),app.indexOf('function getLocalDateValue()'));
  const galleryUrls=[...gallery.matchAll(/id\s*:\s*['"](photo-[^'"]+)['"]/g)].map(x=>'https://images.unsplash.com/'+x[1]+'?auto=format&fit=crop&w=800&q=70');
  const staticUrls=[
   'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=70',
   'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=900&q=70',
   'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=70'];
  const cfg=JSON.parse(vercel),csp=cfg.headers?.flatMap(x=>x.headers||[]).find(x=>x.key?.toLowerCase()==='content-security-policy')?.value||'';
  const imgSrc=csp.split(';').map(x=>x.trim()).find(x=>x.startsWith('img-src '))||'';
  const allowed=new Set(imgSrc.split(/\s+/).slice(1).filter(x=>x.startsWith('https://')).map(x=>new URL(x).origin));
  const images=[...new Set([...parsed.images,...galleryUrls,...staticUrls])];
  const blocked=[...new Set(images.map(x=>new URL(x).origin).filter(x=>!allowed.has(x)))];
  if(!imgSrc)failures.push(label+': CSP img-src missing');blocked.forEach(x=>failures.push(label+': CSP blocks '+x));
  const gaps=[];
  if(/publicPhone:\s*['"]{2}/.test(configText))gaps.push('public phone blank');
  if(/publicEmail:\s*['"]{2}/.test(configText))gaps.push('public email blank');
  if(/sample|demo area|subject to confirmation/i.test(configText))gaps.push('sample/demo location or hours');
  sources[label]={ref,branch:label==='production'?prodBranch:candidateRef,...parsed,images,gaps,blocked};
 }catch(e){unverified.push(label+' source '+ref+': '+e.message);}
}

const prodIds=sources.production?.ids||[],candidateIds=sources.candidate?.ids||[];
const prodPaths=['/','/menu','/about','/gallery','/contact','/reservation',...prodIds.map(x=>'/menu/'+x)];
const previewPaths=['/','/menu','/about','/gallery','/contact','/reservation',...candidateIds.map(x=>'/menu/'+x)];
const candidateOnly=candidateIds.filter(x=>!prodIds.includes(x));
const prodRoutes=await probeRoutes(prodSite,prodPaths,'production');
const previewRoutes=previewSite?await probeRoutes(previewSite,previewPaths,'preview'):[];
const candidateOnlyOnProd=await probeRoutes(prodSite,candidateOnly.map(x=>'/menu/'+x),'candidate-only-on-production',404);
for(const x of candidateOnlyOnProd) if(x.status===404) x.expected='not released on Production';
const unknownProd=await probeUnknown(prodSite,'production'),unknownPreview=previewSite?await probeUnknown(previewSite,'preview'):null;

const allowedImageHosts=new Set(['images.unsplash.com','images.pexels.com']);
const allImageUrls=[...new Set(Object.values(sources).flatMap(x=>x.images))];
const imageUrls=allImageUrls.filter(url=>{
 try{
  const parsed=new URL(url);
  if(parsed.protocol==='https:'&&allowedImageHosts.has(parsed.hostname))return true;
 }catch{}
 unverified.push('Image URL skipped (HTTPS host not allowlisted): '+url);
 return false;
});
const imageResults=[];
await mapLimit(imageUrls,6,async(url)=>{
 try{
  let r=await retry(()=>request(url,'HEAD'));
  if([403,405].includes(r.status)||!String(r.headers['content-type']||'').toLowerCase().startsWith('image/'))
   r=await retry(()=>request(url,'GET',{range:'bytes=0-0'}));
  const type=String(r.headers['content-type']||''),pass=r.status>=200&&r.status<300&&type.toLowerCase().startsWith('image/');
  imageResults.push({url,status:r.status,contentType:type,pass});
  if(!pass)failures.push('Image '+url+': HTTP '+r.status+' '+type);
 }catch(e){imageResults.push({url,error:e.message,code:e.code||null});unverified.push('Image '+url+': '+(e.code||'NETWORK_ERROR')+' '+e.message);}
});

const count=(xs,fn)=>xs.filter(fn).length;
const home=prodRoutes.find(x=>x.path==='/');
const requiredHeaders=['hsts','csp','xContentTypeOptions','xFrameOptions','referrerPolicy','permissionsPolicy'];
const missingHeaders=home?requiredHeaders.filter(k=>!home.headers[k]):requiredHeaders;
if(missingHeaders.length)failures.push('Production homepage missing security headers: '+missingHeaders.join(', '));
const summary=[
 '# NOKSHA TABLE Production Monitor','- Run UTC: '+new Date().toISOString(),'- Production URL: '+prodSite,'- Candidate Preview URL: '+previewSite,
 '- Production deployed source SHA: '+prodSha+'; release branch head: '+(branchHead||'unavailable'),
 '- Candidate PR #'+candidatePr+': '+(candidateRef||'unavailable')+' @ '+(candidateSha||'unavailable'),
 '- Production routes: '+count(prodRoutes,x=>x.pass)+' pass / '+count(prodRoutes,x=>x.status&&!x.pass)+' fail / '+count(prodRoutes,x=>x.error)+' unverified of '+prodPaths.length,
 '- Preview routes: '+count(previewRoutes,x=>x.pass)+' pass / '+count(previewRoutes,x=>x.status&&!x.pass&&!x.unverified)+' fail / '+count(previewRoutes,x=>x.error||x.unverified)+' unverified of '+previewPaths.length,
 '- Candidate-only Production routes expected 404: '+count(candidateOnlyOnProd,x=>x.status===404)+' / '+candidateOnly.length,
 '- Production homepage TLS: '+(home?.tls?JSON.stringify(home.tls):'UNVERIFIED'),
 '- Missing Production homepage security headers: '+(missingHeaders.length?missingHeaders.join(', '):'none'),
 '- Images: '+count(imageResults,x=>x.pass)+' pass / '+count(imageResults,x=>x.status&&!x.pass)+' fail / '+count(imageResults,x=>x.error)+' unverified of '+imageUrls.length,
 '- Unknown Production route: '+(unknownProd?'HTTP '+unknownProd.status+' '+(unknownProd.pass?'PASS':'FAIL'):'UNVERIFIED'),
 '- Unknown Preview route: '+(unknownPreview?(unknownPreview.unverified?'UNVERIFIED (Vercel SSO protected)':'HTTP '+unknownPreview.status+' '+(unknownPreview.pass?'PASS':'FAIL')):'UNVERIFIED'),
 '- Owner-controlled source gaps: '+Object.entries(sources).flatMap(([k,v])=>(v.gaps||[]).map(g=>k+': '+g)).join('; '),
 '- Stale public demo claims: '+(stale.join('; ')||'none detected / page unavailable'),
 '- Unverified checks: '+(unverified.slice(0,20).join('; ')||'none'),
 '- Verified failures: '+(failures.join('; ')||'none')
].join('\n');
console.log(summary);console.log('\nProduction route evidence:');for(const x of prodRoutes)console.log(JSON.stringify(x));
console.log('\nPreview route evidence:');for(const x of previewRoutes)console.log(JSON.stringify(x));
console.log('\nCandidate-only Production route evidence:');for(const x of candidateOnlyOnProd)console.log(JSON.stringify(x));
console.log('\nImage failures:');for(const x of imageResults.filter(x=>!x.pass))console.log(JSON.stringify(x));
if(process.env.GITHUB_STEP_SUMMARY)await writeFile(process.env.GITHUB_STEP_SUMMARY,summary+'\n',{flag:'a'});
await writeFile('noksha-monitor-results.json',JSON.stringify({generatedAt:new Date().toISOString(),sources,productionRoutes:prodRoutes,previewRoutes,candidateOnlyOnProduction:candidateOnlyOnProd,unknownProduction:unknownProd,unknownPreview,imageResults,failures,unverified,stale},null,2));
if(failures.length)process.exitCode=1;
