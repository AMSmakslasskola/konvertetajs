let py;const init=(async()=>{importScripts('https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js');py=await loadPyodide({indexURL:'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/'});await py.loadPackage('pillow');await py.runPythonAsync(`
from PIL import Image, ImageCms
from io import BytesIO
import zipfile
srgb = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB'))
def convert(data):
    with Image.open(BytesIO(bytes(data))) as im:
        icc = im.info.get('icc_profile')
        if icc:
            source = ImageCms.ImageCmsProfile(BytesIO(icc))
            desc = ImageCms.getProfileDescription(source).strip()
            out = ImageCms.profileToProfile(im, source, srgb, renderingIntent=1, outputMode='RGB', flags=8192)
        elif im.mode == 'CMYK':
            raise ValueError('CMYK bez ICC profila')
        elif im.mode in ('RGB','L'):
            desc = 'Bez ICC; pieņemts sRGB'
            out = im.convert('RGB')
        else:
            raise ValueError('Neatbalstīts krāsu modelis: '+im.mode)
        buf = BytesIO()
        out.save(buf, format='JPEG', quality=100, subsampling=0, icc_profile=srgb.tobytes())
        return buf.getvalue(), desc
`);postMessage({type:'ready'})})();init.catch(e=>postMessage({type:'error',message:String(e)}));
onmessage=async e=>{try{await init;py.runPython("archive=BytesIO(); z=zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_STORED)");let ok=0,failed=0,logs=[];for(const [i,f] of e.data.files.entries()){let message;try{py.globals.set('data',new Uint8Array(await f.arrayBuffer()));py.globals.set('filename',f.name);py.runPython('result, desc = convert(data); z.writestr(filename,result)');let desc=py.runPython('desc');message=f.name+' — '+desc+' → sRGB';if(!ok){const p=py.runPython('result');const b=p.toJs();p.destroy();postMessage({type:'preview',bytes:b})}ok++}catch(err){failed++;message=f.name+' — KĻŪDA: '+String(err)}finally{py.globals.delete('data')}logs.push(message);postMessage({type:'progress',done:i+1,message})}py.globals.set('report',logs.join('\n'));py.runPython("z.writestr('_AMS_parskats.txt',report.encode('utf-8')); z.close()");const p=py.runPython('archive.getvalue()');const bytes=p.toJs();p.destroy();postMessage({type:'done',bytes,ok,failed});py.runPython('archive.close(); result=None');}catch(err){postMessage({type:'error',message:String(err)})}};
