"use client";
import {useEffect,useRef} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import {getProceduralPbrCacheStats} from "./procedural-pbr";
import {isBenchmarkFloorSelect,requestBenchmarkFloor,commitBenchmarkFloor,finishBenchmarkFloor,type BenchmarkSwitch} from "@/lib/performance-benchmark-events";
import {getPbrMaterialCacheStats} from "./pbr-material";

type Frame={t:number;dt:number;floor:string;pointerActive:boolean};
type Switch=BenchmarkSwitch;
type Phase={floor?:string;name:string;start:number;end:number;frames:number;frameIntervalMedianMs:number|null;frameIntervalP95Ms:number|null;longTasks:number;longTaskMs:number;resources:unknown};
type Store={totalFrames?:number;droppedFrames?:number;startedAt:number;firstReadyMs:number|null;frames:Frame[];switches:Switch[];phases:Phase[];longTasks:{t:number;duration:number}[];canvasMounts:number;environment:Record<string,unknown>};
declare global{interface Window{__villaPerformanceBenchmark?:Store}}
const enabled=()=>typeof window!=="undefined"&&new URLSearchParams(window.location.search).get("perf")==="1";
const percentile=(a:number[],r:number)=>a.length?[...a].sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*r))]:null;

export function ScenePerformanceBenchmark({floorId,mobile}:{floorId:string;mobile:boolean}){
 const {gl}=useThree();const pointerActive=useRef(false);const state=useRef<Store|null>(null);const currentFloor=useRef(floorId);const floorFrame=useRef(0);const publish=useRef<()=>void>(()=>{});
 useEffect(()=>{if(currentFloor.current!==floorId && state.current)commitBenchmarkFloor(state.current.switches,floorId,performance.now());currentFloor.current=floorId;floorFrame.current=0},[floorId]);
 useEffect(()=>{
  if(!enabled())return;
  const memory=()=>{const m=(performance as Performance&{memory?:{usedJSHeapSize:number;totalJSHeapSize:number;jsHeapSizeLimit:number}}).memory;return m?{usedJSHeapSize:m.usedJSHeapSize,totalJSHeapSize:m.totalJSHeapSize,jsHeapSizeLimit:m.jsHeapSizeLimit}:null};
  const store=window.__villaPerformanceBenchmark??{startedAt:performance.now(),firstReadyMs:null,frames:[],switches:[],phases:[],longTasks:[],canvasMounts:0,environment:{userAgent:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,deviceMemoryGiB:(navigator as Navigator&{deviceMemory?:number}).deviceMemory??null,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},mobileLayout:mobile,origin:location.origin,query:location.search,timeOrigin:performance.timeOrigin,networkThrottling:"none",cpuThrottling:"none",firstReadyDefinition:"Navigation to a previous completed WebGL render plus initialized OrbitControls. May contain placeholder geometry; NOT complete-scene readiness.",frameDefinition:"R3F callbacks observed; intervals are wall-clock between callbacks, not GPU or CPU render duration.",cpuUsage:"not available; idle callback frame count is recorded instead",heapCaveat:"Chromium performance.memory if available; no forced GC, may be coarse and not a leak proof"}};
  state.current=store;window.__villaPerformanceBenchmark=store;store.canvasMounts++;
  const resources=()=>({webgl:{geometries:gl.info.memory.geometries,textures:gl.info.memory.textures,programs:gl.info.programs?.length??0,drawCalls:gl.info.render.calls,triangles:gl.info.render.triangles,rendererFrame:gl.info.render.frame,dpr:gl.getPixelRatio()},procedural:getProceduralPbrCacheStats(),materials:getPbrMaterialCacheStats(),heap:memory()});
  const serialize=()=>({probeVersion:2,firstReadyIsIncompleteSceneProxy:true,frameBuffer:{retained:store.frames.length,total:store.totalFrames??store.frames.length,dropped:store.droppedFrames??0,firstT:store.frames[0]?.t??null,lastT:store.frames[store.frames.length-1]?.t??null},environment:store.environment,firstReadyMs:store.firstReadyMs,canvasMounts:store.canvasMounts,observedFrames:store.frames.length,now:performance.now(),currentFloor:currentFloor.current,resources:resources(),switches:store.switches,phases:store.phases,networkSummary:performance.getEntriesByType("resource").reduce((sum,e)=>{const r=e as PerformanceResourceTiming;return{count:sum.count+1,transferSize:sum.transferSize+r.transferSize,encodedBodySize:sum.encodedBodySize+r.encodedBodySize}},{count:0,transferSize:0,encodedBodySize:0}),navigation:performance.getEntriesByType("navigation").map(e=>e.toJSON())});
  publish.current=()=>{gl.domElement.dataset.performanceBenchmark=JSON.stringify(serialize())};
  const panel=document.createElement("aside");panel.dataset.performanceBenchPanel="true";panel.style.cssText="position:fixed;right:8px;top:72px;z-index:99999;background:#fffefaee;border:1px solid #9a8d72;padding:7px;width:172px;font:11px/1.5 system-ui;color:#26363a";
  const title=document.createElement("div");title.textContent="性能测量 · 不改场景";panel.append(title);
  let phaseTimer:ReturnType<typeof setTimeout>|undefined;
  const startPhase=(name:string,duration:number)=>{
   if(phaseTimer)clearTimeout(phaseTimer);const start=performance.now();title.textContent=name+" 测量中";panel.dataset.phase="running";
   phaseTimer=setTimeout(()=>{const end=performance.now();const frames=store.frames.filter(f=>f.t>=start&&f.t<=end);const intervals=(name==="drag8s"?frames.slice(1).filter((f,i)=>f.pointerActive&&frames[i].pointerActive):frames.slice(1)).map(f=>f.dt);const tasks=store.longTasks.filter(x=>x.t>=start&&x.t<=end);store.phases.push({floor:currentFloor.current,name,start,end,frames:frames.length,frameIntervalMedianMs:percentile(intervals,.5),frameIntervalP95Ms:percentile(intervals,.95),longTasks:tasks.length,longTaskMs:tasks.reduce((a,x)=>a+x.duration,0),resources:resources()});title.textContent=name+" 完成："+frames.length+"帧";panel.dataset.phase="complete";publish.current()},duration);
  };
  let exportSequence=0;
  const exportSegment=(withFrames:boolean)=>{const now=performance.now();const retained=withFrames?store.frames.filter(f=>f.t>=now-10000).slice(-600):[];const data={...serialize(),exportSequence:++exportSequence,exportedAt:now,kind:withFrames?"last10s-max600frames":"summary-only",frames:retained,frameSegment:{requestedWindowMs:withFrames?10000:0,maxFrames:600,firstT:retained[0]?.t??null,lastT:retained[retained.length-1]?.t??null,count:retained.length,notFullSession:true},longTasks:withFrames?store.longTasks.filter(x=>x.t>=now-10000).slice(-100):[]};const json=JSON.stringify(data);panel.dataset.exportJson=json;panel.dataset.exportBytes=String(new TextEncoder().encode(json).length);panel.dataset.exportSequence=String(exportSequence);title.textContent=data.kind+" 已生成 "+panel.dataset.exportBytes+"字节";publish.current()};
  for(const [label,fn]of [["性能：静止5秒",()=>startPhase("idle5s",5000)],["性能：拖动8秒",()=>startPhase("drag8s",8000)],["性能：资源快照",()=>{store.phases.push({floor:currentFloor.current,name:"resource-snapshot",start:performance.now(),end:performance.now(),frames:0,frameIntervalMedianMs:null,frameIntervalP95Ms:null,longTasks:0,longTaskMs:0,resources:resources()});publish.current()}],["性能：生成摘要",()=>exportSegment(false)],["性能：生成近10秒帧段",()=>exportSegment(true)],["性能：下载当前片段",()=>{if(!panel.dataset.exportJson)return;const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([panel.dataset.exportJson],{type:"application/json"}));a.download="performance-segment-"+Date.now()+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}]]as const){const button=document.createElement("button");button.textContent=label;button.style.cssText="display:block;width:100%;text-align:left;border:1px solid #ddd;margin-top:4px;padding:3px;background:white";button.onclick=fn;panel.append(button)}
  document.body.append(panel);
  const change=(e:Event)=>{const target=e.target;if(target instanceof HTMLSelectElement && isBenchmarkFloorSelect(target.getAttribute("aria-label"),Array.from(target.labels??[]).map(l=>l.textContent??""),Array.from(target.options).map(o=>o.value)))requestBenchmarkFloor(store.switches,target.value,performance.now(),"native-select")};
  const click=(e:Event)=>{const button=e.target instanceof Element?e.target.closest("button"):null;const name=button?.textContent?.trim();if(name&&/^(B2|B1|1F|2F)$/i.test(name))requestBenchmarkFloor(store.switches,name,performance.now(),"native-button")};
  const down=()=>{pointerActive.current=true};const up=()=>{pointerActive.current=false};gl.domElement.addEventListener("pointerdown",down,true);window.addEventListener("pointerup",up,true);window.addEventListener("pointercancel",up,true);
  document.addEventListener("change",change,true);document.addEventListener("click",click,true);
  const observer=typeof PerformanceObserver!=="undefined"?new PerformanceObserver(list=>{for(const item of list.getEntries())store.longTasks.push({t:item.startTime,duration:item.duration})}):null;
  try{observer?.observe({type:"longtask",buffered:true})}catch{}
  const interval=setInterval(()=>publish.current(),500);publish.current();
  return()=>{clearInterval(interval);if(phaseTimer)clearTimeout(phaseTimer);observer?.disconnect();document.removeEventListener("change",change,true);document.removeEventListener("click",click,true);gl.domElement.removeEventListener("pointerdown",down,true);window.removeEventListener("pointerup",up,true);window.removeEventListener("pointercancel",up,true);panel.remove();state.current=null};
 },[gl,mobile]);
 useFrame(()=>{
  const store=state.current;if(!store)return;const t=performance.now(),last=store.frames[store.frames.length-1];store.totalFrames=(store.totalFrames??0)+1;store.frames.push({t,dt:last?t-last.t:0,floor:floorId,pointerActive:pointerActive.current});
  if(store.frames.length>12000){store.frames.shift();store.droppedFrames=(store.droppedFrames??0)+1;}
  if(store.firstReadyMs===null&&gl.info.render.frame>0&&gl.domElement.dataset.orbitControlsReady==="true"){store.firstReadyMs=t;publish.current()}
  floorFrame.current++;
  if(floorFrame.current>=2)finishBenchmarkFloor(store.switches,floorId,t);
 });
 return null;
}
