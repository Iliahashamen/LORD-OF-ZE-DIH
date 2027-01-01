class_name WebBridge
## Browser glue. Tells a trackpad from a mouse wheel: two fingers pan, a pinch zooms, a wheel notch zooms one step.
## Also keeps browser shortcuts from stealing game keys and reports the safe area of phones with a notch.

static var _cb: JavaScriptObject
static var _lozd: JavaScriptObject
static var _queue: Array = []
static var _field := false

const JS := """
(()=>{ if(window.lozd)return; const L=window.lozd={field:false,cb:null,pad:false,t:-1e9,safe:''};
const coarse=()=>matchMedia('(pointer:coarse)').matches;
const send=(k,x,y)=>{if(L.cb)L.cb(k,x,y)};
addEventListener('wheel',e=>{ e.preventDefault(); if(!L.field)return; e.stopImmediatePropagation();
 const px=e.deltaMode===0, ay=Math.abs(e.deltaY), wy=Math.abs(e.wheelDeltaY||0);
 if(e.ctrlKey&&px&&ay<50){ send(2,Math.exp(-Math.max(-12,Math.min(12,e.deltaY))*0.01),0); return }
 const notch=!px||(e.deltaX===0&&wy>0&&wy%120===0&&(Math.abs(ay*3-wy)>0.01||ay>=40));
 const now=performance.now(); if(now-L.t>250)L.pad=!notch; else if(px&&e.deltaX!==0&&(e.wheelDeltaX||0)%120!==0)L.pad=true; L.t=now;
 if(L.pad)send(1,e.deltaX/innerWidth,e.deltaY/innerWidth); else if(e.deltaY!==0)send(0,-Math.sign(e.deltaY),0);
},{capture:true,passive:false});
let g=1; for(const n of ['gesturestart','gesturechange','gestureend'])addEventListener(n,e=>{ e.preventDefault(); if(coarse()||!L.field)return;
 if(n==='gesturestart')g=1; else if(n==='gesturechange'){send(2,e.scale/g,0);g=e.scale} },{capture:true,passive:false});
addEventListener('keydown',e=>{ if(/^(F5|F9|Space|Tab|Arrow.*|Slash|Quote)$/.test(e.code)&&!/^(INPUT|TEXTAREA|BUTTON|A)$/.test(e.target.tagName||''))e.preventDefault() },{capture:true});
addEventListener('blur',()=>send(3,0,0)); document.addEventListener('visibilitychange',()=>{if(document.hidden)send(4,0,0)}); addEventListener('pagehide',()=>send(4,0,0));
const s=document.createElement('div'); s.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.append(s);
let soft=1; const pr=Object.getOwnPropertyDescriptor(window,'devicePixelRatio')||Object.getOwnPropertyDescriptor(Window.prototype,'devicePixelRatio');
L.sharp=k=>{ if(!pr||!pr.get)return; soft=k; Object.defineProperty(window,'devicePixelRatio',{configurable:true,get:()=>pr.get.call(window)*soft}); dispatchEvent(new Event('resize')) };
L.insets=()=>{const c=getComputedStyle(s),w=innerWidth; return [c.paddingLeft,c.paddingTop,c.paddingRight,c.paddingBottom].map(v=>parseFloat(v)/w).join(',')};
})()"""


static func install() -> void:
	_queue.clear()
	if not OS.has_feature("web") or _cb != null:
		return
	JavaScriptBridge.eval(JS, true)
	_cb = JavaScriptBridge.create_callback(func(a: Array) -> void: _queue.append(a))
	_lozd = JavaScriptBridge.get_interface("lozd")
	if _lozd != null:
		_lozd.cb = _cb


## True while the pointer is over the field, so wheel events go to the camera and not to a scrolling list.
static func set_field(on: bool) -> void:
	if on != _field and _lozd != null:
		_field = on
		_lozd.field = on


## [[kind, x, y], ...]  kind 0 wheel step, 1 two-finger pan (fractions of the window width), 2 pinch factor, 3 blur, 4 page hidden
static func take() -> Array:
	var q := _queue
	_queue = []
	return q


## Part of the screen's pixels that are really drawn, see Smooth.
static func set_sharpness(k: float) -> void:
	if _lozd != null:
		_lozd.sharp(k)


## Safe area as fractions of the window width: x left, y top, z right, w bottom.
static func insets() -> Vector4:
	if _lozd == null:
		return Vector4.ZERO
	var p := str(_lozd.insets()).split_floats(",")
	return Vector4(p[0], p[1], p[2], p[3]) if p.size() == 4 else Vector4.ZERO


## The main pointer of this device is a finger.
static func coarse() -> bool:
	return OS.has_feature("web") and bool(JavaScriptBridge.eval("matchMedia('(pointer:coarse)').matches", true))
