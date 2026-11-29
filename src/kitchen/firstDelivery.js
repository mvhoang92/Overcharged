import illustration from '../../docs/concepts/generated/v2-first-delivery.svg?raw';

const kitchen = document.querySelector('#kitchen');
kitchen.insertAdjacentHTML('afterbegin', illustration);
const svg = kitchen.querySelector('svg');
svg.setAttribute('aria-hidden', 'true');
const get = id => kitchen.querySelector(`#${id}`);
const cook = get('cook'), carton = get('carton'), courier = get('courier');
const target = get('target'), hand = get('hand'), stick = get('stick');
const reduceMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;
const steps = [
  { label:'Múc trứng', x:252, y:414, width:118, height:70, stand:[252,568] },
  { label:'Đặt trứng lên bánh mì', x:145, y:422, width:105, height:82, stand:[145,568] },
  { label:'Nhấc hộp bánh mì', x:145, y:422, width:105, height:82, stand:[145,568] },
  { label:'Giao bánh mì cho tài xế', x:215, y:291, width:162, height:58, stand:[215,346] },
];
const halo = document.createElementNS(svg.namespaceURI, 'ellipse');
halo.id = 'halo';
svg.append(halo);
const egg = get('cooked-egg');
const steam = get('steam');
// The original box stays in the SVG as the single source for both poses.
const tray = document.createElementNS(svg.namespaceURI, 'g');
tray.setAttribute('transform','translate(226 589) scale(.68) translate(-145 -422)');
cook.append(tray);
const chef = { x:254, y:576 };
let step = 0, route = [], requestOnArrival = false, phase = 0;
const keys = new Set();
const thumb = {x:0,y:0};
const knob = svg.querySelector('circle[cx="87"][cy="884"]');
function guide() {
  const goal = steps[step];
  if (!goal) return;
  const {x,y,width,height,label} = goal;
  target.style.cssText = `left:${(x-width/2)/540*100}%;top:${(y-height/2)/960*100}%;width:${width/540*100}%;height:${height/960*100}%`;
  target.setAttribute('aria-label',label);
  get('announcement').textContent = label;
  for (const [key,value] of Object.entries({cx:x,cy:y,rx:width/2,ry:height/2})) halo.setAttribute(key,value);
}
function interact() {
  const goal = steps[step];
  if (!goal || Math.hypot(chef.x-goal.stand[0],chef.y-goal.stand[1]) > 74) return;
  route = [];
  if (step === 0) {
    cook.append(egg);
    egg.setAttribute('transform','translate(223 584) scale(.59)');
    steam.style.display='none';
  } else if (step === 1) {
    carton.append(egg);
    egg.setAttribute('transform','translate(145 418) scale(.50 .41)');
  } else if (step === 2) {
    tray.append(carton);
  } else {
    carton.style.display='none';
    target.hidden=true;
    halo.style.display='none';
    courier.classList.add('leaving');
    get('announcement').textContent='Chuyến đầu thành công';
    setTimeout(() => location.assign('./docs/concepts/bep-xanh-preview.html?shift=1'), reduceMotion ? 350 : 1050);
  }
  step++;
  guide();
}
function walkToGoal() {
  if (!steps[step]) return;
  const [x,y] = steps[step].stand;
  // Round either end of the kitchen island, including from its side aisle.
  route = [];
  const lane = chef.x < 215 ? 42 : 432;
  if (Math.min(y,chef.y) < 551 && Math.max(y,chef.y) > 386) {
    const aisle = chef.y >= 551 ? 577 : chef.y <= 386 ? 351 : chef.y;
    route.push([lane,aisle],[lane,y]);
  }
  route.push([x,y]);
  requestOnArrival=true;
}
target.addEventListener('click',walkToGoal);
hand.addEventListener('click',interact);
let pointer = null, origin;
function resetStick() {
  pointer=null; thumb.x=thumb.y=0; knob.removeAttribute('transform');
}
stick.onpointerdown=e=>{
  if (pointer!==null) return;
  pointer=e.pointerId; origin=[e.clientX,e.clientY];stick.setPointerCapture(pointer);
};
stick.onpointermove=e=>{
  if (pointer!==e.pointerId) return;
  const x=e.clientX-origin[0], y=e.clientY-origin[1];
  const norm=Math.max(Math.hypot(x,y),stick.clientWidth*.32);
  thumb.x=x/norm;thumb.y=y/norm;
  knob.setAttribute('transform',`translate(${26*thumb.x} ${26*thumb.y})`);
};
stick.onlostpointercapture=resetStick;
const movement=['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
window.addEventListener('keydown',e=>{
  if(movement.includes(e.code)){e.preventDefault();keys.add(e.code);}
  if(e.code==='Space' && e.target!==target){e.preventDefault();if(!e.repeat)interact();}
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();resetStick();});
function free(x,y) {
  return x>=24 && x<=514 && y>=332 && y<=780 && !(x>56 && x<403 && y>386 && y<551);
}
let last;
function frame(now) {
  const dt=Math.min(.05,(now-(last??now))/1000);last=now;
  let dx=thumb.x+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  let dy=thumb.y+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
  let speed=275*dt;
  if(dx||dy){route=[];requestOnArrival=false;}
  else if(route.length){
    dx=route[0][0]-chef.x;dy=route[0][1]-chef.y;
    const distance=Math.hypot(dx,dy);
    if(distance<1){route.shift();if(!route.length&&requestOnArrival){requestOnArrival=false;interact();}}
    else {dx/=distance;dy/=distance;speed=Math.min(speed,distance);}
  }
  const norm=Math.max(1,Math.hypot(dx,dy));
  const x=chef.x+dx/norm*speed,y=chef.y+dy/norm*speed;
  if(free(x,chef.y))chef.x=x;
  if(free(chef.x,y))chef.y=y;
  phase+=(Math.abs(dx)+Math.abs(dy))?dt*13:0;
  const bob=(!reduceMotion && (dx||dy))?Math.abs(Math.sin(phase))*3:0;
  cook.setAttribute('transform',`translate(${chef.x-287} ${chef.y-664-bob})`);
  // Behind the island, draw the worktop in front of the chef.
  const island = get('skillet').parentElement;
  if(chef.y<410 && cook.nextElementSibling!==island) island.before(cook);
  else if(chef.y>=410 && island.nextElementSibling!==cook) island.after(cook);
  if(step<steps.length)requestAnimationFrame(frame);
}
guide();requestAnimationFrame(frame);
