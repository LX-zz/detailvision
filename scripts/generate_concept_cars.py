"""Generate 3 distinct original CC0-ish procedural concept car GLB assets for offline demo.
These are NOT branded cars or scans of existing vehicles. Requires trimesh/numpy.
"""
from pathlib import Path
import math
import numpy as np
import trimesh
from trimesh.visual.material import PBRMaterial

ROOT=Path(__file__).resolve().parents[1]/'public'/'models'
ROOT.mkdir(parents=True,exist_ok=True)

MAT={
 'body':PBRMaterial(name='body_wrap',baseColorFactor=[0.52,0.57,0.61,1],metallicFactor=.55,roughnessFactor=.22),
 'glass':PBRMaterial(name='dark_glass',baseColorFactor=[.06,.105,.15,1],metallicFactor=.42,roughnessFactor=.09),
 'rubber':PBRMaterial(name='rubber_black',baseColorFactor=[.045,.045,.055,1],metallicFactor=.02,roughnessFactor=.85),
 'rim':PBRMaterial(name='wheel_aluminum',baseColorFactor=[.57,.63,.66,1],metallicFactor=.95,roughnessFactor=.22),
 'trim':PBRMaterial(name='trim_dark',baseColorFactor=[.035,.04,.055,1],metallicFactor=.2,roughnessFactor=.4),
 'light':PBRMaterial(name='headlight_pearl',baseColorFactor=[.81,.87,.94,1],metallicFactor=.0,roughnessFactor=.12,emissiveFactor=[.35,.43,.50]),
 'rear':PBRMaterial(name='red_light',baseColorFactor=[.57,.018,.028,1],metallicFactor=.18,roughnessFactor=.14,emissiveFactor=[.30,.0,.0]),
}

def add(scene,mesh,name,kind):
 mesh.visual=trimesh.visual.TextureVisuals(material=MAT[kind])
 scene.add_geometry(mesh,node_name=name,geom_name=name)

def box(scene,name,ext,pos,kind,transform=None):
 mesh=trimesh.creation.box(extents=ext)
 if transform is not None:mesh.apply_transform(transform)
 mesh.apply_translation(pos)
 add(scene,mesh,name,kind)

def panel_loft(scene,name,stations,ring_count,kind):
 # stations z,width,cy,ry; cross section closed ellipse
 vert=[];face=[]
 for z,w,cy,ry in stations:
  for j in range(ring_count):
   t=2*math.pi*j/ring_count
   # shoulder for bold automotive curvature
   x=w*math.cos(t)
   y=cy+ry*math.sin(t)
   vert.append([x,y,z])
 for i in range(len(stations)-1):
  for j in range(ring_count):
   a=i*ring_count+j;b=i*ring_count+(j+1)%ring_count
   c=(i+1)*ring_count+j;d=(i+1)*ring_count+(j+1)%ring_count
   face.extend([[a,c,b],[b,c,d]])
 for k in range(1,ring_count-1):
  face.extend([[0,k,k+1],[(len(stations)-1)*ring_count,(len(stations)-1)*ring_count+k+1,(len(stations)-1)*ring_count+k]])
 mesh=trimesh.Trimesh(vertices=np.array(vert),faces=np.array(face),process=False)
 add(scene,mesh,name,kind)

def tyre(scene,kind,x,z,radius,tag):
 # cylinder axis along X
 transform=trimesh.transformations.rotation_matrix(math.pi/2,[0,1,0])
 tire=trimesh.creation.cylinder(radius=radius,height=.23,sections=64)
 tire.apply_transform(transform);tire.apply_translation([x,.44,z]);add(scene,tire,f'{tag}_tire','rubber')
 sign=1 if x>0 else -1
 outer_x=x+sign*.13
 rim=trimesh.creation.cylinder(radius=radius*.73,height=.020,sections=64)
 rim.apply_transform(transform);rim.apply_translation([outer_x,.44,z]);add(scene,rim,f'{tag}_rim','rim')
 hub=trimesh.creation.cylinder(radius=radius*.15,height=.025,sections=40)
 hub.apply_transform(transform);hub.apply_translation([outer_x+sign*.019,.44,z]);add(scene,hub,f'{tag}_hub','trim')
 # spokes in Y/Z plane
 for i in range(10):
  angle=2*math.pi*i/10
  segment=trimesh.creation.box(extents=[.029,radius*.53,radius*.072])
  seg_transform=trimesh.transformations.rotation_matrix(angle,[1,0,0]);segment.apply_transform(seg_transform)
  segment.apply_translation([outer_x+sign*.035,.44+math.cos(angle)*radius*.31,z+math.sin(angle)*radius*.31])
  add(scene,segment,f'{tag}_spoke_{i}','rim')

