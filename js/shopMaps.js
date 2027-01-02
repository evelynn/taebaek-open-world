// A sheet contains sixteen 6 m wide rooms. Its top half is colour and
// its bottom half is depth. Decouple them during transport so the decoder
// cannot premultiply colour by object distance.
export function unpackRoom(src,cell,w=256,h=128){
  const out=new Uint8Array(w*h*4),pitch=w*16,depth=pitch*4*h;
  for(let y=0,j=0;y<h;y++){
    let i=(y+(cell>>2)*h)*pitch+(cell%4)*w*4;
    for(let x=0;x<w;x++,i+=4){
      out[j++]=src[i];out[j++]=src[i+1];out[j++]=src[i+2];out[j++]=src[i+depth];
    }
  }
  return out;
}

// Keep the 33rd column (bay count) and the original WebGL tenant table intact.
export function roomTenants(table,layers){
  const codes=[0];
  for(const [,id,display] of layers){
    if(display)codes[codes.length-1]|=128;
    else codes.push(id+1);
  }
  const out=table.slice();
  for(let r=0;r<out.length;r+=132){
    for(let j=r;j<r+128;j+=4)out[j]=codes[table[j]]||0;
  }
  return out;
}

export function shopMaps(d,small,layers){
  const w=small?128:256,h=w/2;
  const texture=d.createTexture({label:'Shop interiors',size:[w,h,layers],
    format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  const controller=new AbortController(),{signal}=controller;
  const maps={texture,mask:0,dispose:()=>controller.abort()};
  maps.ready=(async()=>{
    const cv=document.createElement('canvas');
    cv.width=w*4;cv.height=h*8;
    const ctx=cv.getContext('2d',{willReadFrequently:true,alpha:false});
    for(let page=0;page*16<layers && !signal.aborted;page++){
      try{
        const res=await fetch('data/rooms-'+page+'.webp',{priority:'low',signal});
        if(!res.ok)continue;
        const bmp=await createImageBitmap(await res.blob(),{colorSpaceConversion:'none'});
        try{
          if(signal.aborted)return;
          if(bmp.width!==1024||bmp.height!==1024)continue;
          ctx.drawImage(bmp,0,0,cv.width,cv.height);
        }finally{bmp.close();}
        const bytes=ctx.getImageData(0,0,cv.width,cv.height).data;
        for(let cell=0;cell<16 && page*16+cell<layers;cell++){
          d.queue.writeTexture({texture,origin:[0,0,page*16+cell]},unpackRoom(bytes,cell,w,h),
            {bytesPerRow:w*4},[w,h,1]);
        }
        maps.mask|=1<<page;
      }catch(e){if(!signal.aborted)console.warn('Shop layer',page,e.message);}
    }
    cv.width=cv.height=1;
  })();
  return maps;
}
