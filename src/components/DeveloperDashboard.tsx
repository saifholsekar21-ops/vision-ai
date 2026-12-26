import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
type ApiKey = { id:string; name:string; key_prefix:string; created_at:string; last_used_at:string|null; revoked_at:string|null };
type Usage = { summary:{requests_30d:number;errors_30d:number}; recent:{route:string;method:string;status_code:number;duration_ms:number;created_at:string}[] };
type Platform = { inference_enabled:boolean; model_id:string };
const API = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/,"");
async function call<T>(path:string,token:string,init:RequestInit={}):Promise<T>{
 if(!API) throw new Error("VITE_API_BASE_URL is not configured.");
 const headers=new Headers(init.headers); headers.set("Content-Type","application/json"); headers.set("Authorization","Bearer "+token);
 const response=await fetch(API+path,{...init,headers});
 const body=await response.json().catch(()=>({}));
 if(!response.ok) throw new Error(body.message||body.error||"API request failed ("+response.status+")");
 return body as T;
}
const when=(v:string|null)=>v?new Date(v).toLocaleString():"Never";
export default function DeveloperDashboard({getToken}:{getToken:()=>Promise<string>}){
 const [keys,setKeys]=useState<ApiKey[]>([]); const [usage,setUsage]=useState<Usage|null>(null); const [platform,setPlatform]=useState<Platform|null>(null);
 const [name,setName]=useState("My application"); const [secret,setSecret]=useState("");
 const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{setBusy(true);setError("");try{const token=await getToken();const [k,u,p]=await Promise.all([call<{keys:ApiKey[]}>("/dashboard/keys",token),call<Usage>("/dashboard/usage",token),call<Platform>("/dashboard/platform",token)]);setKeys(k.keys);setUsage(u);setPlatform(p);}catch(e){setError(e instanceof Error?e.message:"Unable to load API data.");}finally{setBusy(false);}},[getToken]);
 useEffect(()=>{void load();},[load]);
 const create=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError("");setNotice("");setSecret("");try{const token=await getToken();const result=await call<{key:string;record:ApiKey}>("/dashboard/keys",token,{method:"POST",body:JSON.stringify({name})});setKeys(v=>[result.record,...v]);setSecret(result.key);setNotice("Copy your new key now. It will not be shown again.");}catch(err){setError(err instanceof Error?err.message:"Unable to create key.");}finally{setBusy(false);}};
 const revoke=async(k:ApiKey)=>{if(!window.confirm("Revoke "+k.name+"? Requests using it will be rejected."))return;setBusy(true);setError("");try{const token=await getToken();await call("/dashboard/keys/"+k.id+"/revoke",token,{method:"POST"});setKeys(v=>v.map(x=>x.id===k.id?{...x,revoked_at:new Date().toISOString()}:x));setNotice("API key revoked.");}catch(err){setError(err instanceof Error?err.message:"Unable to revoke key.");}finally{setBusy(false);}};
 return <div className="developer-content">
  <div className="developer-intro"><div><h2>Developer platform</h2><p>Create credentials for your applications. Store secret keys on your server, never in browser code.</p></div><button className="secondary compact" disabled={busy} onClick={()=>void load()}>↻ Refresh</button></div>
  {error&&<div className="error" role="alert">{error}</div>}{notice&&<div className="notice" role="status">{notice}</div>}
  <div className="stats developer-stats"><article><small>REQUESTS · 30 DAYS</small><strong>{usage?.summary.requests_30d??"—"}</strong></article><article><small>ERRORS · 30 DAYS</small><strong>{usage?.summary.errors_30d??"—"}</strong></article><article><small>ACTIVE KEYS</small><strong>{keys.filter(k=>!k.revoked_at).length}</strong></article></div>
  {secret&&<section className="panel secret-panel"><small>NEW API KEY · SHOWN ONCE</small><p>Copy this key now. Only its SHA-256 hash is stored in Neon.</p><code>{secret}</code><button className="secondary compact" onClick={()=>{void navigator.clipboard.writeText(secret);setNotice("API key copied.");}}>Copy key</button><button className="link" onClick={()=>setSecret("")}>I saved it</button></section>}
  <section className="panel"><small>API CREDENTIALS</small><h3>Create an API key</h3><form className="key-create" onSubmit={create}><label>Key name<input value={name} onChange={e=>setName(e.target.value)} minLength={1} maxLength={80} required/></label><button className="primary compact" type="submit" disabled={busy||!name.trim()}>{busy?"Working…":"Create API key"}</button></form>
  <div className="key-list">{!keys.length?<p className="muted">No API keys created yet.</p>:keys.map(k=><div className="key-row" key={k.id}><div className="key-meta"><strong>{k.name}</strong><code>{k.key_prefix}••••••••</code><small>Created {when(k.created_at)} · Last used {when(k.last_used_at)}</small></div><div>{k.revoked_at?<span className="revoked">Revoked</span>:<button className="danger-link" disabled={busy} onClick={()=>void revoke(k)}>Revoke</button>}</div></div>)}</div></section>
  <section className="panel"><small>USAGE & ACTIVITY</small><h3>Recent API requests</h3>{!usage?.recent.length?<p className="muted">No requests recorded yet. Activity appears after API-key requests reach the service.</p>:<div className="request-list">{usage.recent.map((r,i)=><div className="request-row" key={r.created_at+"-"+i}><span><strong>{r.method} {r.route}</strong><small>{when(r.created_at)} · {r.duration_ms} ms</small></span><b className={r.status_code>=400?"status-error":"status-ok"}>{r.status_code}</b></div>)}</div>}</section>
  <section className="panel"><small>HOSTED INFERENCE</small><h3>{platform?.inference_enabled ? "Hosted inference enabled" : "Hosted inference disabled"}</h3><p>{platform?.inference_enabled ? "The server-side RF-DETR runner is enabled. The first request downloads and verifies the model; monitor service memory and latency." : "The RF-DETR server runner is integrated, but this deployment has inference disabled. The current free Render instance has not passed model memory, cold-start and sustained-load validation."}</p></section>
 </div>;
}
