"use client";
import {buildUnit02ReviewCamera} from "@/lib/unit02-review-cameras";
import compiledIdentity from "@/data/b1-reflow-identity.json";

import Link from "next/link";
import {Area6623RoomDetails} from "./area6623-architecture";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Floor3DView } from "@/components/floor-3d-view";
import { defaultSpaceData } from "@/data/mock-space";
import defaultWorkspaceIdentity from "@/data/default-workspace.json";
import b2DesignCameras from "@/data/b2-r7-design-cameras.json";
import currentB2Scene from '@/data/b2-south-scene.json';
import currentB2Frames from '@/data/b2-r3-viewer-frames.json';
import cabinetGeometry from '@/data/r14-geometry.json';
import {isR16Cloak} from '@/lib/r16-cloak-binding';
import { R11CycleControls } from '@/components/r11-cycle-controls';
import { buildModelPreviewOverview, getModelPreviewCameras, getModelPreviewScene, modelPreviewCameraLabel, modelPreviewFloors, modelPreviewLabels, resolveModelPreviewFloor } from "@/lib/model-preview";
import { buildModelInspectionCameras } from '@/lib/model-inspection-cameras';
import {B1ReflowControls} from './b1-reflow-operation';
import {B1LayoutControls} from './b1-layout-r01';
import {B1R06Controls} from '@/components/b1-r06-cabinets';
import {SecondFloorDoorControls} from './second-floor-door-corrections';
import {B2FloorDoorControls} from './b2-floor-fitted-door';
import type { Drawing3DWallMode } from "@/lib/drawing-3d-profiles";
import type { MobileQuality, FixedCameraView, Furniture } from "@/types/space";

import oneFTableStates from '@/data/onef-r04-table-states.json';
import currentArea from '@/data/unified-area-summary.json';

const noop = () => undefined;
const controlClass = "min-h-11 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#586349]";

