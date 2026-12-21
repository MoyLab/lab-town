/* Character commands are browser-session state; public intent is stored separately. */
(function (root) {
  "use strict";
  const SPEED = 2.1, EPS = 1e-7, MAX_AGE = 30 * 86400000;
  const copy = value => JSON.parse(JSON.stringify(value));
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const xy = pose => [pose.x, pose.y];
  const same = (a, b) => distance(a, b) < EPS;
  const failure = (code, message) => ({ok: false, error: {code, message}});
  const key = point => point.slice(0, 2).map(n => n.toFixed(7)).join(",");
  const direction = (a, b) => Math.abs(b[0]-a[0]) > Math.abs(b[1]-a[1])
    ? (b[0]<a[0] ? "left" : "right") : (b[1]<a[1] ? "up" : "down");
  function project(point, a, b) {
    const dx=b[0]-a[0], dy=b[1]-a[1], length=dx*dx+dy*dy;
    const t=length ? Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/length)) : 0;
    return {point:[a[0]+t*dx,a[1]+t*dy],t};
  }
  function segments(path, closed=false) {
    return path.flatMap((a,i) => {
      const b=path[i+1] || (closed ? path[0] : null);
      return b && !same(a,b) ? [[a,b]] : [];
    });
  }
  function nearest(point, path, closed=false) {
    let best=null, phase=0;
    for(let i=0;i<path.length;i++) {
      const a=path[i], b=path[i+1] || (closed ? path[0] : null);
      if(!b) break;
      const p=project(point,a,b), d=distance(point,p.point);
      if(!best || d<best.distance) best={...p,distance:d,phase:phase+(a[3]||0)+distance(a,p.point)/SPEED};
      phase+=(a[3]||0)+distance(a,b)/SPEED;
    }
    return best || (path[0] ? {point:path[0].slice(0,2),distance:distance(point,path[0]),phase:0} : null);
  }
  function sample(route, time) {
    const duration=route.reduce((sum,a,i)=>sum+(a[3]||0)+distance(a,route[(i+1)%route.length])/SPEED,0);
    if(!duration) return {x:route[0][0],y:route[0][1],direction:"down",moving:false,action:route[0][2]||null};
    let elapsed=((time%duration)+duration)%duration;
    for(let i=0;i<route.length;i++) {
      const a=route[i],b=route[(i+1)%route.length],hold=a[3]||0,travel=distance(a,b)/SPEED;
      if(elapsed<=hold+travel) {
        const moving=elapsed>hold && travel>0, p=moving ? (elapsed-hold)/travel : 0;
        return {x:a[0]+(b[0]-a[0])*p,y:a[1]+(b[1]-a[1])*p,direction:direction(a,b),moving,action:moving?null:a[2]||null};
      }
      elapsed-=hold+travel;
    }
  }
  // Split at crossings and collinear endpoints, then use the existing lanes as an undirected graph.
  function findPath(rawSegments, from, to) {
    if(same(from,to)) return [to.slice(0,2)];
    const candidates=rawSegments.map(([a,b])=>({a,b,points:[a,b]}));
    if(!candidates.length) return null;
    let attachment=null;
    for(const edge of candidates) {
      const p=project(from,edge.a,edge.b), d=distance(from,p.point);
      if(!attachment || d<attachment.distance) attachment={edge,point:p.point,distance:d};
    }
    // A riding seat or cafe queue may sit a short step outside the road centerline.
    if(attachment.distance>3) return null;
    attachment.edge.points.push(attachment.point);
    for(const edge of candidates) if(distance(to,project(to,edge.a,edge.b).point)<EPS) edge.points.push(to);
    for(let i=0;i<candidates.length;i++) for(let j=i+1;j<candidates.length;j++) {
      const a=candidates[i],b=candidates[j];
      const rx=a.b[0]-a.a[0],ry=a.b[1]-a.a[1],sx=b.b[0]-b.a[0],sy=b.b[1]-b.a[1];
      const cross=rx*sy-ry*sx, qx=b.a[0]-a.a[0],qy=b.a[1]-a.a[1];
      if(Math.abs(cross)>EPS) {
        const t=(qx*sy-qy*sx)/cross,u=(qx*ry-qy*rx)/cross;
        if(t>=-EPS&&t<=1+EPS&&u>=-EPS&&u<=1+EPS) {
          const point=[a.a[0]+t*rx,a.a[1]+t*ry];a.points.push(point);b.points.push(point);
        }
      } else {
        for(const point of [a.a,a.b]) if(distance(point,project(point,b.a,b.b).point)<EPS)b.points.push(point);
        for(const point of [b.a,b.b]) if(distance(point,project(point,a.a,a.b).point)<EPS)a.points.push(point);
      }
    }
    const graph=new Map(),points=new Map();
    const connect=(a,b)=>{
      const ka=key(a),kb=key(b);points.set(ka,a.slice(0,2));points.set(kb,b.slice(0,2));
      if(!graph.has(ka))graph.set(ka,new Map());if(!graph.has(kb))graph.set(kb,new Map());
      graph.get(ka).set(kb,distance(a,b));graph.get(kb).set(ka,distance(a,b));
    };
    for(const edge of candidates) {
      edge.points.sort((a,b)=>distance(a,edge.a)-distance(b,edge.a));
      for(let i=1;i<edge.points.length;i++)connect(edge.points[i-1],edge.points[i]);
    }
    connect(from,attachment.point);
    const start=key(from),end=key(to),cost=new Map([[start,0]]),previous=new Map(),pending=new Set([start]);
    while(pending.size) {
      let current;for(const node of pending)if(current===undefined||cost.get(node)<cost.get(current))current=node;
      pending.delete(current);if(current===end)break;
      for(const [next,length] of graph.get(current)||[]) {
        const value=cost.get(current)+length;
        if(value<(cost.get(next)??Infinity)) {cost.set(next,value);previous.set(next,current);pending.add(next);}
      }
    }
    if(!cost.has(end))return null;
    const path=[];for(let node=end;node!==start;node=previous.get(node))path.unshift(points.get(node));
    return path;
  }
  function create(options={}) {
    const members=options.members||[], destinations=new Map(), states=new Map(), operations=new Map();
    const clock=options.now||Date.now, requestRender=options.requestRender||(()=>{});
    const extraPaths=options.paths||[];
    let serial=0, time=0, updating=false;
    const redraw=()=>{if(!updating)requestRender();};
    const getMember=role=>members.find(member=>member.role===role);
    function stateFor(member) {
      if(!states.has(member.role))states.set(member.role,{pose:null,control:null,operationId:null,initialized:false,legacy:null,offset:null,lastTime:time});
      return states.get(member.role);
    }
    function registerDestination(destination) {
      if(!destination||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(destination.id)||typeof destination.label!=="string"||!destination.label.trim())throw new Error("Invalid destination identity.");
      for(const field of ["approach","roamRoute"])if(!Array.isArray(destination[field])||!destination[field].length||!destination[field].every(p=>Array.isArray(p)&&(p.length===2||p.length===4)&&p.slice(0,2).every(Number.isFinite)&&(p[2]===undefined||p[2]===null||typeof p[2]==="string")&&(p[3]===undefined||(Number.isFinite(p[3])&&p[3]>=0))))throw new Error("Invalid destination path.");
      destinations.set(destination.id,copy(destination));
    }
    for(const destination of options.destinations||[])registerDestination(destination);
    function network() {
      const result=extraPaths.flatMap(path=>segments(path,true));
      for(const d of destinations.values())result.push(...segments([...d.approach,d.roamRoute[0]]),...segments(d.roamRoute,true));
      for(const s of states.values()) {
        if(s.legacy?.route)result.push(...segments(s.legacy.route,true));
        // A withdrawn destination remains a road out for characters already there.
        if(s.control?.escapeSegments)result.push(...s.control.escapeSegments);
      }
      // Sitting positions are short boarding spurs, never a direct cross-map shortcut.
      for(const state of states.values()) if(state.legacy?.riding && state.legacy.actual) {
        const point=xy(state.legacy.actual), candidates=result.map(([a,b])=>project(point,a,b).point);
        candidates.sort((a,b)=>distance(a,point)-distance(b,point));
        if(candidates[0]&&distance(candidates[0],point)<=3)result.push([point,candidates[0]]);
      }
      return result;
    }
    function snapshot(member) {
      const state=stateFor(member), control=state.control?.mode==="explicit"?state.control:null;
      const visiblePose = state.visit?.pose || state.preview?.pose || state.pose;
      return {role:member.role,name:member.name,activities:member.activities.filter(a=>Date.parse(a.expiresAt)||typeof a.expiresAt==="number").filter(a=>+new Date(a.expiresAt)>clock()).map(a=>({kind:a.kind,expiresAt:new Date(a.expiresAt).toISOString().replace(".000Z","Z"),...(a.projectId?{projectId:a.projectId}:{})})),position:visiblePose?{...visiblePose}:null,
        ...(state.preview ? {previewMode: state.preview.member.poseAnimation} : {}),
        ...(state.visit ? {regionId:state.visit.id} : {}),
        destinationId:control?.destinationId||null,behavior:state.visit?.behavior||control?.behavior||"auto",operationId:state.operationId};
    }
    function receipt(role,action,state="completed",detail={}) {
      const operation={id:`character-${++serial}`,role,action,state,...detail};operations.set(operation.id,operation);stateFor(getMember(role)).operationId=operation.id;return operation;
    }
    function cancelMoving(state,reason) {
      const operation=operations.get(state.control?.operationId);
      if(operation?.state==="moving"){operation.state="cancelled";operation.reason=reason;}
    }
    function release(state,reason) {
      cancelMoving(state,reason);
      const legacy=state.legacy, target=legacy?.riding && legacy.actual ? {point:xy(legacy.actual),phase:null} : legacy?.route&&state.pose?nearest(xy(state.pose),legacy.route,true):null;
      state.suppressCoffee=true;
      const path=target?findPath(network(),xy(state.pose),target.point):null;
      const escapeSegments=state.control?.escapeSegments;
      state.control=path?{mode:"rejoining",path,index:0,targetPhase:target.phase,routeKey:JSON.stringify(legacy.route),riding:legacy.riding,rideTarget:legacy.riding?target.point:null,escapeSegments}:null;
      if(state.pose)state.pose={...state.pose,moving:false,action:null};
    }
    // Region routes are local to the atlas. Keep the town's road graph and
    // the coordinates used to leave the square independent of those routes.
    function visitRegion(role,id,route) {
      const member=getMember(role);
      if(!member || !route.length)return;
      const state=stateFor(member);
      cancelMoving(state,"teleported");
      state.control=null;
      state.operationId=null;
      const square=destinations.get("town-square")?.roamRoute[0];
      if(square)state.pose={x:square[0],y:square[1],direction:"down",moving:false,action:null};
      state.visit={id,route,elapsed:0,behavior:"roam",pose:sample(route,0)};
      state.lastTime=time;
    }
    function regionEntry(state,entry,dt) {
      const visit=state.visit;
      if(!state.preview && visit.behavior==="roam")visit.elapsed+=dt;
      const pose=sample(visit.route,visit.elapsed);
      if(state.preview || visit.behavior==="stay")pose.moving=false;
      if(state.preview)pose.direction=state.preview.pose.direction;
      visit.pose=pose;
      const member=state.preview?.member || {...entry.member,travel:false};
      return {member,pose};
    }
    function expiry(value,required=false) {
      if(value===undefined)return required?failure("INVALID_EXPIRY","请提供 UTC 到期时间。"):null;
      if(typeof value!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value))return failure("INVALID_EXPIRY","到期时间必须是 UTC 秒精度时间。");
      const parsed=Date.parse(value);
      if(!Number.isFinite(parsed)||new Date(parsed).toISOString().replace(".000Z","Z")!==value||parsed<=clock()||parsed>clock()+MAX_AGE)return failure("INVALID_EXPIRY","到期时间必须在未来 30 天内。");
      return null;
    }
    const allowed={set_activity:["action","kind","expiresAt","projectId"],clear_activity:["action","kind"],move_to:["action","destinationId","behavior","expiresAt"],set_behavior:["action","behavior"],return_home:["action","behavior","expiresAt"],cancel:["action"]};
    function execute(role,command) {
      const member=getMember(role);if(!member)return failure("UNKNOWN_CHARACTER","找不到这个角色。");
      if(!command||typeof command!=="object"||Array.isArray(command)||typeof command.action!=="string"||!Object.hasOwn(allowed,command.action)||Object.keys(command).some(k=>!allowed[command.action].includes(k)))return failure("INVALID_COMMAND","动作或参数不受支持。");
      const state=stateFor(member), action=command.action;
      if(command.behavior!==undefined&&!['stay','roam'].includes(command.behavior))return failure("INVALID_BEHAVIOR","行为只能是 stay 或 roam。");
      const expiration=expiry(command.expiresAt,action==="set_activity");if(expiration)return expiration;
      if(action==="set_activity"||action==="clear_activity") {
        if((action==="set_activity"||command.kind!==undefined)&&!['study','writing','project','travel'].includes(command.kind))return failure("INVALID_ACTIVITY","不支持此活动。");
        if(command.projectId!==undefined&&(command.kind!=="project"||typeof command.projectId!=="string"||!destinations.has(`project-${command.projectId}`)))return failure("UNKNOWN_PROJECT","项目必须是当前可用的公开项目。");
        member.activities=member.activities.filter(a=>command.kind!==undefined&&a.kind!==command.kind);
        if(action==="set_activity")member.activities.push({kind:command.kind,expiresAt:Date.parse(command.expiresAt),...(command.projectId?{projectId:command.projectId}:{})});
        const operation=receipt(role,action);redraw();return {ok:true,operation:copy(operation)};
      }
      if(action==="cancel") {
        if(state.visit || state.control?.mode==="explicit") {
          state.visit=null;
          release(state,"cancelled");
        }
        const operation=receipt(role,action);redraw();return {ok:true,operation:copy(operation)};
      }
      if(action==="set_behavior") {
        if(!command.behavior)return failure("INVALID_BEHAVIOR","请指定行为。");
        if(state.visit) {
          state.visit.behavior=command.behavior;
          const operation=receipt(role,action);
          redraw();
          return {ok:true,operation:copy(operation)};
        }
        if(state.control?.mode!=="explicit"||(state.control.expiresAt&&state.control.expiresAt<=clock()))return failure("NO_PRESENCE","请先设置有效的目的地控制。");
        const control=state.control;
        if(command.behavior==="stay") {
          cancelMoving(state,"stopped");control.path=[];control.index=0;state.pose={...state.pose,moving:false,action:null};
        } else if(control.behavior!=="roam"&&!control.path.length) {
          const d=destinations.get(control.destinationId);
          if(!d)return failure("UNKNOWN_DESTINATION","目的地当前不可用。");
          const path=findPath(network(),xy(state.pose),d.roamRoute[0]);
          if(!path)return failure("UNREACHABLE_DESTINATION","当前道路无法到达目的地。");
          control.path=path;control.index=0;control.roamTime=0;
        }
        control.behavior=command.behavior;
        const operation=receipt(role,action);redraw();return {ok:true,operation:copy(operation)};
      }
      const destinationId=action==="return_home"?"town-square":command.destinationId, destination=destinations.get(destinationId);
      if(!destination)return failure("UNKNOWN_DESTINATION","目的地当前不可用。");
      if(!state.pose)return failure("CHARACTER_NOT_READY","角色尚未进入地图。");
      const start = state.visit ? state.pose : state.preview?.pose || state.pose;
      const path=findPath(network(),xy(start),destination.roamRoute[0]);
      if(!path)return failure("UNREACHABLE_DESTINATION","当前道路无法到达目的地。");
      // A new journey leaves the preview only after the route has been validated.
      if (state.preview) {
        state.pose = {...start};
        state.preview = null;
        options.endPreview?.(role);
      }
      state.visit=null;
      cancelMoving(state,"replaced");
      const operation=receipt(role,action,path.some(p=>!same(p,xy(state.pose)))?"moving":"completed",{destinationId});
      state.control={mode:"explicit",destinationId,behavior:command.behavior||"stay",expiresAt:command.expiresAt?Date.parse(command.expiresAt):null,path,index:0,roamTime:0,operationId:operation.id,
        escapeSegments:[...segments([xy(state.pose),...path]),...segments([...destination.approach,destination.roamRoute[0]]),...segments(destination.roamRoute,true)]};
      state.pose={...state.pose,moving:operation.state==="moving",action:null};
      redraw();return {ok:true,operation:copy(operation)};
    }
    function update(entries, seconds) {
      time=Number.isFinite(seconds)?seconds:time;
      updating=true;
      try { return entries.map(entry=>{
        const member=getMember(entry.member.role);if(!member)return entry;
        const state=stateFor(member), dt=Math.max(0,time-state.lastTime);state.lastTime=time;
        const actual=entry.pose||options.ridePose?.(entry.rideIndex);
        state.legacy={route:entry.route,routeTime:entry.routeTime??time,riding:entry.rideIndex!==undefined,actual};
        if(!state.pose&&actual)state.pose={...actual,moving:!!actual.moving,action:actual.action||null};
        if(!state.initialized&&state.pose) {
          state.initialized=true;
          const saved=member.presence;
          if(saved&&Date.parse(saved.expiresAt)>clock()) {
            const result=execute(member.role,{action:"move_to",...saved});
            if(!result.ok)receipt(member.role,"move_to","failed",{destinationId:saved.destinationId,error:result.error});
          }
        }
        state.preview = entry.preview || null;
        if(state.visit)return regionEntry(state,entry,dt);
        let control=state.control;
        // Activities can change or expire while we walk back. Rejoin the current
        // automatic route/seat, not the obsolete route captured by cancel.
        if(control?.mode==="rejoining" && (control.routeKey!==JSON.stringify(entry.route)
          || control.riding!==state.legacy.riding
          || (control.riding && actual && !same(control.rideTarget,xy(actual))))) {
          release(state,"automatic_route_changed");control=state.control;
        }
        if(control?.mode==="explicit"&&(control.expiresAt&&control.expiresAt<=clock())) {release(state,"expired");control=state.control;}
        if(control?.mode==="explicit"&&!destinations.has(control.destinationId)) {
          const operation=operations.get(control.operationId);if(operation){operation.state="failed";operation.error={code:"UNKNOWN_DESTINATION",message:"目的地已不可用。"};}
          release(state,"unavailable");control=state.control;
        }
        // Keep the real route and expiry clock, but spend no walking time in a pose preview.
        if (state.preview) return state.preview;
        if(!control) {if(actual)state.pose={...actual,moving:!!actual.moving,action:actual.action||null};return entry;}
        let remaining=dt, pose={...state.pose,moving:false,action:null};
        while(control.index<control.path.length) {
          const target=control.path[control.index],length=distance(xy(pose),target);
          if(length<EPS){control.index++;continue;}
          if(remaining<=0)break;
          const amount=Math.min(length,remaining*SPEED), ratio=amount/length, from=xy(pose);
          pose={x:from[0]+(target[0]-from[0])*ratio,y:from[1]+(target[1]-from[1])*ratio,direction:direction(from,target),moving:true,action:null};
          remaining-=amount/SPEED;if(amount>=length-EPS)control.index++;else break;
        }
        if(control.index>=control.path.length) {
          control.path=[];control.index=0;
          if(control.mode==="rejoining") {
            if(control.targetPhase!==null)state.offset={routeKey:control.routeKey,value:control.targetPhase-(entry.routeTime??time)};
            state.control=null;pose.moving=false;
          } else {
            const operation=operations.get(control.operationId);if(operation?.state==="moving")operation.state="completed";
            if(control.behavior==="roam") {control.roamTime+=remaining;pose=sample(destinations.get(control.destinationId).roamRoute,control.roamTime);}
            else pose.moving=false;
          }
        }
        state.pose=pose;
        return {...entry,member:{...entry.member,travel:false},pose,rideIndex:undefined};
      }); } finally { updating=false; }
    }
    const api={
      listCharacters:()=>({ok:true,characters:members.map(snapshot)}),
      listDestinations:()=>({ok:true,destinations:[...destinations.values()].map(({id,label})=>({id,label}))}),
      getCharacter:role=>getMember(role)?{ok:true,character:snapshot(getMember(role))}:failure("UNKNOWN_CHARACTER","找不到这个角色。"),
      execute,
      getOperation:id=>operations.has(id)?{ok:true,operation:copy(operations.get(id))}:failure("UNKNOWN_OPERATION","找不到这项操作。"),
    };
    return {api,update,visitRegion,registerDestination,useCoffee(role,elapsed){const state=states.get(role);if(state&&elapsed===null)state.suppressCoffee=false;return !state?.suppressCoffee;},removeDestination:id=>destinations.delete(id),timeFor(role,rawTime,route){const offset=states.get(role)?.offset;return rawTime+(offset?.routeKey===JSON.stringify(route)?offset.value:0);}};
  }
  root.TownCharacterControl={create};
})(globalThis);
