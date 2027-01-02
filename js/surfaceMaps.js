// The existing material sheets store four grayscale quadrants. Use the same
// channel convention as detail.js (tangent XY, albedo variation, cavity).
export function packSheet(src, size) {
  const out=new Uint8Array(4*size*size);
  const row=size*8, half=size*4, lower=row*size;
  for(let y=0,j=0;y<size;y++){
    for(let i=y*row,end=i+half;i<end;i+=4){
      out[j++]=src[i];out[j++]=src[i+half];
      out[j++]=src[i+lower];out[j++]=src[i+lower+half];
    }
  }
  return out;
}

// Box filtering the signed slopes as well as tone attenuates high-frequency
// highlights as the texture footprint grows. All channels contain linear data.
export function halfMap(src, size) {
  const row=size*4, out=new Uint8Array(size*size);
  for(let y=0,j=0;y<size;y+=2){
    for(let x=0;x<row;x+=8){
      let i=y*row+x;
      for(let c=0;c<4;c++,i++){
        out[j++]=(src[i]+src[i+4]+src[i+row]+src[i+row+4]+2)>>2;
      }
    }
  }
  return out;
}

export function surfaceMaps(device, mobile) {
  const size=mobile?256:512;
  const texture=device.createTexture({label:'Street materials',size:[size,size,3],
    format:'rgba8unorm',mipLevelCount:Math.log2(size)+1,
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  const controller=new AbortController();
  const {signal}=controller;
  const maps={texture,ready:[0,0,0],dispose:()=>controller.abort()};
  // Load in the background. The scene uses neutral parameters for an absent
  // layer and can start without waiting on any of these requests.
  async function load(layer) {
    const response=await fetch('data/mat'+layer+'.webp',{signal,priority:'low'});
    if(!response.ok)return;
    const bitmap=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none',
      resizeWidth:size*2,resizeHeight:size*2,resizeQuality:'medium'});
    let data;
    try{
      if(signal.aborted)return;
      const surface=document.createElement('canvas');
      surface.width=surface.height=size*2;
      const ctx=surface.getContext('2d',{willReadFrequently:true,alpha:false});
      ctx.drawImage(bitmap,0,0);
      data=packSheet(ctx.getImageData(0,0,size*2,size*2).data,size);
      surface.width=surface.height=1;
    }finally{bitmap.close();}
    for(let n=size,level=0;n>=1;n>>=1,level++){
      device.queue.writeTexture({texture,origin:[0,0,layer],mipLevel:level},data,
        {bytesPerRow:4*n},[n,n,1]);
      if(n>1)data=halfMap(data,n);
    }
    maps.ready[layer]=1;
  }
  maps.done=(async()=>{
    for(const layer of [2,1,0]){
      if(signal.aborted)break;
      try{await load(layer);}catch(error){
        if(!signal.aborted)console.warn('Surface layer',layer,error.message);
      }
    }
  })();
  return maps;
}