def car(name,L,W,H,wheel_radius,wheelbase,style):
 s=trimesh.Scene()
 # body: 28 smooth sectional rings, 64 round edges
 sections=[]
 for i in range(36):
  v=i/35;z=(-.51+1.02*v)*L
  p=abs((v-.5)*2)
  w=W/2*(1-.09*p**3)
  if style=='hypercar':center=.71;radius=.34
  elif style=='wedge':center=.73;radius=.36
  else:center=.93;radius=.50
  sections.append((z,w,center,radius))
 panel_loft(s,'body_main_panel',sections,64,'body')
 # roof cabin: gradual front slopes + rear windshield, distinct silhouettes
 if style=='hypercar':
  z_st=[(-.26*L,.54,.99,.028),(-.21*L,.70,1.10,.10),(-.105*L,.76,1.31,.25),(.10*L,.76,1.31,.25),(.28*L,.59,1.12,.08)]
 elif style=='wedge':
  z_st=[(-.28*L,.61,1.02,.04),(-.11*L,.70,1.26,.20),(.13*L,.71,1.31,.19),(.30*L,.49,1.08,.04)]
 else:
  z_st=[(-.37*L,.75,1.28,.05),(-.25*L,.81,1.60,.39),(.17*L,.83,1.66,.35),(.34*L,.71,1.26,.05)]
 panel_loft(s,'glass_front_side_canopy',z_st,48,'glass')
 # roof strip (metal)
 roofmax=1.6 if style!='rally' else 2.0
 box(s,'body_roof',[(W*.57),.048,L*.21], [0,roofmax-.05,0],'body')
 for i,z in enumerate([-.31*L,.31*L]):
  for sign in (-1,1):
   x=sign*(W/2-.06)
   tyre(s,style,x,z,wheel_radius,f'{name}_{i}_{sign}')
 # front detailing at +Z: front LED segments, grille and lower intake
 end=.515*L
 box(s,'front_grille',[W*.39,.19,.035],[0,.70,end],'trim')
 box(s,'front_bumper_air',[W*.54,.08,.04],[0,.46,end],'trim')
 for side in (-1,1):
  box(s,f'headlight_{side}',[W*.24,.06,.055],[side*W*.33,.93,end],'light')
  box(s,f'rear_lamp_{side}',[W*.28,.08,.06],[side*W*.32,.94,-end],'rear')
  # rocker panel
  box(s,f'side_skirt_{side}',[.055,.065,L*.52],[side*W*.49,.35,0],'trim')
 if style=='hypercar':
  box(s,'rear_wing',[W*.78,.065,.19],[0,1.25,-.44*L],'body')
  for side in (-1,1):box(s,f'wing_stand_{side}',[.04,.31,.05],[side*W*.27,1.12,-.44*L],'trim')
 elif style=='wedge':
  box(s,'rear_lip',[W*.78,.065,.13],[0,1.1,-.465*L],'body')
 else:
  box(s,'roof_rails_left',[.06,.07,L*.45],[-W*.31,2.0,0],'rim')
  box(s,'roof_rails_right',[.06,.07,L*.45],[W*.31,2.0,0],'rim')
 # center painted hood sweep
 box(s,'body_front_trim',[W*.56,.017,L*.19],[0,1.04,L*.35],'body')
 f=ROOT/f'{name}.glb'
 f.write_bytes(s.export(file_type='glb'))
 print(name,f.stat().st_size,'geometries',len(s.geometry))

car('hypercar',4.70,2.05,1.55,.47,3.0,'hypercar')
car('wedge',4.42,1.93,1.49,.45,2.8,'wedge')
car('rally',4.63,2.10,2.07,.51,3.05,'rally')
