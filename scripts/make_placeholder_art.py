"""Original, replaceable low-resolution prototype sprites. No franchise assets."""
from PIL import Image, ImageDraw
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'public/assets/original'
out.mkdir(parents=True,exist_ok=True)
def img(n=32): return Image.new('RGBA',(n,n),(0,0,0,0))
def write(im,name):im.save(out/(name+'.png'),optimize=True)
def ellipse(d,b,fill,outline=None):d.ellipse(b,fill=fill,outline=outline)
ink='#58433c'
# Distinct original little restaurant visitors: shapes, palettes and accessories, not character replicas.
palette=[('#a4c7a6','#cce5cd'),('#e8af78','#f9d39d'),('#b6a8d8','#dcd0ed'),('#719eb8','#a5c7d9'),('#d3b77f','#f0dba4'),('#cd9690','#ecc0af')]
guests=['guest_shy','guest_friendly','guest_hungry','guest_regular','guest_quiet','guest_traveler']
for idx,(name,(base,light)) in enumerate(zip(guests,palette)):
 im=img();d=ImageDraw.Draw(im)
 ellipse(d,(5,26,26,30),'#00000025')
 # body and original silhouette
 d.rounded_rectangle((7,7,24,27),radius=6,fill=base,outline=ink,width=1)
 if idx in (0,4):
  d.polygon([(8,10),(6,6),(8,3),(12,5),(14,9)],fill=base,outline=ink)
  d.polygon([(20,8),(23,4),(26,5),(26,10),(23,13)],fill=base,outline=ink)
 elif idx==1:
  d.rectangle((9,4,22,9),fill=ink); d.rectangle((11,3,20,8),fill='#e1ce84');d.rectangle((9,8,23,9),fill='#a98743')
 elif idx==2:
  d.rounded_rectangle((8,3,12,9),radius=2,fill=base,outline=ink);d.rounded_rectangle((19,3,23,9),radius=2,fill=base,outline=ink)
 elif idx==3:
  d.polygon([(8,9),(12,3),(19,4),(25,10)],fill='#d9e7e3',outline=ink);d.rectangle((8,9,25,10),fill='#96afae')
 else:
  d.polygon([(9,9),(10,5),(21,4),(24,10)],fill='#ddc15e',outline=ink)
 ellipse(d,(10,10,21,24),light)
 d.rectangle((11,15,12,16),fill=ink);d.rectangle((19,15,20,16),fill=ink);d.point((16,19),fill=ink)
 d.rectangle((8,19,10,20),fill='#c97777');d.rectangle((21,19,23,20),fill='#c97777')
 d.rectangle((8,24,11,27),fill=base,outline=ink);d.rectangle((20,24,23,27),fill=base,outline=ink)
 if idx==4:d.rectangle((12,22,19,25),fill='#8e8c72')
 write(im,name)
# Original chef with white working cap
im=img();d=ImageDraw.Draw(im);d.rounded_rectangle((7,7,24,28),radius=5,fill='#dfab75',outline=ink);d.rectangle((7,18,24,27),fill='#f3ebde',outline=ink);d.rectangle((12,19,20,26),fill='#7faaa0');d.rounded_rectangle((6,5,25,11),radius=3,fill='#fff9ee',outline=ink);d.rectangle((11,14,12,15),fill=ink);d.rectangle((20,14,21,15),fill=ink);write(im,'chef')
# Ingredient icons
def noodle(name,color,thick):
 im=img();d=ImageDraw.Draw(im)
 d.rounded_rectangle((3,6,28,27),radius=4,fill='#dbc892',outline=ink)
 for y in range(9,27,3 if thick else 2):
  d.line([(6,y),(10,y-1),(14,y+1),(19,y-1),(25,y)],fill=color,width=2 if thick else 1)
 write(im,name)
noodle('noodle_thin','#f7e7a0',False);noodle('noodle_medium','#efd07d',True)
for name,col,hi in [('broth_shoyu','#925a32','#b9723d'),('broth_shio','#e4c480','#f7dfa3')]:
 im=img();d=ImageDraw.Draw(im);d.ellipse((4,6,27,25),fill='#d7d7c7',outline=ink);d.ellipse((6,8,25,22),fill=col,outline=ink);d.arc((8,10,23,19),190,345,fill=hi,width=2);d.line([(8,13),(10,12),(12,13)],fill=hi);write(im,name)
for name in ['chashu','menma','scallion','egg','nori']:
 im=img();d=ImageDraw.Draw(im)
 if name=='chashu':
  for x,y in [(4,8),(12,13)]:
   ellipse(d,(x,y,x+16,y+13),'#b77b59',ink);ellipse(d,(x+2,y+2,x+14,y+11),'#efbb91');d.arc((x+5,y+3,x+12,y+10),20,280,fill='#a16648',width=2)
 elif name=='menma':
  for x,y in [(5,8),(9,15),(14,20)]:
   d.polygon([(x,y),(x+15,y-3),(x+17,y+1),(x+2,y+5)],fill='#d6ab6a',outline=ink);d.line((x+3,y+1,x+14,y-1),fill='#f2d495')
 elif name=='scallion':
  for x,y in [(7,9),(15,7),(20,15),(9,19),(17,23)]:
   ellipse(d,(x,y,x+7,y+6),'#77a75e','#3e7346');ellipse(d,(x+2,y+2,x+4,y+4),'#cee0a0')
 elif name=='egg':
  ellipse(d,(5,5,26,28),'#f6ebd4',ink);ellipse(d,(10,10,22,23),'#e6ac48','#bd7836');ellipse(d,(12,11,18,15),'#ffd978')
 else:
  for x,y in [(5,9),(10,5),(14,11)]:
   d.rectangle((x,y,x+12,y+15),fill='#39594a',outline='#273e32');d.line((x+2,y+2,x+10,y+2),fill='#71916b')
 write(im,name)
def ramen(name,broth,tops):
 im=img(64);d=ImageDraw.Draw(im)
 ellipse(d,(5,12,59,59),'#c9b9a0',ink);ellipse(d,(3,6,60,51),'#faf0db',ink);ellipse(d,(8,11,55,46),broth,ink)
 for x in range(13,48,5):
  d.arc((x,18,x+9,38),30,260,fill='#e6c56a',width=2)
 for i,(t,pos) in enumerate(zip(tops,[(15,14),(31,11),(30,29),(12,29)])):
  sp=Image.open(out/(t+'.png')).resize((22,22),Image.Resampling.NEAREST);im.alpha_composite(sp,pos)
 d.arc((6,8,57,49),0,175,fill='#fff9e7',width=2);write(im,name)
ramen('shoyu','#9a6139',['chashu','menma','scallion'])
ramen('shio','#e4c481',['chashu','egg','nori','scallion'])
print('Generated',len(list(out.glob('*.png'))),'original PNGs')
