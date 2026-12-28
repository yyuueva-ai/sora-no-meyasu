"""写真を小さくし、撮影場所などの情報を取り除く。python3 photo.py 元 出力.jpg"""
import sys,json,subprocess
from PIL import Image,ImageOps
try:
    import pillow_heif;pillow_heif.register_heif_opener()
except ImportError:
    pass
src,out=sys.argv[1:3]
try:
    im=Image.open(src);im.load()
except Exception:
    subprocess.run([sys.executable,"-m","pip","install","-q","--break-system-packages","pillow-heif"],check=True,stdout=sys.stderr)
    import pillow_heif;pillow_heif.register_heif_opener()
    im=Image.open(src);im.load()
im=ImageOps.exif_transpose(im)
icc=im.info.get("icc_profile")
if icc:
    try:
        import io
        from PIL import ImageCms
        if im.mode not in("RGB","L"): im=im.convert("RGBA" if "A" in im.mode else "RGB")
        if im.mode=="RGB": im=ImageCms.profileToProfile(im,ImageCms.ImageCmsProfile(io.BytesIO(icc)),ImageCms.createProfile("sRGB"),outputMode="RGB")
    except Exception:
        pass
if im.mode in("RGBA","LA","PA") or "transparency" in im.info:
    im=im.convert("RGBA");bg=Image.new("RGB",im.size,"white");bg.paste(im,mask=im.getchannel("A"));im=bg
im=im.convert("RGB")
clean=Image.new("RGB",im.size);clean.paste(im)
clean.thumbnail((1440,1440),Image.LANCZOS)
import os
for q in(82,74,66,58):
    clean.save(out,"JPEG",quality=q)
    if os.path.getsize(out)<450000: break
print(json.dumps({"w":clean.width,"h":clean.height}))
