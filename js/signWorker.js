// No Three.js or DOM dependencies. Use the same bundled Korean subsets
// as the document and only load the glyph ranges needed for this sheet.
import { lettering, paintPart } from './signPaint.js';

async function loadFaces() {
  const url = new URL('../fonts.css', import.meta.url);
  const css = await (await fetch(url)).text();
  let count = 0;
  for (const [,body] of css.matchAll(/@font-face\s*\{([^}]+)\}/g)) {
    const fields = Object.fromEntries(body.split(';').filter(Boolean).map(s=>s.trim().split(':')));
    const path = /url\(['"]?([^'")]+)/.exec(fields.src)?.[1];
    if (!path) continue;
    self.fonts.add(new FontFace(fields['font-family'], 'url("' + new URL(path,url) + '")', {
      weight: fields['font-weight'], unicodeRange: fields['unicode-range']
    }));
    count++;
  }
  if (!count) throw Error('No sign fonts');
}
let ready;
self.onmessage = async ({data:{parts,width,height,s}}) => {
  try {
    await (ready ??= loadFaces());
    await lettering(parts.map(p=>p.q), self.fonts);
    const canvas = new OffscreenCanvas(width,height);
    const x = canvas.getContext('2d',{willReadFrequently:true});
    for (const part of parts) paintPart(x,s,part);
    // WebGL ignores UNPACK_FLIP_Y for ImageBitmaps.
    const image = await createImageBitmap(canvas,{imageOrientation:'flipY',premultiplyAlpha:'none'});
    self.postMessage(image,[image]);
  } catch (err) {
    self.postMessage({error:String(err)});
  }
};