export function ModelPreview() {
  const searchParams = useSearchParams();
  const wholeModelReview=searchParams.get("unit02Global");
  const calibrationStage=true;
  const comboCapture = searchParams.get("comboCapture") === "1";
  const mechanicalStage = defaultWorkspaceIdentity.defaultWorkspaceRevision.includes('four-items-');
  const r14SubsetStage=defaultWorkspaceIdentity.defaultWorkspaceRevision.includes('r14-r08-integrated');
  const m3B1Stage=defaultWorkspaceIdentity.defaultWorkspaceRevision.includes('b1-selected2250-staged');
  const unifiedR12Stage=defaultWorkspaceIdentity.defaultWorkspaceRevision.includes('source-ratio-A-integrated');
  const r15Stage=Object.hasOwn(cabinetGeometry.operations,'coat-north');
  const [actualEvidence,setActualEvidence]=useState('');
  const floorId = resolveModelPreviewFloor(searchParams.get("floor"));
  const b1ReflowEvidence = floorId === "B1" && searchParams.get("b1Reflow") === "1";
  const b1Review=floorId==='B1'&&searchParams.get('review')==='1';
  const workspace = defaultSpaceData.workspace;
  const b2Rebound=workspace.furniture.some(f=>f.floorId==='B2'&&f.render3d?.variantId==='b2-west-layout-r2');
  const b2Frame=currentB2Frames.views.find(v=>v.id===(searchParams.get('frame')??'0'))??currentB2Frames.views[0];
  const r16Stage=workspace.furniture.some(isR16Cloak);
  const floor = defaultSpaceData.floors.find((item) => item.id === floorId)!;
  const [selection, setSelection] = useState({ floorId, id: searchParams.get("camera") ?? "overview", nonce: 0 });
  const [wallOverride, setWallOverride] = useState<Drawing3DWallMode | null>(null);
  const [quality, setQuality] = useState<MobileQuality>("balanced");
  const canvasAreaRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 1000, height: 700 });
  const diagnostics=searchParams.get('diagnostics')==='1',evidence=(floorId==='B2'&&diagnostics&&searchParams.get('evidence')==='1')||(floorId==='2F'&&searchParams.get('toiletReview')==='1');
  const b2Party=!b2Rebound&&searchParams.get('state')==='party6',b2Bike=searchParams.get('bike')==='S'?'S':'U',pull=diagnostics?Math.max(0,Math.min(300,Number(searchParams.get('pull')??0))):0,seat=searchParams.get('seat')??'west-1';
  const oneFExpanded=searchParams.get('dining')==='expanded';
  const scene = useMemo(()=>{const displayed=floorId==='1F'&&oneFExpanded?workspace.furniture.map(f=>f.id==='module-1f-table-001'?oneFTableStates.expanded as unknown as Furniture:f):workspace.furniture;return getModelPreviewScene(floorId,workspace.houseStructuresByFloor,displayed);},[floorId,workspace,oneFExpanded]);
  const b2Link=(key:string,value:string)=>{const q=new URLSearchParams(searchParams.toString());q.set('floor','B2');q.set(key,value);return '?'+q.toString();};
  const legacyCameras = useMemo(() => [...(floorId==='B2'?b2DesignCameras.cameras.map(view=>({...view,name:({'B2-R7-overall':'整体空间','B2-R7-eye-1':'左侧座位视角','B2-R7-eye-2':'中央偏左座位视角','B2-R7-eye-3':'中央偏右座位视角','B2-R7-eye-4':'右侧座位视角','B2-R7-role-inspection':'收纳与骑行区','B2-R7-sofa-inspection':'沙发与茶几','B2-R7-chair-inspection':'餐桌与座椅'} as Record<string,string>)[view.id]??view.name})) as FixedCameraView[]:getModelPreviewCameras(floorId, workspace.cameraViews)), ...(floorId === "1F" ? [
    ...(!unifiedR12Stage?[
    {id:"review-c2-dining",name:"C2设计桌椅关系·待成品细化",floor:"1F",cameraPosition:{x:1.145,y:2.6,z:3.1},target:{x:1.145,y:.65,z:1.35},fov:62},
    {id:"review-c2-basket",name:"中篮与邻椅·分次使用设计",floor:"1F",cameraPosition:{x:1.6,y:2.2,z:2.8},target:{x:2.7,y:.45,z:2.2},fov:56}]:[]),
    {id:"review-entry-B",name:"入口B单抽动作·五金待核",floor:"1F",cameraPosition:{x:-1.85,y:1.6,z:-2.7},target:{x:-1.25,y:.5,z:-3.1},fov:52},
    {id:"review-entry-B-wide",name:"入口B五抽屉完整柜体",floor:"1F",cameraPosition:{x:-1.9,y:1.4,z:-1.8},target:{x:-1.05,y:.5,z:-3.1},fov:52},
    {id:'review-r10-tables',name:'固定八席与长桌｜板腿待深化',floor:'1F',cameraPosition:{x:.5,y:4.6,z:-.35},target:{x:.5,y:0,z:-.35},fov:42},
    {id:'review-r10-r14',name:'R15餐边柜与分次取物',floor:'1F',cameraPosition:{x:0,y:1.7,z:1.4},target:{x:3.1,y:1.1,z:1.4},fov:52},
    {id:'review-r10-d005',name:'公卫门与餐边柜新弧端接口',floor:'1F',cameraPosition:{x:2.4,y:6.8,z:1.2},target:{x:2.8,y:.4,z:-.4},fov:45}
  ] as FixedCameraView[] : []), ...(floorId === "YARD" ? [
    {id:"review-c03a-overall",name:"C03A已采纳冷态布局·界线待核",floor:"YARD",cameraPosition:{x:7.8,y:6.8,z:-10},target:{x:.6,y:.6,z:-4.7},fov:53},
    {id:"review-c03a-sink",name:"C03A西端朝东池·接口待选型",floor:"YARD",cameraPosition:{x:2.1,y:1.6,z:-5.8},target:{x:3.09,y:.86,z:-5.7},fov:58},
    {id:"review-c03a-cold-park",name:"C03A同一炉冷归位·非热态许可",floor:"YARD",cameraPosition:{x:-.6,y:2.3,z:-4.7},target:{x:-.2,y:.85,z:-5.75},fov:56}
  ] as FixedCameraView[] : []),...(floorId==='2F'?[
    ...(unifiedR12Stage?[
     {id:'review-r12-master',name:'主卧布局与南飘窗｜按图比例推定',floor:'2F',cameraPosition:{x:2.5,y:7,z:1.7},target:{x:2.5,y:0,z:1.5},fov:44},
     {id:'review-g02-north',name:'双侧衣帽四门与分侧新循环',floor:'2F',cameraPosition:{x:.3,y:7,z:-.2},target:{x:.3,y:.6,z:-2.4},fov:48},
     {id:'review-r12-mainbath',name:'主卫四件与实际入口',floor:'2F',cameraPosition:{x:2.5,y:6,z:-2.5},target:{x:2.5,y:0,z:-2.5},fov:42},
     {id:'review-r12-guest',name:'客卫普通900转角双移门',floor:'2F',cameraPosition:{x:-2.3,y:5,z:-2.4},target:{x:-2.3,y:0,z:-2.4},fov:42}
    ]:[
     {id:'review-approved-toilet',name:'主卫坐便西背东向已准增量｜缸盆等冲突保留',floor:'2F',cameraPosition:{x:2.6,y:5.8,z:.15},target:{x:2.6,y:.5,z:-2.8},fov:42},
     {id:'review-r10-closets',name:'已合每侧三门和功能高度｜摆位接续中',floor:'2F',cameraPosition:{x:.55,y:4.8,z:.6},target:{x:.55,y:1,z:-2.5},fov:47}
    ])
  ] as FixedCameraView[]:[]),...(floorId==='B1'?[
    {id:'review-b1-2250-whole',name:'B1已选2250尾长｜保原弧主体',floor:'B1',cameraPosition:{x:0,y:15,z:.1},target:{x:0,y:0,z:0},fov:42},
    {id:'review-b1-2250-local',name:'B1 · 2250尾段原生地坪与右界｜非工程验收',floor:'B1',cameraPosition:{x:1.85,y:5.9,z:3.1},target:{x:1.5,y:.25,z:2.3},fov:48}
  ] as FixedCameraView[]:[])].filter(view=>!unifiedR12Stage||floorId!=='2F'||view.id.startsWith('review-r12-')||view.id==='review-g02-north'||['designer-camera-2f-v3-08-parent','designer-camera-2f-v3-09-child','designer-camera-2f-v3-10-balcony'].includes(view.id)).map(view=>unifiedR12Stage?{...view,name:({'designer-camera-2f-v3-08-parent':'客房1｜原有床柜与封窗阳台','designer-camera-2f-v3-09-child':'客房2｜原有床柜布局','designer-camera-2f-v3-10-balcony':'客房2封窗阳台｜收纳与活动面'} as Record<string,string>)[view.id]??view.name}:view), [floorId, workspace.cameraViews, unifiedR12Stage]);
  const layoutCameras:FixedCameraView[]=[{id:'layout-fix1-low',name:'FIX1门脚与实体饰条交接',floor:'B1',cameraPosition:{x:-.12,y:.35,z:-1.25},target:{x:.343,y:.08,z:-1.84},fov:45},{id:'layout-whole',name:'R06联动真尺寸总平',floor:'B1',cameraPosition:{x:0,y:14.5,z:.4},target:{x:0,y:0,z:.4},fov:48},{id:'layout-north-top',name:'R06独立房门与设备俯视',floor:'B1',cameraPosition:{x:1.1,y:7.5,z:-2.5},target:{x:1.1,y:0,z:-2.5},fov:51},{id:'layout-entries',name:'R06前室与独立房门',floor:'B1',cameraPosition:{x:-.05,y:2.5,z:-.2},target:{x:-.3,y:1,z:-2.2},fov:76},{id:'layout-guest',name:'R06开床与整面2500储备柜',floor:'B1',cameraPosition:{x:2,y:2.4,z:-.25},target:{x:2,y:.8,z:-2.8},fov:65}];
  const d01Cameras:FixedCameraView[]=[{id:'d01-whole',name:'D01完整平面｜灰金推荐',floor:'B1',cameraPosition:{x:0,y:14.5,z:.4},target:{x:0,y:0,z:.4},fov:48},{id:'d01-reading',name:'D01南阅读｜地墙柜栏关系',floor:'B1',cameraPosition:{x:1,y:2.6,z:3.8},target:{x:-3.3,y:1.1,z:2.7},fov:64},{id:'d01-north',name:'D01北偶住与家政｜分时使用',floor:'B1',cameraPosition:{x:0,y:2.1,z:-.4},target:{x:1.5,y:1,z:-2.6},fov:70}];
  const cameras=useMemo(()=>b1ReflowEvidence?layoutCameras:calibrationStage?buildModelInspectionCameras(floorId,scene.structure,viewport,scene.furniture):legacyCameras,[b1ReflowEvidence,calibrationStage,floorId,scene.structure,scene.furniture,viewport,legacyCameras]);
  const selectedCameraId = selection.floorId === floorId ? selection.id : "overview";
  const authored = cameras.find((view) => view.id === selectedCameraId);
  const overview = useMemo(() => buildModelPreviewOverview(floorId, scene.structure, { ...viewport, topInset: 20, bottomInset: 20 }), [floorId, scene.structure, viewport]);
  const selectedView = wholeModelReview?buildUnit02ReviewCamera(wholeModelReview,workspace.houseStructuresByFloor,viewport):authored ?? overview;
  const requestedCamera = useMemo(() => ({ view: selectedView, nonce: `${floorId}:${selectedView.id}:${selection.nonce}:${authored ? "fixed" : `${viewport.width}x${viewport.height}`}`.split("").reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) | 0, 0) }), [authored, floorId, selectedView, selection.nonce, viewport]);
  const drawingItems = useMemo(() => workspace.drawingItems.filter((item) => (item.floorId === floorId || (floorId === "YARD" && item.floorId === "1F")) && (floorId!=="B1" || ((!("visible" in item) || item.visible!==false) && (!("hidden" in item) || item.hidden!==true)))), [floorId, workspace.drawingItems]);
  const wallMode = wallOverride ?? (authored&&!calibrationStage ? "full" : "cutaway");

  useEffect(() => {
    const element = canvasAreaRef.current;
    if (!element) return;
    const update = () => {
      const bounds = element.getBoundingClientRect();
      const next = { width: Math.max(240, Math.round(bounds.width)), height: Math.max(240, Math.round(bounds.height)) };
      setViewport((current) => current.width === next.width && current.height === next.height ? current : next);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setSelection((current) => ({ floorId, id: searchParams.get("camera") ?? "overview", nonce: current.nonce + 1 }));
    setWallOverride(null);
  }, [floorId, searchParams]);

  const selectView = (id: string) => {
    setSelection((current) => ({ floorId, id, nonce: current.nonce + 1 }));
    setWallOverride(null);
  };

  const b2UseControls=<div className="flex flex-wrap items-center gap-3 rounded border bg-white px-3 py-2 text-xs"><span>四席布局；人体为声明尺寸研究代理</span><label>使用示意 <select aria-label="B2使用示意" value={b2Frame.id} onChange={e=>{const view=currentB2Frames.views.find(v=>v.id===e.target.value);if(!view)return;const q=new URLSearchParams(searchParams.toString());q.set('camera',selectedCameraId);q.set('frame',view.id);q.set('slide',String(view.slide));q.set('fridge',String(view.fridge));q.set('group',view.group);window.location.search=q.toString();}}>{[['0','四席闭态'],['2','西侧深挂展开'],['12','冷藏取物抬高示意'],['15','深挂取物抬高示意']].map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><span>原六席及备用椅已取消；成品、安装与舒适性待定。</span></div>;
  return (
    <main className={`flex min-h-dvh flex-col bg-[#f3efe7] text-[#32382f] ${comboCapture ? "" : "lg:h-dvh lg:overflow-hidden"}`} data-testid="model-preview" data-preview-floor={floorId} data-model-revision={defaultWorkspaceIdentity.defaultWorkspaceRevision}>
      {calibrationStage&&<header className="shrink-0 border-b bg-[#faf8f2] px-4 py-2 text-sm" data-testid="four-floor-candidate-status"><h1>{floorId} · R12 · 02户镜像方案｜PMO已采用</h1><p className="text-xs">实际构建批次：{compiledIdentity.revision}</p><p className="text-xs">沿用原注册比例 k；当前1F+2F轴界合计{currentArea.currentUpperFloorAxisUnionM2.toFixed(5)}㎡，原图北墙纠错增加{currentArea.authorizedSourceNorthAreaDeltaM2.toFixed(5)}㎡。这是模型轴界面积，非实测建筑面积。源未证尺寸和柱位保留推定标注；本次原线限定复核结论及采用范围见本构建身份。</p><p className="text-xs">本版保留已审1F方案B；2F按现墙完成面重注册15件原尺寸家具，主卫移门高度安装按限定状态完成同版实体复核。南支采用P17（9下+4扇形转步+4上达）、北墙源313作联合注册推定；相对源310手读中心偏3像素。样板间可见三角转步，不证明B1级数/层高/墙轴。北门900为名义墙洞，候选框内净口809、叶803；保原72把手和30饰块，未选成品。支承/扫掠/净空只在报告明确范围内有限通过，不代表整梯或施工通过。</p><nav className="flex gap-4 text-xs">{['B2','B1','1F','2F','YARD'].map(f=><Link key={f} href={`/model-preview/?floor=${f}&audit=1`}>{f==='YARD'?'庭院':f}当前模型</Link>)}<Link href="/unit02-plans/">02户模型原生平面图</Link><Link href="/model-preview/?floor=B1&audit=1&comboCapture=1&unit02Global=whole">全屋模型</Link><Link href="/model-preview/?floor=B1&audit=1&comboCapture=1&unit02Global=stairs&section=stair">共梯连续剖切</Link><Link href="/model-preview/?floor=B1&audit=1&comboCapture=1&unit02Global=section&section=stair">地下与院界连续剖切</Link><Link href="/release-manifest.json">本构建身份</Link>{floorId==='B2'&&<Link href={`/model-preview/?floor=B2&audit=1&roof=${searchParams.get('roof')==='1'?'0':'1'}`}>{searchParams.get('roof')==='1'?'隐藏':'查看'}B2条件新顶</Link>}</nav>{floorId==='B2'&&<p className="text-xs">C02柱位9800/6300仅为柜端使用侧设计假设；当前显示的是未核饰面代理。柱芯、承重及是否支撑B1均未知，视频未建立本户毫米定位。</p>}<Area6623RoomDetails floorId={floorId}/></header>}
      {b1ReflowEvidence&&<aside data-testid="b1-reflow-isolated-status" className="px-4 py-2 text-xs">B1保留已审布局，地下梯洞与实际楼面同步修正；本轮受影响域待原审。600代理不代表真人使用通过。</aside>}
      {b1Review&&!calibrationStage&&<header className="shrink-0 border-b bg-[#faf8f2] px-4 py-2 text-sm"><h1>B1 墙栏R03局部修正｜保原弧与2250尾长</h1><p className="text-xs">墙帽齐220原轴、原截面栏杆连续斜接及去重复柱；实际栏高1070、板厚／承载／现场待核，不是地下室全案批准。</p><nav className="flex gap-4 text-xs"><button onClick={()=>selectView('review-b1-2250-whole')}>B1整层</button><button onClick={()=>selectView('review-b1-2250-local')}>2250局部</button></nav></header>}
      <header style={b1Review||calibrationStage?{display:'none'}:undefined} className="shrink-0 border-b border-[#d9d5ca] bg-[#faf8f2] px-4 py-3 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7c816e]">LIN YU LAKESIDE / LIVE MODEL</p>
            <h1 className="mt-1 text-xl font-medium tracking-tight">{modelPreviewLabels[floorId].title}</h1>
            <p className="mt-2 text-xs text-[#7c816e]" data-testid="model-design-note">方案设计中，尺寸待核</p>
            {false&&<p data-testid="r15-integration-status" className="mt-2 max-w-4xl text-xs leading-5 text-amber-900">已采用柜体：1F餐边柜{cabinetGeometry.parts.length}构件／{Object.keys(cabinetGeometry.operations).length}操作；{r16Stage?'2F每侧四门、原24模块保留；':''}另接B1墙栏R03局部修正，模型JSON不变；不含新B2或材料全案，不是工程认证。<Link className="ml-2 underline" href="/r15/?audit=1">1F开关门／低视角</Link>{r16Stage&&<Link className="ml-2 underline" href="/closet-candidate/?audit=1">2F新八门／新分侧循环</Link>}</p>}
            {mechanicalStage&&!m3B1Stage&&<p data-testid="integration-stage-status" className="mt-2 max-w-4xl text-xs leading-5 text-amber-900">{r14SubsetStage?'R10-M2 独立增量，未发布：M1基础上已接餐边柜R08全部113真实零件、退让弧端／普通柜门、D005房界门向、全尺寸灯与L34关联。原审已关闭门弧柜冲突，实际合入本版本继续复核。':'R10-M1 分部集成，尚未发布：已合1350圆桌／2298长桌实体、衣帽每侧三门及功能高度。'} 桌椅最终布局及两层共同墙轴仍待统一整合；不代表四项完成，B2、墙轴、楼梯和沙发不改。</p>}
            {m3B1Stage&&<p data-testid="integration-stage-status" className="mt-2 max-w-4xl text-xs leading-5 text-amber-900">M3a 独立暂存，未发布：已验M2桌体／衣帽／原生餐边柜113件、D005、L34全部保持，仅加已选B1右尾2250与对应地坪/研究护栏。原弧主体、其他家具与楼梯不改；不是四项完成，最终1F八席及共同1F2F/R11方案尚待整合、验收和采用。</p>}
            {unifiedR12Stage&&<p data-testid="integration-stage-status" className="mt-2 max-w-4xl text-xs leading-5 text-amber-900">本次整合：B1已选2250尾长、1350圆桌／2298长桌与固定八席、餐边柜、每侧{r16Stage?'四':'三'}门衣帽及两层按图比例协调。主卧内部A北220／入口1400已采用。尺寸为方案推定，待复尺；不代表结构、成品安装、舒适或全屋任意同时使用确认。<Link className="ml-2 underline" href={`/unified-r12/?floor=${floorId}&camera=review-r12-plan&audit=1`}>整层与局部实景</Link></p>}
            {(r14SubsetStage||unifiedR12Stage)&&floorId==='1F'&&<nav aria-label="餐边柜实体分态" className="mt-2 flex flex-wrap gap-2 text-xs">{[['closed','柜门关闭'],['base-open','底柜单门'],['upper-open','吊柜单门'],['coat-open',r15Stage?'挂衣双门':'挂衣单门'],['basket-open','单篮全开']].map(([state,label])=>{const q=new URLSearchParams(searchParams.toString());q.set('r14',state);q.delete('r14Op');q.delete('r14Actor');q.set('phase','closed');q.set('t','0');q.set('d005','0');q.set('camera','review-r10-r14');return <a key={state} className={controlClass+' bg-white'} href={'?'+q.toString()}>{label}</a>;})}</nav>}
            {unifiedR12Stage&&floorId==='2F'&&!r16Stage&&<R11CycleControls/>}{r16Stage&&floorId==='2F'&&<p className="mt-2 text-xs text-amber-900">新八门按另一侧关闭、2+3双开后抽屉350的分次条件校核；600×1700有限代理，最薄2.5mm保守余量，不是舒适或完整换握认证。</p>}
            {floorId==='B2'&&b2Rebound&&<div className="mt-2 text-xs"><p>四席方案：2000×900桌与1270岛侧接；原六席及备用椅已取消。人体为声明尺寸研究代理，有限姿态与毫米级间隙不代表舒适、现场或成品接口通过。</p><label>使用示意 <select aria-label="B2使用示意" value={b2Frame.id} onChange={e=>{const view=currentB2Frames.views.find(v=>v.id===e.target.value);if(!view)return;const q=new URLSearchParams(searchParams.toString());q.set('camera',selectedCameraId);q.set('frame',view.id);q.set('slide',String(view.slide));q.set('fridge',String(view.fridge));q.set('group',view.group);window.location.search=q.toString();}}>{[['0','四席闭态'],['2','西侧深挂展开'],['12','冷藏取物抬高示意'],['15','深挂取物抬高示意']].map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>}
            {floorId==='B2'&&!b2Rebound&&<nav className="mt-2 flex flex-wrap gap-2 text-xs" aria-label="地下二层使用方式">
              <a className={controlClass+' bg-white'} href={b2Link('state','daily4')} aria-current={!b2Party?'page':undefined}>日常四椅</a><a className={controlClass+' bg-white'} href={b2Link('state','party6')} aria-current={b2Party?'page':undefined}>聚餐六椅</a>
              <a className={controlClass+' bg-white'} href={b2Link('bike','U')} aria-current={b2Bike==='U'?'page':undefined}>骑行使用</a><a className={controlClass+' bg-white'} href={b2Link('bike','S')} aria-current={b2Bike==='S'?'page':undefined}>分件收存</a>
            </nav>}
            {floorId === "YARD" && diagnostics && <p className="mt-2 max-w-4xl text-xs leading-5 text-amber-900">北院C03A冷态设计布局已采纳，待成品/构造深化：西端朝东池、独立350浅备餐储物、薄柜、同一炉冷归位及绿化工作铺装联动。C03B镜像前东点火位未采用；170/120、盆边35/45及664×600服务口仅待选型接口。真实檐口、挂装承载、MEP与热态未批准，旧护栏显示不代表美观或材性认可。</p>}
            {floorId === "1F" && <>
              {diagnostics&&!unifiedR12Stage&&<p className="mt-2 max-w-4xl text-xs leading-5 text-amber-900" data-testid="c2-design-limits">已采纳设计方向，待成品细化：L2侧偏72.61°的真面向/腿部、篮把485.4mm平面距与546–564mm模型高度、入口37.9mm名义及门套五金仍待核。单人分次使用；非任意动作同时开、舒适/加工或最终PBR通过。</p>}
              {unifiedR12Stage&&<p className="mt-2 max-w-4xl text-xs leading-5 text-amber-900">日常固定八席按600×1800代理、分次离座和收椅校核；约612mm名义夹口及5mm额外边余很紧，不代表舒适。长桌实心板腿保留，椅前至腿152.5mm、座面至桌底210mm，腿膝与久坐待深化。1750拓展／聚会十席目标保留，未复验，不显示未采用座位。</p>}
              <nav className="mt-2 flex flex-wrap gap-2 text-xs" aria-label="C2真实三维动作状态">
                {(unifiedR12Stage?[["daily","closed","日常6+2席"],["daily","chairs-pulled","单椅声明动作"],["daily","entry-open","入口单抽全开400"]]:[["daily","closed","日常6+2席"],["party","closed","聚餐10+2席"],["party","basket-open","单篮全开400"],["party","chairs-pulled","单椅拉出400"],["daily","entry-open","入口B第3抽全开400"]]).map(([state,phase,label]) => <a key={phase+state} className="rounded border px-2 py-1" href={`?floor=1F&state=${state}&phase=${phase}&camera=${searchParams.get("camera")??"overview"}&seat=${searchParams.get("seat")??"R1"}`}>{label}</a>)}
                {searchParams.get("phase") === "chairs-pulled" && <select aria-label="逐椅拉出对象" value={searchParams.get("seat")??"R1"} onChange={event => {const next=new URLSearchParams(searchParams.toString());next.set("seat",event.target.value);next.set('t','1');window.location.search=next.toString();}}>{[...Array.from({length:!unifiedR12Stage&&searchParams.get("state")==="party"?10:6},(_,index)=>`R${index+1}`),"L1","L2"].map(id=><option key={id}>{id}</option>)}</select>}
              </nav>
            </>}
            {diagnostics&&floorId==='B2'&&b2Rebound&&<details open className="mt-2 text-xs text-amber-900"><summary>尺寸与校核说明</summary><p>本轮仅四席及声明研究动作，原8820小腿碰本椅路线保留否决，采用8880带。有限关键冷藏1.31毫米、新柜1.69毫米不构成安装余量。室内35毫米为本次明确提出的模型完成面，非现场标高；保原楼梯孔与室外采光井。厂家冷藏/通风、柜门承重、骑行车台接口及梯下净高与1250门取用仍待定。</p></details>}
            {diagnostics&&floorId==='B2'&&!b2Rebound&&<details open data-testid="b2-design-diagnostics" className="mt-2 max-w-4xl text-xs leading-5 text-amber-900"><summary>尺寸与校核说明</summary><p>R7设计已采纳，非采购或四成人舒适批准。四眼高1150/Y3500为假设，竖50°；精确16:10证据须evidence=1。当前{b2Party?'六':'四'}椅、{b2Bike==='S'?'分件收存':'骑行使用'}，单{seat}拉{pull}、其余0。线路仅参考作者全拉300静态，不同态复验；源估差大于10.8204等微余，真人多人坐起/登梯、骑行负重收放线缆、热工MEP及现场未准。单台现车+独立台U/S非两套采购；RESIDENCE四席皮沙发仅参考，非已买/确认布艺。原生35mm显示抬高、TV源60/细模80及屏面前凸口径留档。</p><nav>{[0,75,150,225,300].map(v=><a className="mr-3 underline" key={v} href={b2Link('pull',String(v))}>单椅{v}</a>)}</nav></details>}
          </div>
          <Link href="/preview" className="shrink-0 rounded-full border border-[#d5d6ca] px-4 py-2.5 text-xs hover:bg-[#eeeee5]">全屋入口 ↗</Link>
        </div>
        <nav aria-label="切换预览区域" className="mt-3 flex gap-1.5 overflow-x-auto">
          {modelPreviewFloors.map((id) => <Link key={id} href={`/model-preview?floor=${id}`} aria-current={id === floorId ? "page" : undefined} className={`min-h-11 min-w-14 rounded-xl px-4 py-3 text-center text-sm font-semibold transition sm:min-w-20 ${id === floorId ? "bg-[#46563e] text-white" : "bg-[#eae9df] text-[#69705e] hover:bg-[#dedfd2]"}`}>{id === "YARD" ? "院子" : id}</Link>)}
        </nav>
      </header>

      <div style={comboCapture?{display:'block',minHeight:0}:b1Review?{display:'block',minHeight:0}:evidence?{display:'block',width:1632,flex:'none'}:undefined} className="grid min-h-0 flex-1 gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_272px]">
        <section className="flex min-w-0 flex-col gap-2.5">
          <div className="flex shrink-0 flex-wrap items-center gap-2" aria-label="模型显示设置">
            <button type="button" onClick={() => selectView("overview")} className={`${controlClass} border-[#c5ccbc] bg-white`} data-testid="model-overview">↖ 全区总览</button>
            <a data-testid="model-diagnostics-toggle" className={`${controlClass} inline-flex items-center border-[#c5ccbc] bg-white`} href={'?'+(()=>{const q=new URLSearchParams(searchParams.toString());q.set('floor',floorId);if(diagnostics){q.delete('diagnostics');q.delete('evidence');q.delete('pull');q.delete('sweep');}else q.set('diagnostics','1');return q.toString();})()}>{diagnostics?'返回干净预览':'尺寸与校核'}</a>
            <div className="flex items-center rounded-xl border border-[#d1d3c6] bg-white p-0.5" role="group" aria-label="墙体显示">
              {([["cutaway", "剖切看布局"], ["full", "完整看空间"]] as const).map(([mode, label]) => <button key={mode} type="button" aria-pressed={wallMode === mode} onClick={() => setWallOverride(mode)} className={`min-h-10 rounded-lg px-3 text-xs ${wallMode === mode ? "bg-[#e2e7d8] font-semibold text-[#394630]" : "text-[#757a6d] hover:bg-stone-50"}`}>{label}</button>)}
            </div>
            <label className="ml-auto flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d1d3c6] bg-white px-2.5 text-xs">
              <span className="text-[#757a6d]">画质</span>
              <select aria-label="模型画质" value={quality} onChange={(event) => setQuality(event.target.value as MobileQuality)} className="min-h-10 bg-transparent text-[#394630] outline-none">
                <option value="balanced">流畅</option><option value="high">精细</option>
              </select>
            </label>
          </div>
          {floorId==='2F'&&<nav aria-label="主卫750设计限位" className="flex flex-wrap gap-3 rounded border bg-white p-3 text-xs">{[['0','主卫门关闭'],['0.5','主卫门375'],['1','主卫门750（先关主卧门）']].map(([amount,label])=><Link key={amount} href={'?'+(()=>{const q=new URLSearchParams(searchParams.toString());q.set('camera','current-2F-ROOM-2F-003');q.set('d008','0');q.set('entryOpen',amount);q.set('showerOpen','0');q.set('bathAction','closed');return q.toString();})()}>{label}</Link>)}<span>15件家具保真实尺寸重注册。D007整片950×2260玻璃、实际18地面上8底缝，原2300为未选模板高度已纠正；750设计行程、715模型有效口；先关闭D008再操作D007。非现场五金批准。主卧/父母房床尾578.50/496.47为紧凑模型值；不签600/500圆形参考通过，旧E2/六点/533/775不自动继承。</span></nav>}
          {floorId==='1F'&&<nav aria-label="主餐桌两态" className="flex flex-wrap gap-3 rounded border bg-white p-3 text-xs">{[['closed','1350（日常默认）'],['expanded','1750（临时北移聚餐）']].map(([state,label])=><Link key={state} href={'?'+(()=>{const q=new URLSearchParams(searchParams.toString());q.set('dining',state);return q.toString();})()}>{label}</Link>)}<span>南门关闭时沿东通道到窗前，从西侧开门；入内先关门再回东通道。电视移动前拔墙端电源/信号并收线；观看接线不跨通道。</span><span>日常1350桌心4395/7250；聚餐先离座、搬离六椅、收拢移桌至4650/5300，再展开1750并重摆六椅；复原反序。餐边柜先关门再拉椅。尺寸与机构为设计候选，未选产品。</span></nav>}
          {floorId==='B1'&&scene.furniture.some(f=>f.render3d?.variantId==='b1R06LessOpen')&&<><B1LayoutControls/>{b1ReflowEvidence&&<B1ReflowControls/>}<B1R06Controls/></>}
          {calibrationStage&&floorId==='2F'&&<SecondFloorDoorControls/>}
          {floorId==='B2'&&<nav aria-label="B2空间状态" className="flex flex-wrap gap-3 rounded border bg-white p-3 text-xs">{[['closed','日常关闭'],['castle','展示柜开门'],['wine','酒柜开门'],['fridge','冷藏抽屉'],['drawer','水槽抽屉'],['north','北库开门']].map(([state,label])=><Link key={state} href={'?'+(()=>{const q=new URLSearchParams(searchParams.toString());q.set('b2Op',state);return q.toString();})()}>{label}</Link>)}<span>各操作分状态查看，家具与设备为当前设计候选。</span></nav>}
          
          <div ref={canvasAreaRef} style={comboCapture?{height:640,minHeight:640,flex:'none'}:b1Review?{height:'calc(100svh - 190px)',minHeight:350,flex:'none'}:evidence?{width:1600,height:1000,minHeight:1000,flex:'none',border:0,borderRadius:0}:undefined} className="relative h-[62svh] min-h-[420px] overflow-hidden rounded-[24px] border border-[#d6d3c7] bg-[#e7e0d5] lg:h-auto lg:min-h-0 lg:flex-1" data-testid="model-canvas-area">
            <Floor3DView
              floor={floor}
              houseStructure={scene.structure}
              houseStructuresByFloor={workspace.houseStructuresByFloor}
              stairSystems={workspace.stairSystems}
              stairLandings={workspace.stairLandings}
              stairOpenings={workspace.stairOpenings}
              furniture={scene.furniture}
              allFurniture={wholeModelReview?workspace.furniture:scene.furniture}
              drawingItems={drawingItems}
              allDrawingItems={wholeModelReview?workspace.drawingItems:drawingItems}
              drawingSheetType="sitePlan"
              cameraViews={workspace.cameraViews}
              cameraViewRequest={requestedCamera}
              cameraLockEnabledOverride={floorId==='B1'||Boolean(wholeModelReview)}
              roomTourViews={workspace.roomTourViews}
              lightingDesign={workspace.lightingDesign}
              selectedObjectId=""
              selectedFurnitureId=""
              showObjectIds={false}
              externalPresentationMode
              hidePresentationUi
              presentationWallDisplayMode={wallMode}
              cameraCollisionEnabledOverride={false}
              mobileQuality={quality}
              onShowObjectIdsChange={noop}
              onSelectStructure={noop}
              onSelectFurniture={noop}
              onSelectDrawingItem={noop}
              onHoverObject={noop}
              onClearHoverObject={noop}
            />
            <div className="pointer-events-none absolute left-3 top-3 max-w-[calc(100%-1.5rem)] rounded-xl border border-white/60 bg-[#faf8f2]/90 px-3 py-2 text-xs text-[#4c5544] shadow-sm backdrop-blur" data-testid="model-active-view">{authored ? modelPreviewCameraLabel(authored) : "全区总览 · 可自由旋转"}</div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#777c70]">
            {(searchParams.get('toiletReview')==='1'||searchParams.get('audit')==='1')&&<button type="button" onClick={()=>{const capture=(window as unknown as {__ModelEvidenceCapture?:()=>unknown}).__ModelEvidenceCapture;if(!capture)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(capture())],{type:'application/json'}));a.download=`${defaultWorkspaceIdentity.defaultWorkspaceRevision}-${floorId}-actual-scene.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);}}>导出当前模型实景依据</button>}
            {searchParams.get('audit')==='1'&&(actualEvidence?<button onClick={()=>setActualEvidence('')}>收起几何明细</button>:<button type="button" onClick={()=>{const capture=(window as unknown as {__ModelEvidenceCapture?:()=>unknown}).__ModelEvidenceCapture;if(capture)setActualEvidence(JSON.stringify(capture()));}}>显示实景几何 JSON</button>)}
            <p>拖动旋转 · 滚轮缩放 · 右键拖动平移 · 触屏双指缩放和平移</p>
            <button type="button" className="min-h-9 rounded-lg px-2 font-semibold text-[#46563e] hover:bg-[#e4e7dc]" onClick={() => setSelection((current) => ({ floorId, id: authored?.id ?? "overview", nonce: current.nonce + 1 }))}>恢复当前机位</button>
          </div>
          {actualEvidence&&<textarea aria-label="当前实际场景JSON" readOnly value={actualEvidence} className="fixed top-40 left-3 z-50 h-28 w-[min(900px,calc(100vw-24px))] border bg-white text-xs"/>}
        </section>

        <aside style={b1Review||evidence?{display:'none'}:undefined} className="flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-[#d8d8cd] bg-[#faf8f2]">
          <div className="border-b border-[#e3e1d7] px-4 py-4">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#858c77]">SPACE & FURNITURE</p>
            <h2 className="mt-1 text-base font-semibold">{modelPreviewLabels[floorId].subtitle}</h2>
            <p className="mt-2 text-xs leading-5 text-[#818575]">选择机位看细节，随时回到总览。机位切换后仍可拖动观察。</p>
          </div>
          <nav aria-label="设计机位" className="grid gap-1.5 p-3 sm:grid-cols-2 lg:min-h-0 lg:flex-1 lg:grid-cols-1 lg:overflow-y-auto lg:content-start">
            {cameras.map((view, index) => <button key={view.id} type="button" aria-pressed={authored?.id === view.id} onClick={() => selectView(view.id)} className={`flex min-h-14 items-start gap-3 rounded-xl border px-3 py-3 text-left transition ${authored?.id === view.id ? "border-[#a8b39b] bg-[#e7ecdf] text-[#364c30]" : "border-transparent text-[#66705d] hover:border-[#d9ddcf] hover:bg-[#f0f1e8]"}`} data-model-camera={view.id}>
              <span className="pt-0.5 text-xs tabular-nums text-[#969f86]">{String(index + 1).padStart(2, "0")}</span><span className="text-xs leading-5">{modelPreviewCameraLabel(view)}</span>
            </button>)}
          </nav>
          <div className="shrink-0 border-t border-[#e3e1d7] px-4 py-3 text-[11px] leading-5 text-[#858575]">
            <p>当前模型 · 家具与空间方案讨论</p>
            <p>默认流畅预览；精细档拖动时降低采样，松手恢复。家具和材质不切换。</p>
            {floorId === "YARD" && <p className="mt-1">院界与18件庭院家具已按当前共享轴界刚移；11个灯点的跟随规则已按模型现位置校正，储物柜排水草案移到柜前150毫米。上述是模型推定校正，现场管线、回路、排水接驳仍待核。采光线框构造未采用；颜色与炉形为参考，产品及施工接口待定。</p>}
            <p>建筑尺寸待正式图纸校核。</p>
          </div>
        </aside>
      </div>
    </main>
  );
}
