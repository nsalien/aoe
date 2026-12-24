import sys,os
from PIL import Image
o=sys.argv[1]; fs=[f'shots/{x}.jpg' for x in sys.argv[2:] if os.path.exists(f'shots/{x}.jpg')]
W=960;H=540; im=Image.new('RGB',(W*2,H*((len(fs)+1)//2)))
for i,f in enumerate(fs): im.paste(Image.open(f).resize((W,H),Image.LANCZOS),((i%2)*W,(i//2)*H))
im.save(o,quality=86); print(fs)
