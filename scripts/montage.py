#!/usr/bin/env python3
"""montage.py out.png in1.png in2.png ... : paste screenshots side by side (scaled to 390 wide, height 844)"""
import sys
from PIL import Image
ims=[Image.open(p).convert('RGB') for p in sys.argv[2:]]
w=sum(i.width for i in ims); h=max(i.height for i in ims)
o=Image.new('RGB',(w,h)); x=0
for i in ims: o.paste(i,(x,0)); x+=i.width
o.save(sys.argv[1])
