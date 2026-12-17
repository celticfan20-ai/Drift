import sys
from PIL import Image
# python3 scripts/montage-fluff.py out.png a.png b.png ...  (each scaled to 393x852 side by side)
out=sys.argv[1]; ims=[Image.open(p).convert('RGB').resize((393,852),Image.LANCZOS) for p in sys.argv[2:]]
c=Image.new('RGB',(len(ims)*403-10,852),(50,50,50))
for i,im in enumerate(ims): c.paste(im,(i*403,0))
c.save(out)
