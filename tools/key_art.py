import numpy as np
from PIL import Image
from cut_art import key,despill
for n in('near','reeds'):
    c,al,b=key(Image.open(n+'.jpg'),(245,10,240)); c=despill(c,al,'mag'); print(n,b)
    Image.fromarray(np.dstack([c,al*255]).astype(np.uint8),'RGBA').save(f'cut/{n}.png')
