"""python sheet.py out.jpg cols cellwidth name1 name2 ... : join shots into one contact sheet."""
import sys
from PIL import Image
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
ims = [Image.open(f'shots/{n}.png').convert('RGB') for n in sys.argv[4:]]
h = int(w * ims[0].height / ims[0].width)
sheet = Image.new('RGB', (cols * w, -(-len(ims) // cols) * h))
for i, im in enumerate(ims): sheet.paste(im.resize((w, h)), ((i % cols) * w, (i // cols) * h))
sheet.save(f'shots/{out}', quality=90)
