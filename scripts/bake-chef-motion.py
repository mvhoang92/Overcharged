"""Bake the selected arcade SVG poses. Requires Pillow and GdkPixbuf's SVG loader."""
from copy import deepcopy
import json
from zipfile import ZipFile, ZIP_DEFLATED
from math import pi, sin
from pathlib import Path
from xml.etree import ElementTree as ET

import gi
gi.require_version("GdkPixbuf", "2.0")
from gi.repository import GdkPixbuf
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'docs/concepts/generated/arcade-selected'
OUTPUT = ROOT / 'public/chef-motion'
NS = '{http://www.w3.org/2000/svg}'
ET.register_namespace('', NS[1:-1])
# Logical frame includes a small overscan for the throwing/chopping hands.
WIDTH, HEIGHT, SCALE = 84, 98, 2
CLIPS = {
    'idle': (12, 2.4, True), 'walk': (12, .54, True),
    'hold': (12, 2.4, True), 'carry': (12, .64, True),
    'chop': (9, .34, False), 'throw': (8, .27, False),
    'dash': (8, .22, False),
}


def group(parent, transform):
    return ET.SubElement(parent, NS+'g', transform=transform)


def stamp(parent, elements):
    parent.extend(deepcopy(node) for node in elements)


def keyframe(values, t):
    """Smoothly interpolate key poses, keeping the end poses exact."""
    u = t*(len(values)-1)
    i = min(int(u), len(values)-2)
    f = u-i
    return values[i] + (values[i+1]-values[i])*(f*f*(3-2*f))


def draw(who, pose, clip, i):
    count, _, loop = CLIPS[clip]
    t = i/(count if loop else count-1)
    wave = sin(2*pi*t)
    walking = clip in ('walk','carry','dash')
    load = clip in ('hold','carry')
    stride = (4.6 if clip=='dash' else 3.5 if load else 4.2) if walking else 0
    lift = abs(wave)
    bob = -2.3*lift if walking else -.85*wave
    lean = -2.1 if walking else .75*wave
    arm = -24*wave if walking else 2.8*wave
    head = 1.2*wave
    if clip=='chop':
        arm=keyframe((-12,40,96,9,-21,-12),t)
        bob=keyframe((0,-1,-2,1.6,1,0),t)
        lean=keyframe((0,1,3,-5,-2,0),t)
        head=-lean*.4
    if clip=='throw':
        arm=keyframe((110,91,47,11,0),t)
        lean=keyframe((-9,-6,-2,1,0),t)
        bob=keyframe((-1.5,-.8,.8,.6,0),t)
    if clip=='dash':
        lean=keyframe((-3,-13,-13,-8,-2),t)
        bob=-2-lift
    doc=ET.Element(NS+'svg',width=str(WIDTH*SCALE),height=str(HEIGHT*SCALE),
                   viewBox=f'0 0 {WIDTH} {HEIGHT}',attrib={'stroke-linejoin':'round','stroke-linecap':'round'})
    root=group(doc,'translate(9 12) scale(.95)')
    nodes=list(pose)
    for leg,boot in enumerate(nodes[:2]):
        step=wave*(1 if leg==0 else -1)
        foot=group(root,f'translate({step*stride:.3f} {-max(0,step)*stride:.3f})')
        stamp(foot,[boot])
    body=group(root,f'translate(0 {bob:.3f}) rotate({lean:.3f} 35 67)')
    stamp(body,nodes[2:5])
    face=group(body,f'rotate({head:.3f} 35 45)')
    for index,node in enumerate(nodes[5:-4],start=5):
        part=deepcopy(node)
        if who=='na' and index==5:
            part.set('transform',f'rotate({4*sin(2*pi*t-.5) if walking else 1.2*wave:.3f} 53 21)')
        if clip in ('idle','hold') and i==9 and part.get('fill') in ('#352f39','#fff5d8') and part.tag==NS+'ellipse':
            if part.get('fill')=='#fff5d8':continue
            part.set('ry','.65')
        face.append(part)
    if load:
        # Held food is drawn separately, so these hands work with any payload.
        for x in [22,44]:
            ET.SubElement(body,NS+'path',d=f'M{x-2} 48q-4 3-4 8l5 5 4-4-1-7z',
                          fill='#298c86' if who=='ti' else '#e78168',stroke='#352f39',attrib={'stroke-width':'1.5'})
            ET.SubElement(body,NS+'ellipse',cx=str(x),cy='59',rx='3.7',ry='3.2',
                          fill='#ffc899',stroke='#352f39',attrib={'stroke-width':'1.2'})
    else:
        for left,angle,parts in [(True,arm,nodes[-4:-2]),(False,-arm if walking else -arm*.28,nodes[-2:])]:
            # Positive screen-space rotation brings the front hand toward the left.
            hinge=group(body,f'rotate({angle:.3f} {21 if left else 46} 48)')
            if left and clip=='chop':
                ET.SubElement(hinge,NS+'path',d='m16 57-5 2-8-2 1 7 9 2 5-6z',fill='#c2d4ce',stroke='#374745',attrib={'stroke-width':'1.4'})
            stamp(hinge,parts)
    loader=GdkPixbuf.PixbufLoader.new_with_type('svg')
    loader.write(ET.tostring(doc));loader.close()
    pix=loader.get_pixbuf()
    return Image.frombytes('RGBA',(pix.get_width(),pix.get_height()),pix.get_pixels(),'raw','RGBA',pix.get_rowstride())


def bake():
    OUTPUT.mkdir(exist_ok=True)
    manifest={'size':[WIDTH,HEIGHT],'scale':SCALE,'feet':[41,87],'hands':[41,64],
              'clips':{key:{'row':r,'frames':n,'seconds':s,'loop':loop} for r,(key,(n,s,loop)) in enumerate(CLIPS.items())}}
    for who in ('ti','na'):
        pose=ET.parse(SOURCE/f'{who}_idle.svg').getroot()[0]
        sheet=Image.new('RGBA',(12*WIDTH*SCALE,len(CLIPS)*HEIGHT*SCALE))
        for row,(key,(count,_,_)) in enumerate(CLIPS.items()):
            for i in range(count):
                frame=draw(who,pose,key,i)
                x,y,right,bottom=frame.getbbox()
                assert x>0 and y>0 and right<frame.width and bottom<frame.height,(who,key,i)
                sheet.paste(frame,(i*frame.width,row*frame.height))
        sheet.save(OUTPUT/f'{who}.png',optimize=True)
    (OUTPUT/'clips.json').write_text(json.dumps(manifest,indent=2)+'\n')
    with ZipFile(OUTPUT/'chef-motion.zip','w',ZIP_DEFLATED) as pack:
        for name in ('ti.png','na.png','clips.json','player.js'):
            pack.write(OUTPUT/name,name)


if __name__=='__main__':
    bake()
