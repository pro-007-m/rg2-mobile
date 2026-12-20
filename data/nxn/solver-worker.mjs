import {planNx} from './solver-engine.mjs';

self.onmessage=async({data})=>{
  try{
    let last=0;
    const onProgress=title=>{
      const now=performance.now();
      if(now-last>250){self.postMessage({progress:title});last=now;}
    };
    self.postMessage({stages:await planNx(data.input,data.size,{...data,onProgress})});
  }catch(error){
    self.postMessage({error:error.message||'Не удалось рассчитать этапы.'});
  }
};
